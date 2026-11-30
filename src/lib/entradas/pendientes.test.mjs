import assert from "node:assert/strict";
import test from "node:test";

import { pendientesDelCliente } from "./pendientes.mjs";

function fila(overrides = {}) {
  return {
    id: 1,
    lote_id: 1,
    nro_cliente: 4345,
    codigo: "FEA",
    numero: 97213,
    letra: "A",
    estado: "pendiente",
    fecha_vencimiento: "2026-12-10",
    ...overrides,
  };
}

test("sin filas no hay pendientes", () => {
  assert.deepEqual(pendientesDelCliente([]), []);
  assert.deepEqual(pendientesDelCliente(undefined), []);
});

test("devuelve el comprobante pendiente de una sola foto", () => {
  const pendientes = pendientesDelCliente([fila()]);

  assert.deepEqual(
    pendientes.map((item) => item.id),
    [1],
  );
});

test("colapsa las fotos repetidas y se queda con la última", () => {
  const pendientes = pendientesDelCliente([
    fila({ id: 1, lote_id: 1 }),
    fila({ id: 5, lote_id: 2 }),
    fila({ id: 3, lote_id: 3 }),
  ]);

  assert.deepEqual(
    pendientes.map((item) => item.id),
    [5],
  );
});

test("si la última foto está notificada, el comprobante no aparece", () => {
  const pendientes = pendientesDelCliente([
    fila({ id: 1, lote_id: 1, estado: "pendiente" }),
    fila({ id: 7, lote_id: 2, estado: "notificado" }),
  ]);

  assert.deepEqual(pendientes, []);
});

test("si la última foto volvió a pendiente, se puede notificar otra vez", () => {
  const pendientes = pendientesDelCliente([
    fila({ id: 1, lote_id: 1, estado: "notificado" }),
    fila({ id: 9, lote_id: 2, estado: "pendiente" }),
  ]);

  assert.deepEqual(
    pendientes.map((item) => item.id),
    [9],
  );
});

test("no mezcla comprobantes de identidades distintas", () => {
  const pendientes = pendientesDelCliente([
    fila({ id: 1, codigo: "FEA", numero: 1 }),
    fila({ id: 2, codigo: "FEB", numero: 2 }),
  ]);

  assert.deepEqual(
    pendientes.map((item) => item.id).sort(),
    [1, 2],
  );
});

test("no depende del orden de entrada", () => {
  const filas = [
    fila({ id: 9, lote_id: 2, estado: "pendiente" }),
    fila({ id: 1, lote_id: 1, estado: "notificado" }),
  ];

  assert.deepEqual(
    pendientesDelCliente(filas).map((item) => item.id),
    [9],
  );
});

test("ordena por vencimiento y deja los sin vencimiento al final", () => {
  const pendientes = pendientesDelCliente([
    fila({ id: 1, numero: 3, fecha_vencimiento: "2026-12-20" }),
    fila({ id: 2, numero: 1, fecha_vencimiento: null }),
    fila({ id: 3, numero: 2, fecha_vencimiento: "2026-11-30" }),
  ]);

  assert.deepEqual(
    pendientes.map((item) => item.numero),
    [2, 3, 1],
  );
});
