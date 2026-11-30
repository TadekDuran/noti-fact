/**
 * Rutas de objetos del bucket privado de comprobantes.
 *
 * Puro a propósito: no toca red ni el entorno, así se testea con `node --test`.
 *
 * Una ruta de Storage es relativa al bucket y se separa con `/`. Se valida con
 * lista blanca estricta porque el único productor es la edge function
 * `extract-invoice`, que escribe `{codigo}/{numero}.pdf` o
 * `sin_identificar/{nombre}.pdf`. Nada de `..`, rutas absolutas ni barras
 * invertidas: el servidor nunca debe aceptar una ruta del cliente que pueda
 * salirse del bucket.
 */

export const BUCKET = "facturas_pdf";

const SEGMENTO = /^[A-Za-z0-9][A-Za-z0-9 ._-]*$/;
const MAX_RUTA = 512;
// La cuarentena de `extract-invoice` arma `{13 dígitos}_{8 uuid}_{120 chars}.pdf`,
// o sea hasta 143 caracteres en un segmento. El tope solo acota, no protege.
const MAX_SEGMENTO = 200;

/** ¿La ruta es un objeto válido y contenido dentro del bucket? */
export function rutaValida(ruta) {
  if (typeof ruta !== "string") return false;
  if (!ruta || ruta !== ruta.trim()) return false;
  if (ruta.length > MAX_RUTA) return false;
  if (ruta.startsWith("/") || ruta.includes("\\")) return false;

  return ruta.split("/").every(
    (segmento) =>
      segmento.length > 0 &&
      segmento.length <= MAX_SEGMENTO &&
      SEGMENTO.test(segmento),
  );
}

/**
 * URL de descarga directa del objeto (API de Storage, no la pública).
 *
 * Codifica cada segmento por separado para no romper las barras que separan
 * carpetas. Lanza si la ruta o la URL base no sirven: el llamador traduce ese
 * error a un 4xx, no a un 500 silencioso.
 */
export function urlObjeto(baseUrl, ruta) {
  if (!baseUrl) throw new Error("Falta la URL de Supabase");
  if (!rutaValida(ruta)) throw new Error("Ruta de Storage inválida");

  const base = String(baseUrl).replace(/\/+$/, "");
  const codificada = ruta
    .split("/")
    .map((segmento) => encodeURIComponent(segmento))
    .join("/");

  return `${base}/storage/v1/object/${BUCKET}/${codificada}`;
}

function limpiar(valor) {
  return String(valor ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/**
 * Nombre de archivo para el `Content-Disposition`.
 *
 * `FEA-A-97213.pdf` se entiende solo y no hereda el nombre que haya subido el
 * usuario. Sin identidad completa se usa un nombre genérico.
 */
export function nombreArchivoPdf({ codigo, numero, letra } = {}) {
  const cod = limpiar(codigo);
  const num = limpiar(numero);
  if (!cod || !num) return "comprobante.pdf";

  return `${[cod, limpiar(letra), num].filter(Boolean).join("-")}.pdf`;
}
