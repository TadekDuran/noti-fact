/**
 * PDFs de un cliente → adjuntos de un correo.
 *
 * Puro respecto de la red: el descargador se inyecta, así se testea sin tocar
 * Storage. Se descarga una sola vez cada path: dos entradas que apuntan al mismo
 * archivo comparten un adjunto y ambas cuentan como incluidas.
 */

/**
 * Tope de bytes crudos. Resend acepta 40 MB por correo contando base64, que
 * infla ~33%; 28 MB crudos quedan en ~37 MB codificados, con margen.
 */
export const MAX_BYTES = 28 * 1024 * 1024;

/** Nombre estable y seguro: `FEA-97213.pdf`. */
function nombreDeArchivo(entrada) {
  const codigo =
    String(entrada?.codigo ?? "")
      .replace(/[^A-Za-z0-9]+/g, "")
      .slice(0, 16) || "comprobante";
  const numero = String(entrada?.numero ?? "").replace(/[^0-9]/g, "") || "0";

  return `${codigo}-${numero}.pdf`;
}

/**
 * Descarga los PDFs de las entradas y los prepara como adjuntos base64.
 *
 * Devuelve:
 * - `adjuntos`: `{ filename, content }[]` listos para Resend.
 * - `incluidas`: ids de las entradas que efectivamente viajan.
 * - `sinPdf`: ids de las entradas sin path o cuyo archivo ya no está.
 * - `bytes`: suma cruda descargada.
 * - `excedeTamano`: si esa suma pasa el tope.
 */
export async function prepararAdjuntos(
  entradas = [],
  { descargarPdf, maxBytes = MAX_BYTES } = {},
) {
  if (typeof descargarPdf !== "function") {
    throw new Error("Falta el descargador de PDFs");
  }

  const adjuntos = [];
  const incluidas = [];
  const sinPdf = [];
  const descargados = new Set();
  let bytes = 0;

  for (const entrada of entradas ?? []) {
    const ruta = entrada?.pdf_path;
    const id = Number(entrada?.id);

    if (!ruta) {
      sinPdf.push(id);
      continue;
    }

    if (descargados.has(ruta)) {
      incluidas.push(id);
      continue;
    }

    const descargado = await descargarPdf(ruta);

    if (!descargado?.datos) {
      sinPdf.push(id);
      continue;
    }

    adjuntos.push({
      filename: nombreDeArchivo(entrada),
      content: Buffer.from(descargado.datos).toString("base64"),
    });
    incluidas.push(id);
    descargados.add(ruta);
    bytes += descargado.datos.byteLength;
  }

  return {
    adjuntos,
    incluidas,
    sinPdf,
    bytes,
    excedeTamano: bytes > maxBytes,
  };
}
