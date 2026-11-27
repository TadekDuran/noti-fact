/**
 * Helpers compartidos para leer planillas de Excel.
 *
 * ExcelJS devuelve las celdas como objetos (fórmulas, rich text, hyperlinks,
 * fechas). Acá se convierten a valores planos para que cada parser trabaje
 * con strings, números, fechas o null.
 */

export function texto(valor) {
  if (valor === null || valor === undefined) return "";
  return String(valor).trim();
}

/** Convierte un valor de celda de ExcelJS a un valor plano. */
export function valorDeCelda(celda) {
  const valor = celda?.value;

  if (valor === null || valor === undefined) return null;
  if (valor instanceof Date) return valor;

  if (typeof valor === "object") {
    if (Array.isArray(valor.richText)) {
      return valor.richText.map((parte) => parte.text ?? "").join("");
    }
    if ("result" in valor) {
      const resultado = valor.result;
      return resultado && typeof resultado === "object" ? null : resultado;
    }
    if ("text" in valor) return valor.text ?? null;
    return null;
  }

  return valor;
}

/** Encabezado normalizado: minúsculas, sin acentos ni puntuación. */
export function normalizarEncabezado(valor) {
  return texto(valor)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
