import assert from "node:assert/strict";
import test from "node:test";

import XLSX from "@e965/xlsx";

import {
  COLUMNAS_EXPORTACION,
  construirXlsx,
  filasExportacion,
  nombreArchivoExportacion,
} from "./exportacion.mjs";

function fila(overrides = {}) {
  return {
    nro_cliente: 4345,
    razon_social: "OXIMETAL SACFEI",
    emails: ["contaduria@oximetal.com.ar", "monica.romeo@oximetal.com.ar"],
    telefonos: ["5491162500623"],
    ...overrides,
  };
}

test("la exportación arma encabezado, código, razón social y medios de contacto", () => {
  const filas = filasExportacion([fila()]);

  assert.deepEqual(filas, [
    COLUMNAS_EXPORTACION,
    [
      4345,
      "OXIMETAL SACFEI",
      "contaduria@oximetal.com.ar; monica.romeo@oximetal.com.ar",
      "5491162500623",
    ],
  ]);
});

test("los contactos vacíos o nulos no rompen la fila y no se exportan pendientes", () => {
  const filas = filasExportacion([
    fila({
      nro_cliente: 91,
      razon_social: "   ",
      emails: null,
      telefonos: [" ", ""],
      pendientes: 4,
      pdfsPendientes: 2,
    }),
  ]);

  assert.deepEqual(filas[1], [91, "", "", ""]);
});

test("el nombre del archivo usa la fecha en formato ISO y la extensión xlsx", () => {
  assert.equal(
    nombreArchivoExportacion(new Date("2026-12-03T15:30:00Z")),
    "cartera-clientes-2026-12-03.xlsx",
  );
});

test("el libro xlsx se puede leer de vuelta con las filas exportadas", () => {
  const buffer = construirXlsx([fila()]);
  const libro = XLSX.read(buffer, { type: "buffer" });
  const hoja = libro.Sheets[libro.SheetNames[0]];
  const filas = XLSX.utils.sheet_to_json(hoja, { header: 1, raw: true });

  assert.equal(libro.SheetNames[0], "Clientes");
  assert.deepEqual(filas, [
    COLUMNAS_EXPORTACION,
    [
      4345,
      "OXIMETAL SACFEI",
      "contaduria@oximetal.com.ar; monica.romeo@oximetal.com.ar",
      "5491162500623",
    ],
  ]);
});
