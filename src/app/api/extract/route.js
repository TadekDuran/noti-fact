import { getAdminSession } from "@/lib/auth/require-admin";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const INTERNAL_FUNCTION_SECRET = process.env.INTERNAL_FUNCTION_SECRET;

/**
 * Puente autenticado hacia la edge function `extract-invoice`.
 *
 * El navegador nunca habla con la edge function: no puede, porque exige el
 * header `x-internal-secret`, que solo conoce este servidor. Así la función
 * deja de ser un endpoint público que escribe en Storage con service role.
 */
export async function POST(req) {
  const session = await getAdminSession();
  if (!session) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }

  if (!SUPABASE_URL || !INTERNAL_FUNCTION_SECRET) {
    return Response.json(
      { error: "Configuración del servidor incompleta" },
      { status: 500 },
    );
  }

  const formData = await req.formData();

  // Reconstruimos el FormData explícitamente: solo reenviamos archivos, y bajo
  // el nombre de campo que la función espera. Nada de confiar en el body crudo.
  const reenviar = new FormData();
  const archivos = [
    ...formData.getAll("file"),
    ...formData.getAll("files"),
  ].filter((entry) => entry instanceof File);

  if (archivos.length === 0) {
    return Response.json(
      { error: "No se ha enviado ningún archivo" },
      { status: 400 },
    );
  }

  for (const archivo of archivos) {
    reenviar.append("file", archivo, archivo.name);
  }

  // `?identificar=1` pide solo la identidad: la edge function no escribe en
  // Storage. La subida real ocurre después, únicamente con los PDFs que el lote
  // va a persistir.
  const destino = new URL(`${SUPABASE_URL}/functions/v1/extract-invoice`);
  if (new URL(req.url).searchParams.get("identificar") === "1") {
    destino.searchParams.set("identificar", "1");
  }

  const upstream = await fetch(destino, {
    method: "POST",
    headers: { "x-internal-secret": INTERNAL_FUNCTION_SECRET },
    body: reenviar,
  });

  const cuerpo = await upstream.text();
  return new Response(cuerpo, {
    status: upstream.status,
    headers: { "Content-Type": "application/json" },
  });
}
