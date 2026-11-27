/**
 * Identidad de un comprobante.
 *
 * La identidad es `(codigo, numero)`:
 *   - `codigo` es el código de comprobante del sistema del cliente (FEA, CEA, FCN…).
 *   - `numero` es el número correlativo **como entero**, sin ceros a la izquierda.
 *
 * El PDF imprime `00007-00097213` y el Excel del cliente tiene `97213`.
 * Comparar strings rompe el cruce; comparar enteros lo resuelve.
 */

/** Códigos observados en el export real del cliente. */
const CODIGOS = new Set([
  "ANT", // Anticipo
  "ANN", // Anticipo Int.
  "FEA", // Factura A Electrónica
  "FEB", // Factura B Electrónica
  "FCN", // Factura Int.
  "CEA", // Nota de Crédito A Electrónica
  "CEB", // Nota de Crédito B Electrónica
  "CNN", // Nota de Crédito Int.
]);

/**
 * Normaliza un número de comprobante a entero positivo.
 * Acepta 97213, "00097213" y "97.213" (miles con punto).
 * Devuelve null si no es un número de comprobante plausible.
 */
export function normalizarNumero(valor) {
  if (typeof valor === "number") {
    if (!Number.isInteger(valor) || valor <= 0 || valor > 99_999_999) return null;
    return valor;
  }

  if (typeof valor !== "string") return null;

  let texto = valor.trim();
  if (!texto) return null;

  // "97.213" → "97213". Solo si el punto agrupa de a tres dígitos.
  if (/^\d{1,3}(\.\d{3})+$/.test(texto)) texto = texto.replace(/\./g, "");

  if (!/^\d{1,8}$/.test(texto)) return null;

  const numero = Number(texto);
  return numero > 0 ? numero : null;
}

/** Un código es conocido solo si está en el dominio observado. Falla cerrada. */
export function codigoConocido(codigo) {
  return typeof codigo === "string" && CODIGOS.has(codigo.trim());
}

/** Las notas de crédito son los códigos que empiezan con C. */
export function esNotaCredito(codigo) {
  return typeof codigo === "string" && /^C[A-Z]{2}$/.test(codigo.trim());
}
