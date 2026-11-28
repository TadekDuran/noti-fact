'use client';

import { useMemo, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Mail, Send } from 'lucide-react';
import {
  DEFAULT_EMAIL_NOTE,
  formatComprobante,
  formatCurrency,
  formatLongDate,
  groupByCliente,
} from './data';
import { Button, Dialog } from './ui';

export default function NotifyDialog({ open, entries, onClose, onConfirm }) {
  const [step, setStep] = useState(1);
  const [note, setNote] = useState(DEFAULT_EMAIL_NOTE);

  function closeDialog() {
    setStep(1);
    onClose();
  }

  function confirmDialog() {
    setStep(1);
    onConfirm();
  }

  const groups = useMemo(() => groupByCliente(entries), [entries]);
  const total = useMemo(
    () => entries.reduce((sum, entry) => sum + entry.saldo, 0),
    [entries],
  );

  return (
    <Dialog
      open={open}
      onClose={closeDialog}
      maxWidth="max-w-xl"
      title={
        step === 1
          ? 'Notificación a clientes'
          : 'Notificación a clientes — Vista previa'
      }
      subtitle={
        step === 1
          ? 'Paso 1 de 2 · Verificación de destinatarios seleccionados'
          : 'Paso 2 de 2 · Correo e imagen resumen redactados para el envío'
      }
      footer={
        step === 1 ? (
          <>
            <Button variant="secondary" onClick={closeDialog}>
              Cancelar
            </Button>
            <Button variant="primary" icon={ChevronRight} onClick={() => setStep(2)}>
              Revisar
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="ghost"
              icon={ChevronLeft}
              onClick={() => setStep(1)}
              className="mr-auto"
            >
              Volver
            </Button>
            <Button variant="secondary" onClick={closeDialog}>
              Cancelar
            </Button>
            <Button variant="primary" icon={Send} onClick={confirmDialog}>
              Contactar
            </Button>
          </>
        )
      }
    >
      {step === 1 ? (
        <div className="space-y-3">
          <div className="flex items-start gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-[13px] dark:border-zinc-800 dark:bg-zinc-900/60">
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-500"
            />
            <div>
              <p className="font-medium text-zinc-900 dark:text-zinc-50">
                Se está por notificar a los siguientes clientes:
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">
                Revisá los comprobantes agrupados antes de generar el correo
                visual.
              </p>
            </div>
          </div>

          <div className="divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-950">
            {groups.map((group) => (
              <div
                key={group.clienteCodigo}
                className="flex items-center justify-between gap-3 p-3.5"
              >
                <div>
                  <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
                    {group.razonSocial}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {group.email} · Comprobantes:{' '}
                    <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300">
                      {group.comprobantes
                        .map((entry) => `#${formatComprobante(entry)}`)
                        .join(', ')}
                    </span>
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-50">
                    {formatCurrency(group.saldoTotal)}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {group.comprobantes.length}{' '}
                    {group.comprobantes.length === 1
                      ? 'comprobante'
                      : 'comprobantes'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="flex items-start gap-2">
              <span className="w-16 shrink-0 font-semibold text-zinc-500">
                Para:
              </span>
              <span className="break-all font-mono text-zinc-900 dark:text-zinc-50">
                {groups.map((group) => group.email).join('; ')}
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span className="w-16 shrink-0 font-semibold text-zinc-500">
                Asunto:
              </span>
              <span className="font-medium text-zinc-900 dark:text-zinc-50">
                Aviso de facturación — comprobantes ingresados al sistema
              </span>
            </div>
            <div className="pt-1">
              <label
                htmlFor="dashboard-email-note"
                className="mb-1 block text-[11px] font-medium text-zinc-500"
              >
                Mensaje redactado (editable):
              </label>
              <textarea
                id="dashboard-email-note"
                rows={2}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className="w-full resize-none rounded-md border border-zinc-200 bg-white p-2 text-xs text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:focus:border-zinc-600"
              />
            </div>
          </div>

          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              <Mail aria-hidden="true" className="h-3.5 w-3.5" />
              Imagen resumen adjunta generada automáticamente
            </p>

            <div className="space-y-3 rounded-xl border border-zinc-300 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-950">
              <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5 dark:border-zinc-800">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-50">
                    Resumen de comprobantes
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Emitido el {formatLongDate()}
                  </p>
                </div>
                <span className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                  resumen_comprobantes.png
                </span>
              </div>

              <div className="space-y-2">
                {entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between rounded-md bg-zinc-50 px-2.5 py-1.5 text-xs dark:bg-zinc-900/60"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-50">
                        {entry.razonSocial}
                      </span>
                      <span className="font-mono text-zinc-500">
                        {formatComprobante(entry)}
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-50">
                      {formatCurrency(entry.saldo)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 pt-2 text-xs font-semibold dark:border-zinc-800">
                <span className="text-zinc-900 dark:text-zinc-50">
                  Total a informar
                </span>
                <span className="font-mono text-sm text-zinc-900 dark:text-zinc-50">
                  {formatCurrency(total)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}
