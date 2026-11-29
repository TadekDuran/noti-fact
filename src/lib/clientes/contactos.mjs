/**
 * Lectura del Excel de contactos del cliente.
 *
 * La planilla real viene con encabezados irregulares: la columna del nombre no
 * tiene título y el teléfono aparece dos veces (formateado y normalizado por
 * fórmula). El parser se adapta a eso sin adivinar: si un dato no se puede
 * normalizar, se reporta y el contacto se importa con lo que sí sirve.
 *
 * Reglas:
 *   - El código de cliente es la identidad. Sin código válido, la fila se rechaza.
 *   - Un código repetido se aparta entero y se reporta: elegir una fila al azar
 *     puede dejar el contacto equivocado.
 *   - Una fila sin nombre ni ningún contacto no aporta nada y se rechaza.
 *   - Los correos inválidos y los teléfonos ilegibles se reportan como advertencia.
 */

import ExcelJS from "exceljs";

import { normalizarEncabezado, texto, valorDeCelda } from "../excel.mjs";

/** Hoja del export de contactos. */
export const HOJA_CONTACTOS = "Sheet1";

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
 * Une dos listas sin repetir, conservando el orden: primero lo que ya estaba,
 * después lo nuevo. Es la regla del import aditivo.
 */
export function unirListas(previas = [], nuevas = []) {
  const vistos = new Set(previas);
  const resultado = [...previas];

  for (const valor of nuevas) {
    if (vistos.has(valor)) continue;
    vistos.add(valor);
    resultado.push(valor);
  }

  return resultado;
}

function aLista(valores) {
  if (valores === null || valores === undefined) return [];
  return Array.isArray(valores) ? valores : [valores];
}

/**
 * Mapea los encabezados a columnas. La planilla real no titula el nombre, así
 * que si no aparece por alias se usa la columna inmediatamente a la derecha
 * del código de cliente.
 */
function mapearColumnas(encabezados, cantidad) {
  const columnas = {};

  for (const [campo, alias] of Object.entries(ALIAS)) {
    for (let columna = 1; columna <= cantidad; columna++) {
      if (alias.includes(encabezados[columna])) {
        columnas[campo] = columna;
        break;
      }
    }
  }

  if (!columnas.razon_social && columnas.nro_cliente) {
    const candidata = columnas.nro_cliente + 1;
    if (
      candidata <= cantidad &&
      !Object.values(columnas).includes(candidata)
    ) {
      columnas.razon_social = candidata;
    }
  }

  // Si la planilla no trae la columna normalizada, se normaliza la formateada.
  if (!columnas.telefono && columnas.telefono_formateado) {
    columnas.telefono = columnas.telefono_formateado;
  }

  return columnas;
}

/**
 * Lee el Excel de contactos.
 *
 * @param {Buffer|Uint8Array} buffer
 * @param {{ hoja?: string }} [opciones]
 * @returns {Promise<{
 *   hoja: string,
 *   filas: number,
 *   contactos: Array<object>,
 *   duplicados: Array<{ nro_cliente: number, cantidad: number }>,
 *   rechazados: Array<object>,
 *   advertencias: Array<object>,
 * }>}
 */
export async function leerContactos(buffer, { hoja = HOJA_CONTACTOS } = {}) {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer));

  const worksheet = libro.getWorksheet(hoja);
  if (!worksheet) {
    const disponibles = libro.worksheets.map((w) => w.name).join(", ");
    throw new Error(
      `La planilla no tiene la hoja "${hoja}". Hojas disponibles: ${disponibles}`,
    );
  }

  const cantidad = Math.max(worksheet.columnCount, 1);
  const encabezados = [];
  worksheet.getRow(1).eachCell({ includeEmpty: true }, (celda, columna) => {
    encabezados[columna] = normalizarEncabezado(valorDeCelda(celda));
  });

  const columnas = mapearColumnas(encabezados, cantidad);
  if (!columnas.nro_cliente) {
    throw new Error('La hoja de contactos no tiene la columna "N° Cliente"');
  }

  const candidatas = [];
  const rechazados = [];
  const advertencias = [];
  let filas = 0;

  worksheet.eachRow({ includeEmpty: false }, (row, numeroFila) => {
    if (numeroFila === 1) return;

    const valor = (campo) => {
      const columna = columnas[campo];
      return columna ? valorDeCelda(row.getCell(columna)) : null;
    };

    const crudo = valor("nro_cliente");
    if (texto(crudo) === "") return; // relleno de la fórmula de teléfono

    filas += 1;

    const nroCliente = normalizarCodigoCliente(crudo);
    if (nroCliente === null) {
      rechazados.push({
        fila: numeroFila,
        motivo: "nro_cliente_invalido",
        nro_cliente: texto(crudo),
      });
      return;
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
      return;
    }

    candidatas.push({
      nro_cliente: nroCliente,
      razon_social: razonSocial,
      telefono,
      email,
      email_2: email2,
    });
  });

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
    hoja: worksheet.name,
    filas,
    contactos,
    duplicados,
    rechazados,
    advertencias,
  };
}
