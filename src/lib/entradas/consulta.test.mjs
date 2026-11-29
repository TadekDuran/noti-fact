import assert from "node:assert/strict";
import test from "node:test";

import { normalizarEstado, normalizarIds, normalizarLote } from "./consulta.mjs";

test("normalizarLote sin parámetro o con ultimo apunta al último lote", () => {
  assert.deepEqual(normalizarLote(new URLSearchParams()), {
    loteId: null,
    especifico: false,
  });
  assert.deepEqual(normalizarLote(new URLSearchParams("lote=ultimo")), {
    loteId: null,
    especifico: false,
  });
  assert.deepEqual(normalizarLote(new URLSearchParams("lote=ULTIMO")), {
    loteId: null,
    especifico: false,
  });
  assert.deepEqual(normalizarLote(new URLSearchParams("lote=")), {
    loteId: null,
    especifico: false,
  });
});

test("normalizarLote acepta un id entero positivo", () => {
  assert.deepEqual(normalizarLote(new URLSearchParams("lote=12")), {
    loteId: 12,
    especifico: true,
  });
});

test("normalizarLote rechaza valores que no son ultimo ni un entero positivo", () => {
  for (const valor of ["abc", "0", "-1", "1.5"]) {
    assert.throws(() => normalizarLote(new URLSearchParams(`lote=${valor}`)));
  }
});

test("normalizarIds acepta enteros positivos y deduplica", () => {
  assert.deepEqual(normalizarIds([1, "2", 2, 3]), [1, 2, 3]);
});

test("normalizarIds rechaza listas vacías o valores inválidos", () => {
  for (const valor of [[], "1", [1, "x"], [0], [-1], [1.5], null]) {
    assert.throws(() => normalizarIds(valor));
  }
});

test("normalizarEstado solo acepta pendiente y notificado", () => {
  assert.equal(normalizarEstado("pendiente"), "pendiente");
  assert.equal(normalizarEstado("notificado"), "notificado");

  for (const valor of ["Pendiente", "otro", "", null]) {
    assert.throws(() => normalizarEstado(valor));
  }
});
