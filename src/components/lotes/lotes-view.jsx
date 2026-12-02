'use client';

import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  UploadCloud,
} from 'lucide-react';
import { Button } from '@/components/ui';

function Estado({ children }) {
  return (
    <div className="px-4 py-10 text-center text-sm text-zinc-500">
      {children}
    </div>
  );
}

function BadgeEstadoPdf({ estado }) {
  if (estado === 'identificado') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 aria-hidden="true" className="h-3 w-3" />
        Identificado
      </span>
    );
  }

  if (estado === 'error') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:text-red-300">
        <AlertCircle aria-hidden="true" className="h-3 w-3" />
        Error
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
      <AlertCircle aria-hidden="true" className="h-3 w-3" />
      En revisión
    </span>
  );
}

export default function LotesView({
  batches,
  total = 0,
  status = 'ready',
  error = null,
  extractedPdfs = [],
  onRetry,
  onOpenUpload,
  onOpenLote,
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
            Carga de lotes y comprobantes
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Cargá la planilla del lote por un lado y los comprobantes en PDF por
            el otro. La subida se confirma recién cuando están los dos.
          </p>
        </div>
        <Button
          variant="primary"
          size="md"
          icon={UploadCloud}
          onClick={onOpenUpload}
          title="Cargar la planilla del lote y los comprobantes en PDF"
        >
          Cargar lote y comprobantes
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex items-center gap-2">
            <FileText
              aria-hidden="true"
              className="h-4 w-4 text-zinc-500 dark:text-zinc-400"
            />
            <div>
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Comprobantes PDF cargados en esta sesión
              </span>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Facturas, notas de crédito y notas de débito procesadas en
                /api/extract.
              </p>
            </div>
          </div>
          {extractedPdfs.length > 0 ? (
            <span className="font-mono text-xs text-zinc-500">
              {extractedPdfs.length} archivo(s)
            </span>
          ) : null}
        </div>

        {extractedPdfs.length === 0 ? (
          <Estado>
            Todavía no subiste comprobantes PDF en esta sesión. Usá{' '}
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              Cargar lote y comprobantes
            </span>{' '}
            para procesar facturas, notas de crédito o notas de débito.
          </Estado>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-900">
            {extractedPdfs.map((pdf, index) => (
              <div
                key={`${pdf.archivo}-${pdf.storagePath ?? index}`}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                      {pdf.tipo}
                    </span>
                    {pdf.identidad ? (
                      <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-50">
                        {pdf.identidad}
                      </span>
                    ) : null}
                    <span
                      title={pdf.archivo}
                      className="max-w-[260px] truncate font-mono text-xs text-zinc-500"
                    >
                      {pdf.archivo}
                    </span>
                  </div>

                  <p className="mt-1 text-[11px] text-zinc-500">
                    {pdf.cliente ? `Cliente en PDF: ${pdf.cliente}` : null}
                    {pdf.cliente && pdf.detalle ? ' · ' : null}
                    {pdf.detalle ? pdf.detalle : null}
                    {!pdf.cliente && !pdf.detalle && pdf.storagePath
                      ? `Guardado en ${pdf.storagePath}`
                      : null}
                  </p>
                </div>

                <BadgeEstadoPdf estado={pdf.estado} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div className="flex items-center gap-2">
            <FileSpreadsheet
              aria-hidden="true"
              className="h-4 w-4 text-zinc-500 dark:text-zinc-400"
            />
            <div>
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Historial de lotes de carga
              </span>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Corridas de planillas registradas en public.lotes_carga.
              </p>
            </div>
          </div>
          {status === 'ready' && total > 0 ? (
            <span className="font-mono text-xs text-zinc-500">
              {total} lote(s)
            </span>
          ) : null}
        </div>

        {status === 'loading' ? (
          <Estado>Cargando lotes…</Estado>
        ) : status === 'error' ? (
          <Estado>
            <div className="flex flex-col items-center gap-2">
              <AlertCircle
                aria-hidden="true"
                className="h-5 w-5 text-amber-500"
              />
              <p>{error ?? 'No se pudieron cargar los lotes.'}</p>
              <Button variant="secondary" size="sm" onClick={onRetry}>
                Reintentar
              </Button>
            </div>
          </Estado>
        ) : batches.length === 0 ? (
          <Estado>
            Todavía no cargaste ningún lote. Usá{' '}
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              Cargar lote y comprobantes
            </span>{' '}
            para empezar.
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

                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-mono text-xs font-medium text-zinc-900 dark:text-zinc-50">
                      {batch.registros} comprobantes procesados
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={FileText}
                      onClick={() => onOpenLote?.(batch)}
                      disabled={!batch.loteId}
                      title="Ver los comprobantes del lote y abrir sus PDFs"
                    >
                      Ver comprobantes
                    </Button>
                  </div>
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
    </div>
  );
}
