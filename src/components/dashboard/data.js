/**
 * Mock store for the dashboard.
 *
 * Shapes mirror the real domain so wiring the API later is a mapping, not a
 * rewrite: clients come from `public.clientes` (nro_cliente, razon_social,
 * email) and comprobantes from the Excel export (codigo, numero, letra,
 * fecha, saldo). Comprobantes are not persisted in the real system either.
 */

const LOTE_A = 'Lote #2026-11A';
const LOTE_B = 'Lote #2026-11B';
const LOTE_F = 'Lote #2026-10F';

export const STATUS_OPTIONS = ['Todos', 'Pendiente', 'Notificado'];

export const INITIAL_ENTRIES = [
  {
    id: 'cmp-1',
    clienteCodigo: 1001,
    razonSocial: 'Armada',
    email: 'facturacion@armada.gov.ar',
    codigo: 'FA',
    numero: 109,
    letra: 'A',
    fecha: '2026-11-24',
    saldo: 485000,
    pdf: true,
    estado: 'Pendiente',
    loteId: LOTE_A,
  },
  {
    id: 'cmp-2',
    clienteCodigo: 1001,
    razonSocial: 'Armada',
    email: 'facturacion@armada.gov.ar',
    codigo: 'FA',
    numero: 110,
    letra: 'A',
    fecha: '2026-11-24',
    saldo: 312400,
    pdf: true,
    estado: 'Pendiente',
    loteId: LOTE_A,
  },
  {
    id: 'cmp-3',
    clienteCodigo: 1001,
    razonSocial: 'Armada',
    email: 'facturacion@armada.gov.ar',
    codigo: 'FA',
    numero: 111,
    letra: 'A',
    fecha: '2026-11-25',
    saldo: 198000,
    pdf: true,
    estado: 'Pendiente',
    loteId: LOTE_B,
  },
  {
    id: 'cmp-4',
    clienteCodigo: 1002,
    razonSocial: 'Logística Austral S.A.',
    email: 'cuentas@logisticaaustral.com',
    codigo: 'FA',
    numero: 214,
    letra: 'A',
    fecha: '2026-11-23',
    saldo: 840500,
    pdf: true,
    estado: 'Pendiente',
    loteId: LOTE_A,
  },
  {
    id: 'cmp-5',
    clienteCodigo: 1003,
    razonSocial: 'Constructora Norte SRL',
    email: 'pagos@constructoranorte.com.ar',
    codigo: 'FA',
    numero: 887,
    letra: 'B',
    fecha: '2026-11-21',
    saldo: 1250000,
    pdf: true,
    estado: 'Notificado',
    loteId: LOTE_F,
  },
  {
    id: 'cmp-6',
    clienteCodigo: 1004,
    razonSocial: 'TecnoSur Ingeniería',
    email: 'admin@tecnosur.io',
    codigo: 'FA',
    numero: 432,
    letra: 'A',
    fecha: '2026-11-22',
    saldo: 620000,
    pdf: true,
    estado: 'Pendiente',
    loteId: LOTE_B,
  },
  {
    id: 'cmp-7',
    clienteCodigo: 1005,
    razonSocial: 'Minera Altos del Sur',
    email: 'proveedores@mineraaltos.com',
    codigo: 'FA',
    numero: 905,
    letra: 'A',
    fecha: '2026-11-20',
    saldo: 2140000,
    pdf: true,
    estado: 'Notificado',
    loteId: LOTE_F,
  },
];

export const INITIAL_BATCHES = [
  {
    id: LOTE_B,
    archivo: 'entradas_nov_semana4.xlsx',
    fecha: '25 nov 2026, 10:15',
    registros: 2,
    usuario: 'Operador Sistema',
  },
  {
    id: LOTE_A,
    archivo: 'facturas_armada_lote1.csv',
    fecha: '24 nov 2026, 16:40',
    registros: 3,
    usuario: 'Operador Sistema',
  },
  {
    id: LOTE_F,
    archivo: 'cierre_quincena_oct.pdf',
    fecha: '20 nov 2026, 09:30',
    registros: 2,
    usuario: 'Operador Sistema',
  },
];

export const INITIAL_NOTIFICATIONS = [
  {
    id: 'not-1',
    razonSocial: 'Constructora Norte SRL',
    comprobantes: ['FA B 00000887'],
    fecha: '21 nov 2026, 14:22',
    destinatario: 'pagos@constructoranorte.com.ar',
  },
  {
    id: 'not-2',
    razonSocial: 'Minera Altos del Sur',
    comprobantes: ['FA A 00000905'],
    fecha: '20 nov 2026, 11:05',
    destinatario: 'proveedores@mineraaltos.com',
  },
];

export const MOCK_UPLOAD_CLIENTS = [
  {
    clienteCodigo: 2001,
    razonSocial: 'Industrias del Plata S.A.',
    email: 'administracion@industriasplata.com',
  },
  {
    clienteCodigo: 2002,
    razonSocial: 'Transporte Federal',
    email: 'cuentas@transportefederal.com.ar',
  },
];

export const DEFAULT_EMAIL_NOTE =
  'Adjuntamos el detalle visual actualizado de los comprobantes ingresados en nuestro sistema para su control y gestión de pago.';

export function formatCurrency(value) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatComprobante({ codigo, letra, numero }) {
  return `${codigo} ${letra} ${String(numero).padStart(8, '0')}`;
}

export function formatLongDate(date = new Date()) {
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function groupByCliente(entries) {
  const groups = new Map();

  for (const entry of entries) {
    if (!groups.has(entry.clienteCodigo)) {
      groups.set(entry.clienteCodigo, {
        clienteCodigo: entry.clienteCodigo,
        razonSocial: entry.razonSocial,
        email: entry.email,
        comprobantes: [],
        saldoTotal: 0,
        pendientes: 0,
      });
    }

    const group = groups.get(entry.clienteCodigo);
    group.comprobantes.push(entry);
    group.saldoTotal += entry.saldo;
    if (entry.estado === 'Pendiente') group.pendientes += 1;
  }

  return Array.from(groups.values());
}
