import { getAdminSession } from "@/lib/auth/require-admin";
import { obtenerEntrada } from "@/lib/entradas/repositorio.mjs";
import { descargarPdf } from "@/lib/storage/objeto.mjs";
import { nombreArchivoPdf, rutaValida } from "@/lib/storage/rutas.mjs";

/**
 * GET /api/entradas/[id]/pdf
 *
 * Sirve el PDF de un comprobante desde el bucket privado, previa sesión de
 * admin. Es el único camino para verlo: el bucket no tiene URL pública y la
 * secret key nunca sale del servidor.
 *
 * La ruta del objeto se resuelve desde la base con el id de la entrada; el
 * cliente no puede mandar un path. `?descarga=1` fuerza la descarga; sin el
 * parámetro el PDF se abre en el visor del navegador.
 */

const SOLO_DIGITOS = /^\d+$/;

function json(data, status = 200) {
  return Response.json(data, { status });
}

async function idDe(params) {
  const { id } = await params;
  const crudo = String(id ?? "").trim();
  const numero = Number(crudo);

  if (!SOLO_DIGITOS.test(crudo) || !Number.isSafeInteger(numero) || numero <= 0) {
    return null;
  }

  return numero;
}

export async function GET(request, { params }) {
  const session = await getAdminSession();
  if (!session) return json({ error: "No autorizado" }, 401);

  const id = await idDe(params);
  if (id === null) {
    return json({ error: "El id de la entrada debe ser un entero válido" }, 400);
  }

  let entrada;
  try {
    entrada = await obtenerEntrada(id);
  } catch (error) {
    return json(
      { error: error?.message ?? "Error inesperado leyendo la entrada" },
      500,
    );
  }

  if (!entrada) return json({ error: "Entrada no encontrada" }, 404);

  if (!entrada.pdf_path) {
    return json({ error: "El comprobante no tiene PDF cargado" }, 404);
  }

  // Un `pdf_path` corrupto es dato malo, no una falla del servidor: no se
  // intenta leer Storage y se responde 404 en lugar de un 500.
  if (!rutaValida(entrada.pdf_path)) {
    return json({ error: "El PDF tiene una ruta inválida" }, 404);
  }

  let objeto;
  try {
    objeto = await descargarPdf(entrada.pdf_path);
  } catch (error) {
    return json(
      { error: error?.message ?? "Error inesperado leyendo el PDF" },
      500,
    );
  }

  if (!objeto) return json({ error: "El PDF no está en Storage" }, 404);

  const descarga = request.nextUrl.searchParams.get("descarga") === "1";
  const nombre = nombreArchivoPdf(entrada);

  return new Response(objeto.datos, {
    status: 200,
    headers: {
      // Fijo y con `nosniff`: un objeto que no sea PDF nunca se renderiza en
      // el origen de la app, aunque alguien lo haya subido al bucket.
      "Content-Type": "application/pdf",
      "X-Content-Type-Options": "nosniff",
      "Content-Length": String(objeto.datos.byteLength),
      "Content-Disposition": `${descarga ? "attachment" : "inline"}; filename="${nombre}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
