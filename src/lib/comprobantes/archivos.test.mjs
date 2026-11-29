import test from "node:test";
import assert from "node:assert/strict";

import { clasificarArchivos } from "./archivos.mjs";

function archivo(name) {
  return { name };
}

test("una planilla y dos PDFs se separan sin error", () => {
  const planilla = archivo("comprobantes.xlsx");
  const pdfA = archivo("FEA-97213.pdf");
  const pdfB = archivo("FEB-1042.pdf");

  const resultado = clasificarArchivos([planilla, pdfA, pdfB]);

  assert.equal(resultado.error, null);
  assert.equal(resultado.planilla, planilla);
  assert.deepEqual(resultado.pdfs, [pdfA, pdfB]);
});

test("solo PDFs de comprobantes es válido para subir a /api/extract", () => {
  const pdfA = archivo("FEA-97213.pdf");
  const pdfB = archivo("CEA-14068.pdf");

  const resultado = clasificarArchivos([pdfA, pdfB]);

  assert.equal(resultado.error, null);
  assert.equal(resultado.planilla, null);
  assert.deepEqual(resultado.pdfs, [pdfA, pdfB]);
});

test("dos planillas se rechazan", () => {
  const resultado = clasificarArchivos([
    archivo("a.xlsx"),
    archivo("b.xlsx"),
  ]);

  assert.equal(resultado.planilla, null);
  assert.match(resultado.error, /una sola planilla/i);
});

test("un formato no soportado se rechaza nombrando el archivo", () => {
  const resultado = clasificarArchivos([
    archivo("comprobantes.xlsx"),
    archivo("facturas.csv"),
  ]);

  assert.equal(resultado.planilla, null);
  assert.match(resultado.error, /facturas\.csv/);
});

test("un .xls viejo se rechaza: la planilla se lee como xlsx", () => {
  const resultado = clasificarArchivos([archivo("comprobantes.xls")]);

  assert.equal(resultado.planilla, null);
  assert.match(resultado.error, /comprobantes\.xls/);
});

test("las extensiones se comparan sin importar mayúsculas", () => {
  const planilla = archivo("COMPROBANTES.XLSX");
  const pdf = archivo("FEA-97213.PDF");

  const resultado = clasificarArchivos([planilla, pdf]);

  assert.equal(resultado.error, null);
  assert.equal(resultado.planilla, planilla);
  assert.deepEqual(resultado.pdfs, [pdf]);
});

test("sin archivos no hay lote", () => {
  const resultado = clasificarArchivos([]);

  assert.equal(resultado.planilla, null);
  assert.match(resultado.error, /planilla/i);
});
