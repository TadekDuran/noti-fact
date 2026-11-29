import "server-only";

import { LIMITE_POR_DEFECTO, leerTotal } from "../clientes/consulta.mjs";
import { pedir } from "../supabase/rest.mjs";

/**
 * Historial de corridas del lote de carga.
 *
 * El alta la hace `registrar_lote` en `lib/entradas/repositorio.mjs`, que
 * inserta el log y sus entradas en una transacción. Acá solo se lee.
 */

const TABLA = "lotes_carga";
const CAMPOS = "id,actor_email,archivo,hoja,resumen,created_at";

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
