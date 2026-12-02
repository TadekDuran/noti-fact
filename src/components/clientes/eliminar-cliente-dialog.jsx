'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button, Dialog } from '@/components/ui';

/**
 * Confirmación de baja de un cliente.
 *
 * El borrado es duro y no se puede deshacer: la confirmación nombra el código y
 * la razón social para que no se elimine la fila equivocada.
 */
export default function EliminarClienteDialog({ client, onClose, onDelete }) {
  const [error, setError] = useState(null);
  const [borrando, setBorrando] = useState(false);

  if (!client) return null;

  async function handleEliminar() {
    if (borrando) return;

    setBorrando(true);
    setError(null);

    try {
      await onDelete(client.nroCliente);
      onClose();
    } catch (falla) {
      setError(falla?.message ?? 'No se pudo eliminar el cliente.');
    } finally {
      setBorrando(false);
    }
  }

  return (
    <Dialog
      open
      onClose={borrando ? () => {} : onClose}
      title="Eliminar cliente"
      subtitle="Esta acción borra la fila de la base de clientes y no se puede deshacer."
      footer={
        <>
          <span
            className={`mr-auto text-[11px] ${error ? 'text-red-600 dark:text-red-400' : 'text-zinc-500'}`}
          >
            {error ?? 'Confirmá la baja para continuar.'}
          </span>
          <Button variant="secondary" onClick={onClose} disabled={borrando}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            icon={Trash2}
            onClick={handleEliminar}
            disabled={borrando}
          >
            {borrando ? 'Eliminando…' : 'Eliminar cliente'}
          </Button>
        </>
      }
    >
      <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-[13px] text-zinc-900 dark:text-zinc-50">
        <p className="flex items-center gap-2">
          <span className="inline-flex rounded border border-zinc-200 bg-white px-2 py-0.5 font-mono text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-950">
            {client.codigo}
          </span>
          <span className="font-medium">{client.razonSocial}</span>
        </p>
        <p className="mt-2 text-[11px] text-zinc-500">
          {client.emails.length} correo(s) y {client.telefonos.length} teléfono(s)
          guardados se eliminan con el cliente.
        </p>
      </div>
    </Dialog>
  );
}
