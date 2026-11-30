import assert from "node:assert/strict";
import test from "node:test";

import { normalizarCambios } from "./edicion.mjs";
import { cambiosDeCliente, listaDesdeTexto } from "./formulario.mjs";

test("listaDesdeTexto separa por coma, punto y coma o salto de línea", () => {
  assert.deepEqual(
    listaDesdeTexto("ana@example.com, luis@example.com\npepe@example.com;"),
    ["ana@example.com", "luis@example.com", "pepe@example.com"],
  );
});

test("listaDesdeTexto recorta y descarta vacíos", () => {
  assert.deepEqual(listaDesdeTexto("  a@b.com  ,  , \n "), ["a@b.com"]);
  assert.deepEqual(listaDesdeTexto(""), []);
  assert.deepEqual(listaDesdeTexto(null), []);
});

test("un formulario idéntico al cliente no produce cambios", () => {
  const original = {
    razonSocial: "AUSTRAL",
    emails: ["a@b.com"],
    telefonos: ["5491151022658"],
  };

  assert.deepEqual(
    cambiosDeCliente(original, {
      razonSocial: "  AUSTRAL  ",
      emailsTexto: "a@b.com",
      telefonosTexto: "5491151022658",
    }),
    {},
  );
});

test("solo viaja el campo que cambió", () => {
  const original = {
    razonSocial: "AUSTRAL",
    emails: ["a@b.com"],
    telefonos: ["5491151022658"],
  };

  assert.deepEqual(
    cambiosDeCliente(original, {
      razonSocial: "AUSTRAL SA",
      emailsTexto: "a@b.com",
      telefonosTexto: "5491151022658",
    }),
    { razon_social: "AUSTRAL SA" },
  );
});

test("vaciar una lista la envía como lista vacía", () => {
  const original = {
    razonSocial: "AUSTRAL",
    emails: ["a@b.com"],
    telefonos: ["5491151022658"],
  };

  assert.deepEqual(
    cambiosDeCliente(original, {
      razonSocial: "AUSTRAL",
      emailsTexto: "",
      telefonosTexto: "5491151022658",
    }),
    { emails: [] },
  );
});

test("la razón social es obligatoria y se recorta", () => {
  assert.throws(
    () =>
      cambiosDeCliente(
        { razonSocial: "AUSTRAL", emails: [], telefonos: [] },
        { razonSocial: "   ", emailsTexto: "", telefonosTexto: "" },
      ),
    /razón social/i,
  );
});

test("vaciar la única lista envía [] y el servidor la deja vacía", () => {
  const cambios = cambiosDeCliente(
    {
      razonSocial: "AUSTRAL",
      emails: ["a@b.com"],
      telefonos: ["5491151022658"],
    },
    {
      razonSocial: "AUSTRAL",
      emailsTexto: "",
      telefonosTexto: "5491151022658",
    },
  );

  assert.deepEqual(cambios, { emails: [] });
  assert.deepEqual(normalizarCambios(cambios), { emails: [] });
});

test("un contacto inválido viaja al servidor y vuelve con mensaje accionable", () => {
  const cambios = cambiosDeCliente(
    {
      razonSocial: "AUSTRAL",
      emails: ["a@b.com"],
      telefonos: ["5491151022658"],
    },
    {
      razonSocial: "AUSTRAL",
      emailsTexto: "no-es-mail",
      telefonosTexto: "5491151022658",
    },
  );

  assert.deepEqual(cambios, { emails: ["no-es-mail"] });
  assert.throws(
    () => normalizarCambios(cambios),
    /'emails' tiene un email inválido/,
  );
});
