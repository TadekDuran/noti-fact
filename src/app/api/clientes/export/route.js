import { getAdminSession } from "@/lib/auth/require-admin";
import { construirXlsx, nombreArchivoExportacion } from "@/lib/clientes/exportacion.mjs";
import { listarCartera } from "@/lib/clientes/repositorio.mjs";

/**
 * GET /api/clientes/export
 *
 * Descarga la cartera completa de clientes como planilla xlsx.
 *
 * La hoja trae código, razón social, correos y teléfonos de cada cliente
 * persistido. No mira el lote vigente: ni los pendientes ni los PDFs forman
 * parte de la exportación. La sesión de admin es obligatoria y el archivo se
 * genera en memoria, sin escribir nada en Storage.
 */

function json(data, status = 200) {
  return Response.json(data, { status });
}

export async function GET() {
  const session = await getAdminSession();
  if (!session) return json({ error: "No autorizado" }, 401);

  try {
    const clientes = await listarCartera();
    const archivo = construirXlsx(clientes);
    const nombre = nombreArchivoExportacion();

    return new Response(archivo, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        // Fijo y con `nosniff`: el navegador no reinterpreta la descarga.
        "X-Content-Type-Options": "nosniff",
        "Content-Length": String(archivo.byteLength),
        "Content-Disposition": `attachment; filename="${nombre}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return json(
      { error: error?.message ?? "Error inesperado exportando la cartera" },
      500,
    );
  }
}
