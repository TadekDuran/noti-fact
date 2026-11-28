'use client';

import { formatCurrency } from './data';
import { Button } from './ui';

export default function ClientesView({ clients, onGoToEntradas }) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          Clientes con comprobantes en el sistema
        </span>
        <Button variant="primary" size="sm" onClick={onGoToEntradas}>
          Ir a Entradas
        </Button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-zinc-800">
              <th className="px-4 py-2.5">Cliente</th>
              <th className="px-3 py-2.5">Correo de contacto</th>
              <th className="px-3 py-2.5">Comprobantes</th>
              <th className="px-3 py-2.5">Pendientes</th>
              <th className="px-4 py-2.5 text-right">Saldo acumulado</th>
            </tr>
          </thead>
          <tbody>
            {clients.map((client) => (
              <tr
                key={client.clienteCodigo}
                className="border-b border-zinc-100 last:border-b-0 dark:border-zinc-900"
              >
                <td className="px-4 py-3">
                  <p className="text-[13px] font-medium text-zinc-900 dark:text-zinc-50">
                    {client.razonSocial}
                  </p>
                  <p className="font-mono text-[11px] text-zinc-500">
                    Cliente #{client.clienteCodigo}
                  </p>
                </td>
                <td className="px-3 py-3 font-mono text-xs text-zinc-600 dark:text-zinc-400">
                  {client.email}
                </td>
                <td className="px-3 py-3 font-mono text-xs text-zinc-900 dark:text-zinc-50">
                  {client.comprobantes.length}
                </td>
                <td className="px-3 py-3">
                  {client.pendientes > 0 ? (
                    <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                      {client.pendientes} pendiente(s)
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      Al día
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right font-mono text-[13px] text-zinc-900 dark:text-zinc-50">
                  {formatCurrency(client.saldoTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
