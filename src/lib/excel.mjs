/**
 * Lectura de planillas en cualquier formato.
 *
 * El formato se detecta por el contenido del archivo (firma binaria), nunca por
 * la extensión: el cliente exporta desde sistemas distintos y no controlamos
 * cómo lo nombra. Una vez leído, el libro se normaliza a una estructura única
 * (`{ formato, hojas: [{ nombre, filas }] }`) para que los parsers no sepan de
 * qué formato vino.
 *
 * La hoja de datos no se busca por nombre: se puntúa cada hoja por cuántos
 * campos del contrato reconoce en su fila de encabezado y gana la primera
 * completa. El encabezado se busca entre las primeras filas porque la planilla
 * real puede traer un título o un logo arriba de la tabla.
 */

import XLSX from "@e965/xlsx";

/** Cuántas filas se escanean buscando el encabezado de la tabla. */
export const FILAS_ENCABEZADO = 10;

/**
 * Error de lectura con status HTTP y detalle por hoja. Las rutas lo devuelven
 * tal cual: un problema del archivo no es un error 500.
 */
export class ErrorLectura extends Error {
  constructor(mensaje, { status = 422, detalle = null } = {}) {
    super(mensaje);
    this.name = "ErrorLectura";
    this.status = status;
    this.detalle = detalle;
  }
}

export function texto(valor) {
  if (valor === null || valor === undefined) return "";
  return String(valor).trim();
}

/** Encabezado normalizado: minúsculas, sin acentos ni puntuación. */
export function normalizarEncabezado(valor) {
  return texto(valor)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// --- Detección de formato ---------------------------------------------------

const FIRMA_ZIP = [0x50, 0x4b, 0x03, 0x04];
const FIRMA_OLE2 = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const MIME_ODS = "application/vnd.oasis.opendocument.spreadsheet";

function empiezaCon(bytes, firma) {
  if (bytes.length < firma.length) return false;
  return firma.every((byte, indice) => bytes[indice] === byte);
}

/**
 * Nombres de las entradas del ZIP, leídos de los encabezados locales. Solo se
 * usa para etiquetar el formato: sirve para distinguir xlsx, xlsb, ods y
 * numbers, que son todos contenedores ZIP.
 */
function nombresDeEntradas(bytes) {
  const nombres = [];

  for (let indice = 0; indice < bytes.length - 4; indice++) {
    if (!empiezaCon(bytes.subarray(indice), FIRMA_ZIP)) continue;

    if (indice + 30 > bytes.length) break;
    const largo = bytes.readUInt16LE(indice + 26);
    if (largo === 0 || largo > 200 || indice + 30 + largo > bytes.length) {
      continue;
    }

    const nombre = bytes.toString("utf8", indice + 30, indice + 30 + largo);
    if (/^[\x20-\x7e]+$/.test(nombre)) nombres.push(nombre);
  }

  return nombres;
}

/**
 * Formato probable del archivo, por firma de contenido. Devuelve una etiqueta
 * para el mensaje al usuario y para la respuesta de la API.
 */
export function detectarFormato(buffer) {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);

  if (empiezaCon(bytes, FIRMA_ZIP)) {
    const nombres = nombresDeEntradas(bytes);
    const binario = bytes.toString("latin1");

    if (nombres.includes("mimetype") || binario.includes(MIME_ODS)) return "ods";
    if (nombres.some((nombre) => nombre.startsWith("Index/"))) return "numbers";
    if (nombres.includes("xl/workbook.bin")) return "xlsb";
    return "xlsx";
  }

  if (empiezaCon(bytes, FIRMA_OLE2)) return "xls";

  const inicio = textoDelArchivo(bytes).slice(0, 400).toLowerCase();
  if (inicio.startsWith("%pdf")) return "pdf";
  if (inicio.startsWith("<")) {
    return inicio.includes("<table") || inicio.includes("<html") || inicio.includes("<body")
      ? "html"
      : "xml";
  }

  return "csv";
}

/** Texto del archivo respetando la codificación: UTF-8 primero, latin-1 después. */
function decodificarTexto(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder("windows-1252").decode(bytes);
    } catch {
      return bytes.toString("latin1");
    }
  }
}

function textoDelArchivo(bytes) {
  return decodificarTexto(bytes).replace(/^\uFEFF/, "");
}

const FORMATOS_BINARIOS = new Set(["xlsx", "xlsb", "xls", "ods", "numbers"]);

// --- Lectura del libro ------------------------------------------------------

/**
 * Lee cualquier planilla soportada y la normaliza.
 *
 * @param {Buffer|Uint8Array} buffer
 * @returns {{ formato: string, hojas: Array<{ nombre: string, filas: Array<Array<unknown>> }> }}
 */
export function leerLibro(buffer) {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer ?? []);

  if (bytes.length === 0) {
    throw new ErrorLectura("El archivo está vacío", { status: 400 });
  }

  const formato = detectarFormato(bytes);
  const opciones = { cellDates: true, UTC: true };

  if (formato === "pdf") {
    throw new ErrorLectura(
      "El archivo es un PDF, no una planilla. Exportá la hoja de cálculo (xlsx, xls, ods o csv).",
      { status: 400 },
    );
  }

  let libro;
  try {
    // En los formatos de texto, SheetJS adivina números y fechas si se lo deja:
    // "31.169,98" se vuelve 31.16998 y "03/12/2026" se lee como 12 de marzo. Con
    // `raw` los valores llegan como texto y los normaliza cada parser, que sí
    // conoce el formato es-AR.
    libro = FORMATOS_BINARIOS.has(formato)
      ? XLSX.read(bytes, { ...opciones, type: "buffer" })
      : XLSX.read(textoDelArchivo(bytes), { ...opciones, type: "string", raw: true });
  } catch (error) {
    throw new ErrorLectura(
      `No se pudo leer el archivo como planilla (formato detectado: ${formato})`,
      { status: 400, detalle: { motivo: error?.message ?? String(error) } },
    );
  }

  const hojas = (libro.SheetNames ?? []).map((nombre) => ({
    nombre,
    filas: XLSX.utils.sheet_to_json(libro.Sheets[nombre], {
      header: 1,
      raw: true,
      defval: null,
      blankrows: true,
    }),
  }));

  if (hojas.length === 0) {
    throw new ErrorLectura("La planilla no tiene ninguna hoja con datos", { status: 400 });
  }

  return { formato, hojas };
}

