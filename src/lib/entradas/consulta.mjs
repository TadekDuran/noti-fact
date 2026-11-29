/**
 * Validación de parámetros de las rutas de entradas.
 *
 * Puro a propósito: no toca red ni base. Se testea con `node --test`.
 *
 * `lote` ausente o vacío usa el último lote; `lote=ultimo` es explícito.
 * Cualquier otro valor debe ser un entero positivo. Un valor raro es un error
 * del cliente, no algo para corregir en silencio.
 */

const ESTADOS = new Set(["pendiente", "notificado"]);

export function normalizarLote(searchParams) {
  const crudo = searchParams.get("lote");

  if (crudo === null || crudo.trim() === "") {
    return { loteId: null, especifico: false };
  }

  const texto = crudo.trim();
  if (texto.toLowerCase() === "ultimo") {
    return { loteId: null, especifico: false };
  }

  const valor = Number(texto);
  if (!Number.isInteger(valor) || valor <= 0) {
    throw new Error(
      "El parámetro 'lote' debe ser 'ultimo' o un entero positivo",
    );
  }

  return { loteId: valor, especifico: true };
}

/** Lista de ids del PATCH: enteros positivos, sin duplicados y no vacía. */
export function normalizarIds(valor) {
  if (!Array.isArray(valor) || valor.length === 0) {
    throw new Error("El campo 'ids' debe ser una lista no vacía");
  }

  const ids = valor.map((id) => Number(id));
  if (ids.some((id) => !Number.isInteger(id) || id <= 0)) {
    throw new Error("Los 'ids' deben ser enteros positivos");
  }

  return [...new Set(ids)];
}

export function normalizarEstado(valor) {
  if (typeof valor !== "string" || !ESTADOS.has(valor)) {
    throw new Error("El estado debe ser 'pendiente' o 'notificado'");
  }

  return valor;
}
