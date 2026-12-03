/**
 * Llamadas al backend del módulo de lotes: cargar y listar.
 *
 * El diálogo solo junta archivos; acá vive el orden del pipeline de carga:
 *   1. Los PDFs se identifican en `/api/extract` (edge function), en tandas.
 *   2. La planilla y esas identidades se cruzan en `/api/comprobantes/lote`,
 *      que además deja el registro de la corrida en `public.lotes_carga`.
 *
 * La planilla persiste su foto de entradas en `public.entradas`; los PDFs
 * quedan en Storage. El log de la corrida vive en `public.lotes_carga`.
 */

import {
  MAX_PDFS_POR_TANDA,
  partirEnTandas,
} from '@/lib/comprobantes/tandas.mjs';

async function leerJson(respuesta) {
  try {
    return await respuesta.json();
  } catch {
    return null;
  }
}

/**
 * Sube los PDFs y devuelve la identidad que espera el armado del lote.
 *
 * La edge function corta en `MAX_ARCHIVOS` archivos por request, así que la
 * subida va en tandas: el usuario puede elegir los PDFs que quiera. Las tandas
 * son secuenciales a propósito, igual que el procesamiento del servidor.
 *
 * Con `almacenar: false` solo se extrae la identidad: no se escribe nada en
 * Storage. El flujo real hace primero esa pasada sobre todos los PDFs, y
 * después una segunda pasada de subida únicamente con los que el lote pidió en
 * `pdfsRequeridos`.
 *
 * Un PDF que no se pudo identificar vuelve con `identificado: false`; el lote
 * lo reporta como faltante, no aborta. Solo una falla de infraestructura (sin
 * resultado por archivo) corta la subida, porque ahí no hay nada que reportar.
 *
 * @param {Array<File>} pdfs
 * @param {{
 *   onTanda?: (avance: { procesados: number, total: number }) => void,
 *   almacenar?: boolean,
 * }} [opciones]
 */
export async function extraerPdfs(pdfs, { onTanda, almacenar = true } = {}) {
  const tandas = partirEnTandas(pdfs, MAX_PDFS_POR_TANDA);
  const identidades = [];
  let procesados = 0;
  const url = almacenar ? '/api/extract' : '/api/extract?identificar=1';

  for (const tanda of tandas) {
    onTanda?.({ procesados, total: pdfs.length });

    const formulario = new FormData();
    for (const pdf of tanda) {
      formulario.append('file', pdf, pdf.name);
    }

    const respuesta = await fetch(url, {
      method: 'POST',
      body: formulario,
    });
    const cuerpo = await leerJson(respuesta);

    // Un 400 con `data` son archivos que fallaron uno por uno: se reportan y
    // se sigue. Sin `data` es el request entero rechazado.
    if (!respuesta.ok && !Array.isArray(cuerpo?.data)) {
      throw new Error(
        cuerpo?.error ?? `No se pudieron leer los PDFs (${respuesta.status}).`,
      );
    }

    identidades.push(...(Array.isArray(cuerpo?.data) ? cuerpo.data : []));
    procesados += tanda.length;
  }

  onTanda?.({ procesados, total: pdfs.length });

  return identidades;
}

/**
 * Cruza la planilla con los PDFs ya identificados y devuelve el lote armado.
 *
 * Con `vistaPrevia: true` el servidor no persiste nada: devuelve el mismo lote
 * con `pdfsRequeridos`, la lista de identidades que sí merecen un lugar en
 * Storage. La segunda llamada, ya con los paths, registra el lote.
 */
export async function procesarLote({ planilla, archivos = [], vistaPrevia = false }) {
  const formulario = new FormData();

  formulario.append('file', planilla, planilla.name);
  formulario.append('archivos', JSON.stringify(archivos));

  const respuesta = await fetch(
    `/api/comprobantes/lote${vistaPrevia ? '?preview=1' : ''}`,
    {
      method: 'POST',
      body: formulario,
    },
  );
  const cuerpo = await leerJson(respuesta);

  if (!respuesta.ok) {
    throw new Error(
      cuerpo?.error ?? `No se pudo procesar el lote (${respuesta.status}).`,
    );
  }

  return cuerpo;
}

/**
 * Historial de corridas del lote, más reciente primero.
 *
 * `logs` viene tal cual de `public.lotes_carga`; el mapeo a la vista vive en
 * `@/lib/lotes/vista.mjs`.
 */
export async function listarLotes({ limit = 50, offset = 0 } = {}) {
  const parametros = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });

  const respuesta = await fetch(`/api/lotes?${parametros}`);
  const cuerpo = await leerJson(respuesta);

  if (!respuesta.ok) {
    throw new Error(
      cuerpo?.error ?? `No se pudieron cargar los lotes (${respuesta.status}).`,
    );
  }

  return {
    total: cuerpo?.total ?? 0,
    logs: Array.isArray(cuerpo?.logs) ? cuerpo.logs : [],
  };
}

