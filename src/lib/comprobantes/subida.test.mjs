import test from "node:test";
import assert from "node:assert/strict";

import {
  fusionarRutasDeAlmacenamiento,
  seleccionarPdfsParaAlmacenar,
} from "./subida.mjs";

function pdf(name) {
  return { name };
}

function extraido(codigo, numero, overrides = {}) {
  return {
    archivo: `comprobante_${codigo}_${numero}.pdf`,
    codigo,
    numero,
    identificado: true,
    storage_path: null,
    ...overrides,
  };
}

test("solo selecciona los PDFs cuya identidad pidio el lote", () => {
  const pdfs = [pdf("a.pdf"), pdf("b.pdf"), pdf("c.pdf")];
  const identidades = [
    extraido("FEA", 1),
    extraido("FEA", 2),
    extraido("FEA", 3),
  ];

  const seleccion = seleccionarPdfsParaAlmacenar(pdfs, identidades, [
    { codigo: "FEA", numero: 1 },
    { codigo: "FEA", numero: 3 },
  ]);

  assert.deepEqual(
    seleccion.map((archivo) => archivo.name),
    ["a.pdf", "c.pdf"],
  );
});

test("una identidad con dos PDFs no se sube: es ambigua", () => {
  const pdfs = [pdf("a.pdf"), pdf("b.pdf")];
  const identidades = [
    extraido("FEA", 7),
    extraido("FEA", 7),
  ];

  const seleccion = seleccionarPdfsParaAlmacenar(pdfs, identidades, [
    { codigo: "FEA", numero: 7 },
  ]);

  assert.deepEqual(seleccion, []);
});

test("un PDF sin identificar no se sube aunque su posicion exista", () => {
  const pdfs = [pdf("a.pdf")];
  const identidades = [
    extraido("FEA", 1, { identificado: false, codigo: null, numero: null }),
  ];

  const seleccion = seleccionarPdfsParaAlmacenar(pdfs, identidades, [
    { codigo: "FEA", numero: 1 },
  ]);

  assert.deepEqual(seleccion, []);
});

test("sin identidades requeridas no se sube nada", () => {
  const pdfs = [pdf("a.pdf"), pdf("b.pdf")];
  const identidades = [extraido("FEA", 1), extraido("FEA", 2)];

  assert.deepEqual(seleccionarPdfsParaAlmacenar(pdfs, identidades, []), []);
});

test("el numero se compara como entero, no como texto", () => {
  const pdfs = [pdf("a.pdf")];
  const identidades = [extraido("FEA", "00042")];

  const seleccion = seleccionarPdfsParaAlmacenar(pdfs, identidades, [
    { codigo: "FEA", numero: 42 },
  ]);

  assert.equal(seleccion.length, 1);
});

test("fusiona el path de Storage en el archivo de la misma identidad", () => {
  const archivos = [
    extraido("FEA", 1),
    extraido("FEA", 2),
  ];
  const subidos = [
    extraido("FEA", 1, { storage_path: "FEA/1.pdf" }),
    extraido("FEA", 2, { storage_path: "FEA/2.pdf" }),
  ];

  const fusionados = fusionarRutasDeAlmacenamiento(archivos, subidos);

  assert.deepEqual(
    fusionados.map((archivo) => archivo.storage_path),
    ["FEA/1.pdf", "FEA/2.pdf"],
  );
  assert.equal(fusionados[0].codigo, "FEA");
  assert.equal(fusionados[0].identificado, true);
});

test("un archivo que no se pudo subir conserva su identidad sin path", () => {
  const archivos = [extraido("FEA", 1)];

  const fusionados = fusionarRutasDeAlmacenamiento(archivos, [
    extraido("FEA", 1, { identificado: false, storage_path: "sin_identificar/x.pdf" }),
  ]);

  assert.equal(fusionados[0].storage_path, null);
});

test("no toca archivos sin identidad", () => {
  const archivos = [
    extraido("FEA", 1, { identificado: false, codigo: null, numero: null }),
  ];

  const fusionados = fusionarRutasDeAlmacenamiento(archivos, [
    extraido("FEA", 1, { storage_path: "FEA/1.pdf" }),
  ]);

  assert.deepEqual(fusionados, archivos);
});
