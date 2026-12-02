import { getAdminSession } from "@/lib/auth/require-admin";
import { listarContactos } from "@/lib/clientes/repositorio.mjs";
import {
  normalizarEstado,
  normalizarIds,
  normalizarLote,
} from "@/lib/entradas/consulta.mjs";
import {
  listarEntradasDeLote,
  marcarNotificadas,
  obtenerLote,
} from "@/lib/entradas/repositorio.mjs";
import { mapearEntrada } from "@/lib/entradas/vista.mjs";

/**
 * GET /api/entradas
 *
 * Foto de entradas de un lote. Sin parámetros devuelve el último lote; con
 * `?lote=<id>` devuelve la foto histórica de ese lote.
 *
 * Responde `{ lote, total, entradas }`. Cada entrada incluye la identidad del
 * comprobante, el estado, el flag de PDF y el contacto principal del cliente.
 * No hay saldos ni totales: el cliente pidió dejar los importes para después.
 *
 * PATCH /api/entradas
 *
 * Marca entradas como notificadas o pendientes. Cuerpo:
 *   { ids: number[], estado: "pendiente" | "notificado" }
 *
 * Responde `{ actualizadas }`. No envía nada: el envío real todavía no existe.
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

      return json({ lote: null, total: 0, entradas: [] });
    }

    const filas = await listarEntradasDeLote(lote.id);
    const contactos = await listarContactos();

    return json({
      lote,
      total: filas.length,
      entradas: filas.map((fila) => mapearEntrada(fila, contactos)),
    });
  } catch (error) {
    return json(
      { error: error?.message ?? "Error inesperado leyendo las entradas" },
      500,
    );
  }
}

export async function PATCH(request) {
  const session = await getAdminSession();
  if (!session) return json({ error: "No autorizado" }, 401);

  let cuerpo;
  try {
    cuerpo = await request.json();
  } catch {
    return json({ error: "El cuerpo no es JSON válido" }, 400);
  }

  let ids;
  let estado;
  try {
    ids = normalizarIds(cuerpo?.ids);
    estado = normalizarEstado(cuerpo?.estado);
  } catch (error) {
    return json({ error: error?.message ?? "Datos inválidos" }, 400);
  }

  try {
    const filas = await marcarNotificadas(ids, estado);

    return json({ actualizadas: filas.length });
  } catch (error) {
    return json(
      { error: error?.message ?? "Error inesperado actualizando las entradas" },
      500,
    );
  }
}
