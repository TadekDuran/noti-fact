import { getAdminSession } from "@/lib/require-admin";
import { obtenerCliente } from "@/lib/clientes/repositorio.mjs";

/**
 * GET /api/clientes/[nroCliente]
 *
 * Detalle de un cliente por su número. `nro_cliente` es `integer` en la base,
 * así que el parámetro tiene que ser numérico: cualquier otra cosa es 400.
 * Si el cliente no existe, 404.
 */

const SOLO_DIGITOS = /^\d+$/;

function json(data, status = 200) {
  return Response.json(data, { status });
}

export async function GET(_request, { params }) {
  const session = await getAdminSession();
  if (!session) return json({ error: "No autorizado" }, 401);

  const { nroCliente } = await params;
  const codigo = String(nroCliente ?? "").trim();
  const numero = Number(codigo);

  if (!SOLO_DIGITOS.test(codigo) || !Number.isSafeInteger(numero)) {
    return json({ error: "El número de cliente debe ser un entero válido" }, 400);
  }

  try {
    const cliente = await obtenerCliente(numero);

    if (!cliente) return json({ error: "Cliente no encontrado" }, 404);

    return json({ cliente });
  } catch (error) {
    return json(
      { error: error?.message ?? "Error inesperado leyendo el cliente" },
      500,
    );
  }
}
