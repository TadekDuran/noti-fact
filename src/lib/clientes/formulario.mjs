/**
 * Formulario de edición de un cliente.
 *
 * Lógica pura: traduce lo que el usuario escribió en el diálogo al cuerpo de
 * `PATCH /api/clientes/[nroCliente]`. Solo viaja lo que cambió, porque el PATCH
 * es parcial: un campo ausente no se toca.
 *
 * El diálogo es la única validación temprana; la normalización de contactos
 * (minúsculas, dígitos, deduplicado) sigue siendo responsabilidad del servidor,
 * que ya la aplica en `edicion.mjs`.
 */

/** Separa contactos por coma, punto y coma o salto de línea. */
export function listaDesdeTexto(texto) {
  return String(texto ?? "")
    .split(/[,;\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function mismosValores(izquierda = [], derecha = []) {
  const a = izquierda ?? [];
  const b = derecha ?? [];

  if (a.length !== b.length) return false;
  return a.every((valor, indice) => valor === b[indice]);
}

/**
 * Cambios a enviar. `original` es el cliente ya mapeado por la vista
 * (`razonSocial`, `emails`, `telefonos`); `formulario` es lo que se escribió
 * (`razonSocial`, `emailsTexto`, `telefonosTexto`).
 *
 * Devuelve `{}` cuando no hay nada que guardar. Lanza si la razón social queda
 * vacía: es el nombre del cliente y el servidor también la rechaza.
 */
export function cambiosDeCliente(original = {}, formulario = {}) {
  const razon = String(formulario.razonSocial ?? "").trim();

  if (razon === "") {
    throw new Error("La razón social no puede quedar vacía");
  }

  const cambios = {};

  if (razon !== String(original.razonSocial ?? "").trim()) {
    cambios.razon_social = razon;
  }

  const emails = listaDesdeTexto(formulario.emailsTexto);
  if (!mismosValores(emails, original.emails ?? [])) {
    cambios.emails = emails;
  }

  const telefonos = listaDesdeTexto(formulario.telefonosTexto);
  if (!mismosValores(telefonos, original.telefonos ?? [])) {
    cambios.telefonos = telefonos;
  }

  return cambios;
}
