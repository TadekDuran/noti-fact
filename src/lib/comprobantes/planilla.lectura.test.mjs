import assert from "node:assert/strict";
import test from "node:test";

import XLSX from "@e965/xlsx";

import { ErrorLectura } from "../excel.mjs";
import { leerPlanilla, normalizarFilas } from "./planilla.mjs";

const { utils, write } = XLSX;

const ENCABEZADOS = [
  "Cód.",
  "Comprobante",
  "Nro.",
  "Cliente",
  "Razón Social",
  "Fecha",
  "F. Venci.",
  "Estado",
  "Total",
  "Saldo",
  "CUIT/DNI",
];

const FILAS = [
  [
    "FEA",
    "Factura A Electronica",
    "97213",
    "91",
    "AUSTRAL TECH S.A.",
    "18/11/2026",
    "03/12/2026",
    "PEN",
    "31.169,98",
    "31.169,98",
    "30-66373894-8",
  ],
  [
    "FEB",
    "Factura B Electronica",
    "14068",
    "92",
    "MICROTANK SRL",
    "20/11/2026",
    "05/12/2026",
    "PAG",
    "12.000,00",
    "0,00",
    "10000000",
  ],
];

function planilla(hojas) {
  const libro = utils.book_new();
  for (const [nombre, filas] of hojas) {
    utils.book_append_sheet(libro, utils.aoa_to_sheet(filas), nombre);
  }
  return libro;
}

function buffer(hojas, { bookType = "xlsx" } = {}) {
  return write(planilla(hojas), { type: "buffer", bookType });
}

test("la misma planilla en cualquier formato da los mismos comprobantes", async () => {
  const hojas = [["Hoja2", [ENCABEZADOS, ...FILAS]]];
  let esperado = null;

  for (const bookType of ["xlsx", "biff8", "xlsb", "ods", "csv"]) {
    const leida = await leerPlanilla(buffer(hojas, { bookType }));
    const { validas, rechazadas } = normalizarFilas(leida.filas);

    assert.equal(validas.length, 2, bookType);
    assert.equal(rechazadas.length, 0, bookType);
    assert.equal(validas[0].numero, 97213, bookType);
    assert.equal(validas[0].total, 31169.98, bookType);
    assert.equal(validas[0].saldo, 31169.98, bookType);
    assert.equal(validas[0].fecha, "2026-11-18", bookType);
    assert.equal(validas[0].cuit, "30663738948", bookType);
    assert.equal(validas[1].notificable, false, bookType);

    if (esperado === null) esperado = validas;
    else assert.deepEqual(validas, esperado, bookType);
  }
});

test("la hoja se elige por contenido, no por nombre", async () => {
  for (const nombre of ["Hoja2", "Datos", "Export 2026", "Hoja1"]) {
    const leida = await leerPlanilla(buffer([[nombre, [ENCABEZADOS, ...FILAS]]]));

    assert.equal(leida.hoja, nombre);
    assert.equal(leida.filaEncabezado, 1);
    assert.equal(leida.filas.length, 2);
  }
});

test("salta una hoja de notas que aparece antes que la tabla", async () => {
  const leida = await leerPlanilla(
    buffer([
      ["Notas", [["Reunión con el cliente"], ["Pendiente: revisar saldos"]]],
      ["Datos", [ENCABEZADOS, ...FILAS]],
    ]),
  );

  assert.equal(leida.hoja, "Datos");
  assert.deepEqual(leida.hojasCandidatas, ["Datos"]);
});

test("encuentra la tabla debajo de un título y reporta la fila real", async () => {
  const filas = [
    ["COMPROBANTES PENDIENTES AL 18/11/2026"],
    [],
    ["Generado por el sistema"],
    ENCABEZADOS,
    ...FILAS,
    ["ZZZ", "Código inexistente", "1", "1", "X", "18/11/2026", "18/11/2026", "PEN", "1", "1", ""],
  ];

  const leida = await leerPlanilla(buffer([["Hoja1", filas]]));
  const { validas, rechazadas } = normalizarFilas(leida.filas);

  assert.equal(leida.filaEncabezado, 4);
  assert.equal(validas.length, 2);
  assert.equal(rechazadas.length, 1);
  assert.equal(rechazadas[0].fila, 7, "la fila reportada es la real de la planilla");
  assert.equal(rechazadas[0].motivo, "codigo_desconocido");
});

test("un CSV separado con punto y coma se lee igual", async () => {
  const csv = [ENCABEZADOS.join(";"), ...FILAS.map((fila) => fila.join(";"))].join("\r\n");

  const leida = await leerPlanilla(Buffer.from(csv, "utf8"));
  const { validas } = normalizarFilas(leida.filas);

  assert.equal(leida.formato, "csv");
  assert.equal(validas.length, 2);
  assert.equal(validas[0].numero, 97213);
  assert.equal(validas[0].total, 31169.98);
});

