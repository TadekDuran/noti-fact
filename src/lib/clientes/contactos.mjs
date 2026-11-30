/**
 * Lectura de la planilla de contactos del cliente.
 *
 * La planilla real viene con encabezados irregulares: la columna del nombre no
 * tiene título y el teléfono aparece dos veces (formateado y normalizado por
 * fórmula). El parser se adapta a eso sin adivinar: si un dato no se puede
 * normalizar, se reporta y el contacto se importa con lo que sí sirve.
 *
 * El formato se detecta por contenido y la hoja por sus encabezados, no por el
 * nombre (ver `../excel.mjs`).
 *
 * Reglas:
 *   - El código de cliente es la identidad. Sin código válido, la fila se rechaza.
 *   - Un código repetido se aparta entero y se reporta: elegir una fila al azar
 *     puede dejar el contacto equivocado.
 *   - Una fila sin nombre ni ningún contacto no aporta nada y se rechaza.
 *   - Los correos inválidos y los teléfonos ilegibles se reportan como advertencia.
 */

import { elegirHoja, leerFilas, leerLibro, texto } from "../excel.mjs";

const ALIAS = {
  nro_cliente: [
    "n cliente",
    "nro cliente",
    "numero cliente",
    "nro de cliente",
    "codigo cliente",
    "cod cliente",
  ],
  razon_social: ["nombre", "razon social", "cliente"],
  // El teléfono normalizado por fórmula (columna D en la planilla real).
  telefono: ["telefono"],
  // El teléfono tal como lo escribe el cliente (columna C en la planilla real).
  telefono_formateado: ["telefono 1"],
  email: ["mails 1", "mail 1", "email 1", "mail", "email", "correo"],
  email_2: ["mails 2", "mail 2", "email 2", "correo 2"],
};

/** Sin la columna del código no hay identidad: la hoja no sirve. */
const CAMPOS_REQUERIDOS = ["nro_cliente"];

/** Código de cliente a entero positivo. Null si no sirve. */
export function normalizarCodigoCliente(valor) {
  if (typeof valor === "number") {
    return Number.isInteger(valor) && valor > 0 && valor <= 2_147_483_647
      ? valor
      : null;
  }

  const limpio = texto(valor);
  if (!/^\d{1,10}$/.test(limpio)) return null;

  const numero = Number(limpio);
  return numero > 0 && numero <= 2_147_483_647 ? numero : null;
}

/**
 * Teléfono a dígitos, sin `+`, espacios ni guiones. El largo aceptado va de 7 a
 * 15 dígitos (E.164). Null si no parece un teléfono.
 */
export function normalizarTelefono(valor) {
  const limpio = texto(valor);
  if (!limpio) return null;

  const digitos = limpio.replace(/\D/g, "");
  return digitos.length >= 7 && digitos.length <= 15 ? digitos : null;
}

/** Correo normalizado a minúsculas. Null si no tiene forma de correo. */
export function normalizarEmail(valor) {
  const limpio = texto(valor).toLowerCase();
  if (!limpio) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpio) ? limpio : null;
}

/** Lista de emails normalizada: minúsculas, sin vacíos y sin repetidos. */
export function normalizarEmails(valores) {
  const vistos = new Set();
  const emails = [];

  for (const valor of aLista(valores)) {
    const email = normalizarEmail(valor);
    if (!email || vistos.has(email)) continue;
    vistos.add(email);
    emails.push(email);
  }

  return emails;
}

/** Lista de teléfonos normalizada: solo dígitos, sin vacíos y sin repetidos. */
export function normalizarTelefonos(valores) {
  const vistos = new Set();
  const telefonos = [];

  for (const valor of aLista(valores)) {
    const telefono = normalizarTelefono(valor);
    if (!telefono || vistos.has(telefono)) continue;
    vistos.add(telefono);
    telefonos.push(telefono);
  }

  return telefonos;
}

/**
 * Regla de actualización de una lista de contactos desde el archivo.
 *
 * La planilla manda sobre lo guardado: si trae valores, reemplazan la lista
 * completa (un correo nuevo saca al viejo). Si no trae ninguno —celda vacía o
 * columna ausente— lo guardado queda como estaba, así un export incompleto no
 * borra contactos.
 *
 * `nuevas` ya viene normalizada y deduplicada por `normalizarEmails` o
 * `normalizarTelefonos`.
 */
export function actualizarLista(previas = [], nuevas = []) {
  const traidas = aLista(nuevas);
  return traidas.length > 0 ? traidas : aLista(previas);
}

/**
 * Fila a persistir: la del archivo cruzada con lo que ya estaba guardado.
 *
 * `previo` es la fila actual del cliente en `public.clientes`, o `null` si es un
 * alta. Acá vive la regla de actualización completa, para que el repositorio solo
 * se ocupe de escribir: `razon_social` y los contactos que trae el archivo
 * reemplazan; lo que el archivo no trae se conserva (ver `actualizarLista`).
 */
export function combinarContacto(previo = null, contacto = {}) {
  return {
    razon_social: contacto.razon_social ?? previo?.razon_social ?? null,
    emails: actualizarLista(
      previo?.emails ?? [],
      normalizarEmails([contacto.email, contacto.email_2]),
    ),
    telefonos: actualizarLista(
      previo?.telefonos ?? [],
      normalizarTelefonos([contacto.telefono]),
    ),
  };
}

/**
 * ¿La fila combinada difiere de lo que ya está guardado?
 *
 * Sin fila previa siempre hay algo que escribir. Con fila previa se comparan los
 * tres campos persistidos: una planilla que no trae novedades no debe reportar
 * al cliente como actualizado ni reescribir su `updated_at`.
 *
 * El orden de las listas cuenta: el primero es el contacto principal, así que
 * los mismos correos en otro orden sí son un cambio.
 */
