/**
 * Armado del lote a notificar.
 *
 * Es la única pieza que sabe cómo se junta todo:
 *
 *   Excel normalizado (una fila por comprobante)
 *   + archivos ya subidos (con su identidad de PDF)
 *   → paquetes por cliente con sus comprobantes y adjuntos.
 *
 * Función pura: no lee la base ni Storage, se testea con datos reales y no
 * tiene efectos. No persiste nada: el lote se recalcula en cada corrida.
 *
 * Reglas que no se negocian acá:
 *
 *   1. Una identidad repetida en la planilla se aparta entera. Elegir una fila
 *      "buena" al azar es notificar un saldo que quizá no es el real.
 *   2. Un comprobante con dos PDFs queda sin adjunto y se reporta. Adivinar
 *      cuál corresponde es adjuntar el documento equivocado.
 *   3. Un PDF que no cruza con ningún comprobante se reporta. Nunca se descarta:
 *      puede ser un comprobante que el export no trajo.
 *   4. El Consumidor Final no es un cliente: se ignora entero y se cuenta aparte.
 *   5. Solo las filas `PEN` son el lote. Cualquier otro estado no es una deuda
 *      pendiente: se ignora entero y se cuenta aparte.
 */

import { normalizarNumero } from "./identity.mjs";

/**
 * Código del "Consumidor Final": no es un cliente real y no hay a quién
 * notificarle. El lote lo ignora entero: no genera paquete, ni entrada, ni alta
 * en la cartera. Se cuenta aparte para no descartarlo en silencio.
 */
const CODIGO_CONSUMIDOR_FINAL = 10000;

function esConsumidorFinal(comprobante) {
  return Number(comprobante.cliente_codigo) === CODIGO_CONSUMIDOR_FINAL;
}

function clave(codigo, numero) {
  return `${codigo}/${numero}`;
}

function entradasContactos(contactos) {
  if (!contactos) return [];
  if (contactos instanceof Map) return [...contactos.entries()];
  return Object.entries(contactos);
}

function contactoDe(contactos, codigo) {
  if (!contactos) return null;
  if (contactos instanceof Map) return contactos.get(String(codigo)) ?? null;
  return contactos[String(codigo)] ?? null;
}

/** Solo los campos que el lote expone; nunca el objeto crudo de la base. */
function normalizarContacto(contacto) {
  if (!contacto) return null;
  return {
    razon_social: contacto.razon_social ?? null,
    emails: Array.isArray(contacto.emails) ? contacto.emails : [],
    telefonos: Array.isArray(contacto.telefonos) ? contacto.telefonos : [],
  };
}

/** Normaliza la identidad de un archivo de la edge function. Null si no sirve. */
function identidadArchivo(archivo) {
  if (!archivo || archivo.identificado === false) return null;

  const numero = normalizarNumero(archivo.numero);
  const codigo = typeof archivo.codigo === "string" ? archivo.codigo.trim().toUpperCase() : "";
  if (!numero || !codigo) return null;

  return { codigo, numero };
}

/**
 * @param {object} entrada
 * @param {Array<object>} entrada.validas filas normalizadas (ver planilla.mjs)
 * @param {Array<object>} entrada.rechazadas filas malformadas de la planilla
 * @param {Array<object>} entrada.archivos respuesta de `extract-invoice`
 */
