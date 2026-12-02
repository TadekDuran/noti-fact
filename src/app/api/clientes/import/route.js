import { getAdminSession } from "@/lib/auth/require-admin";
import { leerContactos } from "@/lib/clientes/contactos.mjs";
import {
  guardarContactos,
  planificarContactos,
} from "@/lib/clientes/repositorio.mjs";

/**
 * POST /api/clientes/import
 *
 * Importa la planilla de contactos a `public.clientes`. Es idempotente: cada
 * fila se upsertea por `nro_cliente`. Los contactos que trae el archivo
 * reemplazan a los guardados; un campo vacío no borra lo que ya estaba. Solo se
 * escriben las filas que cambian algo: un cliente idéntico no se actualiza.
 *
 * Query:
 *   preview=1 → lee el archivo y compara contra la base sin escribir nada.
 *               Devuelve los mismos conteos (`nuevos`, `actualizados`,
 *               `sinCambios`) para que la vista pida confirmación antes de la
 *               importación real.
 *
 * Entrada (multipart):
 *   file → planilla de contactos. Acepta xlsx, xlsm, xlsb, xls, ods, numbers,
 *          csv y exports HTML: el formato se detecta por contenido y la hoja se
 *          elige por sus encabezados, nunca por nombre.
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

  let resultado;
  try {
    const buffer = Buffer.from(await archivo.arrayBuffer());
    resultado = await leerContactos(buffer);
  } catch (error) {
    return json(
      {
        error: error?.message ?? "Error inesperado leyendo el archivo",
        detalle: error?.detalle ?? null,
      },
      error?.status ?? 400,
    );
  }

  const vistaPrevia = ["1", "true"].includes(
    request.nextUrl.searchParams.get("preview") ?? "",
  );

  try {
    const conteos = vistaPrevia
      ? await planificarContactos(resultado.contactos)
      : await guardarContactos(resultado.contactos);

    return json({
      archivo: archivo.name || "contactos.xlsx",
      hoja: resultado.hoja,
      formato: resultado.formato,
      filaEncabezado: resultado.filaEncabezado,
      filas: resultado.filas,
      vistaPrevia,
      ...(vistaPrevia
        ? {
            nuevos: conteos.nuevos,
            actualizados: conteos.actualizados,
            sinCambios: conteos.sinCambios,
          }
        : conteos),
      duplicados: resultado.duplicados,
      rechazados: resultado.rechazados,
      advertencias: resultado.advertencias,
      hojasCandidatas: resultado.hojasCandidatas,
    });
  } catch (error) {
    return json(
      {
        error:
          error?.message ??
          (vistaPrevia
            ? "Error inesperado leyendo la planilla"
            : "Error inesperado guardando los clientes"),
      },
      500,
    );
  }
}
