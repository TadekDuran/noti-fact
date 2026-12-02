import { getAdminSession } from "@/lib/auth/require-admin";
import { listarContactos } from "@/lib/clientes/repositorio.mjs";
import {
  listarEntradasDeLote,
  marcarNotificadas,
} from "@/lib/entradas/repositorio.mjs";
import { descargarPdf } from "@/lib/storage/objeto.mjs";
import { MOTIVO, notificarClientes } from "@/lib/notificaciones/envio.mjs";
import { cerrarEnvio, reclamarEnvio } from "@/lib/notificaciones/repositorio.mjs";
import { enviarEmail } from "@/lib/notificaciones/resend.mjs";
import { normalizarSolicitud } from "@/lib/notificaciones/solicitud.mjs";

/**
 * POST /api/notificaciones
 *
 * Manda de verdad. Un correo por cliente con los PDFs de sus comprobantes
 * pendientes del lote, y registra el envío en `public.notificaciones`.
 *
 * Entrada:
 *   { lote_id: number, canal: "email" | "telefono" | "ambos", clientes: number[] }
 *
 * Respuesta:
 *   { lote, canal, resumen, resultados, actualizadas }
 *
 * Reglas:
 * - El canal `telefono` (solo WhatsApp) responde 409: la plantilla de Meta no
 *   está aprobada y fingir el envío sería peor que no tenerlo.
 * - `ambos` manda el correo y reporta WhatsApp como omitido, sin inventar.
 * - Solo se marcan `notificado` las entradas que viajaron adjuntas y cuyo
 *   correo el proveedor aceptó.
 * - La idempotencia vive en `reclamarEnvio`: el mismo lote no se manda dos
 *   veces, pero un lote nuevo habilita volver a notificar.
 *
 * `maxDuration` da aire para tandas grandes: la descarga de PDFs y el envío se
 * hacen cliente por cliente, sin paralelizar, para no pegarle al límite de
 * Resend ni llenar la memoria con todos los adjuntos a la vez.
 */

export const maxDuration = 300;

function json(data, status = 200) {
  return Response.json(data, { status });
}

/** Credenciales de Resend, o `null` si falta configurarlas. */
function configuracionCorreo() {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;

  if (!apiKey || !from) return null;

  return { apiKey, from };
}

/** Agrupa las entradas del lote por cliente, en el orden pedido. */
function agruparPorCliente(entradas, clientes, contactos) {
  const pendientes = new Map();

  for (const entrada of entradas) {
    if (entrada?.estado !== "pendiente") continue;

    const clave = Number(entrada?.nro_cliente);
    if (!pendientes.has(clave)) pendientes.set(clave, []);
    pendientes.get(clave).push(entrada);
  }

  return clientes.map((nroCliente) => {
    const contacto = contactos?.get(String(nroCliente)) ?? null;

    return {
      nroCliente,
      razonSocial: contacto?.razon_social ?? null,
      emails: Array.isArray(contacto?.emails) ? contacto.emails : [],
      telefonos: Array.isArray(contacto?.telefonos) ? contacto.telefonos : [],
      entradas: pendientes.get(nroCliente) ?? [],
    };
  });
}

export async function POST(request) {
  const session = await getAdminSession();
  if (!session) return json({ error: "No autorizado" }, 401);

  let cuerpo;
  try {
    cuerpo = await request.json();
  } catch {
    return json({ error: "El cuerpo no es JSON válido" }, 400);
  }

  let solicitud;
  try {
    solicitud = normalizarSolicitud(cuerpo);
  } catch (falla) {
    return json({ error: falla?.message ?? "Solicitud inválida" }, 400);
  }

  const { loteId, canal, clientes } = solicitud;

  // WhatsApp solo: no hay plantilla aprobada. Se falla cerrado y no se escribe
  // nada, así el usuario no cree que salió algo.
  if (canal === "telefono") {
    return json(
      {
        error: "WhatsApp todavía no está configurado.",
        motivo: MOTIVO.WHATSAPP_NO_CONFIGURADO,
      },
      409,
    );
  }

  const correo = configuracionCorreo();

  if (!correo) {
    return json(
      {
        error:
          "Falta configurar RESEND_API_KEY y RESEND_FROM_EMAIL en el entorno del servidor.",
        motivo: "resend_no_configurado",
      },
      503,
    );
  }

  try {
    const [entradas, contactos] = await Promise.all([
      listarEntradasDeLote(loteId),
      listarContactos(),
    ]);

    const grupos = agruparPorCliente(entradas, clientes, contactos);

    const resultado = await notificarClientes(grupos, {
      loteId,
      canal,
      correo,
      puerto: {
        descargarPdf,
        enviarEmail: (mensaje) => enviarEmail(mensaje),
        reclamarEnvio,
        cerrarEnvio,
      },
    });

    // Marcar las entradas es un efecto posterior al envío: si falla, el correo
    // ya salió. Se informa en vez de mentir con un 500 que invite a reintentar
    // y duplique.
    let actualizadas = 0;
    let errorRegistro = null;

    if (resultado.entradas.length > 0) {
      try {
        const filas = await marcarNotificadas(resultado.entradas, "notificado");
        actualizadas = filas.length;
      } catch (falla) {
        errorRegistro = falla?.message ?? "No se pudieron marcar las entradas";
      }
    }

    return json({
      lote: loteId,
      canal,
      resumen: resultado.resumen,
      resultados: resultado.resultados,
      actualizadas,
      error_registro: errorRegistro,
    });
  } catch (falla) {
    return json(
      {
        error: falla?.message ?? "No se pudo completar el envío",
      },
      500,
    );
  }
}