test("una fecha como celda de fecha real no se corre de día", async () => {
  const filas = [
    ENCABEZADOS,
    [
      "FEA",
      "Factura A Electronica",
      "97213",
      "91",
      "AUSTRAL TECH S.A.",
      new Date(Date.UTC(2026, 10, 18)),
      new Date(Date.UTC(2026, 11, 3)),
      "PEN",
      31169.98,
      31169.98,
      "30663738948",
    ],
  ];

  const hoja = utils.aoa_to_sheet(filas, { cellDates: true });
  const libro = utils.book_new();
  utils.book_append_sheet(libro, hoja, "Hoja2");

  const leida = await leerPlanilla(write(libro, { type: "buffer", bookType: "xlsx" }));
  const { validas } = normalizarFilas(leida.filas);

  assert.equal(validas[0].fecha, "2026-11-18");
  assert.equal(validas[0].fecha_vencimiento, "2026-12-03");
});

test("con dos hojas completas gana la primera aunque la segunda tenga más columnas", async () => {
  const leida = await leerPlanilla(
    buffer([
      ["Primera", [ENCABEZADOS, ...FILAS]],
      ["Segunda", [[...ENCABEZADOS, "Moneda"], ...FILAS.map((fila) => [...fila, "PES"])]],
    ]),
  );

  assert.equal(leida.hoja, "Primera");
  assert.deepEqual(leida.hojasCandidatas, ["Primera", "Segunda"]);
});

test("una hoja llamada Hoja2 con basura no gana por el nombre", async () => {  const leida = await leerPlanilla(
    buffer([
      ["Hoja2", [["PENDIENTES"], ["revisar con el contador"]]],
      ["cosas raras", [ENCABEZADOS, ...FILAS]],
    ]),
  );

  assert.equal(leida.hoja, "cosas raras");
  assert.equal(leida.filas.length, 2);
});

test("una hoja parcial no alcanza: la planilla se rechaza con detalle", async () => {
  await assert.rejects(
    () =>
      leerPlanilla(
        buffer([["Parcial", [["Cód.", "Nro."], ["FEA", "97213"]]]]),
      ),
    (error) => {
      assert.ok(error instanceof ErrorLectura);
      assert.equal(error.status, 422);
      assert.match(error.message, /faltan/);
      return true;
    },
  );
});

test("sin ninguna hoja válida, falla con detalle y status 422", async () => {
  await assert.rejects(
    () => leerPlanilla(buffer([["Notas", [["sin datos útiles"]]]])),
    (error) => {
      assert.ok(error instanceof ErrorLectura);
      assert.equal(error.status, 422);
      assert.match(error.message, /Ninguna hoja/);
      return true;
    },
  );
});

test("lee el export crudo del ERP con Comprobante, Esta. y Venci.", async () => {
  // Misma forma que "example_excel/pendientes prueba.xlsx": título, rango,
  // encabezado en la fila 9, renglón de moneda debajo y total al pie.
  const filas = [
    ["MATERIALES SANITARIOS S.A.", null, null, null, null, null, null, null, null, "Fecha :", 46346, null],
    [],
    [],
    [null, null, "Listado de Comprobantes Emitidos"],
    [],
    ["Rango de Fechas :", null, "15/11/2026 - 20/11/2026 (F. de Emisión)  Estado: Pendiente"],
    [],
    [],
    ["Comprobante", null, "Nro.", "Cliente", "Razón Social", null, "Fecha", "Total", "Saldo", "Venci.", "Vendedor", "Esta."],
    ["Moneda :", "PES"],
    [],
    ["Anticipo", null, 6786, 43253, "PABLO LOPEZ EMANUEL", null, 46342, -691019.38, -691019.38, null, null, "PEN"],
    ["N.C. A Electronica", null, 14060, 57675, " MAS FERRETERIAS S.A", null, 46342, -381018.79, -381018.79, null, "MERCADOLIBRE", "PEN"],
    ["Factura A Electronica", null, 97213, 91, "AUSTRAL TECH S.A.", null, "18/11/2026", "31.169,98", "31.169,98", "03/12/2026", null, "PEN"],
    [],
    [null, null, null, null, null, "Total", "PES", 126836763.69, 125277707.79, null, null, null],
  ];

  const leida = await leerPlanilla(buffer([["Recuperado_Hoja1", filas]]));
  const { validas, rechazadas } = normalizarFilas(leida.filas, {
    filaEncabezado: leida.filaEncabezado,
  });

  assert.equal(leida.filaEncabezado, 9);
  assert.equal(rechazadas.length, 0);
  assert.equal(validas.length, 3);

  assert.deepEqual(
    validas.map((c) => c.codigo),
    ["ANT", "CEA", "FEA"],
  );
  assert.equal(validas[0].numero, 6786);
  assert.equal(validas[1].cliente_codigo, "57675");
  assert.equal(validas[2].fecha, "2026-11-18");
  assert.equal(validas[2].fecha_vencimiento, "2026-12-03");
  assert.equal(validas[2].estado, "PEN");
  assert.equal(validas[2].total, 31169.98);
});
