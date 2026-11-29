/**
 * Clasificación de los archivos que llegan al diálogo de carga.
 *
 * Un lote necesita exactamente una planilla `.xlsx` y, opcionalmente, los PDFs
 * de sus comprobantes. Se falla cerrado: un archivo que no sabemos qué es no se
 * manda al servidor "por si acaso", porque el backend solo entiende esos dos
 * formatos. `.csv` y `.xls` no se aceptan: `leerPlanilla` usa ExcelJS en modo
 * `xlsx.load`, que no los lee.
 *
 * Vive aparte de los componentes porque es lógica pura: se testea con
 * `node --test`, sin navegador ni fetch.
 */

export const EXTENSION_PLANILLA = ".xlsx";
export const EXTENSION_PDF = ".pdf";

/**
 * @param {Array<{ name?: string }>} archivos
 * @returns {{ planilla: object|null, pdfs: Array<object>, error: string|null }}
 */
export function clasificarArchivos(archivos = []) {
  const planillas = [];
  const pdfs = [];
  const noSoportados = [];

  for (const archivo of archivos) {
    const nombre = typeof archivo?.name === "string" ? archivo.name : "";
    const extension = extensionDe(nombre);

    if (extension === EXTENSION_PLANILLA) planillas.push(archivo);
    else if (extension === EXTENSION_PDF) pdfs.push(archivo);
    else noSoportados.push(nombre || "(sin nombre)");
  }

  if (noSoportados.length > 0) {
    return rechazo(
      `Formato no soportado: ${noSoportados.join(", ")}. Solo se aceptan .xlsx y .pdf.`,
    );
  }

  if (planillas.length === 0 && pdfs.length === 0) {
    return rechazo(
      "Seleccioná una planilla de lote (.xlsx) o comprobantes en PDF.",
    );
  }

  if (planillas.length > 1) {
    return rechazo("Cargá una sola planilla por lote.");
  }

  return { planilla: planillas[0] ?? null, pdfs, error: null };
}

function rechazo(error) {
  return { planilla: null, pdfs: [], error };
}

function extensionDe(nombre) {
  const punto = nombre.lastIndexOf(".");
  return punto === -1 ? "" : nombre.slice(punto).toLowerCase();
}
