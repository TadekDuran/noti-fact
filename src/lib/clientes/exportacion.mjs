/**
 * Exportación de la cartera de clientes a Excel.
 *
 * La planilla exportada es una foto del directorio: código, razón social y
 * medios de comunicación. No incluye estado de pendientes ni PDFs, y tampoco
 * depende del lote vigente: se exportan todos los clientes persistidos.
 *
 * La construcción del libro vive acá para poder testearla con `node --test`,
 * igual que el resto de los módulos de clientes.
 */

import XLSX from "@e965/xlsx";

export const COLUMNAS_EXPORTACION = [
  "Código",
  "Razón social",
  "Correos electrónicos",
  "Teléfonos",
];

/** Anchos de columna del libro (en caracteres). */
const ANCHOS_COLUMNA = [{ wch: 10 }, { wch: 45 }, { wch: 45 }, { wch: 30 }];

function limpiarLista(valores) {
  if (!Array.isArray(valores)) return [];

  return valores
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

function codigo(cliente) {
  const nro = cliente?.nro_cliente;

  if (nro === null || nro === undefined || nro === "") return "";
  return Number.isFinite(Number(nro)) ? Number(nro) : String(nro);
}

function razonSocial(cliente) {
  return typeof cliente?.razon_social === "string"
    ? cliente.razon_social.trim()
    : "";
}

/**
 * Matriz de filas para la hoja de cálculo: encabezado + un cliente por fila.
 * Todos los correos van en la columna `Correos electrónicos`, separados por
 * coma, que es el formato que el importador reconoce para varios contactos.
 */
export function filasExportacion(clientes = []) {
  const filas = [COLUMNAS_EXPORTACION];

  for (const cliente of clientes ?? []) {
    filas.push([
      codigo(cliente),
      razonSocial(cliente),
      limpiarLista(cliente?.emails).join(", "),
      limpiarLista(cliente?.telefonos).join("; "),
    ]);
  }

  return filas;
}

/**
 * Nombre del archivo a descargar. La fecha se toma en UTC para que el nombre
 * sea estable y no dependa de la zona horaria del proceso.
 */
export function nombreArchivoExportacion(fecha = new Date()) {
  const valor = fecha instanceof Date ? fecha.toISOString() : String(fecha);
  const dia = valor.slice(0, 10) || new Date().toISOString().slice(0, 10);

  return `cartera-clientes-${dia}.xlsx`;
}

/** Libro xlsx en memoria, listo para devolver como descarga. */
export function construirXlsx(clientes = []) {
  const hoja = XLSX.utils.aoa_to_sheet(filasExportacion(clientes));
  hoja["!cols"] = ANCHOS_COLUMNA;

  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "Clientes");

  return XLSX.write(libro, { type: "buffer", bookType: "xlsx" });
}
