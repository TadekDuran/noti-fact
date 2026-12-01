/**
 * Textos del resultado de un envío, para la UI.
 *
 * Puro a propósito: no toca red ni React, así se testea con `node --test`. Los
 * motivos viajan como códigos estables desde el servidor; acá se traducen a
 * frases. La UI nunca inventa una frase a partir de un `if` suelto.
 */

export const MOTIVO_TEXTO = {
  sin_pendientes: "No tiene comprobantes pendientes en este lote",
  sin_email: "No tiene correo registrado",
  sin_pdf: "No tiene ningún PDF disponible",
  adjuntos_demasiado_grandes: "Los adjuntos superan el límite de tamaño",
  ya_notificado: "Ya se notificó en este lote",
  en_curso: "Otro envío está en curso",
  proveedor_error: "El proveedor rechazó el envío",
  whatsapp_no_configurado: "WhatsApp todavía no está configurado",
  resend_no_configurado: "Falta configurar Resend en el servidor",
};

/** Frase corta de un motivo. Un código nuevo cae en una frase honesta. */
export function textoDeMotivo(motivo) {
  return MOTIVO_TEXTO[motivo] ?? "No se envió";
}

function plural(cantidad, singular, varios) {
  return `${cantidad} ${cantidad === 1 ? singular : varios}`;
}

/**
 * Resumen legible para el toast del módulo.
 *
 * Devuelve `{ tono, mensaje }`; el tono decide el color del toast. Un envío sin
 * errores y con al menos un correo es positivo; sin correos y sin errores es
 * neutro (nada que celebrar); con errores es `danger`.
 */
export function describirResultado(resultado = {}) {
  const resumen = resultado?.resumen ?? {};
  const enviados = Number(resumen.enviados ?? 0);
  const omitidos = Number(resumen.omitidos ?? 0);
  const errores = Number(resumen.errores ?? 0);
  const comprobantes = Number(resumen.comprobantes ?? 0);

  const partes = [];

  if (enviados > 0) {
    partes.push(
      `${enviados === 1 ? "Se envió" : "Se enviaron"} ${plural(enviados, "correo", "correos")} con ${plural(comprobantes, "comprobante", "comprobantes")}`,
    );
  } else {
    partes.push("No se envió ningún correo");
  }

  if (omitidos > 0) {
    partes.push(`${plural(omitidos, "cliente omitido", "clientes omitidos")}`);
  }

  if (errores > 0) {
    partes.push(`${plural(errores, "con error", "con error")}`);
  }

  const tono =
    errores > 0 ? "danger" : enviados > 0 ? "positive" : "neutral";

  return { tono, mensaje: `${partes.join(". ")}.` };
}

/**
 * Filas del detalle: solo lo que no salió limpio, con su motivo ya traducido.
 *
 * Mandar 200 filas al diálogo cuando 180 salieron bien es ruido; el usuario
 * necesita ver lo que tiene que arreglar.
 */
export function detalleDeResultado(resultados = []) {
  return (resultados ?? [])
    .filter((fila) => fila?.estado !== "enviado")
    .map((fila) => ({
      nroCliente: fila?.nro_cliente ?? null,
      razonSocial: fila?.razon_social ?? null,
      estado: fila?.estado ?? "omitido",
      motivo: textoDeMotivo(fila?.motivo),
      error: fila?.error ?? null,
    }));
}
