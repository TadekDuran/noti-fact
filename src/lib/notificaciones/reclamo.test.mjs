import assert from "node:assert/strict";
import test from "node:test";

import {
  MINUTOS_EN_CURSO,
  RECLAMO,
  cerrarEnvio,
  reclamarEnvio,
} from "./reclamo.mjs";

function respuesta(filas) {
  return {
    async json() {
      return filas;
    },
  };
}

function conflicto() {
  return new Error('Supabase respondió 409: {"code":"23505"}');
}

/**
 * `pedir` de mentira: registra cada llamada y delega en `manejar`, que decide
 * qué responde o qué lanza. Las carreras se simulan desde ahí.
 */
function pedirFalso(manejar) {
  const llamadas = [];

  return {
    llamadas,
    pedir(ruta, opciones = {}) {
      llamadas.push({ ruta, opciones });
      return manejar({ ruta, opciones, llamada: llamadas.length });
    },
  };
}

const CAMPOS =
  "id,lote_id,nro_cliente,canal,destino,estado,motivo,proveedor_id,entradas,intentos,error,updated_at";

function insertado({ ruta, opciones }, id = 9) {
  assert.equal(ruta, `notificaciones?select=${CAMPOS}`, "debe insertar");
  assert.equal(opciones.method, "POST");
  return respuesta([{ id }]);
}

const ahora = new Date("2026-12-01T12:00:00.000Z");

function datos(overrides = {}) {
  return {
    loteId: 7,
    nroCliente: 4345,
    canal: "email",
    destino: "contacto@austral.com",
    entradas: 2,
    ...overrides,
  };
}

function fila(overrides = {}) {
  return {
    id: 9,
    lote_id: 7,
    nro_cliente: 4345,
    canal: "email",
    destino: "contacto@austral.com",
    estado: "error",
    motivo: "proveedor_error",
    proveedor_id: null,
    entradas: 2,
    intentos: 1,
    error: "boom",
    updated_at: "2026-12-01T11:00:00.000Z",
    ...overrides,
  };
}

test("inserta la fila en en_curso y se queda con el envío", async () => {
  const falso = pedirFalso((llamada) => insertado(llamada, 42));

  const resultado = await reclamarEnvio(datos(), {
    pedir: falso.pedir,
    ahora,
  });

  assert.deepEqual(resultado, { reclamada: true, id: 42 });
  assert.equal(falso.llamadas.length, 1);
});

test("el insert nace en en_curso con el destino y la cantidad de adjuntos", async () => {
  const falso = pedirFalso((llamada) => insertado(llamada));

  await reclamarEnvio(datos(), { pedir: falso.pedir, ahora });

  const cuerpo = JSON.parse(falso.llamadas[0].opciones.body);
  assert.equal(cuerpo.estado, "en_curso");
  assert.equal(cuerpo.lote_id, 7);
  assert.equal(cuerpo.nro_cliente, 4345);
  assert.equal(cuerpo.canal, "email");
  assert.equal(cuerpo.destino, "contacto@austral.com");
  assert.equal(cuerpo.entradas, 2);
  assert.equal(cuerpo.intentos, 1);
  assert.equal(cuerpo.updated_at, ahora.toISOString());
});

test("un envío ya aceptado no se repite", async () => {
  const falso = pedirFalso(({ ruta, opciones }) => {
    if (opciones.method === "POST") throw conflicto();
    assert.match(ruta, /limit=1/);
    return respuesta([fila({ estado: "enviado", proveedor_id: "re_1" })]);
  });

  const resultado = await reclamarEnvio(datos(), {
    pedir: falso.pedir,
    ahora,
  });

  assert.deepEqual(resultado, {
    reclamada: false,
    motivo: RECLAMO.YA_NOTIFICADO,
  });
  assert.equal(falso.llamadas.length, 2, "no debe intentar retomar");
});

test("otro request en curso bloquea el envío", async () => {
  const falso = pedirFalso(({ opciones }) => {
    if (opciones.method === "POST") throw conflicto();
    return respuesta([
      fila({
        estado: "en_curso",
        updated_at: new Date(ahora.getTime() - 60_000).toISOString(),
      }),
    ]);
  });

  const resultado = await reclamarEnvio(datos(), {
    pedir: falso.pedir,
    ahora,
  });

  assert.deepEqual(resultado, { reclamada: false, motivo: RECLAMO.EN_CURSO });
});

