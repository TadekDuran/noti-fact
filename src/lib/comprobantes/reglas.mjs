/**
 * Reglas de negocio de un comprobante.
 *
 * Viven aparte de la planilla y de la reconciliación porque las dos las usan:
 * el import las aplica al normalizar filas y la reconciliación las expone para
 * que el paso de notificación no tenga que reimplementarlas.
 */

/**
 * ¿Corresponde avisarle al cliente por este comprobante?
 *
 * Tres señales, ni una más:
 *
 *   1. `estado === "PEN"`  — cualquier otro estado no es una deuda pendiente.
 *   2. `saldo !== 0`       — sin saldo no hay nada que reclamar.
 *   3. sin `fecha_anulacion` — un comprobante anulado puede conservar saldo.
 *
 * Falla cerrada: ante cualquier duda, no se notifica. Una notificación enviada
 * de más no se puede deshacer; una omitida se corrige en el próximo import.
 *
 * Una nota de crédito con saldo negativo SÍ es notificable: hay algo que
 * comunicar (el cambio en la cuenta), aunque el mensaje sea distinto.
 *
 * LO QUE NO SE USA COMO GUARDA, y por qué:
 *
 *   - `cuit`: en el export real, `10000000` no marca Consumidor Final — lo
 *     usan 27 filas de clientes con nombre y apellido (MICROTANK, PABLO MAZZA,
 *     INSTALADOR FERNANDO ALVAREZ…), y otras 15 filas no traen CUIT aunque son
 *     deudores reales (FERRETERIA NEREO, CONSTRUCTORA BD). Filtrar por CUIT
 *     descartaría 42 comprobantes cobrables.
 *
 *   - `fecha_pago`: 109 de las 146 filas la tienen cargada y todas siguen en
 *     estado PEN con saldo distinto de cero. Es una fecha prevista, no la
 *     constancia de un pago. Usarla como señal haría no notificar a casi toda
 *     la cartera.
 *
 * Si no hay a quién avisarle, eso lo resuelve el paso de notificación con el
 * archivo de contactos, no esta función.
 */
export function evaluarNotificabilidad({ estado, saldo, fecha_anulacion } = {}) {
  if (estado !== "PEN") {
    return { notificable: false, motivo: "estado_no_pendiente" };
  }
  if (fecha_anulacion) {
    return { notificable: false, motivo: "anulado" };
  }
  if (typeof saldo !== "number" || Number.isNaN(saldo)) {
    return { notificable: false, motivo: "saldo_invalido" };
  }
  if (saldo === 0) {
    return { notificable: false, motivo: "saldo_cero" };
  }
  return { notificable: true, motivo: null };
}
