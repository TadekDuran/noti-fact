import assert from "node:assert/strict";
import test from "node:test";

import { normalizarNuevoCliente } from "./alta.mjs";

test("crea un cliente con el código y la razón social", () => {
  assert.deepEqual(
    normalizarNuevoCliente({ nro_cliente: 1234, razon_social: "  AUSTRAL  " }),
    {
      nro_cliente: 1234,
      razon_social: "AUSTRAL",
      emails: [],
      telefonos: [],
    },
  );
});

test("acepta un código numérico escrito como texto", () => {
  assert.equal(
    normalizarNuevoCliente({ nro_cliente: " 987 ", razon_social: "X" }).nro_cliente,
    987,
  );
});

test("normaliza emails y teléfonos, y null equivale a lista vacía", () => {
  const cliente = normalizarNuevoCliente({
    nro_cliente: 10,
    emails: [" Ana@Example.com ", "ana@example.com", "b@c.com"],
    telefonos: ["+54 9 11 5102-2658"],
  });

  assert.deepEqual(cliente.emails, ["ana@example.com", "b@c.com"]);
  assert.deepEqual(cliente.telefonos, ["5491151022658"]);

  assert.deepEqual(
    normalizarNuevoCliente({
      nro_cliente: 10,
      razon_social: "X",
      emails: null,
      telefonos: null,
    }),
    { nro_cliente: 10, razon_social: "X", emails: [], telefonos: [] },
  );
});

test("rechaza el código ausente o inválido", () => {
  assert.throws(() => normalizarNuevoCliente({ razon_social: "X" }), /nro_cliente/);
  assert.throws(() => normalizarNuevoCliente({ nro_cliente: 0 }), /nro_cliente/);
  assert.throws(() => normalizarNuevoCliente({ nro_cliente: -5 }), /nro_cliente/);
  assert.throws(() => normalizarNuevoCliente({ nro_cliente: 1.5 }), /nro_cliente/);
  assert.throws(() => normalizarNuevoCliente({ nro_cliente: "abc" }), /nro_cliente/);
  assert.throws(
    () => normalizarNuevoCliente({ nro_cliente: 2147483648 }),
    /nro_cliente/,
  );
});

test("rechaza una razón social vacía o que no es texto", () => {
  assert.throws(
    () => normalizarNuevoCliente({ nro_cliente: 1, razon_social: "   " }),
    /razon_social/,
  );
  assert.throws(
    () => normalizarNuevoCliente({ nro_cliente: 1, razon_social: 42 }),
    /razon_social/,
  );
});

test("rechaza un cliente sin ningún dato además del código", () => {
  assert.throws(() => normalizarNuevoCliente({ nro_cliente: 1 }), /un dato/);
  assert.throws(
    () => normalizarNuevoCliente({ nro_cliente: 1, emails: [], telefonos: [] }),
    /un dato/,
  );
  assert.throws(
    () => normalizarNuevoCliente({ nro_cliente: 1, emails: null, telefonos: null }),
    /un dato/,
  );
});

test("rechaza campos desconocidos nombrando el que sobra", () => {
  assert.throws(
    () => normalizarNuevoCliente({ nro_cliente: 1, razon_social: "X", id: 7 }),
    /id/,
  );
  assert.throws(
    () => normalizarNuevoCliente({ nro_cliente: 1, razon_social: "X", cuit: "20" }),
    /cuit/,
  );
});

test("rechaza listas que no son listas y valores inválidos dentro", () => {
  assert.throws(
    () => normalizarNuevoCliente({ nro_cliente: 1, emails: "a@b.com" }),
    /lista/,
  );
  assert.throws(
    () =>
      normalizarNuevoCliente({
        nro_cliente: 1,
        emails: ["ok@example.com", "sin arroba"],
      }),
    /sin arroba/,
  );
  assert.throws(
    () => normalizarNuevoCliente({ nro_cliente: 1, telefonos: ["123"] }),
    /123/,
  );
});

test("rechaza un cuerpo que no es un objeto", () => {
  assert.throws(() => normalizarNuevoCliente(null), /objeto JSON/);
  assert.throws(() => normalizarNuevoCliente([]), /objeto JSON/);
  assert.throws(() => normalizarNuevoCliente("texto"), /objeto JSON/);
});

test("rechaza razon_social null explícito aunque haya otro dato (S4)", () => {
  assert.throws(
    () =>
      normalizarNuevoCliente({
        nro_cliente: 1,
        razon_social: null,
        emails: ["ok@example.com"],
      }),
    /razon_social/,
  );
});

test("acepta el código máximo y rechaza el siguiente (S2)", () => {
  assert.equal(
    normalizarNuevoCliente({ nro_cliente: 2147483647, razon_social: "X" })
      .nro_cliente,
    2147483647,
  );
  assert.throws(
    () => normalizarNuevoCliente({ nro_cliente: 2147483648, razon_social: "X" }),
    /nro_cliente/,
  );
});

test("nombra todos los campos desconocidos (S5)", () => {
  assert.throws(
    () =>
      normalizarNuevoCliente({
        nro_cliente: 1,
        razon_social: "X",
        cuit: "20",
        id: 7,
      }),
    /cuit, id/,
  );
});