test("un envío fallido se puede reintentar y suma un intento", async () => {
  const falso = pedirFalso(({ opciones }) => {
    if (opciones.method === "POST") throw conflicto();
    if (opciones.method === "PATCH") return respuesta([fila({ id: 9 })]);
    return respuesta([fila({ estado: "error", intentos: 2 })]);
  });

  const resultado = await reclamarEnvio(datos(), {
    pedir: falso.pedir,
    ahora,
  });

  assert.deepEqual(resultado, { reclamada: true, id: 9 });

  const reintento = falso.llamadas[2];
  assert.match(reintento.ruta, /id=eq\.9/);
  assert.match(reintento.ruta, /estado=eq\.error/);
  assert.match(reintento.ruta, /updated_at=eq\./);

  const cuerpo = JSON.parse(reintento.opciones.body);
  assert.equal(cuerpo.estado, "en_curso");
  assert.equal(cuerpo.intentos, 3);
  assert.equal(cuerpo.error, null);
  assert.equal(cuerpo.proveedor_id, null);
});

test("un en_curso abandonado se retoma después del margen", async () => {
  const abandonada = new Date(
    ahora.getTime() - (MINUTOS_EN_CURSO + 1) * 60_000,
  ).toISOString();

  const falso = pedirFalso(({ opciones }) => {
    if (opciones.method === "POST") throw conflicto();
    if (opciones.method === "PATCH") return respuesta([{ id: 9 }]);
    return respuesta([fila({ estado: "en_curso", updated_at: abandonada })]);
  });

  const resultado = await reclamarEnvio(datos(), {
    pedir: falso.pedir,
    ahora,
  });

  assert.deepEqual(resultado, { reclamada: true, id: 9 });
});

test("si otro request gana el reintento, este se aparta", async () => {
  const falso = pedirFalso(({ opciones }) => {
    if (opciones.method === "POST") throw conflicto();
    if (opciones.method === "PATCH") return respuesta([]);
    return respuesta([fila({ estado: "error" })]);
  });

  const resultado = await reclamarEnvio(datos(), {
    pedir: falso.pedir,
    ahora,
  });

  assert.deepEqual(resultado, { reclamada: false, motivo: RECLAMO.EN_CURSO });
});

test("un 409 sin fila visible no se traga: es otra cosa", async () => {
  const falso = pedirFalso(({ opciones }) => {
    if (opciones.method === "POST") throw conflicto();
    return respuesta([]);
  });

  await assert.rejects(
    () => reclamarEnvio(datos(), { pedir: falso.pedir, ahora }),
    /409/,
  );
});

test("un error que no es de unicidad sube sin consultar la fila", async () => {
  const falso = pedirFalso(() => {
    throw new Error("Supabase respondió 500: boom");
  });

  await assert.rejects(
    () => reclamarEnvio(datos(), { pedir: falso.pedir, ahora }),
    /500/,
  );
  assert.equal(falso.llamadas.length, 1);
});

test("cerrar deja el estado, el id del proveedor y el error tal cual", async () => {
  const falso = pedirFalso(() => respuesta([]));

  await cerrarEnvio(
    {
      id: 9,
      estado: "enviado",
      motivo: null,
      proveedorId: "re_123",
      error: null,
      entradas: 2,
    },
    { pedir: falso.pedir, ahora },
  );

  const [{ ruta, opciones }] = falso.llamadas;
  assert.equal(ruta, "notificaciones?id=eq.9");
  assert.equal(opciones.method, "PATCH");

  const cuerpo = JSON.parse(opciones.body);
  assert.equal(cuerpo.estado, "enviado");
  assert.equal(cuerpo.proveedor_id, "re_123");
  assert.equal(cuerpo.entradas, 2);
  assert.equal(cuerpo.updated_at, ahora.toISOString());
});

test("cerrar un fallo guarda el mensaje del proveedor", async () => {
  const falso = pedirFalso(() => respuesta([]));

  await cerrarEnvio(
    {
      id: 9,
      estado: "error",
      motivo: "proveedor_error",
      error: "El dominio no está verificado",
      entradas: 2,
    },
    { pedir: falso.pedir, ahora },
  );

  const cuerpo = JSON.parse(falso.llamadas[0].opciones.body);
  assert.equal(cuerpo.estado, "error");
  assert.equal(cuerpo.motivo, "proveedor_error");
  assert.equal(cuerpo.error, "El dominio no está verificado");
});
