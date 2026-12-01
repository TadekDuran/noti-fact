/**
 * Motor de envío de notificaciones, un cliente por correo.
 *
 * Puro respecto de la infraestructura: recibe un `puerto` con las cuatro
 * operaciones que tocan el mundo (`descargarPdf`, `enviarEmail`, `reclamarEnvio`,
 * `cerrarEnvio`). Así el orden de las decisiones —quién se omite, cuándo se
 * reclama, qué se marca— se testea sin red ni base.
 *
 * Reglas que no se negocian acá:
 * - Solo viaja lo que tiene PDF: el correo nunca promete un comprobante ausente.
 * - Se reclama el envío antes de mandar, para que un doble clic no duplique.
 * - Una falla no corta la tanda: cada cliente trae su propio estado.
 * - Las entradas vuelven para marcarlas `notificado` solo si el proveedor aceptó.
 */

import { prepararAdjuntos } from "./adjuntos.mjs";
import { asuntoDelCorreo, cuerpoDelCorreo } from "./mensaje.mjs";

/** Motivos tipados. La UI y el log leen estos códigos, no frases libres. */
export const MOTIVO = {
  SIN_PENDIENTES: "sin_pendientes",
  SIN_EMAIL: "sin_email",
  SIN_PDF: "sin_pdf",
  ADJUNTOS_GRANDES: "adjuntos_demasiado_grandes",
  YA_NOTIFICADO: "ya_notificado",
  EN_CURSO: "en_curso",
  PROVEEDOR: "proveedor_error",
  WHATSAPP_NO_CONFIGURADO: "whatsapp_no_configurado",
};

function normalizarEmails(valores) {
  if (!Array.isArray(valores)) return [];

  const vistos = new Set();
  const emails = [];

  for (const valor of valores) {
    if (typeof valor !== "string") continue;

    const email = valor.trim().toLowerCase();
    if (!email || vistos.has(email)) continue;

    vistos.add(email);
    emails.push(email);
  }

  return emails;
}

function mensajeDe(falla) {
  return falla?.message ?? String(falla);
}

/**
 * Envía el correo de cada cliente y devuelve qué pasó con cada uno.
 *
 * `canal: "email"` manda correo. `canal: "ambos"` manda correo y reporta
 * WhatsApp como omitido porque todavía no está implementado: la UI necesita ver
 * la diferencia entre "salió" y "no hay con qué".
 */
export async function notificarClientes(
  clientes = [],
  { loteId, canal = "email", correo = {}, puerto = {}, maxBytes } = {},
) {
  const { descargarPdf, enviarEmail, reclamarEnvio, cerrarEnvio } = puerto;

  const resultados = [];
  const entradasNotificadas = [];
  let enviados = 0;
  let omitidos = 0;
  let errores = 0;
  let comprobantes = 0;

  for (const cliente of clientes ?? []) {
    const entradas = Array.isArray(cliente?.entradas) ? cliente.entradas : [];

    const resultado = {
      nro_cliente: cliente?.nroCliente ?? null,
      razon_social: cliente?.razonSocial ?? null,
      estado: "omitido",
      motivo: null,
      error: null,
      registro: null,
      comprobantes: 0,
      sin_pdf: 0,
      canales: [],
    };

    const whatsapp = () =>
      resultado.canales.push({
        canal: "whatsapp",
        estado: "omitido",
        motivo: MOTIVO.WHATSAPP_NO_CONFIGURADO,
      });

    const omitir = (motivo) => {
      resultado.estado = "omitido";
      resultado.motivo = motivo;
      omitidos += 1;

      if (canal === "ambos") whatsapp();

      resultados.push(resultado);
    };

    if (entradas.length === 0) {
      omitir(MOTIVO.SIN_PENDIENTES);
      continue;
    }

    const emails = normalizarEmails(cliente?.emails);

    if (emails.length === 0) {
      omitir(MOTIVO.SIN_EMAIL);
      continue;
    }

    const adjuntos = await prepararAdjuntos(entradas, {
      descargarPdf,
      maxBytes,
    });

    resultado.sin_pdf = adjuntos.sinPdf.length;

    if (adjuntos.excedeTamano) {
      omitir(MOTIVO.ADJUNTOS_GRANDES);
      continue;
    }

    if (adjuntos.adjuntos.length === 0) {
      omitir(MOTIVO.SIN_PDF);
      continue;
    }

    const incluidas = entradas.filter((entrada) =>
      adjuntos.incluidas.includes(Number(entrada?.id)),
    );

    const reclamo = await reclamarEnvio({
      loteId,
      nroCliente: resultado.nro_cliente,
      canal: "email",
      destino: emails.join(", "),
      entradas: incluidas.length,
    });

    if (!reclamo?.reclamada) {
      resultado.canales.push({
        canal: "email",
        estado: "omitido",
        motivo: reclamo?.motivo ?? MOTIVO.EN_CURSO,
      });
      omitir(reclamo?.motivo ?? MOTIVO.EN_CURSO);
      continue;
    }

    const { texto, html } = await cuerpoDelCorreo({
      razonSocial: resultado.razon_social,
      entradas: incluidas,
    });

    let proveedorId = null;
    let estadoEnvio = "enviado";
    let motivo = null;
    let error = null;

    try {
      const enviado = await enviarEmail({
        apiKey: correo?.apiKey,
        from: correo?.from,
        to: emails,
        subject: asuntoDelCorreo(incluidas),
        text: texto,
        html,
        attachments: adjuntos.adjuntos,
        idempotencyKey: `lote-${loteId}/${resultado.nro_cliente}/email`,
      });

      proveedorId = enviado?.id ?? null;
    } catch (falla) {
      estadoEnvio = "error";
      motivo = MOTIVO.PROVEEDOR;
      error = mensajeDe(falla);
    }

    resultado.registro = true;

    try {
      await cerrarEnvio({
        id: reclamo.id,
        estado: estadoEnvio,
        motivo,
        proveedorId,
        error,
        entradas: incluidas.length,
      });
    } catch {
      resultado.registro = false;
    }

    resultado.canales.push({
      canal: "email",
      estado: estadoEnvio,
      motivo,
      proveedor_id: proveedorId,
    });

    if (estadoEnvio === "enviado") {
      resultado.estado = "enviado";
      resultado.motivo = null;
      resultado.comprobantes = incluidas.length;
      entradasNotificadas.push(
        ...incluidas.map((entrada) => Number(entrada.id)),
      );
      enviados += 1;
      comprobantes += incluidas.length;
    } else {
      resultado.estado = "error";
      resultado.motivo = MOTIVO.PROVEEDOR;
      resultado.error = error;
      errores += 1;
    }

    if (canal === "ambos") whatsapp();

    resultados.push(resultado);
  }

  return {
    resultados,
    entradas: entradasNotificadas,
    resumen: {
      clientes: (clientes ?? []).length,
      enviados,
      omitidos,
      errores,
      comprobantes,
      whatsapp_no_configurado: canal === "ambos",
    },
  };
}
