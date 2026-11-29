import assert from "node:assert/strict";
import test from "node:test";

import { mapearEntrada, resumirEntradas } from "./vista.mjs";

function fila(overrides = {}) {
  return {
    id: 1,
    lote_id: 12,
    nro_cliente: 10001,
    razon_social: "AUSTRAL TECH S.A.",
    fecha: "2026-11-20",
    codigo: "FEA",
    numero: 1,
    letra: "A",
    fecha_vencimiento: "2026-12-20",
    estado: "pendiente",
    pdf_cargado: true,
    pdf_path: "FEA/1.pdf",
    notificado_at: null,
    created_at: "2026-11-29T12:00:00Z",
    ...overrides,
  };
}

const contactos = new Map([
  ["10001", { emails: ["austral@example.com"], telefonos: ["5491151022658"] }],
]);

test("mapearEntrada agrega el contacto y no expone saldo ni total", () => {
  const entrada = mapearEntrada(fila(), contactos);

  assert.equal(entrada.id, 1);
  assert.equal(entrada.nro_cliente, 10001);
  assert.equal(entrada.email, "austral@example.com");
  assert.deepEqual(entrada.telefonos, ["5491151022658"]);
  assert.equal(entrada.pdf_cargado, true);
  assert.equal(entrada.pdf_path, "FEA/1.pdf");
  assert.equal(entrada.estado, "pendiente");
  assert.equal("saldo" in entrada, false);
  assert.equal("total" in entrada, false);
});

test("mapearEntrada tolera un cliente sin contacto", () => {
  const entrada = mapearEntrada(fila({ nro_cliente: 99999 }), contactos);

  assert.equal(entrada.email, null);
  assert.deepEqual(entrada.telefonos, []);
});

test("mapearEntrada deriva pdf_cargado desde pdf_path si falta la columna", () => {
  const conPdf = fila({ pdf_cargado: undefined, pdf_path: "FEA/1.pdf" });
  const sinPdf = fila({ pdf_cargado: undefined, pdf_path: null });

  assert.equal(mapearEntrada(conPdf, contactos).pdf_cargado, true);
  assert.equal(mapearEntrada(sinPdf, contactos).pdf_cargado, false);
});

test("resumirEntradas cuenta pendientes y notificadas por nro_cliente", () => {
  const filas = [
    fila({ id: 1, nro_cliente: 10001, estado: "pendiente" }),
    fila({ id: 2, nro_cliente: 10001, estado: "pendiente", codigo: "CEA", numero: 2 }),
    fila({
      id: 3,
      nro_cliente: 10001,
      estado: "notificado",
      codigo: "FEA",
      numero: 3,
      notificado_at: "2026-11-29T13:00:00Z",
    }),
    fila({
      id: 4,
      nro_cliente: 10002,
      razon_social: "OTRO CLIENTE",
      estado: "pendiente",
      codigo: "FEB",
      numero: 4,
    }),
  ];

  const resumen = resumirEntradas(filas, contactos);

  assert.equal(resumen.total, 4);
  assert.equal(resumen.pendientes, 3);
  assert.equal(resumen.notificadas, 1);
  assert.equal(resumen.porCliente.length, 2);

  assert.deepEqual(resumen.porCliente[0], {
    nro_cliente: 10001,
    razon_social: "AUSTRAL TECH S.A.",
    email: "austral@example.com",
    telefonos: ["5491151022658"],
    entradas: 3,
    pendientes: 2,
    notificadas: 1,
  });
  assert.deepEqual(resumen.porCliente[1], {
    nro_cliente: 10002,
    razon_social: "OTRO CLIENTE",
    email: null,
    telefonos: [],
    entradas: 1,
    pendientes: 1,
    notificadas: 0,
  });
  assert.equal("saldoPendiente" in resumen.porCliente[0], false);
});

test("resumirEntradas con una lista vacía devuelve todo en cero", () => {
  const resumen = resumirEntradas([], contactos);

  assert.deepEqual(resumen, {
    total: 0,
    pendientes: 0,
    notificadas: 0,
    porCliente: [],
  });
});