/**
 * Directorio paginado de clientes desde `GET /api/clientes`.
 *
 * `clientes` viene tal cual de `public.clientes`; el mapeo, resumen y filtrado
 * para la vista viven en `@/lib/clientes/vista.mjs`.
 */
export async function listarClientes({
  q = null,
  limit = 200,
  offset = 0,
} = {}) {
  const parametros = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });

  if (q && String(q).trim() !== '') {
    parametros.set('q', String(q).trim());
  }

  const respuesta = await fetch(`/api/clientes?${parametros}`);
  const cuerpo = await leerJson(respuesta);

  if (!respuesta.ok) {
    throw new Error(
      cuerpo?.error ??
        `No se pudieron cargar los clientes (${respuesta.status}).`,
    );
  }

  return {
    total: cuerpo?.total ?? 0,
    clientes: Array.isArray(cuerpo?.clientes) ? cuerpo.clientes : [],
  };
}

/**
 * Exporta la cartera completa desde `GET /api/clientes/export`.
 *
 * Devuelve el archivo como `Blob` y el nombre sugerido por el servidor. La
 * descarga la dispara la capa de UI: acá solo se trae el binario.
 */
export async function exportarClientes() {
  const respuesta = await fetch('/api/clientes/export');

  if (!respuesta.ok) {
    const cuerpo = await leerJson(respuesta);
    throw new Error(
      cuerpo?.error ?? `No se pudo exportar la cartera (${respuesta.status}).`,
    );
  }

  return {
    blob: await respuesta.blob(),
    nombre: nombreDesdeDisposicion(
      respuesta.headers.get('content-disposition'),
    ),
  };
}

function nombreDesdeDisposicion(valor) {
  const coincidencia = /filename="?([^";]+)"?/i.exec(valor ?? '');
  return coincidencia?.[1] ?? 'cartera-clientes.xlsx';
}

/**
 * Edición parcial de un cliente: `PATCH /api/clientes/[nroCliente]`.
 *
 * `cambios` solo trae los campos modificados (`razon_social`, `emails`,
 * `telefonos`); un campo ausente no se toca y una lista vacía la limpia.
 * Devuelve la fila actualizada.
 */
