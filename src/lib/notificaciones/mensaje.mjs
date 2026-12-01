/**
 * Texto del correo de notificación de comprobantes pendientes.
 *
 * Puro a propósito: no toca red ni React. El asunto y el cuerpo salen de las
 * mismas entradas que se adjuntan, así el correo nunca promete un comprobante
 * que no viaja en el mensaje.
 *
 * La copia vive una sola vez, en `PLANTILLA`. El texto plano y el HTML son dos
 * renderizados de esa misma plantilla: el cliente de correo elige cuál muestra
 * (Gmail muestra el HTML) y no pueden divergir. Si hay que cambiar una frase,
 * se cambia acá y sale en los dos.
 */

import {
  etiquetaComprobante,
  formatearFechaCorta,
} from "../comprobantes/etiqueta.mjs";

/**
 * Copia del correo. Única fuente: el asunto, el texto plano y el HTML salen de
 * acá. Para adaptar el producto a otro cliente alcanza con editar este objeto;
 * ninguna frase está escrita en otro lado.
 */
const PLANTILLA = {
  asunto: {
    singular: "Comprobante pendiente de pago",
    plural: "Comprobantes pendientes de pago",
  },
  intro:
    "Le escribimos para recordarle los comprobantes que siguen pendientes de pago:",
  adjuntos: "Adjuntamos los comprobantes en PDF en este correo.",
  aviso: "Si el pago ya fue realizado, puede ignorar este mensaje.",
  despedida: "Saludos,",
  firma: "Aloi Sanitarios",
  nota: "Este es un mensaje automático generado por el sistema de notificaciones. Por favor, no responda a este correo ya que esta casilla no es supervisada.",
  encabezadoComprobante: "Comprobante",
  encabezadoVencimiento: "Vencimiento",
};

const ESTILO_CELDA =
  "border-bottom:1px solid #e4e4e7;padding:6px 12px 6px 0;text-align:left;font-size:14px;color:#18181b";

const ESTILO_ENCABEZADO = `${ESTILO_CELDA};font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#71717a`;

const ESTILO_NOTA =
  "margin:16px 0 0;padding-top:12px;border-top:1px solid #e4e4e7;color:#71717a;font-size:12px";

/** Escapa los cinco caracteres que rompen el HTML. Los datos vienen del Excel. */
function escaparHtml(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Asunto: el conteo ayuda a saber de qué se trata sin abrir el correo.
 *
 * La copia sale de `PLANTILLA`, igual que el cuerpo. El `(N)` es formato, no
 * texto: se agrega acá para no repetir la oración en dos variantes.
 */
export function asuntoDelCorreo(entradas = []) {
  const total = Array.isArray(entradas) ? entradas.length : 0;

  if (total === 1) return PLANTILLA.asunto.singular;
  if (total > 1) return `${PLANTILLA.asunto.plural} (${total})`;

  return PLANTILLA.asunto.plural;
}

function saludoDe(razonSocial) {
  const nombre = typeof razonSocial === "string" ? razonSocial.trim() : "";

  return nombre ? `Hola ${nombre}:` : "Hola, cliente:";
}

/** Línea de texto plano: `FEA A 00097213 — vence 10/12/2026`. */
function lineaDe(entrada) {
  const etiqueta = etiquetaComprobante(entrada);
  const vencimiento = entrada?.fecha_vencimiento
    ? ` — vence ${formatearFechaCorta(entrada.fecha_vencimiento)}`
    : "";

  return `${etiqueta}${vencimiento}`;
}

/** Fila de la tabla HTML con los mismos datos que `lineaDe`. */
function filaHtml(entrada) {
  const estilo = `${ESTILO_CELDA};font-family:ui-monospace,SFMono-Regular,Menlo,monospace`;

  return [
    `<tr><td style="${estilo}">${escaparHtml(etiquetaComprobante(entrada))}</td>`,
    `<td style="${estilo}">${escaparHtml(formatearFechaCorta(entrada?.fecha_vencimiento))}</td></tr>`,
  ].join("");
}

function textoDelCorreo(saludo, lista) {
  return [
    saludo,
    "",
    PLANTILLA.intro,
    "",
    ...lista.map((entrada) => `- ${lineaDe(entrada)}`),
    "",
    PLANTILLA.adjuntos,
    "",
    PLANTILLA.aviso,
    "",
    PLANTILLA.despedida,
    PLANTILLA.firma,
    "",
    "---",
    PLANTILLA.nota,
  ].join("\n");
}

function htmlDelCorreo(saludo, lista) {
  return [
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#18181b;line-height:1.5;max-width:560px">',
    `<p style="margin:0 0 12px">${escaparHtml(saludo)}</p>`,
    `<p style="margin:0 0 12px">${escaparHtml(PLANTILLA.intro)}</p>`,
    '<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 12px">',
    `<thead><tr><th style="${ESTILO_ENCABEZADO}">${escaparHtml(PLANTILLA.encabezadoComprobante)}</th><th style="${ESTILO_ENCABEZADO}">${escaparHtml(PLANTILLA.encabezadoVencimiento)}</th></tr></thead>`,
    `<tbody>${lista.map(filaHtml).join("")}</tbody>`,
    "</table>",
    `<p style="margin:0 0 12px">${escaparHtml(PLANTILLA.adjuntos)}</p>`,
    `<p style="margin:0 0 12px;color:#71717a;font-size:12px">${escaparHtml(PLANTILLA.aviso)}</p>`,
    `<p style="margin:0">${escaparHtml(PLANTILLA.despedida)}<br>${escaparHtml(PLANTILLA.firma)}</p>`,
    `<p style="${ESTILO_NOTA}">${escaparHtml(PLANTILLA.nota)}</p>`,
    "</div>",
  ].join("");
}

/**
 * Cuerpo del correo en texto plano y HTML.
 *
 * El HTML usa estilos en línea porque los clientes de correo ignoran las hojas
 * de estilo externas.
 */
export function cuerpoDelCorreo({ razonSocial, entradas = [] } = {}) {
  const saludo = saludoDe(razonSocial);
  const lista = Array.isArray(entradas) ? entradas : [];

  return {
    texto: textoDelCorreo(saludo, lista),
    html: htmlDelCorreo(saludo, lista),
  };
}
