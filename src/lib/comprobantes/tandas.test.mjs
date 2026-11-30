import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { partirEnTandas, MAX_PDFS_POR_TANDA } from "./tandas.mjs";

test("una lista vacía no arma tandas", () => {
  assert.deepEqual(partirEnTandas([], 25), []);
});

test("una lista que entra justo en el tamaño arma una sola tanda", () => {
  const items = Array.from({ length: 25 }, (_, i) => i);

  assert.deepEqual(partirEnTandas(items, 25), [items]);
});

test("un elemento de más arma una segunda tanda con el resto", () => {
  const items = Array.from({ length: 26 }, (_, i) => i);
  const tandas = partirEnTandas(items, 25);

  assert.equal(tandas.length, 2);
  assert.deepEqual(tandas[0], items.slice(0, 25));
  assert.deepEqual(tandas[1], items.slice(25));
});

test("las tandas conservan el orden original y no pierden ni repiten items", () => {
  const items = Array.from({ length: 260 }, (_, i) => `pdf-${i}`);

  const tandas = partirEnTandas(items, MAX_PDFS_POR_TANDA);

  assert.deepEqual(tandas.flat(), items);
  for (const tanda of tandas) {
    assert.ok(tanda.length <= MAX_PDFS_POR_TANDA);
  }
});

test("un tamaño de tanda inválido es un error de programación, no un envío silencioso", () => {
  for (const tamano of [0, -1, 1.5, Number.NaN]) {
    assert.throws(() => partirEnTandas([1, 2, 3], tamano), RangeError);
  }
});

test("la tanda no puede superar el tope que aplica la edge function", async () => {
  // El tope vive en dos lugares: acá (cliente) y en la edge function, que lo
  // defiende por memoria. Si alguien cambia uno solo, este test lo delata.
  const fuente = await readFile(
    new URL("../../../supabase/functions/extract-invoice/index.ts", import.meta.url),
    "utf8",
  );
  const tope = Number(/MAX_ARCHIVOS\s*=\s*(\d+)/.exec(fuente)?.[1]);

  assert.equal(MAX_PDFS_POR_TANDA, tope);
});
