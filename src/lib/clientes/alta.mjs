/**
 * Validación de `POST /api/clientes`.
 *
 * Lógica pura, igual que `edicion.mjs`: recibe el cuerpo ya parseado y devuelve
 * el registro normalizado listo para insertar. Lanza con un mensaje accionable
 * y el route lo traduce a 400.
 *
 * Diferencias deliberadas con `PATCH`:
 *   - `nro_cliente` es obligatorio: es la identidad del alta.
 *   - `emails` y `telefonos` ausentes quedan en lista vacía, no "sin tocar".
 *   - Un cliente sin ningún dato además del código se rechaza: replicaría una
 *     fila `sin_datos` del import y no habría a quién notificarle.
 */

import {
  normalizarCodigoCliente,
  normalizarEmail,
  normalizarEmails,
  normalizarTelefono,
  normalizarTelefonos,
} from "./contactos.mjs";
import { listaValidada } from "./edicion.mjs";

export const CAMPOS_ALTA = [
  "nro_cliente",
  "razon_social",
  "emails",
  "telefonos",
];

export function normalizarNuevoCliente(cuerpo) {
  if (cuerpo === null || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
    throw new Error("El cuerpo debe ser un objeto JSON");
  }

  const desconocidos = Object.keys(cuerpo).filter(
    (campo) => !CAMPOS_ALTA.includes(campo),
  );
  if (desconocidos.length > 0) {
    throw new Error(`Campos desconocidos: ${desconocidos.join(", ")}`);
  }

  if (!("nro_cliente" in cuerpo)) {
    throw new Error("Falta el campo obligatorio 'nro_cliente'");
  }

  const nroCliente = normalizarCodigoCliente(cuerpo.nro_cliente);
  if (nroCliente === null) {
    throw new Error("'nro_cliente' debe ser un entero positivo");
  }

  let razonSocial = null;
  if ("razon_social" in cuerpo && cuerpo.razon_social !== null) {
    const valor = cuerpo.razon_social;
    if (typeof valor !== "string" || valor.trim() === "") {
      throw new Error("'razon_social' debe ser un texto no vacío");
    }
    razonSocial = valor.trim();
  }

  const emails = listaValidada(
    cuerpo.emails ?? [],
    normalizarEmail,
    normalizarEmails,
    "emails",
    "email",
  );

  const telefonos = listaValidada(
    cuerpo.telefonos ?? [],
    normalizarTelefono,
    normalizarTelefonos,
    "telefonos",
    "teléfono",
  );

  if (!razonSocial && emails.length === 0 && telefonos.length === 0) {
    throw new Error(
      "Indicá al menos un dato además del 'nro_cliente': razón social, email o teléfono",
    );
  }

  return {
    nro_cliente: nroCliente,
    razon_social: razonSocial,
    emails,
    telefonos,
  };
}
