import test from "node:test";
import assert from "node:assert/strict";

import {
  mapearLogLote,
  mapearPdfExtraido,
  tipoDeComprobante,
} from "./vista.mjs";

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
    loteId: 2,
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

test("tipoDeComprobante distingue factura, nota de crédito y nota de débito", () => {
  assert.equal(tipoDeComprobante("FEA"), "Factura");
  assert.equal(tipoDeComprobante("FEB"), "Factura");
  assert.equal(tipoDeComprobante("FCN"), "Factura");
  assert.equal(tipoDeComprobante("CEA"), "Nota de crédito");
  assert.equal(tipoDeComprobante("CEB"), "Nota de crédito");
  assert.equal(tipoDeComprobante("CNN"), "Nota de crédito");
  assert.equal(tipoDeComprobante("NC"), "Nota de crédito");
  assert.equal(tipoDeComprobante("DEA"), "Nota de débito");
  assert.equal(tipoDeComprobante("ND"), "Nota de débito");
  assert.equal(tipoDeComprobante("ANT"), "Anticipo");
  assert.equal(tipoDeComprobante(null), "Comprobante");
});

test("mapearPdfExtraido traduce un PDF identificado de /api/extract", () => {
  const pdf = mapearPdfExtraido({
    original_filename: "fac_prueba_1_97213.pdf",
    codigo: "FEA",
    numero: 97213,
    identidad: "FEA 97213",
    cliente: "AUSTRAL TECH S.A.",
    storage_path: "FEA/97213.pdf",
    identificado: true,
    motivo: null,
    error: null,
  });

  assert.deepEqual(pdf, {
    archivo: "fac_prueba_1_97213.pdf",
    identidad: "FEA 97213",
    tipo: "Factura",
    cliente: "AUSTRAL TECH S.A.",
    storagePath: "FEA/97213.pdf",
    estado: "identificado",
    detalle: null,
  });
});

test("mapearPdfExtraido marca en revisión o error cuando no se identifica", () => {
  const enRevision = mapearPdfExtraido({
    original_filename: "raro.pdf",
    codigo: null,
    numero: null,
    identificado: false,
    motivo: "sin_identidad: no se encontró CODIGO / NRO en el PDF",
    error: null,
  });

  assert.equal(enRevision.estado, "revision");
  assert.match(enRevision.detalle, /sin_identidad/);

  const conError = mapearPdfExtraido({
    original_filename: "roto.pdf",
    identificado: false,
    error: "No se pudo leer el PDF",
  });

  assert.equal(conError.estado, "error");
  assert.equal(conError.detalle, "No se pudo leer el PDF");
});

test("loteId queda nulo sin id y numérico cuando la fila lo trae", () => {
  assert.equal(mapearLogLote({}).loteId, null);
  assert.equal(mapearLogLote({ id: null }).loteId, null);
  assert.equal(mapearLogLote({ id: 7 }).loteId, 7);
});

test("loteId no altera el resto de la forma", () => {
  const { loteId, ...resto } = mapearLogLote({
    id: 2,
    archivo: "a.xlsx",
    resumen: { comprobantes: 1 },
  });

  assert.equal(loteId, 2);
  assert.deepEqual(resto, {
    id: "Lote #2",
    archivo: "a.xlsx",
    registros: 1,
    usuario: "—",
    creadoEn: null,
  });
});
