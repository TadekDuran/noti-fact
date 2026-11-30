import { redirect } from 'next/navigation';

/**
 * La raíz no tiene vista propia: el panel arranca en el módulo de clientes.
 * Se usa `redirect` del servidor para que la URL quede canónica desde el
 * primer request y recargar conserve el módulo activo.
 */
export default function Home() {
  redirect('/clientes');
}
