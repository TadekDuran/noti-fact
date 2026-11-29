import "server-only";

import {
  CAMPOS,
  LIMITE_POR_DEFECTO,
  construirConsulta,
  leerTotal,
} from "./consulta.mjs";
import {
  normalizarEmails,
  normalizarTelefonos,
  unirListas,
} from "./contactos.mjs";
import { pedir } from "../supabase/rest.mjs";

/**
 * Acceso a la tabla `clientes` por PostgREST.
 *
 * Los contactos se guardan como listas: `emails` y `telefonos`. El primero es
 * el principal. El import es aditivo; el borrado explícito va por PATCH.
 */

const TABLA = "clientes";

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
 * Edición parcial para `PATCH /api/clientes/[nroCliente]`.
 *
 * `cambios` ya viene validado por `edicion.mjs`. Devuelve la fila actualizada o
 * `null` si el cliente no existe.
 */
export async function actualizarCliente(nroCliente, cambios) {
  const respuesta = await pedir(
    `${TABLA}?nro_cliente=eq.${encodeURIComponent(nroCliente)}&select=${CAMPOS}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        ...cambios,
        updated_at: new Date().toISOString(),
      }),
    },
  );
  const filas = await respuesta.json();

  return filas?.[0] ?? null;
}

/**
 * Alta para `POST /api/clientes`.
 *
 * Inserta una fila nueva. No es un upsert: el alta nunca pisa datos existentes,
 * para eso está `PATCH`. El route controla el duplicado antes de llamar.
 * Devuelve la fila creada.
 */
export async function crearCliente(nuevo) {
  const respuesta = await pedir(`${TABLA}?select=${CAMPOS}`, {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify([
      {
        nro_cliente: nuevo.nro_cliente,
        razon_social: nuevo.razon_social,
        emails: nuevo.emails,
        telefonos: nuevo.telefonos,
      },
    ]),
  });

  const filas = await respuesta.json();
  return filas?.[0] ?? null;
}

/**
 * Borrado duro para `DELETE /api/clientes/[nroCliente]`.
 *
 * Devuelve la fila que se borró, o `null` si el código no existía. No hay FKs
 * que arrastrar: `lotes_carga` guarda el resumen, no referencia clientes.
 */
export async function borrarCliente(nroCliente) {
  const respuesta = await pedir(
    `${TABLA}?nro_cliente=eq.${encodeURIComponent(nroCliente)}&select=${CAMPOS}`,
    {
      method: "DELETE",
      headers: { Prefer: "return=representation" },
    },
  );

  const filas = await respuesta.json();
  return filas?.[0] ?? null;
}

/**
 * Upsert por `nro_cliente` con listas aditivas.
 *
 * El Excel de contactos puede llegar incompleto: un campo vacío no debe borrar
 * lo que ya estaba guardado. Por eso se lee lo existente y se une antes de
 * escribir: un email nuevo se suma, nunca reemplaza. El borrado explícito va
 * por `PATCH /api/clientes/[nroCliente]`.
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
      emails: unirListas(
        previo?.emails ?? [],
        normalizarEmails([contacto.email, contacto.email_2]),
      ),
      telefonos: unirListas(
        previo?.telefonos ?? [],
        normalizarTelefonos([contacto.telefono]),
      ),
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
