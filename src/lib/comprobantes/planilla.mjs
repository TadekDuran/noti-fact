/**
 * Lectura y normalización del export de comprobantes del cliente.
 *
 * El archivo llega del sistema que ya usa el cliente, así que no controlamos ni
 * su formato ni el nombre de la hoja: solo el contrato de columnas que
 * necesitamos. El formato se detecta por contenido y la hoja por sus
 * encabezados (ver `../excel.mjs`). Todo lo que no encaja se rechaza con un
 * motivo explícito, nunca se adivina.
 */

import { elegirHoja, leerFilas, leerLibro, texto } from "../excel.mjs";
import { codigoDesdeDescripcion, esNotaCredito, normalizarNumero } from "./identity.mjs";
import { evaluarNotificabilidad } from "./reglas.mjs";

/**
 * Alias aceptados por campo, ya normalizados (minúsculas, sin acentos, sin
 * puntuación). El encabezado real del cliente es `Cód.`, `F. Venci.`, etc.
 * También deciden qué hoja se lee: ver `elegirHoja`.
 */
const ALIAS = {
  // El export normalizado trae `Cód.`/`Código` con FEA, FEB…; el export crudo
  // del ERP trae una sola columna `Comprobante` con la descripción
  // ("Factura A Electronica"). `codigoDesdeDescripcion` resuelve las dos.
  codigo: ["cod", "codigo", "comprobante"],
  comprobante: ["comprobante"],
  numero: ["nro", "numero"],
  cliente: ["cliente"],
  razon_social: ["razon social"],
  fecha: ["fecha"],
  vencimiento: ["f venci", "fecha vencimiento", "vencimiento", "venci"],
  pago: ["f de pago", "fecha de pago", "fecha pago"],
  anulacion: ["fecha anulacion"],
  estado: ["estado", "esta", "est"],
  condicion_venta: ["condicion de venta"],
  letra: ["letra"],
  moneda: ["moneda"],
  total: ["total"],
  saldo: ["saldo"],
  cuit: ["cuit dni", "cuit"],
};

/** Sin estas columnas el archivo no sirve: no se puede importar nada. */
const CAMPOS_REQUERIDOS = [
  "codigo",
  "numero",
  "cliente",
  "razon_social",
  "fecha",
  "estado",
  "total",
  "saldo",
];

// --- Helpers de valor -------------------------------------------------------

function redondear(numero) {
  return Math.round(numero * 100) / 100;
}

// --- Conversores ------------------------------------------------------------

/**
 * Importe a número. Acepta número y los dos formatos de miles:
 * `31.169,98` (es-AR) y `31,169.98` (en-US).
 */
export function parsearImporte(valor) {
  if (typeof valor === "number") {
    return Number.isFinite(valor) ? redondear(valor) : null;
  }
  if (typeof valor !== "string") return null;

  let limpio = valor.trim().replace(/\s/g, "").replace(/^\$/, "");
  if (!limpio) return null;

  const negativo = limpio.startsWith("-");
  if (negativo) limpio = limpio.slice(1);

  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(limpio)) {
    limpio = limpio.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(limpio)) {
    limpio = limpio.replace(/,/g, "");
  } else if (/^\d+,\d+$/.test(limpio)) {
    limpio = limpio.replace(",", ".");
  }

  if (!/^\d+(\.\d+)?$/.test(limpio)) return null;

  const numero = Number(limpio);
  if (!Number.isFinite(numero)) return null;

  return redondear(negativo ? -numero : numero);
}

function isoDesdeUtc(fecha) {
  const anio = fecha.getUTCFullYear();
  const mes = String(fecha.getUTCMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getUTCDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
}

function construirFecha(anio, mes, dia) {
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;

  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    return null;
  }

  return isoDesdeUtc(fecha);
}

/** Fecha a `YYYY-MM-DD`. Acepta Date, serial de Excel y texto. */
export function parsearFecha(valor) {
  if (valor instanceof Date) {
    return Number.isNaN(valor.getTime()) ? null : isoDesdeUtc(valor);
  }

  if (typeof valor === "number") {
    if (!Number.isFinite(valor) || valor <= 0) return null;
    const ms = Date.UTC(1899, 11, 30) + Math.round(valor) * 86_400_000;
    return isoDesdeUtc(new Date(ms));
  }

  if (typeof valor !== "string") return null;

  const limpio = valor.trim();
  let partes;

  if ((partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(limpio))) {
    return construirFecha(Number(partes[1]), Number(partes[2]), Number(partes[3]));
  }
  if ((partes = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(limpio))) {
    return construirFecha(Number(partes[3]), Number(partes[2]), Number(partes[1]));
  }
  if ((partes = /^(\d{1,2})\/(\d{1,2})\/(\d{2})$/.exec(limpio))) {
    return construirFecha(2000 + Number(partes[3]), Number(partes[2]), Number(partes[1]));
  }

  return null;
}

