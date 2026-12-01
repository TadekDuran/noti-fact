import assert from "node:assert/strict";
import test from "node:test";

import { MAX_BYTES, prepararAdjuntos } from "./adjuntos.mjs";

function bytesDe(texto) {
  const codificado = new TextEncoder().encode(texto);
  return codificado.buffer.slice(
    codificado.byteOffset,
    codificado.byteOffset + codificado.byteLength,
  );
}

/** Descargador de mentira: un mapa path → texto, sin red. */
function descargador(mapa) {
  const llamadas = [];

  return {
    llamadas,
    async descargarPdf(ruta) {
      llamadas.push(ruta);
      if (!(ruta in mapa)) return null;
      return { datos: bytesDe(mapa[ruta]) };
    },
  };
}

function entrada(overrides = {}) {
  return {
    id: 1,
    codigo: "FEA",
    numero: 97213,
    letra: "A",
    pdf_path: "FEA/97213.pdf",
    ...overrides,
  };
}

test("convierte el PDF a base64 con un nombre previsible", async () => {
  const { descargarPdf } = descargador({ "FEA/97213.pdf": "hola" });

  const { adjuntos, incluidas } = await prepararAdjuntos([entrada()], {
    descargarPdf,
  });

  assert.deepEqual(adjuntos, [
    { filename: "FEA-97213.pdf", content: "aG9sYQ==" },
  ]);
  assert.deepEqual(incluidas, [1]);
});

test("suma los bytes crudos descargados", async () => {
  const { descargarPdf } = descargador({ "FEA/97213.pdf": "hola" });

  const { bytes } = await prepararAdjuntos([entrada()], { descargarPdf });

  assert.equal(bytes, 4);
});

test("descarga una sola vez el mismo path y lo incluye para cada entrada", async () => {
  const descarga = descargador({ "FEA/97213.pdf": "hola" });

  const { adjuntos, incluidas } = await prepararAdjuntos(
    [entrada({ id: 1 }), entrada({ id: 2 })],
    { descargarPdf: descarga.descargarPdf },
  );

  assert.equal(descarga.llamadas.length, 1);
  assert.equal(adjuntos.length, 1);
  assert.deepEqual(incluidas, [1, 2]);
});

test("una entrada sin pdf_path no se descarga y queda informada", async () => {
  const descarga = descargador({});

  const { adjuntos, incluidas, sinPdf } = await prepararAdjuntos(
    [entrada({ id: 7, pdf_path: null })],
    { descargarPdf: descarga.descargarPdf },
  );

  assert.deepEqual(adjuntos, []);
  assert.deepEqual(incluidas, []);
  assert.deepEqual(sinPdf, [7]);
  assert.equal(descarga.llamadas.length, 0);
});

test("un PDF que ya no está en Storage queda como faltante, no rompe", async () => {
  const descarga = descargador({});

  const { adjuntos, incluidas, sinPdf } = await prepararAdjuntos(
    [entrada({ id: 3 })],
    { descargarPdf: descarga.descargarPdf },
  );

  assert.deepEqual(adjuntos, []);
  assert.deepEqual(incluidas, []);
  assert.deepEqual(sinPdf, [3]);
});

test("mezcla de comprobantes: adjunta los que tienen PDF e informa el resto", async () => {
  const descarga = descargador({ "FEA/97213.pdf": "hola" });

  const { adjuntos, incluidas, sinPdf } = await prepararAdjuntos(
    [
      entrada({ id: 1, pdf_path: "FEA/97213.pdf" }),
      entrada({ id: 2, codigo: "CEA", numero: 14068, pdf_path: null }),
    ],
    { descargarPdf: descarga.descargarPdf },
  );

  assert.equal(adjuntos.length, 1);
  assert.deepEqual(incluidas, [1]);
  assert.deepEqual(sinPdf, [2]);
});

test("avisa cuando los adjuntos pasan el tope", async () => {
  const descarga = descargador({ "FEA/97213.pdf": "demasiado" });

  const resultado = await prepararAdjuntos([entrada()], {
    descargarPdf: descarga.descargarPdf,
    maxBytes: 4,
  });

  assert.equal(resultado.excedeTamano, true);
  assert.equal(resultado.bytes, 9);
});

test("no marca exceso cuando entra justo en el tope", async () => {
  const descarga = descargador({ "FEA/97213.pdf": "hola" });

  const resultado = await prepararAdjuntos([entrada()], {
    descargarPdf: descarga.descargarPdf,
    maxBytes: 4,
  });

  assert.equal(resultado.excedeTamano, false);
});

test("el tope por defecto deja margen para el límite de 40 MB de Resend", async () => {
  assert.ok(MAX_BYTES > 0);
  assert.ok((MAX_BYTES * 4) / 3 < 40 * 1024 * 1024);
});

test("un código raro no produce un nombre de archivo inseguro", async () => {
  const descarga = descargador({ "raro/1.pdf": "hola" });

  const { adjuntos } = await prepararAdjuntos(
    [entrada({ codigo: "../FEA/", numero: 1, pdf_path: "raro/1.pdf" })],
    { descargarPdf: descarga.descargarPdf },
  );

  assert.equal(adjuntos[0].filename, "FEA-1.pdf");
  assert.doesNotMatch(adjuntos[0].filename, /[/\\]/);
});

test("no muta las entradas recibidas", async () => {
  const descarga = descargador({ "FEA/97213.pdf": "hola" });
  const original = entrada();
  const copia = { ...original };

  await prepararAdjuntos([original], { descargarPdf: descarga.descargarPdf });

  assert.deepEqual(original, copia);
});
