'use client';

import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Mail,
  Phone,
  Send,
  Users,
} from 'lucide-react';
import {
  CANALES_NOTIFICACION,
  resumirSeleccionNotificacion,
} from '@/lib/clientes/vista.mjs';
import { Button, Dialog } from './ui';

const ICONOS_CANAL = {
  ambos: Send,
  email: Mail,
  telefono: Phone,
};

function Metrica({ label, value, tone = 'text-zinc-900 dark:text-zinc-50' }) {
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
 * Modal de preparación de notificación para uno o varios clientes seleccionados.
 *
 * Permite elegir el canal de comunicación (`telefono`, `email` o `ambos`) y
 * previsualizar cuántos de los clientes seleccionados cuentan con ese medio de
 * contacto. Mientras el backend no esté conectado, la confirmación es visual.
 */
export default function NotificarClientesDialog({
  open,
  clients = [],
  onClose,
  onConfirm,
}) {
  const [canal, setCanal] = useState('ambos');

  const resumen = useMemo(
    () => resumirSeleccionNotificacion(clients, canal),
    [clients, canal],
  );

  if (!open || clients.length === 0) return null;

  const etiquetaCliente =
    clients.length === 1
      ? `${clients[0].codigo} · ${clients[0].razonSocial}`
      : `${clients.length} clientes seleccionados`;

  function handleConfirmar() {
    onConfirm?.({ canal, clients, resumen });
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Notificar clientes"
      subtitle={`Elegí el canal por el que querés comunicar a ${etiquetaCliente}.`}
      maxWidth="max-w-lg"
      footer={
        <>
          <span className="mr-auto text-[11px] text-zinc-500">
            Vista previa · pendiente de conexión con el backend.
          </span>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            icon={Send}
            onClick={handleConfirmar}
            disabled={resumen.alcanzables === 0}
          >
            Preparar envío ({resumen.alcanzables})
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Canal de comunicación
          </span>
          <div
            role="radiogroup"
            aria-label="Canal de comunicación"
            className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3"
          >
            {CANALES_NOTIFICACION.map((opcion) => {
              const activo = canal === opcion.id;
              const Icono = ICONOS_CANAL[opcion.id] ?? Send;

              return (
                <button
                  key={opcion.id}
                  type="button"
                  role="radio"
                  aria-checked={activo}
                  onClick={() => setCanal(opcion.id)}
                  className={`flex flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-colors ${
                    activo
                      ? 'border-zinc-900 bg-zinc-900/5 text-zinc-900 dark:border-zinc-100 dark:bg-zinc-100/10 dark:text-zinc-50'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-900'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <Icono
                      aria-hidden="true"
                      className={`h-4 w-4 ${
                        activo
                          ? 'text-zinc-900 dark:text-zinc-50'
                          : 'text-zinc-400'
                      }`}
                    />
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 rounded-full ${
                        activo
                          ? 'bg-zinc-900 dark:bg-zinc-50'
                          : 'border border-zinc-300 dark:border-zinc-700'
                      }`}
                    />
                  </div>
                  <p className="text-xs font-semibold">{opcion.etiqueta}</p>
                  <p className="text-[11px] leading-snug text-zinc-500">
                    {opcion.descripcion}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Metrica
            label="Seleccionados"
            value={resumen.total}
            tone="text-zinc-900 dark:text-zinc-50"
          />
          <Metrica
            label="Alcanzables"
            value={resumen.alcanzables}
            tone={
              resumen.alcanzables > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }
          />
          <Metrica
            label="Comprobantes pend."
            value={resumen.pendientes}
            tone={
              resumen.pendientes > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-zinc-900 dark:text-zinc-50'
            }
          />
        </div>

        {resumen.sinCanalElegido > 0 ? (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            <p>
              {resumen.sinCanalElegido === 1
                ? '1 cliente seleccionado no tiene datos cargados para el canal elegido y será omitido.'
                : `${resumen.sinCanalElegido} clientes seleccionados no tienen datos cargados para el canal elegido y serán omitidos.`}
            </p>
          </div>
        ) : (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            <p>
              Todos los clientes seleccionados cuentan con contacto para el
              canal elegido.
            </p>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-300">
              <Users aria-hidden="true" className="h-3.5 w-3.5" />
              Destinatarios ({clients.length})
            </span>
            <span>
              {resumen.conEmail} con correo · {resumen.conTelefono} con teléfono
            </span>
          </div>

          <ul className="mt-1.5 max-h-40 divide-y divide-zinc-100 overflow-y-auto rounded-lg border border-zinc-200 bg-zinc-50/50 dark:divide-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/40">
            {clients.map((client) => (
              <li
                key={client.nroCliente}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex shrink-0 rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50">
                    {client.codigo}
                  </span>
                  <span className="truncate font-medium text-zinc-900 dark:text-zinc-50">
                    {client.razonSocial}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {client.tieneEmail ? (
                    <span
                      title={`${client.emails.length} correo(s)`}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                    >
                      <Mail aria-hidden="true" className="h-3 w-3" />
                      {client.emails.length}
                    </span>
                  ) : null}
                  {client.tieneTelefono ? (
                    <span
                      title={`${client.telefonos.length} teléfono(s)`}
                      className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300"
                    >
                      <Phone aria-hidden="true" className="h-3 w-3" />
                      {client.telefonos.length}
                    </span>
                  ) : null}
                  {!client.tieneEmail && !client.tieneTelefono ? (
                    <span className="text-[11px] text-zinc-400">
                      Sin contacto
                    </span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Dialog>
  );
}
