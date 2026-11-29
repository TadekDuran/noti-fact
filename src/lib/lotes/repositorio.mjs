import "server-only";

import { LIMITE_POR_DEFECTO, leerTotal } from "../clientes/consulta.mjs";
import { pedir } from "../supabase/rest.mjs";

/**
 * Historial de corridas del lote de carga.
 *
 * Se guarda el resumen, no los paquetes: el lote se recalcula desde el Excel y
 * los datos personales no se duplican en otra tabla.
 */

const TABLA = "lotes_carga";
const CAMPOS = "id,actor_email,archivo,hoja,resumen,created_at";

export async function guardarLogLote({ actorEmail, archivo, hoja, resumen }) {
  await pedir(TABLA, {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify([
      { actor_email: actorEmail, archivo, hoja, resumen },
    ]),
  });
}

export async function listarLogs({
  limite = LIMITE_POR_DEFECTO,
  desplazamiento = 0,
} = {}) {
  const respuesta = await pedir(
    `${TABLA}?select=${CAMPOS}&order=created_at.desc,id.desc&limit=${limite}&offset=${desplazamiento}`,
    { headers: { Prefer: "count=exact" } },
  );
  const filas = await respuesta.json();

  return {
    total: leerTotal(respuesta.headers.get("content-range"), filas?.length ?? 0),
    logs: filas ?? [],
  };
}
