import { getAdminSession } from "@/lib/auth/require-admin";
import { normalizarCambios } from "@/lib/clientes/edicion.mjs";
import {
  actualizarCliente,
  borrarCliente,
  obtenerCliente,
} from "@/lib/clientes/repositorio.mjs";

/**
 * GET /api/clientes/[nroCliente]    → detalle de un cliente.
 * PATCH /api/clientes/[nroCliente]  → edición parcial.
 * DELETE /api/clientes/[nroCliente] → baja del cliente.
 *
 * `nro_cliente` es `integer` en la base, así que el parámetro tiene que ser
 * numérico: cualquier otra cosa es 400. Si el cliente no existe, 404.
 *
 * PATCH acepta `razon_social` (texto no vacío), `emails` y `telefonos` (listas
 * o null para limpiar). Un campo ausente no se toca.
 *
 * DELETE borra la fila y devuelve lo que borró. Quitar un email o un teléfono
 * puntual sigue siendo PATCH con `null`: el DELETE es para el cliente entero.
 */

const SOLO_DIGITOS = /^\d+$/;

function json(data, status = 200) {
  return Response.json(data, { status });
}

async function codigoDe(params) {
  const { nroCliente } = await params;
  const codigo = String(nroCliente ?? "").trim();
  const numero = Number(codigo);

  if (!SOLO_DIGITOS.test(codigo) || !Number.isSafeInteger(numero)) return null;

  return numero;
}

export async function GET(_request, { params }) {
  const session = await getAdminSession();
  if (!session) return json({ error: "No autorizado" }, 401);

  const numero = await codigoDe(params);
  if (numero === null) {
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

export async function PATCH(request, { params }) {
  const session = await getAdminSession();
  if (!session) return json({ error: "No autorizado" }, 401);

  const numero = await codigoDe(params);
  if (numero === null) {
    return json({ error: "El número de cliente debe ser un entero válido" }, 400);
  }

  let cuerpo;
  try {
    cuerpo = await request.json();
  } catch {
    return json({ error: "El cuerpo no es JSON válido" }, 400);
  }

  let cambios;
  try {
    cambios = normalizarCambios(cuerpo);
  } catch (error) {
    return json({ error: error?.message ?? "Cambios inválidos" }, 400);
  }

  try {
    const cliente = await actualizarCliente(numero, cambios);

    if (!cliente) return json({ error: "Cliente no encontrado" }, 404);

    return json({ cliente });
  } catch (error) {
    return json(
      { error: error?.message ?? "Error inesperado actualizando el cliente" },
      500,
    );
  }
}

export async function DELETE(_request, { params }) {
  const session = await getAdminSession();
  if (!session) return json({ error: "No autorizado" }, 401);

  const numero = await codigoDe(params);
  if (numero === null) {
    return json({ error: "El número de cliente debe ser un entero válido" }, 400);
  }

  try {
    const cliente = await borrarCliente(numero);

    if (!cliente) return json({ error: "Cliente no encontrado" }, 404);

    return json({ cliente });
  } catch (error) {
    return json(
      { error: error?.message ?? "Error inesperado borrando el cliente" },
      500,
    );
  }
}
