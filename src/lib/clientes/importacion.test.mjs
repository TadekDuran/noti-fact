import test from "node:test";
import assert from "node:assert/strict";

import { mensajeImportacion } from "./importacion.mjs";

test("una importación limpia resume nuevos y actualizados", () => {
  const { mensaje, tono } = mensajeImportacion({
    importados: 5,
    nuevos: 2,
    actualizados: 3,
    rechazados: [],
    duplicados: [],
    advertencias: [],
  });

  assert.equal(tono, "positive");
  assert.match(mensaje, /2 nuevo/);
  assert.match(mensaje, /3 actualizado/);
});

test("las filas rechazadas convierten el aviso en advertencia", () => {
  const { mensaje, tono } = mensajeImportacion({
    importados: 5,
    nuevos: 5,
    actualizados: 0,
    rechazados: [{ fila: 4 }, { fila: 9 }],
    duplicados: [],
    advertencias: [],
  });

  assert.equal(tono, "warning");
  assert.match(mensaje, /2 fila\(s\) rechazada\(s\)/);
});

test("si no se importó nadie pero hubo rechazos, lo dice primero", () => {
  const { mensaje, tono } = mensajeImportacion({
    importados: 0,
    nuevos: 0,
    actualizados: 0,
    rechazados: [{ fila: 2 }],
    duplicados: [],
    advertencias: [],
  });

  assert.equal(tono, "warning");
  assert.match(mensaje, /No se importó ningún cliente/);
  assert.match(mensaje, /1 fila\(s\) rechazada\(s\)/);
});

test("los duplicados y las advertencias del archivo se cuentan", () => {
  const { mensaje, tono } = mensajeImportacion({
    importados: 4,
    nuevos: 4,
    actualizados: 0,
    rechazados: [],
    duplicados: [{ nro_cliente: 91, cantidad: 2 }],
    advertencias: [{ fila: 3 }, { fila: 7 }],
  });

  assert.equal(tono, "warning");
  assert.match(mensaje, /1 código\(s\) duplicado\(s\)/);
  assert.match(mensaje, /2 advertencia\(s\)/);
});

test("una planilla sin clientes no inventa un éxito", () => {
  const { mensaje, tono } = mensajeImportacion({
    importados: 0,
    nuevos: 0,
    actualizados: 0,
    rechazados: [],
    duplicados: [],
    advertencias: [],
  });

  assert.equal(tono, "warning");
  assert.match(mensaje, /no traía clientes/i);
});

test("una respuesta incompleta no imprime NaN", () => {
  const { mensaje } = mensajeImportacion();

  assert.doesNotMatch(mensaje, /NaN|undefined/);
});

test("una planilla con todo igual no reporta actualizaciones", () => {
  const { mensaje, tono } = mensajeImportacion({
    importados: 0,
    nuevos: 0,
    actualizados: 0,
    sinCambios: 50,
    filas: 50,
    rechazados: [],
    duplicados: [],
    advertencias: [],
  });

  assert.equal(tono, "neutral");
  assert.match(mensaje, /sin cambios/i);
  assert.doesNotMatch(mensaje, /actualizado/);
});

test("los clientes sin cambios no se cuelan en el resumen de cambios", () => {
  const { mensaje, tono } = mensajeImportacion({
    importados: 2,
    nuevos: 1,
    actualizados: 1,
    sinCambios: 48,
    filas: 50,
    rechazados: [],
    duplicados: [],
    advertencias: [],
  });

  assert.equal(tono, "positive");
  assert.match(mensaje, /1 actualizado/);
  assert.doesNotMatch(mensaje, /48/);
});

test("una planilla sin cambios con advertencias no las esconde", () => {
  const { mensaje, tono } = mensajeImportacion({
    importados: 0,
    nuevos: 0,
    actualizados: 0,
    sinCambios: 12,
    filas: 12,
    rechazados: [],
    duplicados: [],
    advertencias: [{ fila: 3 }, { fila: 8 }],
  });

  assert.equal(tono, "warning");
  assert.match(mensaje, /sin cambios/i);
  assert.match(mensaje, /2 advertencia\(s\)/);
});
