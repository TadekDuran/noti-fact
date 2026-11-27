/**
 * Extracción de la identidad de un comprobante desde el texto del PDF.
 *
 * Módulo aparte de `index.ts` para poder testearlo con `deno test` sin
 * levantar el servidor. Es la misma lógica que `src/lib/comprobantes/pdf-texto.mjs`
 * del lado de Next: la función se despliega con su propio bundle y no puede
 * importar desde `src/`, así que hay dos copias. Ambas están cubiertas por
 * tests con los mismos casos; si una cambia sin la otra, el test avisa.
 */

/** Códigos observados en el export real del cliente. Lista cerrada a propósito. */
const CODIGOS = ["FEA", "FEB", "FCE", "FCN", "CEA", "CEB", "CNN", "ANT", "ANN"]

const PATRON_CODIGO = CODIGOS.join("|")

export type Identidad = { codigo: string; numero: number }

/**
 * Normaliza el número a entero positivo, sin ceros a la izquierda.
 *
 * El PDF imprime `00007-00097213` y el Excel del cliente trae `97213`. Como
 * string no joinean nunca; como entero sí.
 */
export function normalizarNumero(valor: string | number | null | undefined): number | null {
  if (valor === null || valor === undefined) return null

  let texto = String(valor).trim()
  if (texto.length === 0) return null

  // "97.213" → "97213", solo si el punto agrupa de a tres dígitos.
  if (/^\d{1,3}(\.\d{3})+$/.test(texto)) texto = texto.replace(/\./g, "")

  if (!/^\d{1,8}$/.test(texto)) return null

  const numero = Number(texto)
  return numero > 0 ? numero : null
}

/**
 * `(codigo, numero)` desde el texto, o null si no se puede determinar.
 *
 * Dos layouts conocidos:
 *   1. Estándar: `CODIGO / NRO: FEA 97213`
 *   2. Factura Int. (23% del volumen): la etiqueta viene vacía y el código
 *      aparece suelto más abajo, como `FCN 281555`.
 *
 * El prefijo del nombre del archivo NO es confiable (`fac_prueba_2_14068.pdf`
 * era una nota de crédito por dentro), por eso el tipo sale del contenido.
 */
export function extraerIdentidad(texto: string | null | undefined): Identidad | null {
  if (typeof texto !== "string" || texto.length === 0) return null

  const conCodigo = new RegExp(
    `CODIGO\\s*\\/\\s*NRO:\\s*(${PATRON_CODIGO})\\s+(\\d{1,8})`,
    "i",
  ).exec(texto)

  if (conCodigo) {
    const numero = normalizarNumero(conCodigo[2])
    if (numero) return { codigo: conCodigo[1].toUpperCase(), numero }
  }

  const sinCodigo = new RegExp(`\\b(${PATRON_CODIGO})\\s+(\\d{1,8})\\b`).exec(texto)
  if (sinCodigo) {
    const numero = normalizarNumero(sinCodigo[2])
    if (numero) return { codigo: sinCodigo[1].toUpperCase(), numero }
  }

  return null
}

/** Punto de venta desde `Nro: 00007-00097213`. Null si el layout no lo trae. */
export function extraerPuntoVenta(texto: string | null | undefined): number | null {
  if (typeof texto !== "string") return null

  const coincidencia = /Nro:\s*(\d{4,5})-\d{1,8}/i.exec(texto)
  if (!coincidencia) return null

  const puntoVenta = Number(coincidencia[1])
  return Number.isInteger(puntoVenta) && puntoVenta > 0 ? puntoVenta : null
}

/** Razón social impresa en el comprobante. Solo para diagnóstico. */
export function extraerCliente(texto: string | null | undefined): string | null {
  if (typeof texto !== "string") return null

  const coincidencia = /Cliente:\s*([^\n\r]+)/i.exec(texto)
  return coincidencia ? coincidencia[1].trim() || null : null
}

/**
 * Último grupo numérico del nombre del archivo.
 *
 * Coincidió 5/5 con la identidad del contenido en las muestras reales. Se usa
 * como verificación cruzada, nunca como fuente principal: el nombre puede
 * estar mal, el contenido no.
 */
export function numeroDeNombre(nombre: string | null | undefined): number | null {
  if (typeof nombre !== "string" || nombre.length === 0) return null

  const grupos = nombre.replace(/\.pdf$/i, "").match(/\d{1,8}/g)
  if (!grupos || grupos.length === 0) return null

  return normalizarNumero(grupos[grupos.length - 1])
}
