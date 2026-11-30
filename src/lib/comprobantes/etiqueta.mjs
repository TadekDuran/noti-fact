/**
 * Etiquetas de un comprobante para las tablas de la UI.
 *
 * Puro a propósito: no toca red ni React. Se testea con `node --test`.
 */

/**
 * Identidad legible de un comprobante: `FEA A 00097213`.
 *
 * El número se rellena a ocho dígitos porque el PDF lo imprime así; la letra es
 * opcional y se omite cuando el comprobante no la tiene.
 */
export function etiquetaComprobante(entrada = {}) {
  const numero = String(entrada?.numero ?? "").padStart(8, "0");

  return [entrada?.codigo, entrada?.letra, numero].filter(Boolean).join(" ");
}

/**
 * Fecha `AAAA-MM-DD` (o ISO completa) como `dd/mm/aaaa`. Sin fecha o con un
 * formato inesperado: `—`, nunca una fecha inventada.
 */
export function formatearFechaCorta(valor) {
  if (!valor) return "—";

  const partes = String(valor)
    .slice(0, 10)
    .match(/^(\d{4})-(\d{2})-(\d{2})$/);

  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : "—";
}
