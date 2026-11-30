/**
 * Validación de los archivos que llegan a los dos inputs del diálogo de carga.
 *
 * Un lote se compone de una planilla y los PDFs de sus comprobantes: el diálogo
 * los pide por separado, así que cada slot tiene su propia regla.
 *
 * El slot de planilla NO se cierra por extensión. `leerPlanilla` detecta el
 * formato por firma de contenido y sabe leer xlsx, xlsm, xlsb, xls, ods, fods,
 * csv, tsv, txt, numbers y exports HTML: cualquier filtro por nombre acá le
 * negaría al usuario una capacidad que el backend ya tiene. Solo se rechaza lo
 * que se puede probar por nombre que no es una planilla (un PDF, que va en el
 * otro slot); el resto viaja y, si no es una hoja, vuelve el motivo explícito
 * del servidor.
 *
 * La lista de extensiones que filtra el selector vive en `../planillas.mjs`: la
 * comparten este diálogo y la importación de cartera.
 *
 * Vive aparte de los componentes porque es lógica pura: se testea con
 * `node --test`, sin navegador ni fetch.
 */

export const EXTENSION_PDF = ".pdf";

/**
 * @param {Array<{ name?: string }>} archivos
 * @returns {{ planilla: object|null, error: string|null }}
 */
export function seleccionarPlanilla(archivos = []) {
  if (archivos.length === 0) return { planilla: null, error: null };

  const pdfs = archivos.filter(
    (archivo) => extensionDe(archivo?.name) === EXTENSION_PDF,
  );

  if (pdfs.length > 0) {
    return rechazoPlanilla(
      `Ese archivo es un comprobante, no una planilla: ${nombresDe(pdfs)}. Va en el slot de comprobantes.`,
    );
  }

  if (archivos.length > 1) {
    return rechazoPlanilla("Cargá una sola planilla por lote.");
  }

  return { planilla: archivos[0], error: null };
}

/**
 * @param {Array<{ name?: string }>} archivos
 * @returns {{ pdfs: Array<object>, error: string|null }}
 */
export function seleccionarPdfs(archivos = []) {
  if (archivos.length === 0) return { pdfs: [], error: null };

  const pdfs = archivos.filter(
    (archivo) => extensionDe(archivo?.name) === EXTENSION_PDF,
  );

  if (pdfs.length !== archivos.length) {
    return {
      pdfs: [],
      error: `Los comprobantes deben ser PDF: ${nombresDe(
        archivos.filter((archivo) => !pdfs.includes(archivo)),
      )}.`,
    };
  }

  return { pdfs, error: null };
}

function rechazoPlanilla(error) {
  return { planilla: null, error };
}

function nombresDe(archivos) {
  return archivos.map((archivo) => archivo?.name || "(sin nombre)").join(", ");
}

function extensionDe(nombre) {
  if (typeof nombre !== "string") return "";

  const punto = nombre.lastIndexOf(".");
  return punto === -1 ? "" : nombre.slice(punto).toLowerCase();
}
