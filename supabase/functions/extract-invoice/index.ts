import pdf from "pdf-parse";
import { createClient } from "@supabase/supabase-js";

// Esta función es server-to-server: su único cliente legítimo es el route
// handler `/api/extract` de la app Next. No se exponen headers CORS a propósito,
// para que un navegador no pueda invocarla directamente.
const INTERNAL_FUNCTION_SECRET = Deno.env.get('INTERNAL_FUNCTION_SECRET') ?? ''

function json(data: unknown, status: number) {
  return new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json' },
    status,
  })
}

// Comparación en tiempo constante sobre digests SHA-256: no filtra ni el
// contenido ni el largo del secreto a través del timing.
async function esLlamadaInternaAutorizada(req: Request): Promise<boolean> {
  // Falla cerrada: si el secreto no está configurado, no se atiende nada.
  if (INTERNAL_FUNCTION_SECRET.length === 0) return false

  const provisto = req.headers.get('x-internal-secret') ?? ''
  if (provisto.length === 0) return false

  const encoder = new TextEncoder()
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provisto)),
    crypto.subtle.digest('SHA-256', encoder.encode(INTERNAL_FUNCTION_SECRET)),
  ])
  const av = new Uint8Array(a)
  const bv = new Uint8Array(b)

  let diferencia = 0
  for (let i = 0; i < av.length; i++) diferencia |= av[i] ^ bv[i]
  return diferencia === 0
}

// Límite defensivo: los Edge Functions tienen memoria acotada y pdf-parse
// mantiene el PDF completo en memoria. 25 archivos es un techo prudente.
const MAX_ARCHIVOS = 25

// 1. Inicializamos el cliente de Supabase con permisos de administrador (Service Role)
const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '' // Esta variable ya viene configurada por defecto en Supabase
)

// --- FUNCIONES CON RESPONSABILIDAD ÚNICA ---

// Función exclusiva para extraer los datos del texto
function extraerDatosFactura(text: string) {
  const nroRegex = /Nro:\s*[A-Z0-9]+-(\d{8})/i
  const clienteRegex = /Cliente:\s*([^\n\r]+)/i

  const nroMatch = text.match(nroRegex)
  const clienteMatch = text.match(clienteRegex)

  return {
    nroFactura: nroMatch ? nroMatch[1] : null,
    nombreCliente: clienteMatch ? clienteMatch[1].trim() : null
  }
}

// Función exclusiva para subir a Storage
async function subirArchivoStorage(uint8Array: Uint8Array, nombreArchivo: string) {
  // Nombre único para evitar colisiones incluso si dos archivos del mismo lote
  // tienen el mismo número de factura y se procesan en el mismo milisegundo.
  const pathStorage = `${Date.now()}_${crypto.randomUUID().slice(0, 8)}_${nombreArchivo}`

  const { data, error } = await supabaseAdmin.storage
    .from('facturas_pdf')
    .upload(pathStorage, uint8Array, {
      contentType: 'application/pdf',
      upsert: false // No sobrescribir si ya existe
    })

  if (error) throw new Error(`Error subiendo a Storage: ${error.message}`)

  return data.path // Retornamos la ruta del archivo en el bucket
}

// Resultado individual de un archivo del lote
type ResultadoArchivo = {
  original_filename: string
  nro_factura: string | null
  cliente: string | null
  storage_path: string | null
  error: string | null
}

// Procesa UN archivo. Nunca lanza: cualquier fallo se reporta en su propio
// campo `error` para que no tumbe el resto del lote.
async function procesarArchivo(file: File): Promise<ResultadoArchivo> {
  const base: ResultadoArchivo = {
    original_filename: file.name,
    nro_factura: null,
    cliente: null,
    storage_path: null,
    error: null,
  }

  const esPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  if (!esPdf) {
    return { ...base, error: 'El archivo no es un PDF' }
  }

  try {
    const arrayBuffer = await file.arrayBuffer()
    const uint8Array = new Uint8Array(arrayBuffer)

    // PASO 1: Extraer texto del PDF
    const pdfData = await pdf(uint8Array)
    const text = pdfData.text

    // PASO 2: Extraer variables usando la función pura
    const { nroFactura, nombreCliente } = extraerDatosFactura(text)

    if (!nroFactura) {
      return {
        ...base,
        cliente: nombreCliente,
        error: 'No se pudo extraer el número de factura del PDF',
      }
    }

    // PASO 3: Subir el archivo a Supabase Storage
    const nombreArchivo = `factura_${nroFactura}.pdf`
    const storagePath = await subirArchivoStorage(uint8Array, nombreArchivo)

    return {
      original_filename: file.name,
      nro_factura: nroFactura,
      cliente: nombreCliente,
      storage_path: storagePath,
      error: null,
    }
  } catch (error: any) {
    return { ...base, error: error.message ?? 'Error desconocido procesando el archivo' }
  }
}

// --- SERVIDOR PRINCIPAL ---
Deno.serve(async (req: Request) => {
  // Primera línea de defensa: sin el secreto compartido, no se procesa nada.
  // Esto corre antes de leer el body, así un anónimo ni siquiera puede
  // consumir memoria del isolate subiendo PDFs.
  if (!(await esLlamadaInternaAutorizada(req))) {
    return json({ error: 'No autorizado' }, 401)
  }

  try {
    const formData = await req.formData()

    // Aceptamos `file` (nombre nativo de un <input multiple>) y `files` como alias.
    const archivos = [
      ...formData.getAll('file'),
      ...formData.getAll('files'),
    ].filter((entry): entry is File => entry instanceof File)

    if (archivos.length === 0) throw new Error("No se ha enviado ningún archivo")
    if (archivos.length > MAX_ARCHIVOS) {
      throw new Error(`Se enviaron ${archivos.length} archivos. El máximo permitido es ${MAX_ARCHIVOS}`)
    }

    // PASO 4: Procesamos secuencialmente. pdf-parse es intensivo en memoria;
    // paralelizar muchos PDFs en un Edge Function provoca OOM.
    const data: ResultadoArchivo[] = []
    for (const archivo of archivos) {
      data.push(await procesarArchivo(archivo))
    }

    const exitosos = data.filter((r) => r.error === null)
    const fallidos = data.length - exitosos.length

    // 200 si al menos un archivo se procesó; 400 solo si fallaron todos.
    const status = exitosos.length > 0 ? 200 : 400

    // PASO 5: Devolver la respuesta al Frontend
    return json(
      {
        success: fallidos === 0, // true solo si TODO el lote salió bien
        data,
        resumen: {
          total: data.length,
          exitosos: exitosos.length,
          fallidos,
        },
      },
      status
    )

  } catch (error: any) {
    return json({ error: error.message }, 400)
  }
})
