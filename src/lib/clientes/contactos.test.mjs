import assert from "node:assert/strict";
import test from "node:test";

import XLSX from "@e965/xlsx";

import {
  actualizarLista,
  cambiaContacto,
  combinarContacto,
  leerContactos,
  normalizarEmail,
  normalizarEmails,
  normalizarTelefono,
  normalizarTelefonos,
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
    emails: ["finanzas@rossiequipamientos.com.ar"],
  });

  assert.deepEqual(porCodigo.get(4345), {
    nro_cliente: 4345,
    razon_social: "OXIMETAL SACFEI",
    telefono: null,
    emails: [
      "monica.romeo@oximetal.com.ar",
      "contaduria@oximetal.com.ar",
    ],
  });

  assert.deepEqual(porCodigo.get(77777), {
    nro_cliente: 77777,
    razon_social: "SOLO NOMBRE",
    telefono: null,
    emails: [],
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

test("actualizarLista reemplaza lo guardado cuando el archivo trae valores", () => {
  // El caso que reportó el cliente: el correo cambió, el viejo no debe quedar.
  assert.deepEqual(
    actualizarLista(["viejo@agua.com"], ["nuevo@agua.com"]),
    ["nuevo@agua.com"],
  );
  assert.deepEqual(actualizarLista(["a", "b"], ["c"]), ["c"]);
});

test("actualizarLista no duplica cuando el archivo repite lo que ya estaba", () => {
  assert.deepEqual(actualizarLista(["a@b.com"], ["a@b.com"]), ["a@b.com"]);
});

test("actualizarLista conserva lo guardado cuando el archivo no trae nada", () => {
  assert.deepEqual(actualizarLista(["a@b.com"], []), ["a@b.com"]);
  assert.deepEqual(actualizarLista(["a@b.com"], undefined), ["a@b.com"]);
});

test("actualizarLista acepta un alta sin datos previos", () => {
  assert.deepEqual(actualizarLista([], ["a@b.com"]), ["a@b.com"]);
  assert.deepEqual(actualizarLista(undefined, ["a@b.com"]), ["a@b.com"]);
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
  assert.deepEqual(
    porCodigo.get(4345).emails,
    [],
    "el CSV no trae la columna normalizada",
  );
});

test("una columna de correo acepta varios emails separados por coma", async () => {
  const contacto = await leerContactoUnico([
    ["nro cliente", "nombre", "Email 1"],
    [1, "AGUA Y TECNOLOGIA S.A.", "a@agua.com, b@agua.com; c@agua.com"],
  ]);

  assert.deepEqual(contacto.emails, [
    "a@agua.com",
    "b@agua.com",
    "c@agua.com",
  ]);
});

test("lee n columnas Email 1..n en el orden del encabezado", async () => {
  const contacto = await leerContactoUnico([
    ["nro cliente", "nombre", "Email 1", "Email 2", "Email 3", "Email 4"],
    [
      1,
      "AGUA Y TECNOLOGIA S.A.",
      "a@agua.com",
      "b@agua.com",
      "c@agua.com",
      "d@agua.com",
    ],
  ]);

  assert.deepEqual(contacto.emails, [
    "a@agua.com",
    "b@agua.com",
    "c@agua.com",
    "d@agua.com",
  ]);
});

test("combina una columna con comas y varias columnas Email n", async () => {
  const contacto = await leerContactoUnico([
    ["nro cliente", "nombre", "Email 1", "Email 2"],
    [1, "AGUA Y TECNOLOGIA S.A.", "a@agua.com, b@agua.com", "c@agua.com, a@agua.com"],
  ]);

  assert.deepEqual(contacto.emails, [
    "a@agua.com",
    "b@agua.com",
    "c@agua.com",
  ]);
});

test("un email inválido dentro de la lista no descarta los válidos", async () => {
  const libro = utils.book_new();
  utils.book_append_sheet(
    libro,
    utils.aoa_to_sheet([
      ["nro cliente", "nombre", "Email 1"],
      [1, "AGUA Y TECNOLOGIA S.A.", "a@agua.com, no-es-mail, b@agua.com"],
    ]),
    "Contactos",
  );

  const resultado = await leerContactos(
    write(libro, { type: "buffer", bookType: "xlsx" }),
  );

  assert.deepEqual(resultado.contactos[0].emails, ["a@agua.com", "b@agua.com"]);
  assert.deepEqual(
    resultado.advertencias.map((a) => [a.campo, a.valor, a.motivo]),
    [["email", "no-es-mail", "email_invalido"]],
  );
});

test("reimporta la columna Correos electrónicos del export propio", async () => {
  const contacto = await leerContactoUnico([
    ["Código cliente", "Razón social", "Correos electrónicos", "Teléfonos"],
    [4345, "OXIMETAL SACFEI", "a@oximetal.com, b@oximetal.com", "5491162500623"],
  ]);

  assert.deepEqual(contacto.emails, [
    "a@oximetal.com",
    "b@oximetal.com",
  ]);
});

test("combinarContacto conserva más de dos correos del archivo", async () => {
  const contacto = await leerContactoUnico([
    ["nro cliente", "nombre", "Email 1"],
    [1, "AGUA Y TECNOLOGIA S.A.", "a@agua.com, b@agua.com, c@agua.com"],
  ]);

  const combinado = combinarContacto(PREVIO_AGUA, contacto);

  assert.deepEqual(combinado.emails, [
    "a@agua.com",
    "b@agua.com",
    "c@agua.com",
  ]);
});

// --- Import de cartera: la planilla reemplaza, no acumula -------------------

async function leerContactoUnico(filas) {
  const libro = utils.book_new();
  utils.book_append_sheet(libro, utils.aoa_to_sheet(filas), "Contactos");

  const { contactos } = await leerContactos(
    write(libro, { type: "buffer", bookType: "xlsx" }),
  );

  assert.equal(contactos.length, 1);
  return contactos[0];
}

const PREVIO_AGUA = {
  razon_social: "AGUA Y TECNOLOGIA S.A.",
  emails: ["viejo@agua.com", "otro@agua.com"],
  telefonos: ["5491100000000"],
};

test("un correo nuevo reemplaza toda la lista guardada", async () => {
  const contacto = await leerContactoUnico([
    ["nro cliente", "nombre", "mail"],
    [1, "AGUA Y TECNOLOGIA S.A.", "nuevo@agua.com"],
  ]);

  const combinado = combinarContacto(PREVIO_AGUA, contacto);

  assert.deepEqual(combinado.emails, ["nuevo@agua.com"]);
  assert.deepEqual(combinado.telefonos, PREVIO_AGUA.telefonos);
});

test("una celda de correo vacía conserva la lista guardada", async () => {
  const contacto = await leerContactoUnico([
    ["nro cliente", "nombre", "mail"],
    [1, "AGUA Y TECNOLOGIA S.A.", null],
  ]);

  assert.deepEqual(
    combinarContacto(PREVIO_AGUA, contacto).emails,
    PREVIO_AGUA.emails,
  );
});

test("una hoja sin columna de correo conserva la lista guardada", async () => {
  const contacto = await leerContactoUnico([
    ["nro cliente", "nombre"],
    [1, "AGUA Y TECNOLOGIA S.A."],
  ]);

  assert.deepEqual(
    combinarContacto(PREVIO_AGUA, contacto).emails,
    PREVIO_AGUA.emails,
  );
});

test("un teléfono nuevo reemplaza la lista sin tocar los correos", async () => {
  const contacto = await leerContactoUnico([
    ["nro cliente", "nombre", "mail", "telefono"],
    [1, "AGUA Y TECNOLOGIA S.A.", null, "+54 9 11 2222-3333"],
  ]);

  const combinado = combinarContacto(PREVIO_AGUA, contacto);

  assert.deepEqual(combinado.emails, PREVIO_AGUA.emails);
  assert.deepEqual(combinado.telefonos, ["5491122223333"]);
});

test("una celda de teléfono vacía conserva la lista guardada", async () => {
  const contacto = await leerContactoUnico([
    ["nro cliente", "nombre", "telefono"],
    [1, "AGUA Y TECNOLOGIA S.A.", null],
  ]);

  assert.deepEqual(
    combinarContacto(PREVIO_AGUA, contacto).telefonos,
    PREVIO_AGUA.telefonos,
  );
});

test("razon_social del archivo reemplaza; si la columna falta, se conserva", async () => {
  const conNombre = await leerContactoUnico([
    ["nro cliente", "nombre"],
    [1, "AGUA Y TECNOLOGIA S.R.L."],
  ]);
  const sinNombre = await leerContactoUnico([
    ["nro cliente", "mail"],
    [1, "nuevo@agua.com"],
  ]);

  assert.equal(
    combinarContacto(PREVIO_AGUA, conNombre).razon_social,
    "AGUA Y TECNOLOGIA S.R.L.",
  );
  assert.equal(
    combinarContacto(PREVIO_AGUA, sinNombre).razon_social,
    PREVIO_AGUA.razon_social,
  );
});

// --- ¿Cambió algo? --------------------------------------------------------

const GUARDADO = {
  razon_social: "AGUA Y TECNOLOGIA S.A.",
  emails: ["viejo@agua.com"],
  telefonos: ["5491100000000"],
};

test("un cliente sin fila previa siempre se escribe", () => {
  assert.equal(cambiaContacto(null, GUARDADO), true);
  assert.equal(
    cambiaContacto(undefined, { razon_social: null, emails: [], telefonos: [] }),
    true,
  );
});

test("un cliente idéntico no cuenta como actualización", () => {
  assert.equal(cambiaContacto(GUARDADO, { ...GUARDADO }), false);
});

test("un correo distinto es un cambio", () => {
  assert.equal(
    cambiaContacto(GUARDADO, { ...GUARDADO, emails: ["nuevo@agua.com"] }),
    true,
  );
});

test("un correo de más es un cambio", () => {
  assert.equal(
    cambiaContacto(GUARDADO, {
      ...GUARDADO,
      emails: ["viejo@agua.com", "otro@agua.com"],
    }),
    true,
  );
});

test("los mismos correos en otro orden son un cambio: el primero es el principal", () => {
  assert.equal(
    cambiaContacto(
      { ...GUARDADO, emails: ["viejo@agua.com", "otro@agua.com"] },
      { ...GUARDADO, emails: ["otro@agua.com", "viejo@agua.com"] },
    ),
    true,
  );
});

test("un teléfono distinto es un cambio", () => {
  assert.equal(
    cambiaContacto(GUARDADO, { ...GUARDADO, telefonos: ["5491122223333"] }),
    true,
  );
});

test("una razón social distinta es un cambio", () => {
  assert.equal(
    cambiaContacto(GUARDADO, { ...GUARDADO, razon_social: "AGUA Y TECNOLOGIA S.R.L." }),
    true,
  );
});

test("listas nulas en la base contra listas vacías del archivo no son un cambio", () => {
  assert.equal(
    cambiaContacto(
      { razon_social: "AGUA", emails: null, telefonos: null },
      { razon_social: "AGUA", emails: [], telefonos: [] },
    ),
    false,
  );
});
