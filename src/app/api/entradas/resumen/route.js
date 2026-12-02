import { getAdminSession } from "@/lib/auth/require-admin";
import { listarContactos } from "@/lib/clientes/repositorio.mjs";
import { normalizarLote } from "@/lib/entradas/consulta.mjs";
import {
  listarEntradasDeLote,
  obtenerLote,
} from "@/lib/entradas/repositorio.mjs";
import { resumirEntradas } from "@/lib/entradas/vista.mjs";

/**
 * GET /api/entradas/resumen
 *
 * Contador de entradas por cliente sobre una foto de lote. Sin parámetros usa
 * el último lote; con `?lote=<id>` usa la foto histórica.
 *
 * Responde `{ lote, total, pendientes, notificadas, porCliente }`.
 * `porCliente` se agrupa por `nro_cliente` y no se almacena: se calcula en cada
 * lectura para no desincronizarse con las altas, bajas y notificaciones.
 */

function json(data, status = 200) {
  return Response.json(data, { status });
}

export async function GET(request) {
  const session = await getAdminSession();
  if (!session) return json({ error: "No autorizado" }, 401);

  let parametros;
  try {
    parametros = normalizarLote(request.nextUrl.searchParams);
  } catch (error) {
    return json({ error: error?.message ?? "Parámetros inválidos" }, 400);
  }

  try {
    const lote = await obtenerLote(parametros.loteId);

    if (!lote) {
      if (parametros.especifico) {
        return json({ error: "Lote no encontrado" }, 404);
      }

      return json({
        lote: null,
        total: 0,
        pendientes: 0,
        notificadas: 0,
        porCliente: [],
      });
    }

    const filas = await listarEntradasDeLote(lote.id);
    const contactos = await listarContactos();
    const resumen = resumirEntradas(filas, contactos);

    return json({ lote, ...resumen });
  } catch (error) {
    return json(
      { error: error?.message ?? "Error inesperado leyendo el resumen" },
      500,
    );
  }
}
