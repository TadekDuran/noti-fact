/**
 * Corte de una lista en tandas de tamaño fijo.
 *
 * La subida de comprobantes PDF se hace en tandas porque la edge function
 * `extract-invoice` rechaza cualquier request con más de `MAX_ARCHIVOS`
 * archivos: `pdf-parse` mantiene cada PDF entero en memoria y el isolate tiene
 * techo. Ese tope es del servidor y se queda; el cliente, en cambio, no tiene
 * por qué limitar al usuario, así que parte el envío y manda varias tandas.
 *
 * `MAX_PDFS_POR_TANDA` tiene que seguir siendo igual al `MAX_ARCHIVOS` de
 * `supabase/functions/extract-invoice/index.ts`; `tandas.test.mjs` lo verifica
 * leyendo ese archivo, porque el cliente y la edge function no comparten
 * módulos y no hay otra forma de mantenerlos sincronizados.
 */

export const MAX_PDFS_POR_TANDA = 25;

/**
 * @template T
 * @param {Array<T>} elementos
 * @param {number} tamano
 * @returns {Array<Array<T>>}
 */
export function partirEnTandas(elementos, tamano) {
  if (!Number.isInteger(tamano) || tamano < 1) {
    throw new RangeError(`El tamaño de tanda debe ser un entero positivo: ${tamano}`);
  }

  const tandas = [];

  for (let inicio = 0; inicio < elementos.length; inicio += tamano) {
    tandas.push(elementos.slice(inicio, inicio + tamano));
  }

  return tandas;
}
