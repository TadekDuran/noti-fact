import test from "node:test";
import assert from "node:assert/strict";

import {
  normalizarFilas,
  parsearImporte,
  parsearFecha,
  normalizarCuit,
} from "./planilla.mjs";

function fila(overrides = {}) {
  return {
    codigo: "FEA",
    comprobante: "Factura A Electronica",
    numero: "97213",
    cliente: "91",
    razon_social: "AUSTRAL TECH S.A.",
    fecha: new Date(Date.UTC(2026, 10, 18)),
    vencimiento: new Date(Date.UTC(2026, 11, 3)),
    pago: null,
    anulacion: null,
    estado: "PEN",
    condicion_venta: "15 Dias FF",
    letra: "A",
    moneda: "PES",
    total: 31169.98,
    saldo: 31169.98,
    cuit: "30663738948",
    ...overrides,
  };
}

test("una fila pendiente válida queda notificable", () => {
  const { validas, rechazadas } = normalizarFilas([fila()]);

  assert.equal(rechazadas.length, 0);
  assert.equal(validas.length, 1);

  const c = validas[0];
  assert.equal(c.codigo, "FEA");
  assert.equal(c.numero, 97213);
  assert.equal(c.cliente_codigo, "91");
  assert.equal(c.cuit, "30663738948");
  assert.equal(c.fecha, "2026-11-18");
  assert.equal(c.fecha_vencimiento, "2026-12-03");
  assert.equal(c.total, 31169.98);
  assert.equal(c.saldo, 31169.98);
  assert.equal(c.notificable, true);
  assert.equal(c.motivo_no_notificable, null);
  assert.equal(c.es_nota_credito, false);
});

test("una fila válida que no corresponde notificar se guarda igual", () => {
  const casos = [
    { overrides: { estado: "PAG" }, motivo: "estado_no_pendiente" },
    { overrides: { saldo: 0 }, motivo: "saldo_cero" },
    { overrides: { anulacion: new Date(Date.UTC(2026, 10, 20)) }, motivo: "anulado" },
  ];

  for (const { overrides, motivo } of casos) {
    const { validas, rechazadas } = normalizarFilas([fila(overrides)]);
    assert.equal(rechazadas.length, 0, motivo);
    assert.equal(validas[0].notificable, false, motivo);
    assert.equal(validas[0].motivo_no_notificable, motivo);
  }
});

test("el CUIT no decide si se notifica: hay deudores reales sin CUIT y con 10000000", () => {
  // Dato real del export: 15 filas sin CUIT y 27 con 10000000, todas de
  // clientes con nombre (FERRETERIA NEREO, MICROTANK, CONSTRUCTORA BD…).
  // Filtrar por CUIT descartaría 42 comprobantes cobrables.
  for (const cuit of [null, "", "10000000", "0"]) {
    const { validas } = normalizarFilas([fila({ cuit })]);
    assert.equal(validas[0].notificable, true, `CUIT ${JSON.stringify(cuit)}`);
    assert.equal(validas[0].motivo_no_notificable, null);
  }
});

test("la fecha de pago no se usa como señal de pago", () => {
  // 109 de 146 filas traen fecha de pago y siguen pendientes con saldo:
  // es una fecha prevista, no la constancia de un pago.
  const { validas } = normalizarFilas([
    fila({ pago: new Date(Date.UTC(2026, 11, 3)), saldo: 31169.98 }),
  ]);

  assert.equal(validas[0].notificable, true);
});

test("una nota de crédito con saldo negativo sigue siendo notificable", () => {
  const { validas } = normalizarFilas([
    fila({ codigo: "CEA", numero: 14068, total: -42252.79, saldo: -42252.79 }),
  ]);

  assert.equal(validas[0].es_nota_credito, true);
  assert.equal(validas[0].saldo, -42252.79);
  assert.equal(validas[0].notificable, true);
});

test("las filas malformadas se rechazan con un motivo, sin abortar el resto", () => {
  const { validas, rechazadas } = normalizarFilas([
    fila(),
    fila({ numero: null }),
    fila({ codigo: "ZZZ" }),
    fila({ razon_social: "   " }),
    fila({ total: "no es un importe" }),
    fila({ fecha: "31/02/2026" }),
    fila({ estado: "" }),
    fila({ cliente: "" }),
  ]);

  assert.equal(validas.length, 1);
  assert.equal(rechazadas.length, 7);

  const motivos = rechazadas.map((r) => r.motivo);
  assert.deepEqual(motivos, [
    "numero_invalido",
    "codigo_desconocido",
    "razon_social_vacia",
    "total_invalido",
    "fecha_invalida",
    "estado_vacio",
    "cliente_vacio",
  ]);
});

test("un nro de cliente no numérico se rechaza con cliente_invalido", () => {
  const { validas, rechazadas } = normalizarFilas([fila({ cliente: "ABC-1" })]);

  assert.equal(validas.length, 0);
  assert.equal(rechazadas.length, 1);
  assert.equal(rechazadas[0].motivo, "cliente_invalido");
});

test("parsearImporte acepta números y los dos formatos de miles", () => {
  assert.equal(parsearImporte(31169.98), 31169.98);
  assert.equal(parsearImporte("31.169,98"), 31169.98);
  assert.equal(parsearImporte("31,169.98"), 31169.98);
  assert.equal(parsearImporte("$ 31.169,98"), 31169.98);
  assert.equal(parsearImporte("-42.252,79"), -42252.79);
  assert.equal(parsearImporte("0"), 0);
  assert.equal(parsearImporte(""), null);
  assert.equal(parsearImporte("abc"), null);
});

test("parsearFecha acepta Date, serial de Excel y texto", () => {
  assert.equal(parsearFecha(new Date(Date.UTC(2026, 10, 18))), "2026-11-18");
  assert.equal(parsearFecha("2026-11-18"), "2026-11-18");
  assert.equal(parsearFecha("18/11/2026"), "2026-11-18");
  assert.equal(parsearFecha("3/12/26"), "2026-12-03");
  assert.equal(parsearFecha(46344), "2026-11-18");
  assert.equal(parsearFecha(""), null);
  assert.equal(parsearFecha("31/02/2026"), null);
});

test("normalizarCuit deja solo dígitos y detecta el genérico", () => {
  assert.equal(normalizarCuit("30-66373894-8"), "30663738948");
  assert.equal(normalizarCuit(30663738948), "30663738948");
  assert.equal(normalizarCuit(" 30.663.738.948 "), "30663738948");
  assert.equal(normalizarCuit(10000000), "10000000");
  assert.equal(normalizarCuit(""), null);
  assert.equal(normalizarCuit("123"), null);
});
