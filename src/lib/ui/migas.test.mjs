import assert from "node:assert/strict";
import test from "node:test";

import { migasDePan, moduloActual } from "./migas.mjs";

const MODULOS = [
  {
    id: "clientes",
    href: "/clientes",
    title: "Directorio de clientes",
    detalle: "Cliente",
  },
  {
    id: "lotes",
    href: "/lotes",
    title: "Lotes de carga y comprobantes",
    detalle: "Lote",
  },
];

test("la raíz de un módulo son dos migas", () => {
  assert.deepEqual(migasDePan("/clientes", MODULOS), [
    { label: "Sistema" },
    { label: "Directorio de clientes", href: "/clientes" },
  ]);
});

test("una subruta agrega la miga del detalle", () => {
  assert.deepEqual(migasDePan("/clientes/4345", MODULOS), [
    { label: "Sistema" },
    { label: "Directorio de clientes", href: "/clientes" },
    { label: "Cliente #4345" },
  ]);
});

test("el prefijo del detalle sale del módulo", () => {
  const migas = migasDePan("/lotes/12", MODULOS);

  assert.deepEqual(migas.at(-1), { label: "Lote #12" });
});

test("una barra final no agrega una miga vacía", () => {
  assert.deepEqual(migasDePan("/clientes/4345/", MODULOS), [
    { label: "Sistema" },
    { label: "Directorio de clientes", href: "/clientes" },
    { label: "Cliente #4345" },
  ]);
});

test("una ruta desconocida cae al primer módulo sin inventar detalle", () => {
  assert.deepEqual(migasDePan("/desconocido", MODULOS), [
    { label: "Sistema" },
    { label: "Directorio de clientes", href: "/clientes" },
  ]);
});

test("una subruta profunda conserva los segmentos siguientes", () => {
  assert.deepEqual(migasDePan("/clientes/4345/comprobantes", MODULOS), [
    { label: "Sistema" },
    { label: "Directorio de clientes", href: "/clientes" },
    { label: "Cliente #4345" },
    { label: "comprobantes" },
  ]);
});

test("sin módulos no hay migas", () => {
  assert.deepEqual(migasDePan("/clientes", []), []);
  assert.equal(moduloActual("/clientes", []), null);
});

test("moduloActual reconoce la raíz y sus subrutas", () => {
  assert.equal(moduloActual("/clientes", MODULOS).id, "clientes");
  assert.equal(moduloActual("/clientes/4345", MODULOS).id, "clientes");
  assert.equal(moduloActual("/lotes/12", MODULOS).id, "lotes");
  assert.equal(moduloActual("/otra", MODULOS).id, "clientes");
});
