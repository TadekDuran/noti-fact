import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Download,
  FileText,
  Mail,
  Phone,
} from 'lucide-react';
import {
  etiquetaComprobante,
  formatearFechaCorta,
} from '@/lib/comprobantes/etiqueta.mjs';

function Contactos({ icon: Icon, valores, vacio }) {
  if (valores.length === 0) {
    return (
      <span className="text-xs text-zinc-400 dark:text-zinc-600">{vacio}</span>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1">
      {valores.map((valor) => (
        <span
          key={valor}
          className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-700 dark:text-zinc-300"
        >
          <Icon aria-hidden="true" className="h-3 w-3 shrink-0 text-zinc-400" />
          {valor}
        </span>
      ))}
    </div>
  );
}

/**
 * Ficha individual de un cliente: contactos y comprobantes pendientes de todo
 * el historial. Presentación pura; los datos llegan resueltos desde la ruta.
 */
export default function ClienteDetalle({ cliente, pendientes = [] }) {
  const cantidad = pendientes.length;
  const alDia = cantidad === 0;

  return (
    <div className="space-y-4">
      <Link
        href="/clientes"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:hover:text-zinc-50"
      >
        <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
        Volver al directorio
      </Link>

      <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex whitespace-nowrap rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-xs font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50">
              {cliente.codigo}
            </span>
            <h1 className="mt-2 text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              {cliente.razonSocial}
            </h1>
          </div>

          <span
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium ${
              alDia
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            }`}
          >
            {alDia
              ? 'Sin pendientes'
              : `${cantidad} pendiente${cantidad === 1 ? '' : 's'}`}
          </span>
        </div>

        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-[11px] font-medium text-zinc-500">
              Correos electrónicos
            </dt>
            <dd className="mt-1">
              <Contactos
                icon={Mail}
                valores={cliente.emails}
                vacio="Sin correo"
              />
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-zinc-500">Teléfonos</dt>
            <dd className="mt-1">
              <Contactos
                icon={Phone}
                valores={cliente.telefonos}
                vacio="Sin teléfono"
              />
            </dd>
          </div>
        </dl>
      </div>

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <div className="border-b border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/60">
          <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Comprobantes pendientes
          </span>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Todo el historial de lotes; se muestra la última foto de cada
            comprobante.
          </p>
        </div>

        {alDia ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-zinc-500">
            <AlertCircle
              aria-hidden="true"
              className="h-5 w-5 text-emerald-500"
            />
            <p>Este cliente no tiene comprobantes pendientes.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-zinc-800">
                  <th className="px-4 py-2.5">Comprobante</th>
                  <th className="px-3 py-2.5">Vencimiento</th>
                  <th className="px-3 py-2.5">Lote</th>
                  <th className="px-4 py-2.5 text-right">PDF</th>
                </tr>
              </thead>
              <tbody>
                {pendientes.map((entrada) => (
                  <tr
                    key={entrada.id}
                    className="border-b border-zinc-100 last:border-b-0 dark:border-zinc-900"
                  >
                    <td className="px-4 py-3 align-top">
                      <span className="font-mono text-xs text-zinc-700 dark:text-zinc-300">
                        {etiquetaComprobante(entrada)}
                      </span>
                    </td>

                    <td className="px-3 py-3 align-top">
                      <span className="font-mono text-xs text-zinc-600 dark:text-zinc-400">
                        {formatearFechaCorta(entrada.fecha_vencimiento)}
                      </span>
                    </td>

                    <td className="px-3 py-3 align-top">
                      <span className="font-mono text-xs text-zinc-500">
                        #{entrada.lote_id}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right align-top">
                      {entrada.pdf_cargado ? (
                        <div className="inline-flex items-center gap-1">
                          <a
                            href={`/api/entradas/${entrada.id}/pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-900 shadow-sm transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:hover:bg-zinc-900"
                          >
                            <FileText
                              aria-hidden="true"
                              className="h-3.5 w-3.5"
                            />
                            Ver
                          </a>
                          <a
                            href={`/api/entradas/${entrada.id}/pdf?descarga=1`}
                            className="inline-flex h-7 items-center justify-center rounded-md border border-zinc-200 bg-white px-2 text-zinc-600 shadow-sm transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900"
                            aria-label={`Descargar ${etiquetaComprobante(entrada)}`}
                            title="Descargar"
                          >
                            <Download
                              aria-hidden="true"
                              className="h-3.5 w-3.5"
                            />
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
        )}
      </div>
    </div>
  );
}