export function cambiaContacto(previo, combinado = {}) {
  if (!previo) return true;

  return (
    (previo.razon_social ?? null) !== (combinado.razon_social ?? null) ||
    !mismasListas(previo.emails, combinado.emails) ||
    !mismasListas(previo.telefonos, combinado.telefonos)
  );
}

function mismasListas(previas, nuevas) {
  const a = aLista(previas);
  const b = aLista(nuevas);

  if (a.length !== b.length) return false;
  return a.every((valor, indice) => valor === b[indice]);
}

function aLista(valores) {
  if (valores === null || valores === undefined) return [];
  return Array.isArray(valores) ? valores : [valores];
}

/**
 * Completa el mapa de columnas con las reglas propias del export de contactos.
 * La planilla real no titula el nombre, así que si no aparece por alias se usa
 * la columna inmediatamente a la derecha del código de cliente.
 */
function completarColumnas(columnas, ancho) {
  const resultado = { ...columnas };

  if (!("razon_social" in resultado) && "nro_cliente" in resultado) {
    const candidata = resultado.nro_cliente + 1;
    if (candidata < ancho && !Object.values(resultado).includes(candidata)) {
      resultado.razon_social = candidata;
    }
  }

  // Si la planilla no trae la columna normalizada, se normaliza la formateada.
  if (!("telefono" in resultado) && "telefono_formateado" in resultado) {
    resultado.telefono = resultado.telefono_formateado;
  }

  return resultado;
}

/**
 * Lee la planilla de contactos.
 *
 * Acepta cualquier formato soportado y elige la hoja por sus encabezados. El
 * nombre de la hoja no participa en ninguna decisión.
 *
 * @param {Buffer|Uint8Array} buffer
 * @returns {Promise<{
 *   hoja: string,
 *   formato: string,
 *   filaEncabezado: number,
 *   filas: number,
 *   contactos: Array<object>,
 *   duplicados: Array<{ nro_cliente: number, cantidad: number }>,
 *   rechazados: Array<object>,
 *   advertencias: Array<object>,
 *   hojasCandidatas: string[],
 * }>}
 */
export async function leerContactos(buffer) {
  const libro = leerLibro(buffer);

  const elegida = elegirHoja(libro.hojas, {
    alias: ALIAS,
    requeridos: CAMPOS_REQUERIDOS,
  });

  const columnas = completarColumnas(elegida.columnas, elegida.ancho);
  const candidatas = [];
  const rechazados = [];
  const advertencias = [];
  let filas = 0;

  for (const fila of leerFilas(elegida.hoja, { fila: elegida.fila, columnas })) {
    const numeroFila = fila._fila;

    const valor = (campo) => fila[campo] ?? null;

    const crudo = valor("nro_cliente");
    if (texto(crudo) === "") continue; // relleno de la fórmula de teléfono

    filas += 1;

    const nroCliente = normalizarCodigoCliente(crudo);
    if (nroCliente === null) {
      rechazados.push({
        fila: numeroFila,
        motivo: "nro_cliente_invalido",
        nro_cliente: texto(crudo),
      });
      continue;
    }

    const razonSocial = texto(valor("razon_social")) || null;

    const telefonoCrudo = valor("telefono");
    const telefonoFormateado = valor("telefono_formateado");
    const telefono =
      normalizarTelefono(telefonoCrudo) ??
      normalizarTelefono(telefonoFormateado);
    if (
      !telefono &&
      (texto(telefonoCrudo) !== "" || texto(telefonoFormateado) !== "")
    ) {
      advertencias.push({
        fila: numeroFila,
        nro_cliente: nroCliente,
        campo: "telefono",
        valor: texto(telefonoCrudo) || texto(telefonoFormateado),
        motivo: "telefono_invalido",
      });
    }

    const emailCrudo = valor("email");
    const email = normalizarEmail(emailCrudo);
    if (texto(emailCrudo) && !email) {
      advertencias.push({
        fila: numeroFila,
        nro_cliente: nroCliente,
        campo: "email",
        valor: texto(emailCrudo),
        motivo: "email_invalido",
      });
    }

    const email2Crudo = valor("email_2");
    const email2 = normalizarEmail(email2Crudo);
    if (texto(email2Crudo) && !email2) {
      advertencias.push({
        fila: numeroFila,
        nro_cliente: nroCliente,
        campo: "email_2",
        valor: texto(email2Crudo),
        motivo: "email_invalido",
      });
    }

    if (!razonSocial && !telefono && !email && !email2) {
      rechazados.push({
        fila: numeroFila,
        motivo: "sin_datos",
        nro_cliente: nroCliente,
      });
      continue;
    }

    candidatas.push({
      nro_cliente: nroCliente,
      razon_social: razonSocial,
      telefono,
      email,
      email_2: email2,
    });
  }

  const ocurrencias = new Map();
  for (const contacto of candidatas) {
    ocurrencias.set(
      contacto.nro_cliente,
      (ocurrencias.get(contacto.nro_cliente) ?? 0) + 1,
    );
  }

  const duplicados = [...ocurrencias.entries()]
    .filter(([, cantidad]) => cantidad > 1)
    .map(([nroCliente, cantidad]) => ({ nro_cliente: nroCliente, cantidad }))
    .sort((a, b) => a.nro_cliente - b.nro_cliente);

  const contactos = candidatas.filter(
    (contacto) => ocurrencias.get(contacto.nro_cliente) === 1,
  );

  return {
    hoja: elegida.nombre,
    formato: libro.formato,
    filaEncabezado: elegida.fila,
    filas,
    contactos,
    duplicados,
    rechazados,
    advertencias,
    hojasCandidatas: elegida.candidatas,
  };
}
