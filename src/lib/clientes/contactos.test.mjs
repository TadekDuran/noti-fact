import assert from "node:assert/strict";
import test from "node:test";

import ExcelJS from "exceljs";

import {
  leerContactos,
  normalizarEmail,
  normalizarEmails,
  normalizarTelefono,
  normalizarTelefonos,
  unirListas,
} from "./contactos.mjs";

function crearPlanilla(filas) {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet("Sheet1");
  hoja.addRow(["N° Cliente", null, "TELEFONO 1", "TELEFONO ", "MAILS 1", "MAILS 2"]);
  for (const fila of filas) hoja.addRow(fila);
  return libro.xlsx.writeBuffer();
}

const FILAS = [
  [
    16809,
    "INSTALADOR BERTRAN OMAR",
    "+54 9 11 5102-2658",
    { formula: "SUBSTITUTE(C2,\"-\",\"\")", result: "5491151022658" },
    null,
    null,
  ],
  [
    52795,
    "EL CHALERO S.A",
    "+54 9 2346 65-4584",
    null,
    "finanzas@rossiequipamientos.com.ar",
    null,
  ],
  [
    4345,
    "OXIMETAL SACFEI",
    null,
    null,
    {
      text: "monica.romeo@oximetal.com.ar",
      hyperlink: "mailto:monica.romeo@oximetal.com.ar",
    },
    {
      text: "contaduria@oximetal.com.ar",
      hyperlink: "mailto:contaduria@oximetal.com.ar",
    },
  ],
  [null, null, null, null, null, null],
  ["ABC", "CODIGO MALO", null, null, null, null],
  [16809, "DUPLICADO", "+54 9 11 0000-0000", null, null, null],
  [99999, null, null, null, null, null],
  [77777, "SOLO NOMBRE", null, null, "no-es-mail", null],
];

test("normalizarTelefono se queda con los dígitos y falla cerrada", () => {
  assert.equal(normalizarTelefono("+54 9 11 5102-2658"), "5491151022658");
  assert.equal(normalizarTelefono("5492346654584"), "5492346654584");
  assert.equal(normalizarTelefono(5491151022658), "5491151022658");
  assert.equal(normalizarTelefono(""), null);
  assert.equal(normalizarTelefono("123"), null);
  assert.equal(normalizarTelefono("1234567890123456"), null);
  assert.equal(normalizarTelefono(null), null);
});

test("normalizarEmail baja a minúsculas y descarta lo que no es un correo", () => {
  assert.equal(normalizarEmail("FINANZAS@Rossi.com.ar"), "finanzas@rossi.com.ar");
  assert.equal(normalizarEmail(" monica.romeo@oximetal.com.ar "), "monica.romeo@oximetal.com.ar");
  assert.equal(normalizarEmail("no-es-mail"), null);
  assert.equal(normalizarEmail(""), null);
  assert.equal(normalizarEmail(null), null);
});

test("lee contactos, ignora el relleno y usa la columna normalizada de teléfono", async () => {
  const resultado = await leerContactos(await crearPlanilla(FILAS));

  assert.equal(resultado.hoja, "Sheet1");
  assert.equal(resultado.filas, 7);

  const porCodigo = new Map(resultado.contactos.map((c) => [c.nro_cliente, c]));

  assert.deepEqual(porCodigo.get(52795), {
    nro_cliente: 52795,
    razon_social: "EL CHALERO S.A",
    telefono: "5492346654584",
    email: "finanzas@rossiequipamientos.com.ar",
    email_2: null,
  });

  assert.deepEqual(porCodigo.get(4345), {
    nro_cliente: 4345,
    razon_social: "OXIMETAL SACFEI",
    telefono: null,
    email: "monica.romeo@oximetal.com.ar",
    email_2: "contaduria@oximetal.com.ar",
  });

  assert.deepEqual(porCodigo.get(77777), {
    nro_cliente: 77777,
    razon_social: "SOLO NOMBRE",
    telefono: null,
    email: null,
    email_2: null,
  });

  // El teléfono sale de la columna normalizada (D) cuando existe.
  assert.equal(porCodigo.has(16809), false, "el código duplicado se aparta entero");
  assert.equal(porCodigo.has(99999), false, "la fila sin datos se rechaza");
});

test("reporta duplicados, rechazadas y advertencias sin abortar el resto", async () => {
  const resultado = await leerContactos(await crearPlanilla(FILAS));

  assert.deepEqual(resultado.duplicados, [{ nro_cliente: 16809, cantidad: 2 }]);

  assert.deepEqual(
    resultado.rechazados.map((r) => [r.fila, r.motivo]),
    [
      [6, "nro_cliente_invalido"],
      [8, "sin_datos"],
    ],
  );

  assert.deepEqual(
    resultado.advertencias.map((a) => [a.fila, a.campo, a.motivo]),
    [[9, "email", "email_invalido"]],
  );
});

test("normalizarEmails descarta inválidos, baja a minúsculas y deduplica", () => {
  assert.deepEqual(
    normalizarEmails([
      " Ana@Example.com ",
      null,
      "ana@example.com",
      "b@c.com",
      "sin arroba",
    ]),
    ["ana@example.com", "b@c.com"],
  );
  assert.deepEqual(normalizarEmails(null), []);
  assert.deepEqual(normalizarEmails("x@y.com"), ["x@y.com"]);
});

test("normalizarTelefonos deja solo dígitos y deduplica", () => {
  assert.deepEqual(
    normalizarTelefonos(["+54 9 11 5102-2658", "5491151022658", "123", null]),
    ["5491151022658"],
  );
  assert.deepEqual(normalizarTelefonos(undefined), []);
});

test("unirListas conserva lo previo y suma lo nuevo sin repetir", () => {
  assert.deepEqual(unirListas(["a", "b"], ["b", "c"]), ["a", "b", "c"]);
  assert.deepEqual(unirListas([], ["a"]), ["a"]);
  assert.deepEqual(unirListas(["a"], []), ["a"]);
});