// --- Selección de hoja por estructura --------------------------------------

function analizarHoja(hoja, alias, requeridos, limite) {
  const ancho = hoja.filas.reduce(
    (maximo, fila) => Math.max(maximo, Array.isArray(fila) ? fila.length : 0),
    0,
  );

  let mejor = null;
  const hasta = Math.min(limite, hoja.filas.length);

  for (let indice = 0; indice < hasta; indice++) {
    const fila = Array.isArray(hoja.filas[indice]) ? hoja.filas[indice] : [];
    const columnas = {};
    let encontrados = 0;

    for (const [campo, opciones] of Object.entries(alias)) {
      const columna = fila.findIndex((valor) =>
        opciones.includes(normalizarEncabezado(valor)),
      );
      if (columna !== -1) {
        columnas[campo] = columna;
        encontrados += 1;
      }
    }

    const requeridosEncontrados = requeridos.filter((campo) => campo in columnas).length;

    if (!mejor || requeridosEncontrados > mejor.requeridosEncontrados) {
      mejor = { fila: indice + 1, columnas, encontrados, requeridosEncontrados };
    } else if (
      requeridosEncontrados === mejor.requeridosEncontrados &&
      encontrados > mejor.encontrados
    ) {
      mejor = { fila: indice + 1, columnas, encontrados, requeridosEncontrados };
    }

    // La primera fila que cumple el contrato completo es el encabezado.
    if (requeridosEncontrados === requeridos.length) break;
  }

  const columnas = mejor?.columnas ?? {};
  const faltantes = requeridos.filter((campo) => !(campo in columnas));

  return {
    hoja,
    nombre: hoja.nombre,
    ancho,
    fila: mejor?.fila ?? 0,
    columnas,
    encontrados: mejor?.encontrados ?? 0,
    requeridosEncontrados: mejor?.requeridosEncontrados ?? 0,
    faltantes,
  };
}

function resumir(analizadas) {
  return analizadas.map(
    ({ nombre, fila, encontrados, faltantes }) =>
      faltantes.length === 0
        ? `Hoja "${nombre}" (encabezado en fila ${fila}): completa`
        : `Hoja "${nombre}" (${fila > 0 ? `encabezado en fila ${fila}` : "sin encabezado"}): faltan ${faltantes.join(", ")}${encontrados > 0 ? ` — reconoció ${encontrados} columnas` : ""}`,
  );
}

/**
 * Elige la hoja de datos por estructura. El nombre de la hoja no participa en
 * ninguna decisión: dos archivos con los mismos datos y hojas renombradas dan
 * el mismo resultado.
 *
 * Gana la **primera** hoja del libro que reconozca todos los campos requeridos
 * en alguna de las primeras filas. No se desempata por cantidad de columnas: un
 * libro con la hoja buena y una copia más rica no cambia de hoja según se
 * agregue o saque una columna opcional. Si no hay ninguna hoja completa, no se
 * elige nada: se reporta qué le falta a cada una.
 *
 * @returns {{
 *   hoja: { nombre: string, filas: Array<Array<unknown>> },
 *   nombre: string, fila: number, columnas: Record<string, number>,
 *   ancho: number, candidatas: string[],
 * }}
 */
export function elegirHoja(hojas, { alias, requeridos, limite = FILAS_ENCABEZADO }) {
  const analizadas = hojas.map((hoja) => analizarHoja(hoja, alias, requeridos, limite));
  const completas = analizadas.filter((analizada) => analizada.faltantes.length === 0);

  if (completas.length === 0) {
    throw new ErrorLectura(
      `Ninguna hoja de la planilla tiene las columnas obligatorias. ${resumir(analizadas).join(". ")}`,
      { detalle: resumir(analizadas) },
    );
  }

  // `completas` conserva el orden del libro: la primera gana.
  const elegida = completas[0];

  return {
    hoja: elegida.hoja,
    nombre: elegida.nombre,
    fila: elegida.fila,
    columnas: elegida.columnas,
    ancho: elegida.ancho,
    candidatas: completas.map((analizada) => analizada.nombre),
  };
}

/**
 * Filas de datos de una hoja, ya mapeadas a los campos canónicos.
 *
 * Cada fila conserva su número real de planilla en `_fila` (base 1), así los
 * rechazos apuntan a la fila que el usuario ve en Excel aunque el encabezado
 * no esté en la fila 1.
 */
export function leerFilas(hoja, { fila, columnas }) {
  const resultado = [];

  for (let indice = fila; indice < hoja.filas.length; indice++) {
    const crudoFila = Array.isArray(hoja.filas[indice]) ? hoja.filas[indice] : [];
    const valores = {};
    let tieneDatos = false;

    for (const [campo, columna] of Object.entries(columnas)) {
      const valor = crudoFila[columna] ?? null;
      valores[campo] = valor;
      if (texto(valor) !== "") tieneDatos = true;
    }

    if (!tieneDatos) continue;
    resultado.push({ _fila: indice + 1, ...valores });
  }

  return resultado;
}
