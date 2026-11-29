import assert from "node:assert/strict";
import test from "node:test";

import XLSX from "@e965/xlsx";

import {
  ErrorLectura,
  detectarFormato,
  elegirHoja,
  leerFilas,
  leerLibro,
} from "./excel.mjs";

const { utils, write } = XLSX;

const ALIAS = {
  codigo: ["cod", "codigo"],
  numero: ["nro", "numero"],
  cliente: ["cliente"],
  razon_social: ["razon social"],
  saldo: ["saldo"],
};

const REQUERIDOS = ["codigo", "numero", "cliente", "razon_social", "saldo"];

const ENCABEZADOS = ["Cód.", "Nro.", "Cliente", "Razón Social", "Saldo"];

const FILAS = [
  ["FEA", "97213", "91", "AUSTRAL TECH S.A.", 31169.98],
  ["FEB", "14068", "92", "MICROTANK SRL", 12000],
];

function libro(hojas) {
  const libroXlsx = utils.book_new();
  for (const [nombre, filas] of hojas) {
    utils.book_append_sheet(libroXlsx, utils.aoa_to_sheet(filas), nombre);
  }
  return libroXlsx;
}

function buffer(hojas, { bookType = "xlsx" } = {}) {
  return write(libro(hojas), { type: "buffer", bookType });
}

test("detectarFormato reconoce el formato por contenido, no por extensión", () => {
  const hojas = [["Datos", [ENCABEZADOS, ...FILAS]]];

  assert.equal(detectarFormato(buffer(hojas, { bookType: "xlsx" })), "xlsx");
  assert.equal(detectarFormato(buffer(hojas, { bookType: "biff8" })), "xls");
  assert.equal(detectarFormato(buffer(hojas, { bookType: "xlsb" })), "xlsb");
  assert.equal(detectarFormato(buffer(hojas, { bookType: "ods" })), "ods");
  assert.equal(detectarFormato(buffer(hojas, { bookType: "csv" })), "csv");
  assert.equal(detectarFormato(Buffer.from("%PDF-1.7\n...", "latin1")), "pdf");
});

test("leerLibro normaliza cualquier formato a la misma estructura", () => {
  const hojas = [["Datos", [ENCABEZADOS, ...FILAS]]];

  for (const bookType of ["xlsx", "biff8", "xlsb", "ods", "csv"]) {
    const leido = leerLibro(buffer(hojas, { bookType }));

    assert.equal(leido.hojas.length, 1, bookType);
    assert.equal(leido.hojas[0].filas[0][0], "Cód.", bookType);
    assert.equal(leido.hojas[0].filas[1][0], "FEA", bookType);
    // Los formatos de texto devuelven strings; los binarios, números.
    assert.equal(Number(leido.hojas[0].filas[1][4]), 31169.98, bookType);
  }
});

test("leerLibro lee un export HTML disfrazado de Excel", () => {
  const html = `<html><body><table>
    <tr><td>Cód.</td><td>Nro.</td><td>Cliente</td><td>Razón Social</td><td>Saldo</td></tr>
    <tr><td>FEA</td><td>97213</td><td>91</td><td>AUSTRAL TECH S.A.</td><td>31169.98</td></tr>
  </table></body></html>`;

  const leido = leerLibro(Buffer.from(html, "utf8"));

  assert.equal(leido.formato, "html");
  assert.deepEqual(leido.hojas[0].filas[0], ENCABEZADOS);
});

test("leerLibro lee CSV en latin-1 con acentos", () => {
  const csv = "Cód.;Nro.;Cliente;Razón Social;Saldo\r\nFEA;97213;91;JOSÉ PÉREZ;100\r\n";
  const leido = leerLibro(Buffer.from(csv, "latin1"));

  assert.equal(leido.formato, "csv");

  const hoja = elegirHoja(leido.hojas, { alias: ALIAS, requeridos: REQUERIDOS });
  assert.equal(hoja.columnas.razon_social, 3);
  assert.equal(leerFilas(hoja.hoja, hoja)[0].razon_social, "JOSÉ PÉREZ");
});

test("leerLibro rechaza un PDF con un mensaje entendible", () => {
  assert.throws(
    () => leerLibro(Buffer.from("%PDF-1.7\n%âãÏÓ", "latin1")),
    (error) => error instanceof ErrorLectura && error.status === 400,
  );
});