/** CUIT/DNI a dígitos. Devuelve null si no parece un documento. */
export function normalizarCuit(valor) {
  if (valor === null || valor === undefined) return null;

  const digitos = String(valor).replace(/\D/g, "");
  if (digitos.length < 7 || digitos.length > 11) return null;

  return digitos;
}

// --- Normalización de filas -------------------------------------------------

function normalizarFila(fila) {
  const numero = normalizarNumero(fila.numero);
  if (!numero) return { error: "numero_invalido" };

  const codigo = codigoDesdeDescripcion(fila.codigo);
  if (!codigo) return { error: "codigo_desconocido" };

  const razonSocial = texto(fila.razon_social);
  if (!razonSocial) return { error: "razon_social_vacia" };

  const total = parsearImporte(fila.total);
  if (total === null) return { error: "total_invalido" };

  const saldo = parsearImporte(fila.saldo);
  if (saldo === null) return { error: "saldo_invalido" };

  const fecha = parsearFecha(fila.fecha);
  if (!fecha) return { error: "fecha_invalida" };

  const estado = texto(fila.estado).toUpperCase();
  if (!estado) return { error: "estado_vacio" };

  const clienteCodigo = texto(fila.cliente);
  if (!clienteCodigo) return { error: "cliente_vacio" };

  // `nro_cliente` es integer en `public.clientes` y en `public.entradas`: un
  // código no numérico no se puede persistir y rompería la carga del lote.
  if (!/^\d+$/.test(clienteCodigo)) return { error: "cliente_invalido" };

  const fechaAnulacion = parsearFecha(fila.anulacion);
  const { notificable, motivo } = evaluarNotificabilidad({
    estado,
    saldo,
    fecha_anulacion: fechaAnulacion,
  });

  return {
    comprobante: {
      codigo,
      numero,
      cliente_codigo: clienteCodigo,
      cuit: normalizarCuit(fila.cuit),
      razon_social: razonSocial,
      fecha,
      fecha_vencimiento: parsearFecha(fila.vencimiento),
      fecha_pago: parsearFecha(fila.pago),
      fecha_anulacion: fechaAnulacion,
      estado,
      condicion_venta: texto(fila.condicion_venta) || null,
      letra: texto(fila.letra) || null,
      moneda: texto(fila.moneda).toUpperCase() || "PES",
      total,
      saldo,
      es_nota_credito: esNotaCredito(codigo),
      notificable,
      motivo_no_notificable: motivo,
    },
  };
}

/**
 * Fila de relleno del export (por ejemplo "Moneda : PES" debajo del encabezado
 * o el renglón "Total" al pie). No tiene número, cliente ni razón social: no es
 * un comprobante y no debe contarse como rechazo.
 */
function esFilaAccesoria(fila) {
  return (
    texto(fila.numero) === "" &&
    texto(fila.cliente) === "" &&
    texto(fila.razon_social) === ""
  );
}

/**
 * Convierte las filas crudas en comprobantes normalizados.
 *
 * Separa dos cosas distintas:
 *   - `rechazadas`: la fila está malformada y NO se guarda.
 *   - `validas` con `notificable: false`: la fila es correcta y se guarda, pero
 *     no genera envío.
 */
export function normalizarFilas(filas = [], { filaEncabezado = 1 } = {}) {
  const validas = [];
  const rechazadas = [];

  filas.forEach((fila, indice) => {
    if (esFilaAccesoria(fila)) return;

    const resultado = normalizarFila(fila);

    if (resultado.error) {
      rechazadas.push({
        // `_fila` es la fila real de la planilla: el encabezado puede no estar
        // en la fila 1 y las filas vacías no se cuentan.
        fila: fila._fila ?? filaEncabezado + 1 + indice,
        motivo: resultado.error,
        codigo: texto(fila.codigo),
        numero: texto(fila.numero),
        razon_social: texto(fila.razon_social),
      });
      return;
    }

    validas.push(resultado.comprobante);
  });

  return { validas, rechazadas };
}

// --- Lectura del archivo ----------------------------------------------------

/**
 * Lee la planilla y devuelve las filas crudas ya mapeadas a los campos
 * canónicos. No valida: eso es `normalizarFilas`.
 *
 * Acepta cualquier formato soportado y elige la hoja por sus encabezados. El
 * nombre de la hoja no participa: la que tenga el contrato de columnas es la
 * que se lee.
 *
 * @param {Buffer|Uint8Array} buffer
 * @returns {{
 *   hoja: string, formato: string, filaEncabezado: number,
 *   filas: Array<object>, hojasCandidatas: string[],
 * }}
 */
export async function leerPlanilla(buffer) {
  const libro = leerLibro(buffer);

  const elegida = elegirHoja(libro.hojas, {
    alias: ALIAS,
    requeridos: CAMPOS_REQUERIDOS,
  });

  return {
    hoja: elegida.nombre,
    formato: libro.formato,
    filaEncabezado: elegida.fila,
    filas: leerFilas(elegida.hoja, elegida),
    hojasCandidatas: elegida.candidatas,
  };
}
