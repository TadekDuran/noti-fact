import assert from "node:assert/strict";
import test from "node:test";

import XLSX from "@e965/xlsx";

import {
  leerContactos,
  normalizarEmail,
  normalizarEmails,
  normalizarTelefono,
  normalizarTelefonos,
  unirListas,
} from "./contactos.mjs";

const { utils, write } = XLSX;

const FILAS = [
  [16809, "INSTALADOR BERTRAN OMAR", "+54 9 11 5102-2658", null, null, null],
  [52795, "EL CHALERO S.A", "+54 9 2346 65-4584", null, "finanzas@rossiequipamientos.com.ar", null],
  [4345, "OXIMETAL SACFEI", null, null, null, null],
  [null, null, null, null, null, null],
  ["ABC", "CODIGO MALO", null, null, null, null],
  [16809, "DUPLICADO", "+54 9 11 0000-0000", null, null, null],
  [99999, null, null, null, null, null],
  [77777, "SOLO NOMBRE", null, null, "no-es-mail", null],
];

const ENCABEZADOS = ["N° Cliente", null, "TELEFONO 1", "TELEFONO ", "MAILS 1", "MAILS 2"];

function crearPlanilla({ nombre = "Sheet1", bookType = "xlsx", previas = [] } = {}) {
  const libro = utils.book_new();

  for (const { hoja, filas } of previas) {
    utils.book_append_sheet(libro, utils.aoa_to_sheet(filas), hoja);
  }

  const hoja = utils.aoa_to_sheet([ENCABEZADOS, ...FILAS]);

  // Columna normalizada del teléfono: fórmula con el valor ya calculado.
  hoja.D2 = { t: "s", f: 'SUBSTITUTE(C2,"-","")', v: "5491151022658" };

  // Celdas con hipervínculo: SheetJS descarta el link y conserva el texto.
  hoja.E4 = {
    t: "s",
    v: "monica.romeo@oximetal.com.ar",
    l: { Target: "mailto:monica.romeo@oximetal.com.ar" },
  };
  hoja.F4 = {
    t: "s",
    v: "contaduria@oximetal.com.ar",
    l: { Target: "mailto:contaduria@oximetal.com.ar" },
  };

  utils.book_append_sheet(libro, hoja, nombre);
  return write(libro, { type: "buffer", bookType });
}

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
  const resultado = await leerContactos(crearPlanilla());

  assert.equal(resultado.hoja, "Sheet1");
  assert.equal(resultado.formato, "xlsx");
  assert.equal(resultado.filaEncabezado, 1);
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
  const resultado = await leerContactos(crearPlanilla());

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

test("encuentra la tabla aunque la hoja tenga otro nombre y un título arriba", async () => {
  const libro = utils.book_new();
  const hoja = utils.aoa_to_sheet([["LISTADO DE CONTACTOS"], [], ENCABEZADOS, ...FILAS]);
  hoja.D2 = { t: "s", f: 'SUBSTITUTE(C2,"-","")', v: "5491151022658" };
  utils.book_append_sheet(libro, hoja, "Export 2026");

  const resultado = await leerContactos(
    write(libro, { type: "buffer", bookType: "xlsx" }),
  );

  assert.equal(resultado.hoja, "Export 2026");
  assert.equal(resultado.filaEncabezado, 3);
  assert.equal(resultado.filas, 7);
  assert.deepEqual(
    resultado.rechazados.map((r) => [r.fila, r.motivo]),
    [
      [8, "nro_cliente_invalido"],
      [10, "sin_datos"],
    ],
  );
  assert.deepEqual(
    resultado.advertencias.map((a) => [a.fila, a.campo]),
    [[11, "email"]],
  );
});

test("reporta las hojas candidatas cuando más de una cumple el contrato", async () => {
  const libro = utils.book_new();
  utils.book_append_sheet(libro, utils.aoa_to_sheet([ENCABEZADOS, ...FILAS]), "Contactos");
  utils.book_append_sheet(libro, utils.aoa_to_sheet([ENCABEZADOS, ...FILAS]), "Copia");

  const resultado = await leerContactos(
    write(libro, { type: "buffer", bookType: "xlsx" }),
  );

  assert.equal(resultado.hoja, "Contactos");
  assert.deepEqual(resultado.hojasCandidatas, ["Contactos", "Copia"]);
});

test("lee contactos de un CSV usando la columna formateada de teléfono", async () => {  const csv = [ENCABEZADOS, ...FILAS]
    .map((fila) => fila.map((valor) => valor ?? "").join(";"))
    .join("\r\n");

  const resultado = await leerContactos(Buffer.from(csv, "utf8"));
  const porCodigo = new Map(resultado.contactos.map((c) => [c.nro_cliente, c]));

  assert.equal(resultado.formato, "csv");
  assert.equal(porCodigo.get(52795).telefono, "5492346654584");
  assert.equal(porCodigo.get(4345).email, null, "el CSV no trae la columna normalizada");
});
