/**
 * Protocolo de idempotencia del envío: reclamar → mandar → cerrar.
 *
 * Vive aparte de `repositorio.mjs` porque es la parte que hay que poder romper
 * en un test: la carrera entre dos requests, el reintento de un envío fallido y
 * una fila `en_curso` que quedó colgada. `pedir` se inyecta para no tocar red.
 *
 * El contrato con el llamador es siempre el mismo: `reclamarEnvio` devuelve si
 * hay que mandar o por qué no, y nunca lanza por una carrera. Una carrera es el
 * caso normal.
 */

export const CAMPOS =
  "id,lote_id,nro_cliente,canal,destino,estado,motivo,proveedor_id,entradas,intentos,error,updated_at";

/** Antigüedad a partir de la cual un `en_curso` se considera abandonado. */
export const MINUTOS_EN_CURSO = 15;

/** Motivos que devuelve el reclamo cuando no hay que mandar nada. */
export const RECLAMO = {
  YA_NOTIFICADO: "ya_notificado",
  EN_CURSO: "en_curso",
};

const TABLA = "notificaciones";

function esConflictoDeUnique(falla) {
  return /409/.test(falla?.message ?? "");
}

async function leerFila(pedir, { loteId, nroCliente, canal }) {
  const respuesta = await pedir(
    `${TABLA}?select=${CAMPOS}&lote_id=eq.${loteId}&nro_cliente=eq.${nroCliente}&canal=eq.${canal}&limit=1`,
  );
  const filas = await respuesta.json();

  return filas?.[0] ?? null;
}

function esAbandonada(fila, ahora) {
  const actualizado = Date.parse(fila?.updated_at ?? "");

  if (!Number.isFinite(actualizado)) return true;

  return ahora.getTime() - actualizado > MINUTOS_EN_CURSO * 60_000;
}

/**
 * Intenta quedarse con el envío de un cliente en un lote.
 *
 * Devuelve `{ reclamada: true, id }` cuando hay que mandar, y
 * `{ reclamada: false, motivo }` cuando otro request ya lo mandó o lo está
 * mandando.
 */
export async function reclamarEnvio(
  { loteId, nroCliente, canal, destino, entradas },
  { pedir, ahora = new Date() } = {},
) {
  const sello = ahora.toISOString();

  try {
    const respuesta = await pedir(`${TABLA}?select=${CAMPOS}`, {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        lote_id: loteId,
        nro_cliente: nroCliente,
        canal,
        destino,
        estado: "en_curso",
        entradas,
        intentos: 1,
        updated_at: sello,
      }),
    });
    const filas = await respuesta.json();

    return { reclamada: true, id: filas?.[0]?.id ?? null };
  } catch (falla) {
    if (!esConflictoDeUnique(falla)) throw falla;

    const existente = await leerFila(pedir, { loteId, nroCliente, canal });

    // Un 409 sin fila visible no es nuestra carrera: no hay nada que reclamar.
    if (!existente) throw falla;

    if (existente.estado === "enviado") {
      return { reclamada: false, motivo: RECLAMO.YA_NOTIFICADO };
    }

    if (existente.estado === "en_curso" && !esAbandonada(existente, ahora)) {
      return { reclamada: false, motivo: RECLAMO.EN_CURSO };
    }

    // `error`, o `en_curso` abandonado: se retoma, pero solo si nadie lo tocó
    // desde que lo leímos. El filtro por `updated_at` es el compare-and-swap.
    const respuesta = await pedir(
      `${TABLA}?id=eq.${existente.id}&estado=eq.${existente.estado}&updated_at=eq.${encodeURIComponent(existente.updated_at)}&select=${CAMPOS}`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          estado: "en_curso",
          destino,
          entradas,
          motivo: null,
          proveedor_id: null,
          error: null,
          intentos: (existente.intentos ?? 1) + 1,
          updated_at: sello,
        }),
      },
    );
    const filas = await respuesta.json();

    if (filas?.length) return { reclamada: true, id: filas[0].id };

    return { reclamada: false, motivo: RECLAMO.EN_CURSO };
  }
}

/**
 * Cierra el envío reclamado con su resultado real.
 *
 * `proveedorId` solo existe si el proveedor aceptó el mensaje. `error` guarda
 * el texto del proveedor tal cual: "el dominio no está verificado" tiene que
 * llegarle al usuario, no perderse.
 */
export async function cerrarEnvio(
  { id, estado, motivo = null, proveedorId = null, error = null, entradas = 0 },
  { pedir, ahora = new Date() } = {},
) {
  await pedir(`${TABLA}?id=eq.${id}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      estado,
      motivo,
      proveedor_id: proveedorId,
      error,
      entradas,
      updated_at: ahora.toISOString(),
    }),
  });
}
