import "server-only";

import { pedir } from "../supabase/rest.mjs";

/**
 * Acceso a `public.entradas` y a la foto del lote por PostgREST.
 *
 * La tabla es historial por lote: no hay upsert ni unique global. Cada corrida
 * inserta su foto completa. `registrar_lote` hace el alta atómica del log y sus
 * entradas, y hereda el PDF del último registro de la misma identidad.
 */

const TABLA = "entradas";
const LOTE_TABLA = "lotes_carga";

export const CAMPOS =
  "id,lote_id,nro_cliente,razon_social,fecha,codigo,numero,letra,fecha_vencimiento,estado,pdf_cargado,pdf_path,notificado_at,created_at";

const CAMPOS_LOTE = "id,archivo,hoja,created_at";

/** Último lote, o el lote puntual pedido. `null` si no existe. */
export async function obtenerLote(loteId = null) {
  const filtro = loteId === null ? "" : `&id=eq.${loteId}`;
  const respuesta = await pedir(
    `${LOTE_TABLA}?select=${CAMPOS_LOTE}&order=id.desc&limit=1${filtro}`,
  );
  const filas = await respuesta.json();

  return filas?.[0] ?? null;
}

/** Entradas de una foto concreta, ordenadas por cliente y comprobante. */
export async function listarEntradasDeLote(loteId) {
  const respuesta = await pedir(
    `${TABLA}?select=${CAMPOS}&lote_id=eq.${loteId}&order=nro_cliente.asc,codigo.asc,numero.asc`,
  );
  const filas = await respuesta.json();

  return filas ?? [];
}

/** Una entrada puntual por id. `null` si no existe. */
export async function obtenerEntrada(id) {
  const respuesta = await pedir(
    `${TABLA}?select=${CAMPOS}&id=eq.${id}&limit=1`,
  );
  const filas = await respuesta.json();

  return filas?.[0] ?? null;
}

/**
 * Alta atómica del lote y sus entradas.
 *
 * La función SQL inserta `lotes_carga` y luego todas las entradas en una sola
 * transacción. Devuelve el id del lote creado.
 */
export async function registrarLote({
  actorEmail,
  archivo,
  hoja,
  resumen,
  entradas,
}) {
  const respuesta = await pedir("rpc/registrar_lote", {
    method: "POST",
    body: JSON.stringify({
      p_actor_email: actorEmail,
      p_archivo: archivo,
      p_hoja: hoja,
      p_resumen: resumen,
      p_entradas: entradas,
    }),
  });
  const cuerpo = await respuesta.json();

  return Number(cuerpo);
}

/**
 * Cambia el estado de las entradas indicadas.
 *
 * `notificado_at` se sella al notificar y se limpia al volver a pendiente.
 * Devuelve las filas actualizadas, para que la ruta cuente cuántas cambió.
 */
export async function marcarNotificadas(ids, estado) {
  const lista = ids.join(",");
  const ahora = new Date().toISOString();

  const respuesta = await pedir(
    `${TABLA}?id=in.(${lista})&select=${CAMPOS}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        estado,
        notificado_at: estado === "notificado" ? ahora : null,
        updated_at: ahora,
      }),
    },
  );
  const filas = await respuesta.json();

  return filas ?? [];
}
