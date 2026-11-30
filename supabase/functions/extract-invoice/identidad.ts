/**
 * Extracción de la identidad de un comprobante desde el texto del PDF.
 *
 * Módulo aparte de `index.ts` para poder testearlo con `deno test` sin
 * levantar el servidor. La función se despliega con su propio bundle y no
 * puede importar desde `src/`, así que esta es la única implementación.
 *
 * Todo lo de acá está calibrado contra los PDFs reales de `example_pdf/`, no
 * contra texto inventado: `pdf-parse` no separa el código del número
 * (`FEA97213`, no `FEA 97213`) y manda la etiqueta y el valor en líneas
 * distintas. Cualquier patrón que exija un espacio entre ambos falla en
 * producción.
 */

/** Códigos observados en el export real del cliente. Lista cerrada a propósito. */
const CODIGOS = ["FEA", "FEB", "FCE", "FCN", "CEA", "CEB", "CNN", "ANT", "ANN"]

const PATRON_CODIGO = CODIGOS.join("|")

/**
 * Layout con etiqueta: `CODIGO / NRO:` seguido del código y el número.
 * `\s*` es deliberado: el valor puede venir en la misma línea o en la
 * siguiente, y el número va pegado al código.
 */
const RE_IDENTIDAD_ETIQUETADA = new RegExp(
  `CODIGO\\s*\\/\\s*NRO:\\s*(${PATRON_CODIGO})\\s*(\\d{1,8})\\b`,
  "i",
)

/**
 * Layout sin etiqueta útil (Factura Int.): el número aparece solo bajo
 * `CODIGO / NRO:` y el código, pegado al número, más abajo.
 *
 * `\b` a ambos lados es lo que evita los falsos positivos: los bloques CAE y
 * hexadecimales del pie no tienen límites de palabra entre sus caracteres, así
 * que nunca coinciden.
 */
const RE_IDENTIDAD_SUELTA = new RegExp(`\\b(${PATRON_CODIGO})(\\d{1,8})\\b`, "i")

export type Identidad = { codigo: string; numero: number }

export type EstadoComprobante = "identificado" | "sin_identidad"

export type AnalisisComprobante = {
  cliente: string | null
  puntoVenta: number | null
  numeroNombre: number | null
} & (
  | { estado: "identificado"; identidad: Identidad; motivo: string | null }
  | { estado: "sin_identidad"; identidad: null; motivo: string }
)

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
 *   1. Estándar: `CODIGO / NRO:` y abajo `FEA97213`.
 *   2. Factura Int.: la etiqueta viene vacía y el código aparece suelto más
 *      abajo, como `FCN281555`.
 *
 * El prefijo del nombre del archivo NO es confiable (`fac_prueba_2_14068.pdf`
 * era una nota de crédito por dentro), por eso el tipo sale del contenido.
 */
export function extraerIdentidad(texto: string | null | undefined): Identidad | null {
  if (typeof texto !== "string" || texto.length === 0) return null

  for (const patron of [RE_IDENTIDAD_ETIQUETADA, RE_IDENTIDAD_SUELTA]) {
    const coincidencia = patron.exec(texto)
    if (!coincidencia) continue

    const numero = normalizarNumero(coincidencia[2])
    if (numero) return { codigo: coincidencia[1].toUpperCase(), numero }
  }

  return null
}

/** Punto de venta desde `Nro:00007-00097213`. Null si el layout no lo trae. */
export function extraerPuntoVenta(texto: string | null | undefined): number | null {
  if (typeof texto !== "string") return null

  // `\s*` cubre los PDFs donde el valor cae en la línea siguiente al rótulo.
  const coincidencia = /Nro:\s*(\d{4,5})-\d{1,8}/i.exec(texto)
  if (!coincidencia) return null

  const puntoVenta = Number(coincidencia[1])
  return Number.isInteger(puntoVenta) && puntoVenta > 0 ? puntoVenta : null
}

/**
 * Razón social impresa en el comprobante. Solo para diagnóstico.
 *
 * `pdf-parse` a veces separa cada letra con un espacio
 * (`J o a q u i n   M e n e s e s`), así que el valor se normaliza antes de
 * devolverlo. Se exige una secuencia de 4+ letras sueltas para no romper
 * nombres legítimos de dos palabras.
 */
export function extraerCliente(texto: string | null | undefined): string | null {
  if (typeof texto !== "string") return null

  const coincidencia = /Cliente:\s*([^\n\r]+)/i.exec(texto)
  if (!coincidencia) return null

  return normalizarNombreCliente(coincidencia[1])
}

export function normalizarNombreCliente(valor: string): string | null {
  const limpio = valor.trim()
  if (limpio.length === 0) return null

  return limpio
    .split(/\s{2,}/)
    .map((palabra) => (esLetraEspaciada(palabra) ? palabra.replace(/\s+/g, "") : palabra))
    .filter((palabra) => palabra.length > 0)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
}

function esLetraEspaciada(palabra: string): boolean {
  return /^(?:\p{L} ){3,}\p{L}$/u.test(palabra)
}

/**
 * Último grupo numérico del nombre del archivo.
 *
 * Coincidió en todas las muestras reales con la identidad del contenido. Se usa
 * como verificación cruzada, nunca como fuente principal: el nombre puede
 * estar mal, el contenido no.
 */
export function numeroDeNombre(nombre: string | null | undefined): number | null {
  if (typeof nombre !== "string" || nombre.length === 0) return null

  const grupos = nombre.replace(/\.pdf$/i, "").match(/\d{1,8}/g)
  if (!grupos || grupos.length === 0) return null

  return normalizarNumero(grupos[grupos.length - 1])
}

/**
 * Decisión completa para un comprobante: identidad, datos de diagnóstico y
 * estado. Vive acá (y no en `index.ts`) para que las reglas de cuarentena se
 * puedan testear con los PDFs reales sin Storage ni red.
 */
export function analizarComprobante(
  texto: string | null | undefined,
  nombreArchivo: string | null | undefined,
): AnalisisComprobante {
  const identidad = extraerIdentidad(texto)
  const cliente = extraerCliente(texto)
  const puntoVenta = extraerPuntoVenta(texto)
  const numeroNombre = numeroDeNombre(nombreArchivo)

  if (!identidad) {
    return {
      estado: "sin_identidad",
      identidad: null,
      cliente,
      puntoVenta,
      numeroNombre,
      motivo: "sin_identidad: no se encontró CODIGO / NRO en el PDF",
    }
  }

  // El contenido manda: el nombre del archivo es solo una verificación
  // cruzada. Un nombre distinto (por ejemplo `factura (1).pdf`, una descarga
  // del navegador o un archivo renombrado a mano) no cambia qué documento es.
  // Antes esto se mandaba a cuarentena y quedaba en "revisión" para siempre;
  // el documento era válido y el cruce con la planilla se perdía.
  //
  // La diferencia se informa en `motivo` para que quede visible, pero el
  // comprobante se identifica y se cruza por lo que dice su contenido.
  const advertencia =
    numeroNombre && identidad.numero !== numeroNombre
      ? `advertencia_identidad: el PDF dice ${identidad.codigo} ${identidad.numero} y el nombre del archivo dice ${numeroNombre}; se usa el contenido`
      : null

  return {
    estado: "identificado",
    identidad,
    cliente,
    puntoVenta,
    numeroNombre,
    motivo: advertencia,
  }
}
