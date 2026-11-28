'use client';

import { UploadCloud } from 'lucide-react';
import { Button } from './ui';

export default function LotesView({ batches, onOpenUpload }) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          Historial de archivos cargados
        </span>
        <Button variant="primary" size="sm" icon={UploadCloud} onClick={onOpenUpload}>
          Cargar nuevo lote
        </Button>
      </div>

      <div>
        {batches.map((batch) => (
          <div
            key={batch.id}
            className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3 last:border-b-0 dark:border-zinc-900"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-50">
                  {batch.id}
                </span>
                <span className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                  {batch.archivo}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">
                Importado el {batch.fecha} por {batch.usuario}
              </p>
            </div>

            <p className="font-mono text-xs font-medium text-zinc-900 dark:text-zinc-50">
              +{batch.registros} comprobantes generados
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
