/**
 * Traducción de una fila de `public.lotes_carga` a la forma que renderiza la
 * vista de Lotes.
 *
 * Pura a propósito: no toca red, React ni fechas. La fecha se formatea en el
 * componente con el `Intl.DateTimeFormat` de la app, porque depende del huso
 * horario de quien mira.
 */

export function mapearLogLote(log = {}) {
  const comprobantes = Number(log?.resumen?.comprobantes);
  const loteId = Number(log?.id);

  return {
    id: `Lote #${log?.id ?? "—"}`,
    loteId: Number.isSafeInteger(loteId) && loteId > 0 ? loteId : null,
    archivo: log?.archivo || "Sin archivo",
    registros: Number.isFinite(comprobantes) ? comprobantes : 0,
    usuario: log?.actor_email || "—",
    creadoEn: log?.created_at ?? null,
  };
}

/**
 * Clasifica el código del comprobante en una etiqueta legible para la vista:
 * Factura (`FEA`, `FEB`, `FCE`, `FCN`, `FA`…), Nota de crédito (`CEA`, `CEB`,
 * `CNN`, `NC`…), Nota de débito (`DEA`, `DEB`, `DNN`, `ND`…) o Anticipo (`ANT`,
 * `ANN`).
 */
export function tipoDeComprobante(codigo) {
  if (typeof codigo !== "string") return "Comprobante";

  const limpio = codigo.trim().toUpperCase();
  if (!limpio) return "Comprobante";

  if (/^(C[A-Z]{2}|NC[A-Z]?)$/.test(limpio)) return "Nota de crédito";
  if (/^(D[A-Z]{2}|ND[A-Z]?)$/.test(limpio)) return "Nota de débito";
  if (/^AN[A-Z]$/.test(limpio)) return "Anticipo";
  if (/^F[A-Z]{1,2}$/.test(limpio)) return "Factura";

  return "Comprobante";
}

/**
 * Traduce un elemento de `data` devuelto por `POST /api/extract` a la forma que
 * renderiza la sección de comprobantes PDF en Lotes y Comprobantes.
 */
export function mapearPdfExtraido(item = {}) {
  const codigo =
    typeof item?.codigo === "string" && item.codigo.trim()
      ? item.codigo.trim().toUpperCase()
      : null;
  const numero = item?.numero ?? null;
  const identidad =
    item?.identidad ||
    (codigo && numero !== null ? `${codigo} ${numero}` : null);
  const error = item?.error || null;
  const motivo = item?.motivo || null;

  let estado = "revision";
  if (error) estado = "error";
  else if (item?.identificado) estado = "identificado";

  return {
    archivo: item?.original_filename || item?.archivo || "Sin nombre",
    identidad,
    tipo: tipoDeComprobante(codigo),
    cliente: item?.cliente || null,
    storagePath: item?.storage_path || null,
    estado,
    detalle: error ?? motivo ?? null,
  };
}
