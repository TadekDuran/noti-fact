import assert from "node:assert/strict";
import test from "node:test";

import { posicionMenu } from "./menu.mjs";

const VENTANA = { anchoVentana: 1200, altoVentana: 800, ancho: 184, alto: 84 };

test("el menú abre debajo del botón, alineado a su derecha", () => {
  assert.deepEqual(
    posicionMenu(
      { top: 100, bottom: 128, right: 600, left: 560 },
      VENTANA,
    ),
    { top: 132, left: 416 },
  );
});

test("sin espacio abajo, el menú abre arriba del botón", () => {
  assert.deepEqual(
    posicionMenu(
      { top: 760, bottom: 788, right: 600, left: 560 },
      VENTANA,
    ),
    { top: 672, left: 416 },
  );
});

test("cerca del borde derecho, el menú se corre hacia adentro", () => {
  assert.deepEqual(
    posicionMenu(
      { top: 100, bottom: 128, right: 1196, left: 1156 },
      VENTANA,
    ),
    { top: 132, left: 1008 },
  );
});

test("cerca del borde izquierdo, el menú no se sale de la ventana", () => {
  assert.deepEqual(
    posicionMenu(
      { top: 100, bottom: 128, right: 20, left: 0 },
      VENTANA,
    ),
    { top: 132, left: 8 },
  );
});

test("un botón casi fuera de la ventana no empuja el menú fuera de arriba", () => {
  assert.deepEqual(
    posicionMenu(
      { top: 2, bottom: 30, right: 600, left: 560 },
      { ...VENTANA, altoVentana: 60 },
    ),
    { top: 8, left: 416 },
  );
});
