import assert from "node:assert/strict";
import test from "node:test";

import {
  CANALES,
  MAX_CLIENTES,
  normalizarSolicitud,
} from "./solicitud.mjs";

test("acepta una solicitud completa y devuelve el lote como número", () => {
  assert.deepEqual(
    normalizarSolicitud({
      lote_id: 12,
      canal: "email",
      clientes: [4345, 100],
    }),
    { loteId: 12, canal: "email", clientes: [4345, 100] },
  );
});

test("los canales aceptados son los mismos que ofrece la UI", () => {
  assert.deepEqual(CANALES, ["email", "telefono", "ambos"]);
});

test("quita clientes repetidos y respeta el orden de llegada", () => {
  assert.deepEqual(
    normalizarSolicitud({ lote_id: 1, canal: "ambos", clientes: [3, 3, 1, 3] })
      .clientes,
    [3, 1],
  );
});

test("rechaza un lote ausente o inválido", () => {
  for (const lote_id of [undefined, null, 0, -4, 1.5, "7", "", {}]) {
    assert.throws(
      () => normalizarSolicitud({ lote_id, canal: "email", clientes: [1] }),
      /lote/i,
      `lote_id=${String(lote_id)}`,
    );
  }
});

test("rechaza un canal desconocido", () => {
  for (const canal of [undefined, "", "mail", "whatsapp", "EMAIL"]) {
    assert.throws(
      () => normalizarSolicitud({ lote_id: 1, canal, clientes: [1] }),
      /canal/i,
      `canal=${String(canal)}`,
    );
  }
});

test("rechaza una selección de clientes vacía o ausente", () => {
  for (const clientes of [undefined, null, [], "4345", {}]) {
    assert.throws(
      () => normalizarSolicitud({ lote_id: 1, canal: "email", clientes }),
      /cliente/i,
      `clientes=${String(clientes)}`,
    );
  }
});

test("rechaza un cliente que no es un número de cliente", () => {
  for (const clientes of [[1, 0], [1, -2], [1, 2.5], [1, "3"], [1, null]]) {
    assert.throws(
      () => normalizarSolicitud({ lote_id: 1, canal: "email", clientes }),
      /cliente/i,
      `clientes=${JSON.stringify(clientes)}`,
    );
  }
});

test("rechaza una tanda mayor al máximo por vez", () => {
  const muchos = Array.from({ length: MAX_CLIENTES + 1 }, (_, i) => i + 1);

  assert.throws(
    () => normalizarSolicitud({ lote_id: 1, canal: "email", clientes: muchos }),
    /máximo|maximo|200/i,
  );
});

test("acepta exactamente el máximo", () => {
  const justos = Array.from({ length: MAX_CLIENTES }, (_, i) => i + 1);

  assert.equal(
    normalizarSolicitud({ lote_id: 1, canal: "email", clientes: justos })
      .clientes.length,
    MAX_CLIENTES,
  );
});

test("un cuerpo nulo no rompe: se rechaza con un mensaje", () => {
  assert.throws(() => normalizarSolicitud(null), /lote/i);
  assert.throws(() => normalizarSolicitud(undefined), /lote/i);
});
