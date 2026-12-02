import { getAdminSession } from "@/lib/auth/require-admin";
import { normalizarPaginacion } from "@/lib/clientes/consulta.mjs";
import { listarLogs } from "@/lib/lotes/repositorio.mjs";

/**
 * GET /api/lotes
 *
 * Historial de corridas del lote de carga, más reciente primero. Cada corrida
 * de `POST /api/comprobantes/lote` deja un registro con quién la ejecutó, el
 * archivo, la hoja y el resumen del resultado.
 *
 * Query:
 *   limit  → filas por página (1-200, por defecto 50).
 *   offset → filas a saltear (por defecto 0).
 */

function json(data, status = 200) {
  return Response.json(data, { status });
}

export async function GET(request) {
  const session = await getAdminSession();
  if (!session) return json({ error: "No autorizado" }, 401);

  let paginacion;
  try {
    paginacion = normalizarPaginacion(request.nextUrl.searchParams);
  } catch (error) {
    return json({ error: error?.message ?? "Parámetros inválidos" }, 400);
  }

  try {
    const { total, logs } = await listarLogs(paginacion);

    return json({
      total,
      limit: paginacion.limite,
      offset: paginacion.desplazamiento,
      logs,
    });
  } catch (error) {
    return json(
      { error: error?.message ?? "Error inesperado leyendo los logs" },
      500,
    );
  }
}
