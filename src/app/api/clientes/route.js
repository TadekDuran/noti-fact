import { getAdminSession } from "@/lib/auth/require-admin";
import { normalizarNuevoCliente } from "@/lib/clientes/alta.mjs";
import { normalizarParametros } from "@/lib/clientes/consulta.mjs";
import {
  buscarClientes,
  crearCliente,
  obtenerCliente,
} from "@/lib/clientes/repositorio.mjs";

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
 *
 * POST /api/clientes
 *
 * Alta individual, para sumar un cliente sin pasar por una planilla.
 * Cuerpo: `{ nro_cliente, razon_social?, emails?, telefonos? }`.
 * Responde 201 con el cliente creado y 409 si el código ya existe: el alta no
 * pisa datos, para eso está `PATCH /api/clientes/[nroCliente]`.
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

export async function POST(request) {
  const session = await getAdminSession();
  if (!session) return json({ error: "No autorizado" }, 401);

  let cuerpo;
  try {
    cuerpo = await request.json();
  } catch {
    return json({ error: "El cuerpo no es JSON válido" }, 400);
  }

  let nuevo;
  try {
    nuevo = normalizarNuevoCliente(cuerpo);
  } catch (error) {
    return json({ error: error?.message ?? "Datos inválidos" }, 400);
  }

  try {
    // El alta no pisa: si el código ya existe, es un conflicto y se resuelve
    // con PATCH. Consultar antes es suficiente: es una herramienta de un admin.
    const existente = await obtenerCliente(nuevo.nro_cliente);
    if (existente) {
      return json(
        { error: `Ya existe un cliente con el número ${nuevo.nro_cliente}` },
        409,
      );
    }

    const cliente = await crearCliente(nuevo);

    return json({ cliente }, 201);
  } catch (error) {
    return json(
      { error: error?.message ?? "Error inesperado creando el cliente" },
      500,
    );
  }
}
