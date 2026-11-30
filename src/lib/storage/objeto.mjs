import "server-only";

import { configuracion } from "../supabase/rest.mjs";
import { urlObjeto } from "./rutas.mjs";

/**
 * Lectura de objetos del bucket privado `facturas_pdf`.
 *
 * El bucket no tiene políticas de RLS: solo la secret key del servidor lee y
 * escribe. Por eso el único camino es esta función, y por eso nunca se expone
 * una URL pública de Storage al navegador.
 *
 * `abortSignal` evita que un request colgado deje la ruta abierta. `fetchImpl`
 * se inyecta para poder testear sin red.
 */

const TIMEOUT_MS = 15_000;

/** `null` si el objeto no existe; lanza ante cualquier otra falla. */
export async function descargarPdf(ruta, { fetchImpl = fetch } = {}) {
  const { url, key } = configuracion();

  const respuesta = await fetchImpl(urlObjeto(url, ruta), {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (respuesta.status === 404) return null;

  if (!respuesta.ok) {
    throw new Error(`Storage respondió ${respuesta.status}`);
  }

  return { datos: await respuesta.arrayBuffer() };
}
