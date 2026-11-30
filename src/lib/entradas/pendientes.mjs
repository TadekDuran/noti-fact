/**
 * Pendientes de un cliente sobre todo el historial de lotes.
 *
 * `public.entradas` es una foto por lote: el mismo comprobante puede aparecer
 * en varias corridas, y cada fila arranca `pendiente` aunque ya se haya
 * notificado antes. Por eso el estado no se lee de cualquier fila: manda la
 * última foto de cada identidad `(codigo, numero)`, que es la identidad
 * canónica del sistema (`comprobantes/identity.mjs`).
 *
 * Consecuencia buscada: si un comprobante se notificó en un lote viejo y vuelve
 * a aparecer pendiente en uno nuevo, se puede volver a notificar.
 *
 * Puro a propósito: no toca red ni React. Se testea con `node --test`.
 */

/** Id numérico de una fila; las filas sin id quedan al final del historial. */
function idDe(fila) {
  const id = Number(fila?.id);
  return Number.isFinite(id) ? id : -1;
}

/** Clave de identidad del comprobante: código + número, sin ceros a la izquierda. */
function identidadDe(fila) {
  return `${fila?.codigo ?? ""}|${fila?.numero ?? ""}`;
}

/**
 * Orden de la tabla: primero lo que vence antes; los comprobantes sin
 * vencimiento van al final y, a igual fecha, se ordena por comprobante.
 */
function comparar(a, b) {
  const sinFechaA = !a?.fecha_vencimiento;
  const sinFechaB = !b?.fecha_vencimiento;

  if (sinFechaA !== sinFechaB) return sinFechaA ? 1 : -1;

  const fecha = String(a?.fecha_vencimiento ?? "").localeCompare(
    String(b?.fecha_vencimiento ?? ""),
  );
  if (fecha !== 0) return fecha;

  const codigo = String(a?.codigo ?? "").localeCompare(
    String(b?.codigo ?? ""),
  );
  if (codigo !== 0) return codigo;

  return (Number(a?.numero) || 0) - (Number(b?.numero) || 0);
}

/**
 * Fotos de un cliente → comprobantes que siguen pendientes hoy.
 *
 * Toma la fila con el `id` más alto de cada identidad, descarta la que no esté
 * en estado `pendiente` y ordena el resultado. No modifica las filas recibidas.
 */
export function pendientesDelCliente(filas = []) {
  const ultimas = new Map();

  for (const fila of filas ?? []) {
    const clave = identidadDe(fila);
    const previa = ultimas.get(clave);

    if (!previa || idDe(fila) > idDe(previa)) ultimas.set(clave, fila);
  }

  return [...ultimas.values()]
    .filter((fila) => fila?.estado === "pendiente")
    .sort(comparar);
}
