import test from "node:test";
import assert from "node:assert/strict";

import { seleccionarPlanilla, seleccionarPdfs } from "./archivos.mjs";
import { FAMILIAS_PLANILLA } from "../planillas.mjs";

function archivo(name) {
  return { name };
}

test("la planilla elegida se acepta", () => {
  const planilla = archivo("comprobantes.xlsx");

  const resultado = seleccionarPlanilla([planilla]);

  assert.equal(resultado.error, null);
  assert.equal(resultado.planilla, planilla);
});

test("cualquier familia de planilla documentada se acepta", () => {
  // El formato lo decide el backend por firma de contenido, no el cliente por
  // extensión: el slot tiene que dejar pasar todo lo que el lector sabe leer.
  for (const extension of FAMILIAS_PLANILLA) {
    const planilla = archivo(`comprobantes${extension}`);

    const resultado = seleccionarPlanilla([planilla]);

    assert.equal(resultado.error, null, extension);
    assert.equal(resultado.planilla, planilla, extension);
  }
});

test("la extensión se compara sin importar mayúsculas", () => {
  const planilla = archivo("COMPROBANTES.CSV");

  const resultado = seleccionarPlanilla([planilla]);

  assert.equal(resultado.error, null);
  assert.equal(resultado.planilla, planilla);
});

test("un archivo sin extensión se acepta: el contenido decide", () => {
  const planilla = archivo("export del sistema");

  const resultado = seleccionarPlanilla([planilla]);

  assert.equal(resultado.error, null);
  assert.equal(resultado.planilla, planilla);
});

test("un PDF en el slot de planilla se rechaza y se manda al otro slot", () => {
  const resultado = seleccionarPlanilla([archivo("FEA-97213.pdf")]);

  assert.equal(resultado.planilla, null);
  assert.match(resultado.error, /FEA-97213\.pdf/);
  assert.match(resultado.error, /comprobante/i);
});

test("dos planillas se rechazan", () => {
  const resultado = seleccionarPlanilla([
    archivo("a.xlsx"),
    archivo("b.csv"),
  ]);

  assert.equal(resultado.planilla, null);
  assert.match(resultado.error, /una sola planilla/i);
});

test("sin planilla no hay error: la selección queda vacía", () => {
  const resultado = seleccionarPlanilla([]);

  assert.equal(resultado.error, null);
  assert.equal(resultado.planilla, null);
});

test("todos los PDFs de comprobantes se aceptan", () => {
  const pdfA = archivo("FEA-97213.pdf");
  const pdfB = archivo("CEA-14068.PDF");

  const resultado = seleccionarPdfs([pdfA, pdfB]);

  assert.equal(resultado.error, null);
  assert.deepEqual(resultado.pdfs, [pdfA, pdfB]);
});

test("un .xlsx en el slot de comprobantes se rechaza", () => {
  const resultado = seleccionarPdfs([archivo("comprobantes.xlsx")]);

  assert.deepEqual(resultado.pdfs, []);
  assert.match(resultado.error, /comprobantes\.xlsx/);
  assert.match(resultado.error, /pdf/i);
});

test("un .csv en el slot de comprobantes se rechaza nombrando el archivo", () => {
  const resultado = seleccionarPdfs([archivo("facturas.csv")]);

  assert.deepEqual(resultado.pdfs, []);
  assert.match(resultado.error, /facturas\.csv/);
});

test("sin comprobantes no hay error: la selección queda vacía", () => {
  const resultado = seleccionarPdfs([]);

  assert.equal(resultado.error, null);
  assert.deepEqual(resultado.pdfs, []);
});
