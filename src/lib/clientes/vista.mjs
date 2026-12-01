/**
 * Traducción, resumen y filtrado de las filas de `public.clientes` para la
 * vista del directorio de clientes.
 *
 * Pura a propósito: no toca red ni React, así se puede testear con `node --test`.
 */

export const CANALES_CLIENTE = [
  "Todos",
  "Con correo",
  "Con teléfono",
  "Sin contacto",
];

export const ESTADOS_CLIENTE = ["Todos", "Con pendientes", "Al día"];

export const CANALES_NOTIFICACION = [
  {
    id: "ambos",
    etiqueta: "Ambos canales",
    descripcion: "Enviar por correo electrónico y teléfono (WhatsApp).",
  },
  {
    id: "email",
    etiqueta: "Correo electrónico",
    descripcion: "Enviar únicamente a los correos registrados.",
  },
  {
    id: "telefono",
    etiqueta: "Teléfono",
    descripcion: "Enviar únicamente a los números registrados.",
  },
];

function limpiarLista(valores) {
  if (!Array.isArray(valores)) return [];

  return valores
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

export function mapearCliente(fila = {}) {
  const nroCliente = fila?.nro_cliente ?? null;
  const razon =
    typeof fila?.razon_social === "string" ? fila.razon_social.trim() : "";
  const emails = limpiarLista(fila?.emails);
  const telefonos = limpiarLista(fila?.telefonos);
  const tieneEmail = emails.length > 0;
  const tieneTelefono = telefonos.length > 0;

  return {
    nroCliente,
    codigo: nroCliente !== null ? `#${nroCliente}` : "—",
    razonSocial: razon || "Sin razón social",
    emails,
    telefonos,
    tieneEmail,
    tieneTelefono,
    tieneContacto: tieneEmail || tieneTelefono,
  };
}

/** Índice por `nro_cliente` de `porCliente` (el resumen de entradas). */
export function indexarResumenPorCliente(porCliente = []) {
  const indice = new Map();

  for (const item of porCliente ?? []) {
    if (item?.nro_cliente === null || item?.nro_cliente === undefined) continue;
    indice.set(String(item.nro_cliente), item);
  }

  return indice;
}

/**
 * Agrega a un cliente el contador de entradas del lote consultado.
 *
 * `conteo` es el objeto de `porCliente` en `GET /api/entradas/resumen`:
 * `{ entradas, pendientes, notificadas, pdfsPendientes }`. `pdfsPendientes`
 * cuenta solo los comprobantes pendientes con PDF cargado, que son los que se
 * pueden adjuntar al notificar. Si el cliente no aparece en el lote, queda en
 * cero.
 */
export function combinarPendientes(cliente = {}, conteo = null) {
  return {
    ...cliente,
    entradas: Number(conteo?.entradas) || 0,
    pendientes: Number(conteo?.pendientes) || 0,
    notificadas: Number(conteo?.notificadas) || 0,
    pdfsPendientes: Number(conteo?.pdfsPendientes) || 0,
  };
}

export function resumirClientes(clientes = [], total) {
  let conEmail = 0;
  let conTelefono = 0;
  let sinContacto = 0;

  for (const cliente of clientes) {
    if (cliente.tieneEmail) conEmail += 1;
    if (cliente.tieneTelefono) conTelefono += 1;
    if (!cliente.tieneContacto) sinContacto += 1;
  }

  return {
    total: Number.isInteger(total) && total >= 0 ? total : clientes.length,
    conEmail,
    conTelefono,
    sinContacto,
  };
}

function coincideCanal(cliente, canal) {
  if (canal === "Con correo") return cliente.tieneEmail;
  if (canal === "Con teléfono") return cliente.tieneTelefono;
  if (canal === "Sin contacto") return !cliente.tieneContacto;
  return true;
}

function coincideEstado(cliente, estado) {
  const pendientes = Number(cliente?.pendientes) || 0;

  if (estado === "Con pendientes") return pendientes > 0;
  if (estado === "Al día") return pendientes === 0;
  return true;
}

export function filtrarClientes(
  clientes = [],
  { busqueda = "", canal = "Todos", estado = "Todos" } = {},
) {
  const texto = String(busqueda ?? "").trim().toLowerCase();

  return clientes.filter((cliente) => {
    if (!coincideCanal(cliente, canal)) return false;
    if (!coincideEstado(cliente, estado)) return false;
    if (!texto) return true;

    const enCodigo =
      String(cliente.nroCliente ?? "")
        .toLowerCase()
        .includes(texto) || cliente.codigo.toLowerCase().includes(texto);
    const enRazon = cliente.razonSocial.toLowerCase().includes(texto);
    const enEmails = cliente.emails.some((email) =>
      email.toLowerCase().includes(texto),
    );
    const enTelefonos = cliente.telefonos.some((telefono) =>
      telefono.toLowerCase().includes(texto),
    );

    return enCodigo || enRazon || enEmails || enTelefonos;
  });
}

/**
 * Clientes con entradas pendientes en el lote que no figuran en `public.clientes`.
 */
export function listarPendientesFueraDirectorio(
  clientes = [],
  porCliente = [],
) {
  const codigos = new Set(
    (clientes ?? []).map((cliente) => String(cliente.nroCliente)),
  );

  return (porCliente ?? [])
    .filter(
      (item) =>
        Number(item?.pendientes) > 0 && !codigos.has(String(item?.nro_cliente)),
    )
    .map((item) => {
      const nroCliente = item.nro_cliente ?? null;
      const razon =
        typeof item?.razon_social === "string" ? item.razon_social.trim() : "";

      return {
        nroCliente,
        codigo: nroCliente !== null ? `#${nroCliente}` : "—",
        razonSocial: razon || "Sin razón social",
        pendientes: Number(item.pendientes) || 0,
      };
    });
}

function claveSeleccion(nroCliente) {
  if (nroCliente === null || nroCliente === undefined) return null;
  return String(nroCliente);
}

/**
 * Alterna la selección de un cliente por `nroCliente` sin mutar el array original.
 */
export function alternarSeleccionCliente(seleccionados = [], nroCliente) {
  const clave = claveSeleccion(nroCliente);
  if (clave === null) return [...seleccionados];

  const existe = seleccionados.some(
    (item) => claveSeleccion(item) === clave,
  );

  if (existe) {
    return seleccionados.filter((item) => claveSeleccion(item) !== clave);
  }

  return [...seleccionados, nroCliente];
}

/**
 * Alterna la selección de todos los clientes visibles.
 * Si todos los visibles ya están seleccionados, los deselecciona (conservando
 * cualquier selección fuera de la vista actual). Si falta al menos uno, agrega
 * los visibles que faltaban.
 */
export function alternarSeleccionTodos(seleccionados = [], visibles = []) {
  const visiblesValidos = (visibles ?? []).filter(
    (cliente) => claveSeleccion(cliente?.nroCliente) !== null,
  );

  if (visiblesValidos.length === 0) return [...seleccionados];

  const conjuntoActual = new Set(
    seleccionados.map(claveSeleccion).filter(Boolean),
  );
  const clavesVisibles = new Set(
    visiblesValidos.map((cliente) => claveSeleccion(cliente.nroCliente)),
  );

  const todosMarcados = visiblesValidos.every((cliente) =>
    conjuntoActual.has(claveSeleccion(cliente.nroCliente)),
  );

  if (todosMarcados) {
    return seleccionados.filter(
      (item) => !clavesVisibles.has(claveSeleccion(item)),
    );
  }

  const resultado = [...seleccionados];
  for (const cliente of visiblesValidos) {
    const clave = claveSeleccion(cliente.nroCliente);
    if (!conjuntoActual.has(clave)) {
      conjuntoActual.add(clave);
      resultado.push(cliente.nroCliente);
    }
  }

  return resultado;
}

/**
 * Resume la cobertura de contacto de los clientes seleccionados según el canal
 * de notificación elegido (`email`, `telefono` o `ambos`).
 */
export function resumirSeleccionNotificacion(
  clientes = [],
  canal = "ambos",
) {
  let conEmail = 0;
  let conTelefono = 0;
  let alcanzables = 0;
  let sinCanalElegido = 0;
  let pendientes = 0;

  for (const cliente of clientes ?? []) {
    const tieneEmail = Boolean(cliente?.tieneEmail);
    const tieneTelefono = Boolean(cliente?.tieneTelefono);

    if (tieneEmail) conEmail += 1;
    if (tieneTelefono) conTelefono += 1;
    pendientes += Number(cliente?.pendientes) || 0;

    const alcanzable =
      canal === "email"
        ? tieneEmail
        : canal === "telefono"
          ? tieneTelefono
          : tieneEmail || tieneTelefono;

    if (alcanzable) alcanzables += 1;
    else sinCanalElegido += 1;
  }

  return {
    total: (clientes ?? []).length,
    conEmail,
    conTelefono,
    alcanzables,
    sinCanalElegido,
    pendientes,
  };
}
