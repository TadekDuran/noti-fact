import test from "node:test";
import assert from "node:assert/strict";

import { mapearLogLote } from "./vista.mjs";

function log(overrides = {}) {
  return {
    id: 2,
    actor_email: "admin@estudio.com",
    archivo: "pendientes.xlsx",
    hoja: "Hoja2",
    resumen: { comprobantes: 145, clientes: 81, notificables: 145 },
    created_at: "2026-11-29T04:14:21.118882+00:00",
    ...overrides,
  };
}

test("una fila de lotes_carga se traduce a la forma de la vista", () => {
  const lote = mapearLogLote(log());

  assert.deepEqual(lote, {
    id: "Lote #2",
    archivo: "pendientes.xlsx",
    registros: 145,
    usuario: "admin@estudio.com",
    creadoEn: "2026-11-29T04:14:21.118882+00:00",
  });
});

test("los registros salen de resumen.comprobantes, no de un campo plano", () => {
  const lote = mapearLogLote(log({ resumen: { comprobantes: 7 } }));

  assert.equal(lote.registros, 7);
});

test("un resumen sin comprobantes cae a 0", () => {
  const lote = mapearLogLote(log({ resumen: {} }));

  assert.equal(lote.registros, 0);
});

test("un resumen nulo no rompe la fila", () => {
  const lote = mapearLogLote(log({ resumen: null }));

  assert.equal(lote.registros, 0);
});

test("un archivo o email ausente no rompe la fila", () => {
  const lote = mapearLogLote(log({ archivo: null, actor_email: null }));

  assert.equal(lote.archivo, "Sin archivo");
  assert.equal(lote.usuario, "—");
});
