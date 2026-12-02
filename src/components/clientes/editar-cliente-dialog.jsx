'use client';

import { useState } from 'react';
import { Save } from 'lucide-react';
import { cambiosDeCliente } from '@/lib/clientes/formulario.mjs';
import { Button, Dialog } from '@/components/ui';

const CAMPO =
  'w-full rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[13px] text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50 dark:focus:border-zinc-600';

function Campo({ label, ayuda, children }) {
  return (
    <label className="block">
      <span className="text-[11px] font-medium text-zinc-500">{label}</span>
      <div className="mt-1">{children}</div>
      {ayuda ? (
        <span className="mt-1 block text-[11px] text-zinc-400">{ayuda}</span>
      ) : null}
    </label>
  );
}

/**
 * Edición de un cliente del directorio.
 *
 * El padre lo monta con `key` por `nroCliente`: cambiar de cliente remonta el
 * diálogo con los valores de la fila elegida, sin sincronizar estado a mano.
 */
export default function EditarClienteDialog({ client, onClose, onSave }) {
  const [razonSocial, setRazonSocial] = useState(client?.razonSocial ?? '');
  const [emailsTexto, setEmailsTexto] = useState(
    (client?.emails ?? []).join('\n'),
  );
  const [telefonosTexto, setTelefonosTexto] = useState(
    (client?.telefonos ?? []).join('\n'),
  );
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  if (!client) return null;

  async function handleGuardar() {
    if (guardando) return;

    let cambios;
    try {
      cambios = cambiosDeCliente(client, {
        razonSocial,
        emailsTexto,
        telefonosTexto,
      });
    } catch (falla) {
      setError(falla?.message ?? 'Revisá los datos del cliente.');
      return;
    }

    if (Object.keys(cambios).length === 0) {
      onClose();
      return;
    }

    setGuardando(true);
    setError(null);

    try {
      await onSave(client.nroCliente, cambios);
      onClose();
    } catch (falla) {
      setError(falla?.message ?? 'No se pudo guardar el cliente.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Dialog
      open
      onClose={guardando ? () => {} : onClose}
      title={`Editar cliente · ${client.codigo}`}
      subtitle="Los contactos se guardan normalizados: correos en minúsculas y teléfonos solo con dígitos."
      footer={
        <>
          <span
            className={`mr-auto text-[11px] ${error ? 'text-red-600 dark:text-red-400' : 'text-zinc-500'}`}
          >
            {error ?? 'Solo se envía lo que cambió.'}
          </span>
          <Button variant="secondary" onClick={onClose} disabled={guardando}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            icon={Save}
            onClick={handleGuardar}
            disabled={guardando}
          >
            {guardando ? 'Guardando…' : 'Guardar cambios'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Campo label="Razón social">
          <input
            type="text"
            value={razonSocial}
            onChange={(event) => setRazonSocial(event.target.value)}
            aria-label="Razón social"
            className={CAMPO}
            disabled={guardando}
          />
        </Campo>

        <Campo
          label="Correos electrónicos"
          ayuda="Uno por línea. También podés separarlos con comas."
        >
          <textarea
            value={emailsTexto}
            onChange={(event) => setEmailsTexto(event.target.value)}
            aria-label="Correos electrónicos"
            rows={3}
            placeholder="contacto@empresa.com"
            className={`${CAMPO} font-mono`}
            disabled={guardando}
          />
        </Campo>

        <Campo
          label="Teléfonos"
          ayuda="Uno por línea. Se guardan los dígitos, sin espacios ni guiones."
        >
          <textarea
            value={telefonosTexto}
            onChange={(event) => setTelefonosTexto(event.target.value)}
            aria-label="Teléfonos"
            rows={2}
            placeholder="5491151022658"
            className={`${CAMPO} font-mono`}
            disabled={guardando}
          />
        </Campo>
      </div>
    </Dialog>
  );
}
