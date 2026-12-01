/**
 * Validación del cuerpo de `POST /api/notificaciones`.
 *
 * Puro a propósito: no toca red, React ni base de datos. Se testea con
 * `node --test`. Un valor raro es un error del cliente, no algo para corregir
 * en silencio: la diferencia entre notificar a 3 clientes y a 300 es plata y
 * reputación, así que se rechaza en lugar de adivinar.
 */

export const CANALES = ["email", "telefono", "ambos"];

/** Tope por request. Con 100 correos por día en el plan free, una tanda enorme
 *  es más probable que un error de la UI que una intención real. */
export const MAX_CLIENTES = 200;

function esNumeroDeCliente(valor) {
  return Number.isInteger(valor) && valor > 0;
}

/**
 * Cuerpo → `{ loteId, canal, clientes }` normalizado.
 *
 * Los clientes se deduplican conservando el orden: la UI puede mandar el mismo
 * código dos veces y no queremos dos correos.
 */
export function normalizarSolicitud(cuerpo = {}) {
  const loteId = cuerpo?.lote_id;

  if (!esNumeroDeCliente(loteId)) {
    throw new Error(
      "El lote es obligatorio y debe ser un número entero positivo",
    );
  }

  const canal = cuerpo?.canal;

  if (!CANALES.includes(canal)) {
    throw new Error(`El canal debe ser uno de: ${CANALES.join(", ")}`);
  }

  const clientes = cuerpo?.clientes;

  if (!Array.isArray(clientes) || clientes.length === 0) {
    throw new Error("Elegí al menos un cliente para notificar");
  }

  if (!clientes.every(esNumeroDeCliente)) {
    throw new Error("Los clientes deben ser números de cliente válidos");
  }

  const unicos = [...new Set(clientes)];

  if (unicos.length > MAX_CLIENTES) {
    throw new Error(
      `No se pueden notificar más de ${MAX_CLIENTES} clientes por vez`,
    );
  }

  return { loteId, canal, clientes: unicos };
}