export async function actualizarCliente(nroCliente, cambios) {
  const respuesta = await fetch(
    `/api/clientes/${encodeURIComponent(nroCliente)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cambios),
    },
  );
  const cuerpo = await leerJson(respuesta);

  if (!respuesta.ok) {
    throw new Error(
      cuerpo?.error ??
        `No se pudo guardar el cliente (${respuesta.status}).`,
    );
  }

  return cuerpo?.cliente ?? null;
}

/**
 * Baja de un cliente: `DELETE /api/clientes/[nroCliente]`.
 *
 * Es un borrado duro de la fila. Devuelve la fila que se borró, o `null` si ya
 * no existía (el route responde 404 en ese caso y se trata como error).
 */
export async function borrarCliente(nroCliente) {
  const respuesta = await fetch(
    `/api/clientes/${encodeURIComponent(nroCliente)}`,
    { method: 'DELETE' },
  );
  const cuerpo = await leerJson(respuesta);

  if (!respuesta.ok) {
    throw new Error(
      cuerpo?.error ??
        `No se pudo eliminar el cliente (${respuesta.status}).`,
    );
  }

  return cuerpo?.cliente ?? null;
}

/**
 * Importa la planilla de contactos a `public.clientes`.
 *
 * El backend es idempotente: upsertea por `nro_cliente`. Los contactos que trae
 * el archivo reemplazan a los guardados; un campo vacío no borra lo que ya
 * estaba. Acepta cualquier formato de hoja de cálculo (el formato y la hoja se
 * detectan por contenido).
 *
 * Devuelve los conteos y las tres listas de problemas tal cual vienen, para que
 * el aviso al usuario no esconda filas rechazadas.
 */
export async function importarClientes(planilla) {
  return enviarImportacion(planilla, { vistaPrevia: false });
}

/**
 * Lee la planilla y cuenta qué pasaría, sin escribir en la base
 * (`POST /api/clientes/import?preview=1`).
 *
 * Devuelve la misma forma que la importación real, incluidos `nuevos`,
 * `actualizados`, `sinCambios` y las listas de problemas. El diálogo de
 * confirmación usa esos números; recién al confirmar se envía la importación
 * real.
 */
export async function previsualizarImportacion(planilla) {
  return enviarImportacion(planilla, { vistaPrevia: true });
}

async function enviarImportacion(planilla, { vistaPrevia }) {
  const formulario = new FormData();
  formulario.append('file', planilla, planilla.name);

  const respuesta = await fetch(
    `/api/clientes/import${vistaPrevia ? '?preview=1' : ''}`,
    {
      method: 'POST',
      body: formulario,
    },
  );
  const cuerpo = await leerJson(respuesta);

  if (!respuesta.ok) {
    throw new Error(
      cuerpo?.error ??
        `No se pudo ${vistaPrevia ? 'leer la planilla' : 'importar la cartera'} (${respuesta.status}).`,
    );
  }

  return {
    archivo: cuerpo?.archivo ?? null,
    hoja: cuerpo?.hoja ?? null,
    formato: cuerpo?.formato ?? null,
    filas: cuerpo?.filas ?? 0,
    vistaPrevia: Boolean(cuerpo?.vistaPrevia),
    importados: cuerpo?.importados ?? 0,
    nuevos: cuerpo?.nuevos ?? 0,
    actualizados: cuerpo?.actualizados ?? 0,
    sinCambios: cuerpo?.sinCambios ?? 0,
    rechazados: Array.isArray(cuerpo?.rechazados) ? cuerpo.rechazados : [],
    duplicados: Array.isArray(cuerpo?.duplicados) ? cuerpo.duplicados : [],
    advertencias: Array.isArray(cuerpo?.advertencias)
      ? cuerpo.advertencias
      : [],
  };
}

/**
 * Entradas de un lote (o del último si no se indica).
 *
 * Cada entrada trae la identidad del comprobante, el estado, el contacto
 * principal y `pdf_cargado`, que es lo que habilita el botón de ver el PDF.
 */
export async function listarEntradas({ lote = null } = {}) {
  const parametros = new URLSearchParams();

  if (lote !== null && lote !== undefined && String(lote).trim() !== '') {
    parametros.set('lote', String(lote).trim());
  }

  const query = parametros.toString();
  const respuesta = await fetch(
    `/api/entradas${query ? `?${query}` : ''}`,
  );
  const cuerpo = await leerJson(respuesta);

  if (!respuesta.ok) {
    throw new Error(
      cuerpo?.error ??
        `No se pudieron cargar las entradas (${respuesta.status}).`,
    );
  }

  return {
    lote: cuerpo?.lote ?? null,
    total: cuerpo?.total ?? 0,
    entradas: Array.isArray(cuerpo?.entradas) ? cuerpo.entradas : [],
  };
}

/**
 * Resumen de entradas del último lote (o del lote pedido).
 *
 * Devuelve `{ lote, total, pendientes, notificadas, porCliente }`. `porCliente`
 * es el contador por `nro_cliente`; el dashboard lo cruza con el directorio.
 */
export async function listarResumenEntradas({ lote = null } = {}) {
  const parametros = new URLSearchParams();

  if (lote !== null && lote !== undefined && String(lote).trim() !== '') {
    parametros.set('lote', String(lote).trim());
  }

  const query = parametros.toString();
  const respuesta = await fetch(
    `/api/entradas/resumen${query ? `?${query}` : ''}`,
  );
  const cuerpo = await leerJson(respuesta);

  if (!respuesta.ok) {
    throw new Error(
      cuerpo?.error ??
        `No se pudo cargar el resumen de entradas (${respuesta.status}).`,
    );
  }

  return {
    lote: cuerpo?.lote ?? null,
    total: cuerpo?.total ?? 0,
    pendientes: cuerpo?.pendientes ?? 0,
    notificadas: cuerpo?.notificadas ?? 0,
    porCliente: Array.isArray(cuerpo?.porCliente) ? cuerpo.porCliente : [],
  };
}

/**
 * Envía de verdad las notificaciones de un lote.
 *
 * Un correo por cliente con sus comprobantes pendientes adjuntos. El servidor
 * decide qué se omite y por qué: acá no se adivina nada, solo se transporta.
 *
 * Devuelve `{ resumen, resultados, actualizadas, errorRegistro }`. `resumen`
 * son los contadores, `resultados` el detalle por cliente y `actualizadas` las
 * entradas que quedaron `notificado`.
 */
export async function notificarClientes({ loteId, canal, clientes }) {
  const respuesta = await fetch('/api/notificaciones', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lote_id: loteId, canal, clientes }),
  });
  const cuerpo = await leerJson(respuesta);

  if (!respuesta.ok) {
    throw new Error(
      cuerpo?.error ?? `No se pudieron enviar las notificaciones (${respuesta.status}).`,
    );
  }

  return {
    lote: cuerpo?.lote ?? loteId,
    canal: cuerpo?.canal ?? canal,
    resumen: cuerpo?.resumen ?? {},
    resultados: Array.isArray(cuerpo?.resultados) ? cuerpo.resultados : [],
    actualizadas: cuerpo?.actualizadas ?? 0,
    errorRegistro: cuerpo?.error_registro ?? null,
  };
}
