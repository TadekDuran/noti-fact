import { getAdminSession } from "@/lib/auth/require-admin";
import {
  crearClientesDeLote,
  listarContactos,
} from "@/lib/clientes/repositorio.mjs";
import { registrarLote } from "@/lib/entradas/repositorio.mjs";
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
 *               La hoja también se detecta por sus encabezados, nunca por nombre.
 *   archivos  → JSON con la respuesta de /api/extract (opcional)
 *
 * `?preview=1` parsea y cruza sin escribir: no crea clientes ni registra el
 * lote. El cliente lo usa para saber qué PDFs debe subir a Storage.
 *
 * Persiste la foto de entradas del lote en `public.entradas` y el log de la
 * corrida en `public.lotes_carga`, de forma atómica con `registrar_lote`.
 * Solo las filas `PEN` forman parte del lote; el resto se cuenta aparte.
 * Los contactos se leen de `public.clientes`.
 *
 * Además, el lote alimenta la cartera: los clientes de la planilla que no
 * existen en `public.clientes` se crean con su código y razón social, sin
 * contactos (esos llegan por la planilla de cartera).
 */

function json(data, status = 200) {
  return Response.json(data, { status });
}

export async function POST(request) {
  const session = await getAdminSession();
  if (!session) return json({ error: "No autorizado" }, 401);

  const vistaPrevia = new URL(request.url).searchParams.get("preview") === "1";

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
    const { hoja: hojaLeida, formato, filaEncabezado, filas, hojasCandidatas } =
      await leerPlanilla(buffer);

    const { validas, rechazadas } = normalizarFilas(filas);
    const contactos = await listarContactos();
    const lote = armarLote({ validas, rechazadas, archivos, contactos });
    const nombreArchivo = archivo.name || "comprobantes.xlsx";

    const base = {
      archivo: nombreArchivo,
      hoja: hojaLeida,
      formato,
      filaEncabezado,
      hojasCandidatas,
      filas: filas.length,
    };

    // Preview sin efectos: ni altas de cartera ni lote registrado. La UI lo usa
    // para averiguar qué PDFs merecen un lugar en Storage antes de subirlos.
    if (vistaPrevia) {
      return json({ ...base, vistaPrevia: true, ...lote });
    }

    // Primero la cartera: si el alta falla, no queda un lote registrado sin sus
    // clientes y el reintento vuelve a empezar limpio.
    const clientesNuevos = await crearClientesDeLote(lote.clientesNuevos);

    const loteId = await registrarLote({
      actorEmail: session.user.email,
      archivo: nombreArchivo,
      hoja: hojaLeida,
      resumen: {
        ...lote.resumen,
        entradas: lote.entradas.length,
        clientesNuevos: clientesNuevos.length,
      },
      entradas: lote.entradas,
    });

    return json({
      ...base,
      loteId,
      ...lote,
      // Lo efectivamente creado: si otro proceso insertó un cliente en el medio,
      // la fila existente no se toca y no se reporta como nueva.
      clientesNuevos,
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
