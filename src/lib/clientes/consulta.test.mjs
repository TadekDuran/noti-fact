import assert from "node:assert/strict";
import test from "node:test";

import {
  CAMPOS,
  LIMITE_MAXIMO,
  LIMITE_POR_DEFECTO,
  construirConsulta,
  leerTotal,
  normalizarPaginacion,
  normalizarParametros,
} from "./consulta.mjs";

function parametros(cadena = "") {
  return new URLSearchParams(cadena);
}

test("normalizarParametros aplica los valores por defecto", () => {
  assert.deepEqual(normalizarParametros(parametros()), {
    q: null,
    limite: LIMITE_POR_DEFECTO,
    desplazamiento: 0,
  });
});

test("normalizarParametros recorta la búsqueda y descarta la vacía", () => {
  assert.equal(normalizarParametros(parametros("q=%20%20ana%20%20")).q, "ana");
  assert.equal(normalizarParametros(parametros("q=%20%20%20")).q, null);
});

test("normalizarParametros lee limite y offset", () => {
  assert.deepEqual(normalizarParametros(parametros("limit=10&offset=20")), {
    q: null,
    limite: 10,
    desplazamiento: 20,
  });
  assert.equal(
    normalizarParametros(parametros(`limit=${LIMITE_MAXIMO}`)).limite,
    LIMITE_MAXIMO,
  );
});

test("normalizarParametros rechaza limite y offset inválidos", () => {
  for (const cadena of ["limit=0", "limit=201", "limit=abc", "limit=1.5"]) {
    assert.throws(() => normalizarParametros(parametros(cadena)), /limit/);
  }
  for (const cadena of ["offset=-1", "offset=abc"]) {
    assert.throws(() => normalizarParametros(parametros(cadena)), /offset/);
  }
});

test("construirConsulta pide los campos, ordena por número y pagina", () => {
  assert.equal(
    construirConsulta({ q: null, limite: 10, desplazamiento: 20 }),
    `clientes?select=${CAMPOS}&order=nro_cliente.asc&limit=10&offset=20`,
  );
});

test("construirConsulta busca por razón social cuando la búsqueda no es numérica", () => {
  assert.equal(
    construirConsulta({ q: "ana", limite: 10, desplazamiento: 0 }),
    `clientes?select=${CAMPOS}&order=nro_cliente.asc` +
      "&or=(razon_social.ilike.%22*ana*%22)&limit=10&offset=0",
  );
});

test("construirConsulta también compara el número cuando la búsqueda es numérica", () => {
  assert.equal(
    construirConsulta({ q: "00123", limite: 10, desplazamiento: 0 }),
    `clientes?select=${CAMPOS}&order=nro_cliente.asc` +
      "&or=(nro_cliente.eq.123,razon_social.ilike.%22*00123*%22)&limit=10&offset=0",
  );
});

test("construirConsulta entrecomilla y escapa los caracteres reservados", () => {
  const ruta = construirConsulta({
    q: 'a,b(c)"d',
    limite: 10,
    desplazamiento: 0,
  });

  assert.ok(
    ruta.includes(
      "or=(razon_social.ilike.%22*a%2Cb(c)%5C%22d*%22)",
    ),
    ruta,
  );
});

test("construirConsulta ignora números que no entran en un entero seguro", () => {
  const ruta = construirConsulta({
    q: "999999999999999999999",
    limite: 10,
    desplazamiento: 0,
  });

  assert.ok(!ruta.includes("nro_cliente.eq."), ruta);
});

test("leerTotal toma el total de Content-Range y cae al valor por defecto", () => {
  assert.equal(leerTotal("0-9/42"), 42);
  assert.equal(leerTotal("*/0"), 0);
  assert.equal(leerTotal(null), 0);
  assert.equal(leerTotal("0-9/abc", 7), 7);
  assert.equal(leerTotal(undefined, 7), 7);
});

test("normalizarPaginacion ignora la búsqueda y valida solo limit/offset", () => {
  assert.deepEqual(normalizarPaginacion(parametros("q=ana&limit=5&offset=10")), {
    limite: 5,
    desplazamiento: 10,
  });
  assert.throws(() => normalizarPaginacion(parametros("limit=0")), /limit/);
});
