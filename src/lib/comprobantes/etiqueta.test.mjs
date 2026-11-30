import assert from "node:assert/strict";
import test from "node:test";

import { etiquetaComprobante, formatearFechaCorta } from "./etiqueta.mjs";

test("arma la etiqueta con código, letra y número rellenado", () => {
  assert.equal(
    etiquetaComprobante({ codigo: "FEA", letra: "A", numero: 97213 }),
    "FEA A 00097213",
  );
});

test("omite la letra cuando el comprobante no la tiene", () => {
  assert.equal(
    etiquetaComprobante({ codigo: "FCN", letra: null, numero: 7 }),
    "FCN 00000007",
  );
});

test("un comprobante vacío no rompe la etiqueta", () => {
  assert.equal(etiquetaComprobante({}), "00000000");
  assert.equal(etiquetaComprobante(), "00000000");
});

test("formatea una fecha ISO como dd/mm/aaaa", () => {
  assert.equal(formatearFechaCorta("2026-11-30"), "30/11/2026");
});

test("una fecha ausente o inválida se muestra como guion", () => {
  assert.equal(formatearFechaCorta(null), "—");
  assert.equal(formatearFechaCorta(""), "—");
  assert.equal(formatearFechaCorta("no-es-fecha"), "—");
});
