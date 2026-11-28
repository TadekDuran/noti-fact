'use client';

import { StatusDot } from './ui';

export default function NotificacionesView({ notifications }) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      <div className="border-b border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          Registro de correos enviados a clientes
        </span>
      </div>

      <div>
        {notifications.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-zinc-500">
            Todavía no se envió ninguna notificación.
          </p>
        ) : (
          notifications.map((notification) => (
            <div
              key={notification.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3 last:border-b-0 dark:border-zinc-900"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-zinc-900 dark:text-zinc-50">
                  <span>{notification.razonSocial}</span>
                  <span className="font-mono text-xs text-zinc-500">
                    ({notification.destinatario})
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  Comprobantes informados:{' '}
                  {notification.comprobantes.map((item) => `#${item}`).join(', ')}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-[11px] text-zinc-500">
                  {notification.fecha}
                </span>
                <StatusDot status="Notificado" />
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
