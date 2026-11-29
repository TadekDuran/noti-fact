import { getAdminSession } from "@/lib/require-admin";
import { listarContactos } from "@/lib/clientes/repositorio.mjs";
import { guardarLogLote } from "@/lib/lotes/repositorio.mjs";
import { leerPlanilla, normalizarFilas } from "@/lib/comprobantes/planilla.mjs";
import { armarLote } from "@/lib/comprobantes/lote.mjs";

/**
 * POST /api/comprobantes/lote
 *
 * Junta el export de comprobantes pendientes con los PDFs ya subidos y devuelve
 * un paquete por cliente: qué comprobantes le corresponden, cuánto debe y qué
 * adjunto va con cada uno.
 *
 * Entrada (multipart):
 *   file      → la planilla del cliente. Acepta xlsx, xlsm, xlsb, xls, ods,
 *               numbers, csv y exports HTML: el formato se detecta por contenido.
 *               La hoja también se detecta por sus encabezados, no por nombre.
 *   archivos  → JSON con la respuesta de /api/extract (opcional)
 *   hoja      → nombre de hoja, solo si se quiere forzar una en particular
 *
 * No persiste comprobantes: el lote se recalcula en cada corrida desde el Excel.
 * Los contactos se leen de `public.clientes`, que sí es persistente.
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

  const hoja = String(formData.get("hoja") ?? "").trim() || undefined;

  const crudo = formData.get("archivos");
  let archivos = [];

  if (crudo !== null) {
    try {
      archivos = JSON.parse(String(crudo));
    } catch {
      return json({ error: "El campo 'archivos' no es JSON válido" }, 400);
    }
    if (!Array.isArray(archivos)) {
      return json({ error: "El campo 'archivos' debe ser una lista" }, 400);
    }
  }

  try {
    const buffer = Buffer.from(await archivo.arrayBuffer());
    const { hoja: hojaLeida, formato, filaEncabezado, filas, columnasFaltantes } =
      await leerPlanilla(buffer, { hoja });

    if (columnasFaltantes.length > 0) {
      return json(
        {
          error: `A la hoja "${hojaLeida}" le faltan columnas obligatorias`,
          hoja: hojaLeida,
          formato,
          filaEncabezado,
          columnasFaltantes,
        },
        422,
      );
    }

    const { validas, rechazadas } = normalizarFilas(filas);
    const contactos = await listarContactos();
    const lote = armarLote({ validas, rechazadas, archivos, contactos });
    const nombreArchivo = archivo.name || "comprobantes.xlsx";

    try {
      await guardarLogLote({
        actorEmail: session.user.email,
        archivo: nombreArchivo,
        hoja: hojaLeida,
        resumen: lote.resumen,
      });
    } catch (error) {
      // El log es auditoría: si falla, no se pierde el resultado del lote.
      console.error("No se pudo registrar el log del lote", error);
    }

    return json({
      archivo: nombreArchivo,
      hoja: hojaLeida,
      formato,
      filaEncabezado,
      filas: filas.length,
      ...lote,
    });
  } catch (error) {
    return json(
      {
        error: error?.message ?? "Error inesperado procesando el archivo",
        detalle: error?.detalle ?? null,
      },
      error?.status ?? 500,
    );
  }
}
