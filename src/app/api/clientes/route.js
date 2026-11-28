import { getAdminSession } from "@/lib/require-admin";
import { normalizarParametros } from "@/lib/clientes/consulta.mjs";
import { buscarClientes } from "@/lib/clientes/repositorio.mjs";

/**
 * GET /api/clientes
 *
 * Listado paginado de los contactos persistidos en `public.clientes`.
 *
 * Query:
 *   q      → texto libre: busca en `razon_social` y, si es numérico, compara
 *            `nro_cliente`.
 *   limit  → filas por página (1-200, por defecto 50).
 *   offset → filas a saltear (por defecto 0).
 *
 * Un `limit`/`offset` inválido responde 400 en lugar de corregirse solo.
 */

function json(data, status = 200) {
  return Response.json(data, { status });
}

export async function GET(request) {
  const session = await getAdminSession();
  if (!session) return json({ error: "No autorizado" }, 401);

  let parametros;
  try {
    parametros = normalizarParametros(request.nextUrl.searchParams);
  } catch (error) {
    return json({ error: error?.message ?? "Parámetros inválidos" }, 400);
  }

  try {
    const { total, clientes } = await buscarClientes(parametros);

    return json({
      total,
      limit: parametros.limite,
      offset: parametros.desplazamiento,
      clientes,
    });
  } catch (error) {
    return json(
      { error: error?.message ?? "Error inesperado leyendo los clientes" },
      500,
    );
  }
}
