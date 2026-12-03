import "server-only";

import {
  CAMPOS,
  LIMITE_MAXIMO,
  LIMITE_POR_DEFECTO,
  construirConsulta,
  leerTotal,
} from "./consulta.mjs";
import { cambiaContacto, combinarContacto } from "./contactos.mjs";
import { pedir } from "../supabase/rest.mjs";

/**
 * Acceso a la tabla `clientes` por PostgREST.
 *
 * Los contactos se guardan como listas: `emails` y `telefonos`. El primero es
 * el principal. El import reemplaza los contactos que trae el archivo y conserva
 * los que no menciona; el borrado explícito va por PATCH.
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

/**
 * Cartera completa para la exportación a Excel.
 *
 * Recorre `buscarClientes` página por página (el máximo que acepta la API) para
 * no depender de un límite implícito de PostgREST ni de las filas que la vista
 * tenga cargadas en memoria. El orden es el de `nro_cliente` ascendente.
 */
export async function listarCartera() {
  const todos = [];
  let desplazamiento = 0;

  for (;;) {
    const { total, clientes } = await buscarClientes({
      limite: LIMITE_MAXIMO,
      desplazamiento,
    });

    todos.push(...clientes);

    if (clientes.length === 0 || todos.length >= total) break;
    desplazamiento += clientes.length;
  }

  return todos;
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
 * Cruza los contactos de la planilla con lo guardado, sin escribir nada.
 *
 * Devuelve las filas que cambiarían y los conteos que usa el preview de
 * `POST /api/clientes/import?preview=1`: `nuevos`, `actualizados` y
 * `sinCambios`. El diálogo de confirmación muestra esos números antes de que el
 * usuario acepte.
 */
export async function planificarContactos(contactos = []) {
  if (contactos.length === 0) {
    return { filas: [], nuevos: 0, actualizados: 0, sinCambios: 0 };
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
  const filas = [];
  let nuevos = 0;
  let actualizados = 0;

  for (const contacto of contactos) {
    const previo = porCodigo.get(contacto.nro_cliente) ?? null;
    const combinado = combinarContacto(previo, contacto);

    // Un cliente idéntico al guardado no se reescribe: no mueve su `updated_at`
    // ni aparece como actualizado en el resumen.
    if (!cambiaContacto(previo, combinado)) continue;

    if (previo) actualizados += 1;
    else nuevos += 1;

    filas.push({
      nro_cliente: contacto.nro_cliente,
      ...combinado,
      updated_at: ahora,
    });
  }

  return {
    filas,
    nuevos,
    actualizados,
    sinCambios: contactos.length - filas.length,
  };
}

/**
 * Upsert por `nro_cliente` con reemplazo de contactos.
 *
 * La planilla es la foto actual de la cartera: si trae un correo o un teléfono,
 * ese reemplaza la lista guardada. Un campo vacío no borra lo que ya estaba,
 * porque un export incompleto no debe vaciar contactos; el borrado explícito va
 * por `PATCH /api/clientes/[nroCliente]`.
 *
 * Solo se escriben las filas que cambian algo: un cliente idéntico al guardado no
 * se toca y no cuenta como actualizado. `sinCambios` reporta cuántos quedaron
 * igual. Qué filas cambian lo decide `planificarContactos`, que el preview
 * reutiliza sin escribir.
 */
export async function guardarContactos(contactos = []) {
  const { filas, nuevos, actualizados, sinCambios } =
    await planificarContactos(contactos);

  if (filas.length > 0) {
    await pedir(`${TABLA}?on_conflict=nro_cliente`, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(filas),
    });
  }

  return {
    importados: filas.length,
    nuevos,
    actualizados,
    sinCambios,
  };
}

/**
 * Alta de los clientes que aporta un lote de entradas.
 *
 * El lote es otra fuente de la cartera: agrega el `nro_cliente` y la razón
 * social de los clientes que todavía no existen. Nunca manda contactos —los
 * correos y teléfonos llegan por la planilla de cartera— y nunca pisa una fila
 * existente: `resolution=ignore-duplicates` convierte el alta en "insertar solo
 * si falta", incluso si otro proceso creó la fila entre la lectura y la
 * escritura.
 *
 * Devuelve las filas efectivamente creadas: las que ya existían no vienen.
 */
export async function crearClientesDeLote(clientes = []) {
  if (clientes.length === 0) return [];

  const ahora = new Date().toISOString();
  const filas = clientes.map((cliente) => ({
    nro_cliente: cliente.nro_cliente,
    razon_social: cliente.razon_social,
    emails: [],
    telefonos: [],
    updated_at: ahora,
  }));

  const respuesta = await pedir(
    `${TABLA}?on_conflict=nro_cliente&select=${CAMPOS}`,
    {
      method: "POST",
      headers: {
        Prefer: "resolution=ignore-duplicates,return=representation",
      },
      body: JSON.stringify(filas),
    },
  );

  const creadas = await respuesta.json();
  return creadas ?? [];
}
