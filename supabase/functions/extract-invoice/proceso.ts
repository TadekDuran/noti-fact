/**
 * Procesamiento de un archivo, separado del servidor HTTP y de Storage.
 *
 * `index.ts` se queda con lo que no se puede testear sin red (autenticación,
 * Supabase, `Deno.serve`). Todo lo que decide qué es un comprobante y qué se
 * responde vive acá, con los subidores inyectados, para poder correrlo contra
 * los PDFs reales de `example_pdf/` sin tocar el bucket.
 */

import pdf from "pdf-parse";

import { analizarComprobante, type Identidad } from "./identidad.ts";

export type ResultadoArchivo = {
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

/** Efectos externos que `procesarArchivo` necesita. En tests son falsos. */
export type Subidores = {
  /** ¿Ya hay otro contenido en ese path? Evita el `upsert` silencioso. */
  yaExisteConOtroContenido: (
    uint8Array: Uint8Array<ArrayBuffer>,
    path: string,
  ) => Promise<boolean>
  identificado: (uint8Array: Uint8Array<ArrayBuffer>, identidad: Identidad) => Promise<string>
  cuarentena: (uint8Array: Uint8Array<ArrayBuffer>, nombre: string) => Promise<string>
}

export type OpcionesProcesamiento = {
  /**
   * `false` extrae la identidad sin tocar Storage: no sube identificados ni
   * manda a cuarentena. La subida real se hace después, solo con los PDFs que
   * el lote va a persistir.
   */
  almacenar?: boolean
}

// Procesa UN archivo. Nunca lanza: cualquier fallo se reporta en su propio
// campo `error` para que no tumbe el resto del lote.
export async function procesarArchivo(
  file: File,
  subidores: Subidores,
  { almacenar = true }: OpcionesProcesamiento = {},
): Promise<ResultadoArchivo> {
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

  const esPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
  if (!esPdf) {
    return { ...base, error: "El archivo no es un PDF" }
  }

  try {
    const arrayBuffer = await file.arrayBuffer()
    const uint8Array = new Uint8Array(arrayBuffer)

    // PASO 1: texto del PDF
    const pdfData = await pdf(uint8Array)

    // PASO 2 y 3: identidad desde el contenido, con verificación cruzada
    // contra el nombre del archivo (`analizarComprobante`).
    const analisis = analizarComprobante(pdfData.text, file.name)

    if (analisis.estado !== "identificado") {
      // Sin identidad legible en el contenido: si se está almacenando, se
      // aparta el documento para revisión en vez de perderlo o inventar un
      // número. Sin almacenamiento, solo se reporta el motivo.
      if (!almacenar) {
        return {
          ...base,
          punto_venta: analisis.puntoVenta,
          cliente: analisis.cliente,
          motivo: analisis.motivo,
        }
      }

      const storagePath = await subidores.cuarentena(uint8Array, file.name)

      return {
        ...base,
        punto_venta: analisis.puntoVenta,
        cliente: analisis.cliente,
        storage_path: storagePath,
        motivo: analisis.motivo,
      }
    }

    // PASO 4: path determinista
    const identidad = analisis.identidad

    // Sin almacenamiento la identidad es toda la salida: el lote decide después
    // si este archivo merece un lugar en el bucket.
    if (!almacenar) {
      return {
        ...base,
        codigo: identidad.codigo,
        numero: identidad.numero,
        identidad: `${identidad.codigo} ${identidad.numero}`,
        punto_venta: analisis.puntoVenta,
        nro_factura: String(identidad.numero),
        cliente: analisis.cliente,
        identificado: true,
        motivo: analisis.motivo,
        error: null,
      }
    }

    const path = `${identidad.codigo}/${identidad.numero}.pdf`

    // Dos PDFs distintos con la misma identidad pisarían el mismo objeto. El
    // path es determinista a propósito, así que la colisión se detecta antes
    // de escribir: el que llega segundo se aparta, nunca se sobrescribe.
    if (await subidores.yaExisteConOtroContenido(uint8Array, path)) {
      const storagePath = await subidores.cuarentena(uint8Array, file.name)

      return {
        ...base,
        codigo: identidad.codigo,
        numero: identidad.numero,
        identidad: `${identidad.codigo} ${identidad.numero}`,
        punto_venta: analisis.puntoVenta,
        nro_factura: String(identidad.numero),
        cliente: analisis.cliente,
        storage_path: storagePath,
        motivo: `conflicto_almacenamiento: ${path} ya existe con otro contenido`,
      }
    }

    const storagePath = await subidores.identificado(uint8Array, identidad)

    return {
      original_filename: file.name,
      codigo: identidad.codigo,
      numero: identidad.numero,
      identidad: `${identidad.codigo} ${identidad.numero}`,
      punto_venta: analisis.puntoVenta,
      nro_factura: String(identidad.numero),
      cliente: analisis.cliente,
      storage_path: storagePath,
      identificado: true,
      // Puede traer una advertencia si el nombre del archivo no coincide con
      // el contenido; el comprobante se identifica igual y se cruza.
      motivo: analisis.motivo,
      error: null,
    }
  } catch (error: unknown) {
    return {
      ...base,
      error: error instanceof Error ? error.message : "Error desconocido procesando el archivo",
    }
  }
}

/**
 * Cuerpo de la respuesta HTTP y su status, a partir de los resultados.
 *
 * 200 si al menos un archivo se procesó; 400 solo si fallaron todos.
 */
export function resumirLote(data: ResultadoArchivo[]) {
  const exitosos = data.filter((r) => r.error === null)
  const identificados = exitosos.filter((r) => r.identificado)
  const fallidos = data.length - exitosos.length
  const sinIdentificar = exitosos.length - identificados.length

  return {
    status: exitosos.length > 0 ? 200 : 400,
    cuerpo: {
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
  }
}
