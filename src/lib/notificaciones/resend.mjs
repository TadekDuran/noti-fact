/**
 * Cliente HTTP de Resend.
 *
 * `fetchImpl` se inyecta para testear sin red. El error del proveedor conserva
 * su status y su mensaje: "el dominio no está verificado" tiene que llegarle al
 * usuario, no perderse en un "no se pudo enviar".
 */

const ENDPOINT = "https://api.resend.com/emails";
const TIMEOUT_MS = 20_000;

export class ErrorResend extends Error {
  constructor(mensaje, { status = null, cause } = {}) {
    super(mensaje, cause ? { cause } : undefined);
    this.name = "ErrorResend";
    this.status = status;
  }
}

async function leerJson(respuesta) {
  try {
    return await respuesta.json();
  } catch {
    return null;
  }
}

function mensajeDeError(cuerpo, status) {
  return (
    cuerpo?.message ??
    cuerpo?.error?.message ??
    `Resend respondió ${status}`
  );
}

/**
 * Manda un correo y devuelve `{ id }`.
 *
 * Cuando hay `idempotencyKey`, Resend no repite el envío si se reintenta la
 * misma request en las 24 horas: es la última red contra un doble clic.
 */
export async function enviarEmail(
  {
    apiKey,
    from,
    to,
    subject,
    text,
    html,
    attachments = [],
    idempotencyKey = null,
  },
  { fetchImpl = fetch, signal } = {},
) {
  if (!apiKey) {
    throw new ErrorResend("Falta RESEND_API_KEY en el entorno del servidor");
  }

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };

  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

  const payload = { from, to, subject, text, html, attachments };
  if (idempotencyKey) {
    payload.headers = { "X-Entity-Ref-ID": idempotencyKey };
  }

  let respuesta;

  try {
    respuesta = await fetchImpl(ENDPOINT, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: signal ?? AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (falla) {
    throw new ErrorResend(
      `No se pudo contactar a Resend: ${falla?.message ?? falla}`,
      { cause: falla },
    );
  }

  const cuerpo = await leerJson(respuesta);

  if (!respuesta.ok) {
    throw new ErrorResend(mensajeDeError(cuerpo, respuesta.status), {
      status: respuesta.status,
    });
  }

  return { id: cuerpo?.id ?? cuerpo?.data?.id ?? null };
}
