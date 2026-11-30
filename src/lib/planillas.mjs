/**
 * Las familias de planilla que el sistema acepta, documentadas en el README.
 *
 * El servidor NO decide por extensión: `leerLibro` detecta el formato por firma
 * de contenido. Esta lista es solo el `accept` de los inputs de archivo, para
 * que el selector del sistema operativo muestre lo que sí se puede subir. Usarla
 * para rechazar algo en el cliente le negaría al usuario una capacidad que el
 * backend ya tiene.
 */
export const FAMILIAS_PLANILLA = [
  ".xlsx",
  ".xlsm",
  ".xlsb",
  ".xls",
  ".ods",
  ".fods",
  ".csv",
  ".tsv",
  ".txt",
  ".numbers",
];
