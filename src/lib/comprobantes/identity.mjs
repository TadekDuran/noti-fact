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

function normalizarDescripcion(valor) {
  if (valor === null || valor === undefined) return "";

  return String(valor)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Código de comprobante a partir de la descripción del export crudo del ERP.
 *
 * El sistema del cliente exporta una columna `Comprobante` con textos como
 * "Factura A Electronica", "N.C. B Electronica", "Anticipo Int." o "Factura
 * Int.", mientras que el sistema interno usa los códigos `FEA`, `CEB`, `ANN`…
 * Acepta también un código ya normalizado (`FEA`) para que el mismo parser
 * sirva a los dos formatos.
 *
 * Devuelve `null` si la descripción no se reconoce: no se adivina.
 */
export function codigoDesdeDescripcion(valor) {
  const crudo = String(valor ?? "").trim().toUpperCase();
  if (codigoConocido(crudo)) return crudo;

  const descripcion = normalizarDescripcion(valor);
  if (!descripcion) return null;

  const esAnticipo = /\banticipo\b/.test(descripcion);
  const esNota = /\bn\s*c\b|\bnota de credito\b/.test(descripcion);
  const esFactura = /\bfactura\b/.test(descripcion);
  const esInterna = /\bint\b|\binterna\b|\binterior\b/.test(descripcion);
  const letra = /\ba\b/.test(descripcion)
    ? "A"
    : /\bb\b/.test(descripcion)
      ? "B"
      : null;

  if (esAnticipo) return esInterna ? "ANN" : "ANT";

  if (esNota) {
    if (esInterna) return "CNN";
    if (letra === "A") return "CEA";
    if (letra === "B") return "CEB";
    return null;
  }

  if (esFactura) {
    if (esInterna) return "FCN";
    if (letra === "A") return "FEA";
    if (letra === "B") return "FEB";
    return null;
  }

  return null;
}

/** Las notas de crédito son los códigos que empiezan con C. */
export function esNotaCredito(codigo) {
  return typeof codigo === "string" && /^C[A-Z]{2}$/.test(codigo.trim());
}
