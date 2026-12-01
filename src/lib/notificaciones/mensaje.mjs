/**
 * Texto y plantilla React Email del correo de notificación de comprobantes pendientes.
 *
 * El asunto y el cuerpo salen de las mismas entradas que se adjuntan, así el
 * correo nunca promete un comprobante que no viaja en el mensaje.
 *
 * La copia vive una sola vez, en `PLANTILLA`. El texto plano y el HTML (armado
 * con componentes de React Email) son dos renderizados de esa misma plantilla:
 * el cliente de correo elige cuál muestra y no pueden divergir. Si hay que
 * cambiar una frase, se cambia acá y sale en los dos.
 */

import { createElement } from "react";
import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
  render,
} from "react-email";

import {
  etiquetaComprobante,
  formatearFechaCorta,
} from "../comprobantes/etiqueta.mjs";

const h = createElement;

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

const ESTILOS = {
  body: {
    backgroundColor: "#f4f4f5",
    fontFamily:
      "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    color: "#18181b",
    margin: "0",
    padding: "32px 16px",
  },
  container: {
    maxWidth: "560px",
    margin: "0 auto",
    backgroundColor: "#ffffff",
    border: "1px solid #e4e4e7",
    borderRadius: "12px",
    overflow: "hidden",
  },
  header: {
    padding: "24px 28px 18px",
    borderBottom: "1px solid #f4f4f5",
    backgroundColor: "#fafafa",
  },
  brandBadge: {
    fontSize: "11px",
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    color: "#71717a",
    margin: "0 0 6px",
  },
  title: {
    fontSize: "18px",
    fontWeight: 600,
    color: "#18181b",
    margin: "0",
    lineHeight: "1.35",
  },
  content: {
    padding: "24px 28px",
  },
  saludo: {
    fontSize: "15px",
    fontWeight: 600,
    color: "#18181b",
    lineHeight: "1.5",
    margin: "0 0 12px",
  },
  paragraph: {
    fontSize: "14px",
    color: "#3f3f46",
    lineHeight: "1.6",
    margin: "0 0 16px",
  },
  tableWrapper: {
    border: "1px solid #e4e4e7",
    borderRadius: "8px",
    overflow: "hidden",
    margin: "0 0 18px",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
  },
  th: {
    backgroundColor: "#fafafa",
    borderBottom: "1px solid #e4e4e7",
    padding: "10px 14px",
    textAlign: "left",
    fontSize: "11px",
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    color: "#71717a",
  },
  thRight: {
    backgroundColor: "#fafafa",
    borderBottom: "1px solid #e4e4e7",
    padding: "10px 14px",
    textAlign: "right",
    fontSize: "11px",
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    color: "#71717a",
  },
  td: {
    borderBottom: "1px solid #f4f4f5",
    padding: "11px 14px",
    textAlign: "left",
    fontSize: "13px",
    fontWeight: 600,
    color: "#18181b",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  },
  tdRight: {
    borderBottom: "1px solid #f4f4f5",
    padding: "11px 14px",
    textAlign: "right",
    fontSize: "13px",
    color: "#52525b",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  },
  callout: {
    backgroundColor: "#fafafa",
    border: "1px solid #e4e4e7",
    borderRadius: "8px",
    padding: "12px 14px",
    margin: "0 0 16px",
  },
  calloutText: {
    fontSize: "13px",
    color: "#27272a",
    lineHeight: "1.5",
    margin: "0",
  },
  aviso: {
    fontSize: "12px",
    color: "#71717a",
    lineHeight: "1.5",
    margin: "0 0 20px",
  },
  firma: {
    fontSize: "14px",
    color: "#18181b",
    lineHeight: "1.5",
    margin: "0",
  },
  footer: {
    padding: "16px 28px 20px",
    borderTop: "1px solid #e4e4e7",
    backgroundColor: "#fafafa",
  },
  nota: {
    margin: "0",
    color: "#71717a",
    fontSize: "12px",
    lineHeight: "1.5",
  },
};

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

/**
 * Componente de React Email para la notificación de comprobantes pendientes.
 */
export function CorreoComprobantesPendientes({ saludo, entradas = [] } = {}) {
  const asunto = asuntoDelCorreo(entradas);
  const ultimoIndice = entradas.length - 1;

  return h(
    Html,
    { lang: "es", dir: "ltr" },
    h(Head, null),
    h(Preview, null, `${saludo} ${PLANTILLA.intro}`),
    h(
      Body,
      { lang: "es", dir: "ltr", style: ESTILOS.body },
      h(
        Container,
        { style: ESTILOS.container },
        h(
          Section,
          { style: ESTILOS.header },
          h(Text, { style: ESTILOS.brandBadge }, PLANTILLA.firma),
          h(Heading, { as: "h1", style: ESTILOS.title }, asunto),
        ),
        h(
          Section,
          { style: ESTILOS.content },
          h(Text, { style: ESTILOS.saludo }, saludo),
          h(Text, { style: ESTILOS.paragraph }, PLANTILLA.intro),
          h(
            "div",
            { style: ESTILOS.tableWrapper },
            h(
              "table",
              {
                cellPadding: "0",
                cellSpacing: "0",
                border: "0",
                style: ESTILOS.table,
              },
              h(
                "thead",
                null,
                h(
                  "tr",
                  null,
                  h("th", { style: ESTILOS.th }, PLANTILLA.encabezadoComprobante),
                  h(
                    "th",
                    { style: ESTILOS.thRight },
                    PLANTILLA.encabezadoVencimiento,
                  ),
                ),
              ),
              h(
                "tbody",
                null,
                entradas.map((entrada, indice) => {
                  const esUltima = indice === ultimoIndice;
                  const estiloIzq = esUltima
                    ? { ...ESTILOS.td, borderBottom: "none" }
                    : ESTILOS.td;
                  const estiloDer = esUltima
                    ? { ...ESTILOS.tdRight, borderBottom: "none" }
                    : ESTILOS.tdRight;

                  return h(
                    "tr",
                    { key: entrada?.id ?? indice },
                    h("td", { style: estiloIzq }, etiquetaComprobante(entrada)),
                    h(
                      "td",
                      { style: estiloDer },
                      formatearFechaCorta(entrada?.fecha_vencimiento),
                    ),
                  );
                }),
              ),
            ),
          ),
          h(
            "div",
            { style: ESTILOS.callout },
            h(Text, { style: ESTILOS.calloutText }, PLANTILLA.adjuntos),
          ),
          h(Text, { style: ESTILOS.aviso }, PLANTILLA.aviso),
          h(
            Text,
            { style: ESTILOS.firma },
            PLANTILLA.despedida,
            h("br", null),
            h("strong", null, PLANTILLA.firma),
          ),
        ),
        h(
          Section,
          { style: ESTILOS.footer },
          h(Text, { style: ESTILOS.nota }, PLANTILLA.nota),
        ),
      ),
    ),
  );
}

function htmlDelCorreo(saludo, lista) {
  return render(
    h(CorreoComprobantesPendientes, { saludo, entradas: lista }),
  );
}

/**
 * Cuerpo del correo en texto plano y HTML (renderizado con React Email).
 */
export async function cuerpoDelCorreo({ razonSocial, entradas = [] } = {}) {
  const saludo = saludoDe(razonSocial);
  const lista = Array.isArray(entradas) ? entradas : [];

  return {
    texto: textoDelCorreo(saludo, lista),
    html: await htmlDelCorreo(saludo, lista),
  };
}
