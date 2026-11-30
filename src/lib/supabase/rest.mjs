import "server-only";

/**
 * Acceso REST a Supabase por PostgREST.
 *
 * La app usa Auth.js (no Supabase Auth), así que no hay un JWT de Supabase que
 * satisfaga RLS. La única forma segura es la secret key, y solo del lado del
 * servidor. RLS queda habilitado sin políticas: la publishable key no ve nada.
 *
 * Se usa `fetch` directo en vez de `@supabase/supabase-js` porque el SDK
 * instancia Realtime y exige WebSocket nativo (Node 22+); acá solo hay REST.
 */

export function configuracion() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY en el entorno del servidor",
    );
  }

  return { url: url.replace(/\/$/, ""), key };
}

/**
 * Pide una ruta relativa a `/rest/v1`. Lanza si Supabase responde fuera de 2xx;
 * los llamadores traducen el error a un status HTTP.
 */
export async function pedir(ruta, opciones = {}) {
  const { url, key } = configuracion();

  const respuesta = await fetch(`${url}/rest/v1/${ruta}`, {
    ...opciones,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...opciones.headers,
    },
    cache: "no-store",
  });

  if (!respuesta.ok) {
    const cuerpo = await respuesta.text();
    throw new Error(`Supabase respondió ${respuesta.status}: ${cuerpo}`);
  }

  return respuesta;
}
