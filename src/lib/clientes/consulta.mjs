/**
 * Parámetros y filtros de los GET de clientes.
 *
 * Vive aparte de `repositorio.mjs` porque es lógica pura: no toca la red ni
 * importa `server-only`, así se puede testear con `node --test`.
 *
 * `normalizarPaginacion` y `leerTotal` también los usa el historial de lotes.
 */

export const LIMITE_POR_DEFECTO = 50;
export const LIMITE_MAXIMO = 200;

export const CAMPOS = "nro_cliente,razon_social,telefonos,emails";

const TABLA = "clientes";
const SOLO_DIGITOS = /^\d+$/;

/**
 * Lee `q`, `limit` y `offset` de la query string.
 *
 * Lanza si `limit` u `offset` no son enteros dentro del rango: un valor raro
 * es un error del cliente, no algo para corregir en silencio.
 */
export function normalizarParametros(searchParams) {
  const texto = (searchParams.get("q") ?? "").trim();

  return {
    q: texto === "" ? null : texto,
    ...normalizarPaginacion(searchParams),
  };
}

/** Lee solo `limit` y `offset`. Lo comparten los listados de clientes y lotes. */
export function normalizarPaginacion(searchParams) {
  return {
    limite: leerEntero(searchParams.get("limit"), {
      porDefecto: LIMITE_POR_DEFECTO,
      minimo: 1,
      maximo: LIMITE_MAXIMO,
      nombre: "limit",
    }),
    desplazamiento: leerEntero(searchParams.get("offset"), {
      porDefecto: 0,
      minimo: 0,
      maximo: Number.MAX_SAFE_INTEGER,
      nombre: "offset",
    }),
  };
}

function leerEntero(crudo, { porDefecto, minimo, maximo, nombre }) {
  if (crudo === null || crudo.trim() === "") return porDefecto;

  const valor = Number(crudo);
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
    throw new Error(
      `El parámetro '${nombre}' debe ser un entero entre ${minimo} y ${maximo}`,
    );
  }

  return valor;
}

/** Ruta PostgREST (`clientes?...`) para el listado paginado. */
export function construirConsulta({
  q = null,
  limite = LIMITE_POR_DEFECTO,
  desplazamiento = 0,
} = {}) {
  const partes = [`select=${CAMPOS}`, "order=nro_cliente.asc"];

  const filtro = filtroBusqueda(q);
  if (filtro) partes.push(filtro);

  partes.push(`limit=${limite}`, `offset=${desplazamiento}`);

  return `${TABLA}?${partes.join("&")}`;
}

/**
 * `nro_cliente` es un entero, así que no admite `ilike`: cuando la búsqueda es
 * numérica se compara por igualdad y además se busca en la razón social.
 */
function filtroBusqueda(q) {
  if (!q) return null;

  const patron = `razon_social.ilike.${valorIlike(`*${q}*`)}`;
  const numero = Number(q);

  if (!SOLO_DIGITOS.test(q) || !Number.isSafeInteger(numero)) {
    return `or=(${patron})`;
  }

  return `or=(nro_cliente.eq.${numero},${patron})`;
}

/**
 * Valor para `ilike`. PostgREST usa `*` como comodín y exige entrecomillar el
 * valor cuando trae caracteres reservados (`,`, `:`, `(`, `)`, comillas...).
 * Se entrecomilla siempre y se percent-encodea para que la URL sea válida.
 */
function valorIlike(patron) {
  const escapado = patron.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return encodeURIComponent(`"${escapado}"`);
}

/**
 * Total de filas a partir del header `Content-Range` (`0-9/42`, `*&#47;0`).
 * Si no se puede leer, cae al valor por defecto: es un dato informativo.
 */
export function leerTotal(contentRange, porDefecto = 0) {
  if (typeof contentRange !== "string") return porDefecto;

  const total = Number(contentRange.split("/").at(-1));
  return Number.isInteger(total) && total >= 0 ? total : porDefecto;
}
