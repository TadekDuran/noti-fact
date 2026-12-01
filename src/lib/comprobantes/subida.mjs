/**
 * Selección de los PDFs que se guardan en Storage.
 *
 * El bucket solo debe recibir archivos que puedan quedar asociados a una
 * entrada persistida del lote. La identidad se extrae antes de saber qué pide
 * el lote, así que la subida real se hace en una segunda pasada, únicamente
 * sobre los archivos que el preview marcó como necesarios.
 *
 * `identidades` es la respuesta de `/api/extract?identificar=1` en el mismo
 * orden que `pdfs`: la edge function procesa la tanda secuencialmente y devuelve
 * un resultado por archivo. Ese orden es el que permite mapear identidad →
 * archivo sin confiar en el nombre.
 */

/** Clave canónica: el número siempre como entero, el código en mayúsculas. */
function claveIdentidad(codigo, numero) {
  return `${String(codigo).trim().toUpperCase()}/${Number(numero)}`;
}

function tieneIdentidad(item) {
  return Boolean(
    item?.identificado &&
      typeof item.codigo === "string" &&
      item.codigo.trim() &&
      Number.isInteger(Number(item.numero)) &&
      Number(item.numero) > 0,
  );
}

/**
 * Devuelve los `File` cuya identidad pidió el lote.
 *
 * Una identidad repetida entre los archivos queda fuera: `armarLote` ya la
 * trata como ambigua y no le asigna adjunto. Subirla igual ensuciaría el bucket
 * con un archivo que ninguna entrada puede usar.
 *
 * @param {Array<File>} pdfs
 * @param {Array<object>} identidades resultado de `/api/extract`
 * @param {Array<{ codigo: string, numero: number }>} requeridas `pdfsRequeridos` del lote
 * @returns {Array<File>}
 */
export function seleccionarPdfsParaAlmacenar(pdfs = [], identidades = [], requeridas = []) {
  const pedidas = new Set(
    requeridas.map(({ codigo, numero }) => claveIdentidad(codigo, numero)),
  );

  if (pedidas.size === 0) return [];

  const cantidadPorIdentidad = new Map();

  for (const identidad of identidades) {
    if (!tieneIdentidad(identidad)) continue;
    const clave = claveIdentidad(identidad.codigo, identidad.numero);
    cantidadPorIdentidad.set(clave, (cantidadPorIdentidad.get(clave) ?? 0) + 1);
  }

  const seleccion = [];

  identidades.forEach((identidad, indice) => {
    if (!tieneIdentidad(identidad)) return;

    const clave = claveIdentidad(identidad.codigo, identidad.numero);
    if (!pedidas.has(clave)) return;
    if ((cantidadPorIdentidad.get(clave) ?? 0) !== 1) return;

    const archivo = pdfs[indice];
    if (archivo) seleccion.push(archivo);
  });

  return seleccion;
}

/**
 * Copia el `storage_path` que devolvió la subida sobre el archivo de la misma
 * identidad. Un archivo que no se pudo subir conserva `storage_path: null`: el
 * lote lo reporta como faltante en vez de apuntar a un objeto que no es suyo.
 *
 * @param {Array<object>} archivos identidades de la primera pasada
 * @param {Array<object>} subidos resultado de la pasada de subida
 * @returns {Array<object>}
 */
export function fusionarRutasDeAlmacenamiento(archivos = [], subidos = []) {
  const rutas = new Map();

  for (const subido of subidos) {
    if (!tieneIdentidad(subido) || !subido.storage_path) continue;
    rutas.set(
      claveIdentidad(subido.codigo, subido.numero),
      subido.storage_path,
    );
  }

  if (rutas.size === 0) return archivos;

  return archivos.map((archivo) => {
    if (!tieneIdentidad(archivo)) return archivo;

    const ruta = rutas.get(claveIdentidad(archivo.codigo, archivo.numero));
    return ruta ? { ...archivo, storage_path: ruta } : archivo;
  });
}
