import { notFound } from 'next/navigation';
import { mapearCliente } from '@/lib/clientes/vista.mjs';
import { obtenerCliente } from '@/lib/clientes/repositorio.mjs';
import { mapearEntrada } from '@/lib/entradas/vista.mjs';
import { pendientesDelCliente } from '@/lib/entradas/pendientes.mjs';
import { listarEntradasDeCliente } from '@/lib/entradas/repositorio.mjs';
import { requireAdmin } from '@/lib/auth/require-admin';
import ClienteDetalle from '@/components/clientes/cliente-detalle';

export const metadata = {
  title: 'Cliente',
};

/** El segmento de ruta es un código de cliente: entero positivo, sin adornos. */
function codigoDeCliente(valor) {
  const texto = String(valor ?? '').trim();
  if (!/^\d+$/.test(texto)) return null;

  const numero = Number(texto);
  return Number.isInteger(numero) && numero > 0 ? numero : null;
}

/**
 * Ficha de un cliente con sus comprobantes pendientes.
 *
 * Los pendientes se calculan sobre todo el historial de lotes: manda la última
 * foto de cada comprobante, así un comprobante notificado que reaparece
 * pendiente en un lote nuevo se vuelve a mostrar.
 *
 * La sesión se valida acá, pegada a los datos: el proxy y el layout son
 * comodidad de navegación, no la frontera de seguridad.
 */
async function DetalleCliente({ nroCliente }) {
  await requireAdmin();

  const fila = await obtenerCliente(nroCliente);
  if (!fila) notFound();

  const entradas = await listarEntradasDeCliente(nroCliente);
  const contactos = new Map([[String(nroCliente), fila]]);

  return (
    <ClienteDetalle
      cliente={mapearCliente(fila)}
      pendientes={pendientesDelCliente(entradas).map((entrada) =>
        mapearEntrada(entrada, contactos),
      )}
    />
  );
}

export default async function ClientePage({ params }) {
  const { nroCliente } = await params;
  const codigo = codigoDeCliente(nroCliente);

  if (codigo === null) notFound();

  return <DetalleCliente nroCliente={codigo} />;
}
