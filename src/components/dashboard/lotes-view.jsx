'use client';

import { AlertCircle, UploadCloud } from 'lucide-react';
import { Button } from './ui';

function Estado({ children }) {
  return (
    <div className="px-4 py-10 text-center text-sm text-zinc-500">{children}</div>
  );
}

export default function LotesView({
  batches,
  total = 0,
  status = 'ready',
  error = null,
  onRetry,
  onOpenUpload,
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div>
          <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Historial de archivos cargados
          </span>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Solo planillas .xlsx. Los PDFs de comprobantes son opcionales.
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          icon={UploadCloud}
          onClick={onOpenUpload}
          title="Cargar una planilla .xlsx"
        >
          Cargar nuevo lote
        </Button>
      </div>

      {status === 'loading' ? (
        <Estado>Cargando lotes…</Estado>
      ) : status === 'error' ? (
        <Estado>
          <div className="flex flex-col items-center gap-2">
            <AlertCircle aria-hidden="true" className="h-5 w-5 text-amber-500" />
            <p>{error ?? 'No se pudieron cargar los lotes.'}</p>
            <Button variant="secondary" size="sm" onClick={onRetry}>
              Reintentar
            </Button>
          </div>
        </Estado>
      ) : batches.length === 0 ? (
        <Estado>
          Todavía no cargaste ningún lote. Subí una planilla .xlsx para empezar.
        </Estado>
      ) : (
        <>
          <div>
            {batches.map((batch) => (
              <div
                key={batch.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3 last:border-b-0 dark:border-zinc-900"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-50">
                      {batch.id}
                    </span>
                    <span
                      title={batch.archivo}
                      className="max-w-[220px] truncate rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                    >
                      {batch.archivo}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Importado el {batch.fecha} por {batch.usuario}
                  </p>
                </div>

                <p className="font-mono text-xs font-medium text-zinc-900 dark:text-zinc-50">
                  {batch.registros} comprobantes procesados
                </p>
              </div>
            ))}
          </div>

          {total > batches.length ? (
            <p className="border-t border-zinc-200 px-4 py-2 text-[11px] text-zinc-500 dark:border-zinc-800">
              Mostrando los últimos {batches.length} de {total} lotes.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
