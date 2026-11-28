import "server-only";

import {
  CAMPOS,
  LIMITE_POR_DEFECTO,
  construirConsulta,
  leerTotal,
} from "./consulta.mjs";

/**
 * Acceso a la tabla `clientes` por PostgREST.
 *
 * La app usa Auth.js (no Supabase Auth), así que no hay un JWT de Supabase que
 * satisfaga RLS. La única forma segura es la secret key, y solo del lado del
 * servidor. RLS queda habilitado sin políticas: la publishable key no ve nada.
 *
 * Se usa `fetch` directo en vez de `@supabase/supabase-js` porque el SDK
 * instancia Realtime y exige WebSocket nativo (Node 22+); acá solo hay REST.
 */

const TABLA = "clientes";

function configuracion() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY en el entorno del servidor",
    );
  }

  return { url: url.replace(/\/$/, ""), key };
}

async function pedir(ruta, opciones = {}) {
  const { url, key } = configuracion();

  const respuesta = await fetch(`${url}/rest/v1/${ruta}`, {
    ...opciones,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...opciones.headers,
    },
    cache: "no-store",
  });

  if (!respuesta.ok) {
    const cuerpo = await respuesta.text();
    throw new Error(`Supabase respondió ${respuesta.status}: ${cuerpo}`);
  }

  return respuesta;
}

/** Contactos indexados por código de cliente (string), listos para el lote. */
export async function listarContactos() {
  const respuesta = await pedir(
    `${TABLA}?select=${CAMPOS}&order=nro_cliente.asc`,
  );
  const filas = await respuesta.json();

  const porCodigo = new Map();
  for (const fila of filas ?? []) {
    porCodigo.set(String(fila.nro_cliente), fila);
  }

  return porCodigo;
}

/**
 * Listado paginado para `GET /api/clientes`.
 *
 * `Prefer: count=exact` hace que PostgREST devuelva el total en
 * `Content-Range`, así el cliente puede paginar sin una segunda consulta.
 */
export async function buscarClientes({
  q = null,
  limite = LIMITE_POR_DEFECTO,
  desplazamiento = 0,
} = {}) {
  const respuesta = await pedir(construirConsulta({ q, limite, desplazamiento }), {
    headers: { Prefer: "count=exact" },
  });
  const filas = await respuesta.json();

  return {
    total: leerTotal(respuesta.headers.get("content-range"), filas?.length ?? 0),
    clientes: filas ?? [],
  };
}

/** Cliente puntual para `GET /api/clientes/[nroCliente]`, o `null` si no existe. */
export async function obtenerCliente(nroCliente) {
  const respuesta = await pedir(
    `${TABLA}?select=${CAMPOS}&nro_cliente=eq.${encodeURIComponent(nroCliente)}&limit=1`,
  );
  const filas = await respuesta.json();

  return filas?.[0] ?? null;
}

/**
 * Upsert por `nro_cliente` sin pisar datos existentes con `null`.
 *
 * El Excel de contactos puede llegar incompleto: un campo vacío no debe borrar
 * lo que ya estaba guardado. Por eso se lee lo existente y se combina antes de
 * escribir.
 */
export async function guardarContactos(contactos = []) {
  if (contactos.length === 0) {
    return { importados: 0, nuevos: 0, actualizados: 0 };
  }

  const codigos = contactos.map((contacto) => contacto.nro_cliente);
  const respuesta = await pedir(
    `${TABLA}?select=${CAMPOS}&nro_cliente=in.(${codigos.join(",")})`,
  );
  const existentes = await respuesta.json();

  const porCodigo = new Map(
    (existentes ?? []).map((fila) => [fila.nro_cliente, fila]),
  );

  const ahora = new Date().toISOString();
  const filas = contactos.map((contacto) => {
    const previo = porCodigo.get(contacto.nro_cliente);

    return {
      nro_cliente: contacto.nro_cliente,
      razon_social: contacto.razon_social ?? previo?.razon_social ?? null,
      telefono: contacto.telefono ?? previo?.telefono ?? null,
      email: contacto.email ?? previo?.email ?? null,
      email_2: contacto.email_2 ?? previo?.email_2 ?? null,
      updated_at: ahora,
    };
  });

  await pedir(`${TABLA}?on_conflict=nro_cliente`, {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(filas),
  });

  const actualizados = filas.filter((fila) =>
    porCodigo.has(fila.nro_cliente),
  ).length;

  return {
    importados: filas.length,
    nuevos: filas.length - actualizados,
    actualizados,
  };
}
