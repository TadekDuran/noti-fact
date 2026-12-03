import test from "node:test";
import assert from "node:assert/strict";

import {
  normalizarNumero,
  codigoConocido,
  codigoDesdeDescripcion,
  esNotaCredito,
} from "./identity.mjs";

test("normalizarNumero elimina los ceros a la izquierda del PDF", () => {
  // El PDF imprime 00007-00097213; el Excel del cliente tiene 97213.
  assert.equal(normalizarNumero("00097213"), 97213);
  assert.equal(normalizarNumero(97213), 97213);
  assert.equal(normalizarNumero(" 14068 "), 14068);
  assert.equal(normalizarNumero("97.213"), 97213);
  assert.equal(normalizarNumero(97213.0), 97213);
});

test("normalizarNumero falla cerrada con valores inválidos", () => {
  for (const valor of [null, undefined, "", "   ", "abc", "12a45", 0, -5, 12.5, "123456789", "00000000"]) {
    assert.equal(normalizarNumero(valor), null, `esperaba null para ${JSON.stringify(valor)}`);
  }
});

test("codigoConocido valida contra el dominio observado en el Excel", () => {
  for (const codigo of ["FEA", "FEB", "FCN", "CEA", "CEB", "CNN", "ANT", "ANN"]) {
    assert.equal(codigoConocido(codigo), true, codigo);
  }
  for (const codigo of ["ZZZ", "fea", "", null, undefined]) {
    assert.equal(codigoConocido(codigo), false, String(codigo));
  }
});

test("esNotaCredito distingue notas de crédito de facturas", () => {
  assert.equal(esNotaCredito("CEA"), true);
  assert.equal(esNotaCredito("CEB"), true);
  assert.equal(esNotaCredito("CNN"), true);
  assert.equal(esNotaCredito("FEA"), false);
  assert.equal(esNotaCredito("FCN"), false);
  assert.equal(esNotaCredito("ANT"), false);
});

test("codigoDesdeDescripcion traduce el export crudo del ERP", () => {
  const casos = [
    ["Anticipo", "ANT"],
    ["Anticipo Int.", "ANN"],
    ["Factura A Electronica", "FEA"],
    ["Factura B Electronica", "FEB"],
    ["Factura Int.", "FCN"],
    ["N.C. A Electronica", "CEA"],
    ["N.C. B Electronica", "CEB"],
    ["N.C. Int.", "CNN"],
    ["Nota de Crédito A Electrónica", "CEA"],
  ];

  for (const [descripcion, esperado] of casos) {
    assert.equal(codigoDesdeDescripcion(descripcion), esperado, descripcion);
  }
});

test("codigoDesdeDescripcion acepta un código ya normalizado", () => {
  for (const codigo of ["FEA", "FEB", "FCN", "CEA", "CEB", "CNN", "ANT", "ANN"]) {
    assert.equal(codigoDesdeDescripcion(codigo), codigo);
  }
});

test("codigoDesdeDescripcion falla cerrada con descripciones desconocidas", () => {
  for (const valor of [null, undefined, "", "Factura C", "ZZZ", "Moneda :"]) {
    assert.equal(codigoDesdeDescripcion(valor), null, String(valor));
  }
});
