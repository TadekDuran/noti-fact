/**
 * Mapeo y agregados de `public.entradas`.
 *
 * Puro a propósito: no toca red, React ni fechas. Lo usan las rutas de
 * entradas y se testea con `node --test`.
 *
 * La tabla es historial por lote. El resumen se calcula sobre la foto
 * consultada (por defecto la última) y no se almacena: un contador guardado se
 * desincroniza y no cubre a los clientes que no están en `public.clientes`.
 */

function contactoDe(contactos, nroCliente) {
  if (!contactos) return null;

  const clave = String(nroCliente);
  if (contactos instanceof Map) return contactos.get(clave) ?? null;

  return contactos[clave] ?? contactos[nroCliente] ?? null;
}

function emailsDe(contacto) {
  return Array.isArray(contacto?.emails) ? contacto.emails : [];
}

function telefonosDe(contacto) {
  return Array.isArray(contacto?.telefonos) ? contacto.telefonos : [];
}

/** Mismo criterio que `mapearEntrada`: manda la columna derivada, si no el path. */
function tienePdf(fila) {
  return Boolean(fila?.pdf_cargado ?? fila?.pdf_path);
}

/**
 * Fila de `entradas` → forma que consume la API.
 *
 * Incluye el email y los teléfonos del contacto (si existe) y deriva
 * `pdf_cargado` cuando la columna generada no vino en el select.
 */
export function mapearEntrada(fila = {}, contactos = null) {
  const contacto = contactoDe(contactos, fila.nro_cliente);
  const emails = emailsDe(contacto);

  return {
    id: fila.id,
    nro_cliente: fila.nro_cliente,
    razon_social: fila.razon_social,
    email: emails[0] ?? null,
    telefonos: telefonosDe(contacto),
    fecha: fila.fecha,
    codigo: fila.codigo,
    numero: fila.numero,
    letra: fila.letra ?? null,
    fecha_vencimiento: fila.fecha_vencimiento ?? null,
    lote_id: fila.lote_id,
    estado: fila.estado,
    pdf_cargado: Boolean(fila.pdf_cargado ?? fila.pdf_path),
    pdf_path: fila.pdf_path ?? null,
    notificado_at: fila.notificado_at ?? null,
    created_at: fila.created_at ?? null,
  };
}

/**
 * Contador por cliente sobre una foto de entradas.
 *
 * `porCliente` se ordena por `nro_cliente` y cuenta las entradas del lote:
 * `entradas` (total), `pendientes`, `notificadas` y `pdfsPendientes`. Este
 * último es lo que hace notificable a un cliente: pendiente y con PDF cargado,
 * porque el correo solo adjunta lo que existe. Sin saldos ni totales.
 */
export function resumirEntradas(filas = [], contactos = null) {
  const grupos = new Map();
  let pendientes = 0;
  let notificadas = 0;

  for (const fila of filas) {
    const clave = String(fila.nro_cliente);

    if (!grupos.has(clave)) {
      const contacto = contactoDe(contactos, fila.nro_cliente);

      grupos.set(clave, {
        nro_cliente: fila.nro_cliente,
        razon_social: fila.razon_social,
        email: emailsDe(contacto)[0] ?? null,
        telefonos: telefonosDe(contacto),
        entradas: 0,
        pendientes: 0,
        notificadas: 0,
        pdfsPendientes: 0,
      });
    }

    const grupo = grupos.get(clave);
    grupo.entradas += 1;

    if (fila.estado === "notificado") {
      grupo.notificadas += 1;
      notificadas += 1;
    } else if (fila.estado === "pendiente") {
      grupo.pendientes += 1;
      pendientes += 1;

      if (tienePdf(fila)) grupo.pdfsPendientes += 1;
    }
  }

  return {
    total: filas.length,
    pendientes,
    notificadas,
    porCliente: [...grupos.values()].sort(
      (a, b) => a.nro_cliente - b.nro_cliente,
    ),
  };
}
