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

  return {
    id: `Lote #${log?.id ?? "—"}`,
    archivo: log?.archivo || "Sin archivo",
    registros: Number.isFinite(comprobantes) ? comprobantes : 0,
    usuario: log?.actor_email || "—",
    creadoEn: log?.created_at ?? null,
  };
}