test("leerLibro rechaza un archivo vacío", () => {
  assert.throws(
    () => leerLibro(Buffer.alloc(0)),
    (error) => error instanceof ErrorLectura && error.status === 400,
  );
});

test("elegirHoja elige por encabezados aunque la hoja se llame distinto", () => {
  const leido = leerLibro(buffer([["Export 2026", [ENCABEZADOS, ...FILAS]]]));

  const hoja = elegirHoja(leido.hojas, { alias: ALIAS, requeridos: REQUERIDOS });

  assert.equal(hoja.nombre, "Export 2026");
  assert.equal(hoja.fila, 1);
  assert.equal(hoja.origen, "autodetectada");
});

test("elegirHoja encuentra el encabezado debajo de un título", () => {
  const filas = [
    ["COMPROBANTES PENDIENTES - 18/11/2026"],
    [],
    ["Generado por el sistema"],
    ENCABEZADOS,
    ...FILAS,
  ];
  const leido = leerLibro(buffer([["Hoja1", filas]]));

  const hoja = elegirHoja(leido.hojas, { alias: ALIAS, requeridos: REQUERIDOS });

  assert.equal(hoja.fila, 4);
  assert.equal(leerFilas(hoja.hoja, hoja)[0]._fila, 5);
  assert.equal(leerFilas(hoja.hoja, hoja)[0].codigo, "FEA");
});

test("elegirHoja ignora una hoja basura que aparece primero", () => {
  const leido = leerLibro(
    buffer([
      ["Notas", [["Reunión con el cliente"], ["Pendiente: revisar saldos"]]],
      ["Datos", [ENCABEZADOS, ...FILAS]],
    ]),
  );

  const hoja = elegirHoja(leido.hojas, { alias: ALIAS, requeridos: REQUERIDOS });

  assert.equal(hoja.nombre, "Datos");
});

test("elegirHoja respeta el nombre explícito y lista las candidatas", () => {
  const leido = leerLibro(
    buffer([
      ["Hoja2", [ENCABEZADOS, ...FILAS]],
      ["Copia", [ENCABEZADOS, ...FILAS]],
    ]),
  );

  const hoja = elegirHoja(leido.hojas, {
    alias: ALIAS,
    requeridos: REQUERIDOS,
    nombre: "Copia",
  });

  assert.equal(hoja.nombre, "Copia");
  assert.equal(hoja.origen, "explicita");
  assert.deepEqual(hoja.candidatas, ["Hoja2", "Copia"]);
});

test("elegirHoja cae a detección si el nombre pedido no existe", () => {
  const leido = leerLibro(buffer([["Datos", [ENCABEZADOS, ...FILAS]]]));

  const hoja = elegirHoja(leido.hojas, {
    alias: ALIAS,
    requeridos: REQUERIDOS,
    nombre: "Hoja2",
  });

  assert.equal(hoja.nombre, "Datos");
  assert.equal(hoja.origen, "autodetectada");
});

test("elegirHoja falla con el detalle de cada hoja si ninguna cumple", () => {
  const leido = leerLibro(
    buffer([
      ["Notas", [["Reunión"]]],
      ["Parcial", [["Cód.", "Nro."], ["FEA", "97213"]]],
    ]),
  );

  assert.throws(
    () => elegirHoja(leido.hojas, { alias: ALIAS, requeridos: REQUERIDOS }),
    (error) => {
      assert.ok(error instanceof ErrorLectura);
      assert.equal(error.status, 422);
      assert.equal(error.detalle.length, 2);
      assert.match(error.message, /Ninguna hoja/);
      assert.match(error.message, /Parcial/);
      return true;
    },
  );
});

test("elegirHoja devuelve las columnas faltantes de la hoja pedida", () => {
  const leido = leerLibro(buffer([["Parcial", [["Cód.", "Nro."], ["FEA", "97213"]]]]));

  const hoja = elegirHoja(leido.hojas, {
    alias: ALIAS,
    requeridos: REQUERIDOS,
    nombre: "Parcial",
  });

  assert.deepEqual(hoja.faltantes, ["cliente", "razon_social", "saldo"]);
});
