'use client';

import { AlertCircle, Download, FileText } from 'lucide-react';
import { Button, Dialog } from './ui';

function formatearFecha(valor) {
  if (!valor) return '—';

  const [anio, mes, dia] = String(valor).slice(0, 10).split('-');
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : '—';
}

function comprobante(entrada) {
  const numero = String(entrada?.numero ?? '').padStart(8, '0');
  return [entrada?.codigo, entrada?.letra, numero].filter(Boolean).join(' ');
}

function Estado({ children }) {
  return (
    <div className="px-2 py-8 text-center text-sm text-zinc-500">{children}</div>
  );
}

export default function LoteDetalle({
  open,
  lote,
  entradas = [],
  status = 'ready',
  error = null,
  onClose,
  onRetry,
}) {
  const conPdf = entradas.filter((entrada) => entrada.pdf_cargado).length;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="max-w-3xl"
      title={lote?.id ?? 'Lote'}
      subtitle={
        lote
          ? `${lote.archivo} · Importado el ${lote.fecha}`
          : 'Comprobantes del lote'
      }
      footer={
        <Button variant="secondary" onClick={onClose}>
          Cerrar
        </Button>
      }
    >
      {status === 'loading' ? (
        <Estado>Cargando comprobantes…</Estado>
      ) : status === 'error' ? (
        <Estado>
          <div className="flex flex-col items-center gap-2">
            <AlertCircle aria-hidden="true" className="h-5 w-5 text-amber-500" />
            <p>{error ?? 'No se pudieron cargar los comprobantes.'}</p>
            <Button variant="secondary" size="sm" onClick={onRetry}>
              Reintentar
            </Button>
          </div>
        </Estado>
      ) : entradas.length === 0 ? (
        <Estado>Este lote no tiene comprobantes registrados.</Estado>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-zinc-500">
            {entradas.length} comprobante{entradas.length === 1 ? '' : 's'} ·{' '}
            {conPdf} con PDF
          </p>

          <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60">
                  <th className="px-3 py-2.5">Cliente</th>
                  <th className="px-3 py-2.5">Comprobante</th>
                  <th className="px-3 py-2.5">Vencimiento</th>
                  <th className="px-3 py-2.5">Estado</th>
                  <th className="px-3 py-2.5 text-right">PDF</th>
                </tr>
              </thead>
              <tbody>
                {entradas.map((entrada) => (
                  <tr
                    key={entrada.id}
                    className="border-b border-zinc-100 last:border-b-0 dark:border-zinc-900"
                  >
                    <td className="px-3 py-2.5 align-top">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[13px] font-medium text-zinc-900 dark:text-zinc-50">
                          {entrada.razon_social || 'Sin razón social'}
                        </span>
                        <span className="font-mono text-[11px] text-zinc-500">
                          #{entrada.nro_cliente}
                        </span>
                      </div>
                    </td>

                    <td className="px-3 py-2.5 align-top">
                      <span className="font-mono text-xs text-zinc-700 dark:text-zinc-300">
                        {comprobante(entrada)}
                      </span>
                    </td>

                    <td className="px-3 py-2.5 align-top">
                      <span className="font-mono text-xs text-zinc-600 dark:text-zinc-400">
                        {formatearFecha(entrada.fecha_vencimiento)}
                      </span>
                    </td>

                    <td className="px-3 py-2.5 align-top">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                          entrada.estado === 'notificado'
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {entrada.estado === 'notificado'
                          ? 'Notificado'
                          : 'Pendiente'}
                      </span>
                    </td>

                    <td className="px-3 py-2.5 text-right align-top">
                      {entrada.pdf_cargado ? (
                        <div className="inline-flex items-center gap-1">
                          <a
                            href={`/api/entradas/${entrada.id}/pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-900 shadow-sm transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:hover:bg-zinc-900"
                          >
                            <FileText aria-hidden="true" className="h-3.5 w-3.5" />
                            Ver
                          </a>
                          <a
                            href={`/api/entradas/${entrada.id}/pdf?descarga=1`}
                            className="inline-flex h-7 items-center justify-center rounded-md border border-zinc-200 bg-white px-2 text-zinc-600 shadow-sm transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900"
                            aria-label={`Descargar ${comprobante(entrada)}`}
                            title="Descargar"
                          >
                            <Download aria-hidden="true" className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      ) : (
                        <span className="text-[11px] text-zinc-400 dark:text-zinc-600">
                          Sin PDF
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Dialog>
  );
}
