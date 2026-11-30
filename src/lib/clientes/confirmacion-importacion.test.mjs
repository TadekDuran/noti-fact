import test from "node:test";
import assert from "node:assert/strict";

import { mensajeConfirmacionImportacion } from "./importacion.mjs";

test("resume nuevos y actualizados antes de importar", () => {
  const { mensaje, puedeImportar } = mensajeConfirmacionImportacion({
    nuevos: 3,
    actualizados: 5,
  });

  assert.equal(puedeImportar, true);
  assert.equal(
    mensaje,
    "Se van a crear 3 cliente(s) nuevo(s) y actualizar 5 existente(s).",
  );
});

test("una planilla solo con altas no habla de actualizaciones", () => {
  const { mensaje, puedeImportar } = mensajeConfirmacionImportacion({
    nuevos: 2,
    actualizados: 0,
  });

  assert.equal(puedeImportar, true);
  assert.equal(mensaje, "Se van a crear 2 cliente(s) nuevo(s).");
  assert.doesNotMatch(mensaje, /actualizar/);
});

test("una planilla solo con cambios no habla de altas", () => {
  const { mensaje, puedeImportar } = mensajeConfirmacionImportacion({
    nuevos: 0,
    actualizados: 4,
  });

  assert.equal(puedeImportar, true);
  assert.equal(mensaje, "Se van a actualizar 4 cliente(s) existente(s).");
  assert.doesNotMatch(mensaje, /crear/);
});

test("sin altas ni cambios no hay nada que confirmar", () => {
  const { mensaje, puedeImportar } = mensajeConfirmacionImportacion({
    nuevos: 0,
    actualizados: 0,
    sinCambios: 50,
  });

  assert.equal(puedeImportar, false);
  assert.match(mensaje, /al día/);
});

test("si todas las filas fueron rechazadas no dice que están al día", () => {
  const { mensaje, puedeImportar } = mensajeConfirmacionImportacion({
    nuevos: 0,
    actualizados: 0,
    sinCambios: 0,
    rechazados: [{ fila: 2 }, { fila: 5 }],
  });

  assert.equal(puedeImportar, false);
  assert.match(mensaje, /rechazada/);
  assert.doesNotMatch(mensaje, /al día/);
});

test("filas rechazadas con clientes válidos sin cambios siguen al día", () => {
  const { mensaje, puedeImportar } = mensajeConfirmacionImportacion({
    nuevos: 0,
    actualizados: 0,
    sinCambios: 10,
    rechazados: [{ fila: 2 }],
  });

  assert.equal(puedeImportar, false);
  assert.match(mensaje, /al día/);
});

test("una respuesta incompleta no imprime NaN", () => {
  const { mensaje, puedeImportar } = mensajeConfirmacionImportacion();

  assert.equal(puedeImportar, false);
  assert.doesNotMatch(mensaje, /NaN|undefined/);
});
