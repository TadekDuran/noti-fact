import { getAdminSession } from "@/lib/require-admin";
import { leerContactos } from "@/lib/clientes/contactos.mjs";
import { guardarContactos } from "@/lib/clientes/repositorio.mjs";

/**
 * POST /api/clientes/import
 *
 * Importa el Excel de contactos a `public.clientes`. Es idempotente: cada fila
 * se upsertea por `nro_cliente` y un campo vacío no borra lo que ya estaba.
 *
 * Entrada (multipart):
 *   file → Excel de contactos (hoja "Sheet1" por defecto)
 *   hoja → nombre de hoja, si no es la de siempre
 */

function json(data, status = 200) {
  return Response.json(data, { status });
}

export async function POST(request) {
  const session = await getAdminSession();
  if (!session) return json({ error: "No autorizado" }, 401);

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return json({ error: "El cuerpo no es un formulario multipart válido" }, 400);
  }

  const archivo = formData.get("file");
  if (!(archivo instanceof File)) {
    return json({ error: "Falta el archivo en el campo 'file'" }, 400);
  }

  const hoja =
    String(formData.get("hoja") ?? "").trim() || undefined;

  let resultado;
  try {
    const buffer = Buffer.from(await archivo.arrayBuffer());
    resultado = await leerContactos(buffer, { hoja });
  } catch (error) {
    return json(
      { error: error?.message ?? "Error inesperado leyendo el archivo" },
      400,
    );
  }

  try {
    const guardado = await guardarContactos(resultado.contactos);

    return json({
      archivo: archivo.name || "contactos.xlsx",
      hoja: resultado.hoja,
      filas: resultado.filas,
      ...guardado,
      duplicados: resultado.duplicados,
      rechazados: resultado.rechazados,
      advertencias: resultado.advertencias,
    });
  } catch (error) {
    return json(
      { error: error?.message ?? "Error inesperado guardando los clientes" },
      500,
    );
  }
}
