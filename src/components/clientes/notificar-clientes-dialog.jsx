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
import { detalleDeResultado } from '@/lib/notificaciones/vista.mjs';
import { Button, Dialog } from '@/components/ui';

const ICONOS_CANAL = {
  ambos: Send,
  email: Mail,
  telefono: Phone,
};

// Los botones del pie nunca deben partir su etiqueta ni encogerse: si no entran,
// la fila de acciones los baja de línea.
const CLASE_BOTON_PIE = 'shrink-0 whitespace-nowrap';

/**
 * Canales que hoy mandan algo de verdad.
 *
 * WhatsApp necesita una plantilla aprobada por Meta que todavía no existe. En
 * lugar de ofrecer un botón que va a fallar, la opción queda apagada y se
 * explica por qué. "Ambos canales" también queda apagado mientras la app
 * trabaje solo con correo: ofrecerlo prometería WhatsApp. El servidor igual
 * responde 409 si alguien los pide: la UI es comodidad, no la frontera de
 * seguridad.
 *
 * Para reactivar "Ambos canales" basta con poner `ambos: true` acá.
 */
const CANAL_HABILITADO = {
  ambos: false,
  email: true,
  telefono: false,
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
 * Modal de envío de notificaciones para los clientes seleccionados.
 *
 * El envío es real: un correo por cliente con los PDFs de sus comprobantes
 * pendientes del lote. El diálogo no cierra al confirmar, porque el resultado
 * importa —quién salió, quién se omitió y por qué— y un toast no alcanza para
 * varios clientes.
 */
export default function NotificarClientesDialog({
  open,
  clients = [],
  loteId = null,
  onClose,
  onConfirm,
}) {
  const [canal, setCanal] = useState('email');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const [resultado, setResultado] = useState(null);

  // WhatsApp está apagado, así que lo que se puede alcanzar es siempre por
  // correo. Contarlo por el canal elegido prometería envíos que no existen.
  const resumen = useMemo(
    () => resumirSeleccionNotificacion(clients, 'email'),
    [clients],
  );

  const detalle = useMemo(
    () => detalleDeResultado(resultado?.resultados),
    [resultado],
  );

  if (!open || clients.length === 0) return null;

  const etiquetaCliente =
    clients.length === 1
      ? `${clients[0].codigo} · ${clients[0].razonSocial}`
      : `${clients.length} clientes seleccionados`;

  const sinLote = !Number.isInteger(loteId) || loteId <= 0;
  const puedeEnviar =
    !enviando && !sinLote && resumen.alcanzables > 0 && CANAL_HABILITADO[canal];

  async function handleConfirmar() {
    setEnviando(true);
    setError(null);

    try {
      const respuesta = await onConfirm?.({
        canal,
        clients,
        resumen,
        loteId,
      });

      setResultado(respuesta ?? null);
    } catch (falla) {
      setError(falla?.message ?? 'No se pudieron enviar las notificaciones.');
    } finally {
      setEnviando(false);
    }
  }

  // Nota del pie: va debajo de las acciones, en su propia línea, para que los
  // botones queden siempre alineados en una sola fila.
  const notaPie = resultado
    ? 'Los clientes omitidos siguen pendientes para la próxima carga.'
    : sinLote
      ? 'No hay un lote cargado: subí comprobantes primero.'
      : canal === 'ambos'
        ? 'Por ahora se envía solo el correo; WhatsApp llega más adelante.'
        : 'Se manda un correo por cliente con sus PDFs adjuntos.';

  const footer = (
    <div className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {resultado ? (
          <Button
            variant="primary"
            className={CLASE_BOTON_PIE}
            onClick={onClose}
          >
            Cerrar
          </Button>
        ) : (
          <>
            <Button
              variant="dangerSoft"
              className={CLASE_BOTON_PIE}
              onClick={onClose}
              disabled={enviando}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              icon={Send}
              className={CLASE_BOTON_PIE}
              onClick={handleConfirmar}
              disabled={!puedeEnviar}
            >
              {enviando ? (
                'Enviando…'
              ) : (
                <>
                  <span>Enviar notificaciones</span>
                  <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white/20 px-1.5 font-mono text-[11px] font-semibold leading-none tabular-nums text-white dark:bg-zinc-900/10 dark:text-zinc-900">
                    {resumen.alcanzables}
                  </span>
                  <span className="sr-only"> clientes</span>
                </>
              )}
            </Button>
          </>
        )}
      </div>
      <p className="text-[11px] leading-snug text-zinc-500">{notaPie}</p>
    </div>
  );

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!enviando) onClose?.();
      }}
      title={resultado ? 'Resultado del envío' : 'Notificar clientes'}
      subtitle={
        resultado
          ? `Lote #${loteId} · ${etiquetaCliente}`
          : `Elegí el canal por el que querés comunicar a ${etiquetaCliente}.`
      }
      maxWidth="max-w-lg"
      footer={footer}
    >
      {resultado ? (
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-2">
            <Metrica
              label="Enviados"
              value={resultado.resumen?.enviados ?? 0}
              tone="text-emerald-600 dark:text-emerald-400"
            />
            <Metrica
              label="Omitidos"
              value={resultado.resumen?.omitidos ?? 0}
              tone="text-amber-600 dark:text-amber-400"
            />
            <Metrica
              label="Con error"
              value={resultado.resumen?.errores ?? 0}
              tone={
                (resultado.resumen?.errores ?? 0) > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-zinc-900 dark:text-zinc-50'
              }
            />
            <Metrica
              label="Comprobantes"
              value={resultado.resumen?.comprobantes ?? 0}
            />
          </div>

          {resultado.errorRegistro ? (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
              <AlertCircle
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <p>
                Los correos salieron, pero no se pudieron marcar las entradas
                como notificadas: {resultado.errorRegistro}
              </p>
            </div>
          ) : null}

          {detalle.length > 0 ? (
            <div>
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Clientes sin envío ({detalle.length})
              </span>
              <ul className="mt-1.5 max-h-56 divide-y divide-zinc-100 overflow-y-auto rounded-lg border border-zinc-200 bg-zinc-50/50 dark:divide-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/40">
                {detalle.map((fila) => (
                  <li
                    key={fila.nroCliente}
                    className="flex items-start justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="inline-flex shrink-0 rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50">
                        {fila.nroCliente}
                      </span>
                      <span className="truncate font-medium text-zinc-900 dark:text-zinc-50">
                        {fila.razonSocial ?? 'Sin razón social'}
                      </span>
                    </div>
                    <div className="shrink-0 text-right">
                      <p
                        className={
                          fila.estado === 'error'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }
                      >
                        {fila.motivo}
                      </p>
                      {fila.error ? (
                        <p className="mt-0.5 max-w-[18rem] truncate text-[11px] text-zinc-500">
                          {fila.error}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <p>Todos los clientes seleccionados recibieron su correo.</p>
            </div>
          )}
        </div>
      ) : (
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
                const habilitado = CANAL_HABILITADO[opcion.id] === true;
                const Icono = ICONOS_CANAL[opcion.id] ?? Send;

                return (
                  <button
                    key={opcion.id}
                    type="button"
                    role="radio"
                    aria-checked={activo}
                    aria-disabled={!habilitado}
                    disabled={!habilitado || enviando}
                    onClick={() => setCanal(opcion.id)}
                    className={`flex flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-colors ${
                      activo
                        ? 'border-zinc-900 bg-zinc-900/5 text-zinc-900 dark:border-zinc-100 dark:bg-zinc-100/10 dark:text-zinc-50'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-900'
                    } ${habilitado ? '' : 'cursor-not-allowed opacity-50'}`}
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
                      {habilitado
                        ? opcion.descripcion
                        : 'Próximamente: falta la plantilla de WhatsApp.'}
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
              label="Con correo"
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
                  ? '1 cliente seleccionado no tiene correo cargado y será omitido.'
                  : `${resumen.sinCanalElegido} clientes seleccionados no tienen correo cargado y serán omitidos.`}
              </p>
            </div>
          ) : null}

          {error ? (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
              <AlertCircle
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <p>{error}</p>
            </div>
          ) : null}

          <div>
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-300">
                <Users aria-hidden="true" className="h-3.5 w-3.5" />
                Destinatarios ({clients.length})
              </span>
              <span>{resumen.conEmail} con correo</span>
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
                    ) : (
                      <span className="text-[11px] text-zinc-400">
                        Sin correo
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Dialog>
  );
}
