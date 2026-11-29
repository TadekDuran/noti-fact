/**
 * Validación de `PATCH /api/clientes/[nroCliente]`.
 *
 * Lógica pura: recibe el cuerpo ya parseado y devuelve solo los campos
 * normalizados. Lanza con un mensaje accionable; el route lo traduce a 400.
 *
 * Semántica: edición parcial. Un campo ausente no se toca; `null` limpia una
 * lista. `razon_social` no se puede vaciar: es el nombre del cliente.
 *
 * `listaValidada` también la usa el alta (`alta.mjs`): las reglas de una lista
 * de contactos son las mismas para crear y para editar.
 */

import {
  normalizarEmail,
  normalizarTelefono,
  normalizarEmails,
  normalizarTelefonos,
} from "./contactos.mjs";

export const CAMPOS_EDITABLES = ["razon_social", "emails", "telefonos"];

export function normalizarCambios(cuerpo) {
  if (cuerpo === null || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
    throw new Error("El cuerpo debe ser un objeto JSON");
  }

  const desconocidos = Object.keys(cuerpo).filter(
    (campo) => !CAMPOS_EDITABLES.includes(campo),
  );
  if (desconocidos.length > 0) {
    throw new Error(`Campos no editables: ${desconocidos.join(", ")}`);
  }

  const cambios = {};

  if ("razon_social" in cuerpo) {
    const valor = cuerpo.razon_social;
    if (typeof valor !== "string" || valor.trim() === "") {
      throw new Error("'razon_social' debe ser un texto no vacío");
    }
    cambios.razon_social = valor.trim();
  }

  if ("emails" in cuerpo) {
    cambios.emails = listaValidada(
      cuerpo.emails,
      normalizarEmail,
      normalizarEmails,
      "emails",
      "email",
    );
  }

  if ("telefonos" in cuerpo) {
    cambios.telefonos = listaValidada(
      cuerpo.telefonos,
      normalizarTelefono,
      normalizarTelefonos,
      "telefonos",
      "teléfono",
    );
  }

  if (Object.keys(cambios).length === 0) {
    throw new Error(`Indicá al menos un campo: ${CAMPOS_EDITABLES.join(", ")}`);
  }

  return cambios;
}

export function listaValidada(valor, normalizarUno, normalizarLista, campo, etiqueta) {
  if (valor === null) return [];
  if (!Array.isArray(valor)) {
    throw new Error(`'${campo}' debe ser una lista o null`);
  }

  for (const item of valor) {
    if (!normalizarUno(item)) {
      throw new Error(
        `'${campo}' tiene un ${etiqueta} inválido: ${JSON.stringify(item)}`,
      );
    }
  }

  return normalizarLista(valor);
}
