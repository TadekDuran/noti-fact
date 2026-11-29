import assert from "node:assert/strict";
import test from "node:test";

import { normalizarCambios } from "./edicion.mjs";

test("acepta una edición parcial y normaliza las listas", () => {
  const cambios = normalizarCambios({
    emails: [" Ana@Example.com ", "ana@example.com", "b@c.com"],
    telefonos: ["+54 9 11 5102-2658"],
  });

  assert.deepEqual(cambios, {
    emails: ["ana@example.com", "b@c.com"],
    telefonos: ["5491151022658"],
  });
});

test("null limpia la lista y un array vacío también", () => {
  assert.deepEqual(normalizarCambios({ emails: null }), { emails: [] });
  assert.deepEqual(normalizarCambios({ telefonos: [] }), { telefonos: [] });
});

test("recorta la razón social y rechaza la vacía", () => {
  assert.deepEqual(normalizarCambios({ razon_social: "  AUSTRAL  " }), {
    razon_social: "AUSTRAL",
  });
  assert.throws(
    () => normalizarCambios({ razon_social: "   " }),
    /razon_social/,
  );
});

test("rechaza campos que no se pueden editar", () => {
  assert.throws(() => normalizarCambios({ nro_cliente: 1 }), /nro_cliente/);
  assert.throws(
    () => normalizarCambios({ razon_social: "OK", id: 3 }),
    /id/,
  );
});

test("rechaza listas que no son listas", () => {
  assert.throws(() => normalizarCambios({ emails: "a@b.com" }), /lista/);
  assert.throws(() => normalizarCambios({ telefonos: 1234567 }), /lista/);
});

test("rechaza un email o teléfono inválido dentro de la lista", () => {
  assert.throws(
    () => normalizarCambios({ emails: ["ok@example.com", "sin arroba"] }),
    /sin arroba/,
  );
  assert.throws(
    () => normalizarCambios({ telefonos: ["5491151022658", "123"] }),
    /123/,
  );
});

test("rechaza un cuerpo vacío o que no es un objeto", () => {
  assert.throws(() => normalizarCambios({}), /al menos un campo/);
  assert.throws(() => normalizarCambios(null), /objeto JSON/);
  assert.throws(() => normalizarCambios([]), /objeto JSON/);
  assert.throws(() => normalizarCambios("texto"), /objeto JSON/);
});
