import pdf from "pdf-parse";
import { createClient } from "@supabase/supabase-js";

import {
  extraerCliente,
  extraerIdentidad,
  extraerPuntoVenta,
  numeroDeNombre,
  type Identidad,
} from "./identidad.ts";

// Esta función es server-to-server: su único cliente legítimo es el route
// handler `/api/extract` de la app Next. No se exponen headers CORS a propósito,
// para que un navegador no pueda invocarla directamente.
const INTERNAL_FUNCTION_SECRET = Deno.env.get('INTERNAL_FUNCTION_SECRET') ?? ''

const BUCKET = 'facturas_pdf'

// Todo lo que no se puede identificar se guarda acá en vez de perderse. Un
// documento que no sabemos a quién pertenece sigue siendo un documento: se
// aparta y se reporta, nunca se descarta.
const CARPETA_CUARENTENA = 'sin_identificar'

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

// --- IDENTIDAD DEL COMPROBANTE ---------------------------------------------
// La extracción vive en `identidad.ts` para poder testearla con `deno test`.

// --- STORAGE ----------------------------------------------------------------

/**
 * Sube a un path determinista `{codigo}/{numero}.pdf` con `upsert`.
 *
 * La identidad vive en el path: la respuesta ya trae `codigo` y `numero`, y no
 * hay columna que pueda desincronizarse. Volver a subir el mismo comprobante
 * sobrescribe en vez de duplicar.
 */
async function subirIdentificado(
  uint8Array: Uint8Array,
  identidad: Identidad
): Promise<string> {
  const path = `${identidad.codigo}/${identidad.numero}.pdf`

  const { data, error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, uint8Array, {
      contentType: 'application/pdf',
      upsert: true,
    })

  if (error) throw new Error(`Error subiendo a Storage: ${error.message}`)
  return data.path
}

async function subirACuarentena(uint8Array: Uint8Array, nombre: string): Promise<string> {
  const seguro = nombre.replace(/[^A-Za-z0-9._-]/g, '_').slice(-120) || 'documento.pdf'
  const path = `${CARPETA_CUARENTENA}/${Date.now()}_${crypto.randomUUID().slice(0, 8)}_${seguro}`

  const { data, error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, uint8Array, {
      contentType: 'application/pdf',
      upsert: false,
    })

  if (error) throw new Error(`Error subiendo a cuarentena: ${error.message}`)
  return data.path
}

// --- PROCESAMIENTO ----------------------------------------------------------

type ResultadoArchivo = {
  original_filename: string
  codigo: string | null
  numero: number | null
  identidad: string | null
  punto_venta: number | null
  // Compatibilidad con la respuesta anterior: ahora normalizado, sin ceros.
  nro_factura: string | null
  cliente: string | null
  storage_path: string | null
  identificado: boolean
  motivo: string | null
  error: string | null
}

// Procesa UN archivo. Nunca lanza: cualquier fallo se reporta en su propio
// campo `error` para que no tumbe el resto del lote.
async function procesarArchivo(file: File): Promise<ResultadoArchivo> {
  const base: ResultadoArchivo = {
    original_filename: file.name,
    codigo: null,
    numero: null,
    identidad: null,
    punto_venta: null,
    nro_factura: null,
    cliente: null,
    storage_path: null,
    identificado: false,
    motivo: null,
    error: null,
  }

  const esPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  if (!esPdf) {
    return { ...base, error: 'El archivo no es un PDF' }
  }

  try {
    const arrayBuffer = await file.arrayBuffer()
    const uint8Array = new Uint8Array(arrayBuffer)

    // PASO 1: texto del PDF
    const pdfData = await pdf(uint8Array)
    const texto = pdfData.text

    // PASO 2: identidad desde el contenido
    const identidad = extraerIdentidad(texto)
    const cliente = extraerCliente(texto)
    const puntoVenta = extraerPuntoVenta(texto)
    const numeroNombre = numeroDeNombre(file.name)

    // PASO 3: verificación cruzada contra el nombre del archivo.
    // Si el contenido dice 14068 y el nombre dice 97213, hay un error humano
    // en algún lado. No se elige uno: se aparta para revisión.
    if (identidad && numeroNombre && identidad.numero !== numeroNombre) {
      const storagePath = await subirACuarentena(uint8Array, file.name)
      return {
        ...base,
        codigo: identidad.codigo,
        numero: identidad.numero,
        identidad: `${identidad.codigo} ${identidad.numero}`,
        punto_venta: puntoVenta,
        nro_factura: String(identidad.numero),
        cliente,
        storage_path: storagePath,
        motivo: `conflicto_identidad: el PDF dice ${identidad.codigo} ${identidad.numero} y el nombre del archivo dice ${numeroNombre}`,
      }
    }

    if (!identidad) {
      const storagePath = await subirACuarentena(uint8Array, file.name)
      return {
        ...base,
        cliente,
        storage_path: storagePath,
        motivo: 'sin_identidad: no se encontró CODIGO / NRO en el PDF',
      }
    }

    // PASO 4: path determinista
    const storagePath = await subirIdentificado(uint8Array, identidad)

    return {
      original_filename: file.name,
      codigo: identidad.codigo,
      numero: identidad.numero,
      identidad: `${identidad.codigo} ${identidad.numero}`,
      punto_venta: puntoVenta,
      nro_factura: String(identidad.numero),
      cliente,
      storage_path: storagePath,
      identificado: true,
      motivo: null,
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

    // Procesamos secuencialmente. pdf-parse es intensivo en memoria;
    // paralelizar muchos PDFs en un Edge Function provoca OOM.
    const data: ResultadoArchivo[] = []
    for (const archivo of archivos) {
      data.push(await procesarArchivo(archivo))
    }

    const exitosos = data.filter((r) => r.error === null)
    const identificados = exitosos.filter((r) => r.identificado)
    const fallidos = data.length - exitosos.length
    const sinIdentificar = exitosos.length - identificados.length

    // 200 si al menos un archivo se procesó; 400 solo si fallaron todos.
    const status = exitosos.length > 0 ? 200 : 400

    return json(
      {
        // `success` solo si TODO el lote se identificó y subió sin errores.
        success: fallidos === 0 && sinIdentificar === 0,
        data,
        resumen: {
          total: data.length,
          exitosos: exitosos.length,
          fallidos,
          identificados: identificados.length,
          sinIdentificar,
        },
      },
      status
    )

  } catch (error: any) {
    return json({ error: error.message }, 400)
  }
})