export function armarLote({
  validas = [],
  rechazadas = [],
  archivos = [],
  contactos = null,
} = {}) {
  // --- 0. Filas fuera de PEN y Consumidor Final -----------------------------

  // El lote es la deuda pendiente: un comprobante `PAR`, `PAG` o cualquier otro
  // estado no se reclama y no forma parte de nada. Se cuenta aparte para que la
  // omisión sea visible, pero no genera paquete, entrada, alta ni reporte de
  // "no notificable": no es un dato del lote.
  const pendientes = validas.filter((comprobante) => comprobante.estado === "PEN");
  const omitidasNoPendientes = validas.length - pendientes.length;

  // Identidades que sí existen en la planilla pero fuera de `PEN`: un PDF con
  // esa identidad no es un archivo sin comprobante, es un archivo no pendiente.
  const identidadesNoPendientes = new Set(
    validas
      .filter((comprobante) => comprobante.estado !== "PEN")
      .map((comprobante) => clave(comprobante.codigo, comprobante.numero)),
  );

  // No es un cliente: se ignora antes de agrupar, persistir o contar. No entra
  // en paquetes, entradas, contactos ni altas de cartera.
  const consumidorFinal = pendientes.filter(esConsumidorFinal);
  const delLote = pendientes.filter((comprobante) => !esConsumidorFinal(comprobante));

  // --- 1. Identidades repetidas dentro de la planilla ------------------------

  const ocurrencias = new Map();
  for (const comprobante of delLote) {
    const k = clave(comprobante.codigo, comprobante.numero);
    ocurrencias.set(k, (ocurrencias.get(k) ?? 0) + 1);
  }

  const duplicadas = [];
  for (const [k, cantidad] of ocurrencias) {
    if (cantidad < 2) continue;
    const [codigo, numero] = k.split("/");
    duplicadas.push({ codigo, numero: Number(numero), cantidad });
  }

  const unicas = delLote.filter(
    (comprobante) => (ocurrencias.get(clave(comprobante.codigo, comprobante.numero)) ?? 0) < 2,
  );

  // --- 2. Archivos por identidad ---------------------------------------------

  const archivosPorClave = new Map();
  const archivosSinIdentificar = [];

  for (const archivo of archivos) {
    const identidad = identidadArchivo(archivo);

    if (!identidad) {
      archivosSinIdentificar.push({
        archivo: archivo?.archivo ?? null,
        storage_path: archivo?.storage_path ?? null,
        motivo: archivo?.motivo ?? "sin_identidad",
      });
      continue;
    }

    const k = clave(identidad.codigo, identidad.numero);
    if (!archivosPorClave.has(k)) archivosPorClave.set(k, []);
    archivosPorClave.get(k).push(archivo);
  }

  const pdfPorClave = new Map();
  const archivosDuplicados = [];

  for (const [k, lista] of archivosPorClave) {
    if (lista.length === 1) {
      pdfPorClave.set(k, lista[0].storage_path ?? null);
      continue;
    }

    const [codigo, numero] = k.split("/");
    archivosDuplicados.push({
      codigo,
      numero: Number(numero),
      archivos: lista.map((archivo) => archivo.storage_path ?? archivo.archivo ?? null),
    });
    // Ambiguo a propósito: no hay adjunto para esta identidad.
    pdfPorClave.set(k, null);
  }

  // --- 3. Notificables y no notificables -------------------------------------

  const notificables = [];
  const noNotificables = [];

  for (const comprobante of unicas) {
    if (comprobante.notificable) {
      notificables.push(comprobante);
      continue;
    }

    noNotificables.push({
      codigo: comprobante.codigo,
      numero: comprobante.numero,
      razon_social: comprobante.razon_social,
      motivo: comprobante.motivo_no_notificable ?? "no_notificable",
    });
  }

  // --- 4. Paquetes por cliente ----------------------------------------------

  const porCliente = new Map();
  const sinPdf = [];

  for (const comprobante of notificables) {
    const k = clave(comprobante.codigo, comprobante.numero);
    const pdf = pdfPorClave.get(k) ?? null;

    if (!pdf) {
      sinPdf.push({
        codigo: comprobante.codigo,
        numero: comprobante.numero,
        cliente_codigo: comprobante.cliente_codigo,
        razon_social: comprobante.razon_social,
        motivo: (archivosPorClave.get(k)?.length ?? 0) > 1 ? "archivo_ambiguo" : "sin_archivo",
      });
    }

    let paquete = porCliente.get(comprobante.cliente_codigo);
    if (!paquete) {
      paquete = {
        cliente_codigo: comprobante.cliente_codigo,
        razon_social: comprobante.razon_social,
        cuit: comprobante.cuit,
        comprobantes: [],
        saldo: 0,
      };
      porCliente.set(comprobante.cliente_codigo, paquete);
    }

    paquete.comprobantes.push({
      codigo: comprobante.codigo,
      numero: comprobante.numero,
      letra: comprobante.letra,
      es_nota_credito: comprobante.es_nota_credito,
      fecha: comprobante.fecha,
      fecha_vencimiento: comprobante.fecha_vencimiento,
      total: comprobante.total,
      saldo: comprobante.saldo,
      pdf,
    });

    // Céntimos: sin esto, sumar saldos deja residuos de coma flotante.
    paquete.saldo = Math.round((paquete.saldo + comprobante.saldo) * 100) / 100;
  }

  const paquetes = [...porCliente.values()]
    .map((paquete) => {
      const contacto = normalizarContacto(
        contactoDe(contactos, paquete.cliente_codigo),
      );

      return {
        ...paquete,
        completo: paquete.comprobantes.every((comprobante) => comprobante.pdf !== null),
        contacto,
        tieneContacto: Boolean(
          contacto?.emails?.length || contacto?.telefonos?.length,
        ),
      };
    })
    .sort((a, b) => String(a.cliente_codigo).localeCompare(String(b.cliente_codigo), "es"));

  // --- 5. Entradas planas para persistir por lote ----------------------------

  // Solo lo que se guarda en `public.entradas`: identificación, estado inicial
  // y PDF. Sin saldos ni totales: el cliente pidió dejar los importes afuera.
  const entradas = paquetes.flatMap((paquete) =>
    paquete.comprobantes.map((comprobante) => ({
      nro_cliente: Number(paquete.cliente_codigo),
      razon_social: paquete.razon_social,
      fecha: comprobante.fecha,
      codigo: comprobante.codigo,
      numero: comprobante.numero,
      letra: comprobante.letra,
      fecha_vencimiento: comprobante.fecha_vencimiento,
      pdf_path: comprobante.pdf,
    })),
  );

  // --- 6. Contactos ---------------------------------------------------------

  const sinContacto = paquetes
    .filter((paquete) => !paquete.tieneContacto)
    .map((paquete) => ({
      cliente_codigo: paquete.cliente_codigo,
      razon_social: paquete.razon_social,
      comprobantes: paquete.comprobantes.length,
    }));

  const codigosEnPlanilla = new Set(
    delLote.map((comprobante) => String(comprobante.cliente_codigo)),
  );

  const contactosSinComprobante = entradasContactos(contactos)
    .filter(
      ([codigo]) =>
        Number(codigo) !== CODIGO_CONSUMIDOR_FINAL &&
        !codigosEnPlanilla.has(String(codigo)),
    )
    .map(([codigo, contacto]) => ({
      nro_cliente: Number(codigo),
      razon_social: contacto?.razon_social ?? null,
    }))
    .sort((a, b) => a.nro_cliente - b.nro_cliente);

  // --- 7. Clientes que el lote aporta a la cartera ---------------------------

  // El lote también es fuente de datos de `public.clientes`: un cliente que
  // aparece en la planilla y todavía no está en la cartera se crea con su código
  // y su razón social. Sin contactos: emails y teléfonos llegan por la planilla
  // de cartera. Un cliente repetido se propone una sola vez y manda la primera
  // razón social de la planilla, igual que el paquete.
  const clientesPorCodigo = new Map();

  for (const comprobante of delLote) {
    const codigo = String(comprobante.cliente_codigo);
    if (contactoDe(contactos, codigo)) continue;
    if (clientesPorCodigo.has(codigo)) continue;

    clientesPorCodigo.set(codigo, {
      nro_cliente: Number(codigo),
      razon_social: comprobante.razon_social,
    });
  }

  const clientesNuevos = [...clientesPorCodigo.values()].sort(
    (a, b) => a.nro_cliente - b.nro_cliente,
  );

  // --- 8. Archivos que no cruzan con el lote --------------------------------

  const identidadesPlanilla = new Set(
    unicas.map((comprobante) => clave(comprobante.codigo, comprobante.numero)),
  );

  const archivosSinComprobante = [];
  const archivosNoPendientes = [];

  for (const archivo of archivos) {
    const identidad = identidadArchivo(archivo);
    if (!identidad) continue;

    const k = clave(identidad.codigo, identidad.numero);
    if (identidadesPlanilla.has(k)) continue;

    const reporte = {
      archivo: archivo?.archivo ?? null,
      storage_path: archivo?.storage_path ?? null,
      codigo: identidad.codigo,
      numero: identidad.numero,
    };

    // Estaba en la planilla pero en una fila que no es una deuda pendiente.
    if (identidadesNoPendientes.has(k)) {
      archivosNoPendientes.push(reporte);
      continue;
    }

    archivosSinComprobante.push(reporte);
  }

  // --- 9. PDFs que el lote necesita almacenar -------------------------------

  // Solo se guarda lo que puede quedar asociado a una entrada persistida: un
  // comprobante notificable con exactamente un PDF identificado. Dos PDFs para
  // la misma identidad son ambiguos y no se sube ninguno.
  const pdfsRequeridos = notificables
    .filter(
      (comprobante) =>
        (archivosPorClave.get(clave(comprobante.codigo, comprobante.numero)) ?? [])
          .length === 1,
    )
    .map((comprobante) => ({
      codigo: comprobante.codigo,
      numero: comprobante.numero,
    }));

  // --- 10. Resumen ----------------------------------------------------------

  return {
    resumen: {
      comprobantes: unicas.length,
      entradas: entradas.length,
      clientes: paquetes.length,
      notificables: notificables.length,
      noNotificables: noNotificables.length,
      conPdf: notificables.length - sinPdf.length,
      sinPdf: sinPdf.length,
      archivos: archivos.length,
      archivosSinComprobante: archivosSinComprobante.length,
      archivosNoPendientes: archivosNoPendientes.length,
      archivosSinIdentificar: archivosSinIdentificar.length,
      archivosDuplicados: archivosDuplicados.length,
      duplicadas: duplicadas.length,
      rechazadas: rechazadas.length,
      omitidasNoPendientes,
      paquetesCompletos: paquetes.filter((paquete) => paquete.completo).length,
      paquetesConContacto: paquetes.filter((paquete) => paquete.tieneContacto).length,
      sinContacto: sinContacto.length,
      contactosSinComprobante: contactosSinComprobante.length,
      clientesNuevos: clientesNuevos.length,
      consumidorFinal: consumidorFinal.length,
    },
    paquetes,
    entradas,
    clientesNuevos,
    sinContacto,
    contactosSinComprobante,
    sinPdf,
    archivosSinComprobante,
    archivosNoPendientes,
    archivosSinIdentificar,
    archivosDuplicados,
    pdfsRequeridos,
    noNotificables,
    duplicadas,
    rechazadas,
  };
}
