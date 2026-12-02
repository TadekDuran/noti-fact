'use client';

import { FileSpreadsheet, UploadCloud } from 'lucide-react';
import { mensajeConfirmacionImportacion } from '@/lib/clientes/importacion.mjs';
import { Button, Dialog } from '@/components/ui';

function Metrica({ label, value, tone }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900/60">
      <p className="text-[11px] text-zinc-500">{label}</p>
      <p className={`mt-0.5 font-mono text-lg font-semibold ${tone}`}>
        {value}
      </p>
    </div>
  );
}

/**
 * Confirmación previa a importar la cartera.
 *
 * `preview` es `{ archivo, resumen }`, con los números del preview
 * (`?preview=1`), que comparó la planilla contra la base sin escribir.
 * Confirmar ejecuta la importación real; cancelar descarta el archivo elegido y
 * no toca nada.
 */
export default function ConfirmarImportacionDialog({
  preview,
  busy = false,
  error = null,
  onClose,
  onConfirm,
}) {
  if (!preview?.resumen) return null;

  const resumen = preview.resumen;
  const { mensaje, puedeImportar } = mensajeConfirmacionImportacion(resumen);
  const rechazados = resumen.rechazados?.length ?? 0;
  const duplicados = resumen.duplicados?.length ?? 0;
  const advertencias = resumen.advertencias?.length ?? 0;
  const sinCambios = resumen.sinCambios ?? 0;

  return (
    <Dialog
      open
      onClose={busy ? () => {} : onClose}
      title="Confirmar importación de cartera"
      subtitle={
        resumen.archivo
          ? `${resumen.archivo} · hoja ${resumen.hoja ?? '—'}`
          : undefined
      }
      footer={
        <>
          <span
            className={`mr-auto text-[11px] ${error ? 'text-red-600 dark:text-red-400' : 'text-zinc-500'}`}
          >
            {error ??
              (puedeImportar
                ? 'La importación se aplica recién al confirmar.'
                : 'No hay cambios para aplicar.')}
          </span>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            icon={UploadCloud}
            onClick={onConfirm}
            disabled={busy || !puedeImportar}
          >
            {busy ? 'Importando…' : 'Confirmar importación'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex items-start gap-2 rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950">
          <FileSpreadsheet
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400"
          />
          <p className="text-[13px] font-medium text-zinc-900 dark:text-zinc-50">
            {mensaje}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Metrica
            label="Nuevos"
            value={resumen.nuevos ?? 0}
            tone="text-emerald-600 dark:text-emerald-400"
          />
          <Metrica
            label="A actualizar"
            value={resumen.actualizados ?? 0}
            tone="text-sky-600 dark:text-sky-400"
          />
          <Metrica
            label="Sin cambios"
            value={sinCambios}
            tone="text-zinc-900 dark:text-zinc-50"
          />
        </div>

        {rechazados + duplicados + advertencias > 0 ? (
          <ul className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-[11px] text-amber-700 dark:text-amber-300">
            {rechazados > 0 ? (
              <li>
                {rechazados} fila(s) rechazada(s): no se importan.
              </li>
            ) : null}
            {duplicados > 0 ? (
              <li>
                {duplicados} código(s) duplicado(s) en el archivo: se apartan
                completos.
              </li>
            ) : null}
            {advertencias > 0 ? (
              <li>
                {advertencias} advertencia(s) de contactos: se importa el resto
                de la fila.
              </li>
            ) : null}
          </ul>
        ) : null}

        <p className="text-[11px] text-zinc-500">
          Los contactos que traiga la planilla reemplazan a los guardados; un
          campo vacío no borra lo que ya está cargado.
        </p>
      </div>
    </Dialog>
  );
}
