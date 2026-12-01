import { createClient } from "@supabase/supabase-js";

import type { Identidad } from "./identidad.ts";
import { procesarArchivo, resumirLote, type ResultadoArchivo } from "./proceso.ts";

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

// --- STORAGE ----------------------------------------------------------------

/**
 * Sube a un path determinista `{codigo}/{numero}.pdf` con `upsert`.
 *
 * La identidad vive en el path: la respuesta ya trae `codigo` y `numero`, y no
 * hay columna que pueda desincronizarse. Volver a subir el mismo comprobante
 * sobrescribe en vez de duplicar.
 */
async function subirIdentificado(
  uint8Array: Uint8Array<ArrayBuffer>,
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

async function subirACuarentena(uint8Array: Uint8Array<ArrayBuffer>, nombre: string): Promise<string> {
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

/**
 * Compara lo que ya hay en Storage con lo que se quiere subir.
 *
 * El path determinista es cómodo, pero dos comprobantes distintos con la misma
 * identidad escribirían el mismo objeto. Con `upsert` eso es una pérdida de
 * datos silenciosa, así que la colisión se detecta antes de escribir.
 *
 * Falla cerrado: si el objeto no se puede leer por un motivo distinto de "no
 * existe", lanza y el archivo se reporta con error en vez de sobrescribir a
 * ciegas.
 */
async function yaExisteConOtroContenido(
  uint8Array: Uint8Array<ArrayBuffer>,
  path: string
): Promise<boolean> {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(path)

  if (error) {
    const detalle = `${error.statusCode ?? ''} ${error.message ?? ''}`
    if (/not\s*found|404/i.test(detalle)) return false
    throw new Error(`No se pudo verificar ${path}: ${error.message}`)
  }

  if (!data) return false

  const existente = new Uint8Array(await data.arrayBuffer())
  if (existente.length !== uint8Array.length) return true
  return existente.some((byte, i) => byte !== uint8Array[i])
}

/**
 * Efectos externos de `procesarArchivo`.
 *
 * El procesamiento en sí vive en `proceso.ts` para poder correrlo contra los
 * PDFs reales de `example_pdf/` sin tocar Storage.
 */
const subidores = {
  yaExisteConOtroContenido,
  identificado: subirIdentificado,
  cuarentena: subirACuarentena,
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
    const identificar = new URL(req.url).searchParams.get('identificar') === '1'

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
      data.push(await procesarArchivo(archivo, subidores, { almacenar: !identificar }))
    }

    const { cuerpo, status } = resumirLote(data)
    return json(cuerpo, status)
  } catch (error: any) {
    return json({ error: error.message }, 400)
  }
})
