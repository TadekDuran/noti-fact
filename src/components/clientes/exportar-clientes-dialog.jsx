'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { Button, Dialog } from '@/components/ui';

/**
 * Confirmación de la exportación de la cartera.
 *
 * La exportación no toca datos: solo lee el directorio y genera un xlsx. La
 * confirmación existe para evitar descargas accidentales, no porque la acción
 * sea destructiva.
 */
export default function ExportarClientesDialog({ open, onClose, onExport }) {
  const [exportando, setExportando] = useState(false);
  const [error, setError] = useState(null);

  if (!open) return null;

  async function handleExportar() {
    if (exportando) return;

    setExportando(true);
    setError(null);

    try {
      await onExport();
      onClose();
    } catch (falla) {
      setError(falla?.message ?? 'No se pudo exportar la cartera.');
    } finally {
      setExportando(false);
    }
  }

  return (
    <Dialog
      open
      onClose={exportando ? () => {} : onClose}
      title="Exportar cartera"
      subtitle="Se descargará un Excel con el código, la razón social y los medios de comunicación de todos los clientes."
      footer={
        <>
          <span
            className={`mr-auto text-[11px] ${error ? 'text-red-600 dark:text-red-400' : 'text-zinc-500'}`}
          >
            {error ?? 'Confirmá la exportación para continuar.'}
          </span>
          <Button variant="secondary" onClick={onClose} disabled={exportando}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            icon={Download}
            onClick={handleExportar}
            disabled={exportando}
          >
            {exportando ? 'Generando…' : 'Sí, exportar'}
          </Button>
        </>
      }
    >
      <p className="text-[13px] text-zinc-900 dark:text-zinc-50">
        ¿Desea exportar la cartera de clientes?
      </p>
    </Dialog>
  );
}
