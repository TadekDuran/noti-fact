'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Clock,
  Download,
  FileText,
  Mail,
  Pencil,
  Phone,
  RefreshCw,
  Search,
  Send,
  Trash2,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import {
  CANALES_CLIENTE,
  ESTADOS_CLIENTE,
  alternarSeleccionCliente,
  alternarSeleccionTodos,
  filtrarClientes,
  listarPendientesFueraDirectorio,
  resumirClientes,
} from '@/lib/clientes/vista.mjs';
import { FAMILIAS_PLANILLA } from '@/lib/planillas.mjs';
import { posicionMenu } from '@/lib/ui/menu.mjs';
import EditarClienteDialog from '@/components/clientes/editar-cliente-dialog';
import EliminarClienteDialog from '@/components/clientes/eliminar-cliente-dialog';
import ExportarClientesDialog from '@/components/clientes/exportar-clientes-dialog';
import NotificarClientesDialog from '@/components/clientes/notificar-clientes-dialog';
import { Button } from '@/components/ui';

function SummaryMetric({
  label,
  value,
  icon: Icon,
  tone = 'text-zinc-900 dark:text-zinc-50',
}) {
  return (
    <div className="flex items-center justify-between px-4 py-3">
      <div>
        <p className="text-[11px] font-medium text-zinc-500">{label}</p>
        <p className={`mt-0.5 font-mono text-lg font-semibold ${tone}`}>
          {value}
        </p>
      </div>
      <Icon aria-hidden="true" className={`h-4 w-4 ${tone}`} />
    </div>
  );
}

function Estado({ children }) {
  return (
    <div className="px-4 py-10 text-center text-sm text-zinc-500">
      {children}
    </div>
  );
}

function FiltroSegmentado({ etiqueta, opciones, valor, onCambiar }) {
  return (
    <div
      role="group"
      aria-label={etiqueta}
      className="inline-flex flex-wrap items-center rounded-md border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-900"
    >
      {opciones.map((opcion) => {
        const activo = valor === opcion;

        return (
          <button
            key={opcion}
            type="button"
            onClick={() => onCambiar(opcion)}
            aria-pressed={activo}
            className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              activo
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-50'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-50'
            }`}
          >
            {opcion}
          </button>
        );
      })}
    </div>
  );
}

const RESUMEN_ENTRADAS_VACIO = {
  lote: null,
  total: 0,
  pendientes: 0,
  notificadas: 0,
  porCliente: [],
};

export default function ClientesView({
  clients = [],
  total = 0,
  resumenEntradas = RESUMEN_ENTRADAS_VACIO,
  status = 'ready',
  error = null,
  importing = false,
  importingLabel = 'Importando…',
  onRetry,
  onImport,
  onGoToLotes,
  onSaveClient,
  onDeleteClient,
  onNotifyClients,
  onExport,
}) {
  const [busqueda, setBusqueda] = useState('');
  const [canal, setCanal] = useState('Todos');
  const [estado, setEstado] = useState('Todos');
  const [seleccionadosIds, setSeleccionadosIds] = useState([]);
  const [notificarAbierto, setNotificarAbierto] = useState(false);
  const [exportarAbierto, setExportarAbierto] = useState(false);
  const [menuFila, setMenuFila] = useState(null);
  const [editandoId, setEditandoId] = useState(null);
  const [eliminandoId, setEliminandoId] = useState(null);

  const inputImport = useRef(null);
  const checkboxTodosRef = useRef(null);

  const resumen = useMemo(
    () => resumirClientes(clients, total),
    [clients, total],
  );

  const filtrados = useMemo(
    () => filtrarClientes(clients, { busqueda, canal, estado }),
    [clients, busqueda, canal, estado],
  );

  const seleccionadosSet = useMemo(
    () => new Set(seleccionadosIds.map((id) => String(id))),
    [seleccionadosIds],
  );

  const clientesSeleccionados = useMemo(
    () =>
      clients.filter((client) =>
        seleccionadosSet.has(String(client.nroCliente)),
      ),
    [clients, seleccionadosSet],
  );

  const visiblesMarcados = useMemo(
    () =>
      filtrados.filter((client) =>
        seleccionadosSet.has(String(client.nroCliente)),
      ).length,
    [filtrados, seleccionadosSet],
  );

  const todosVisiblesMarcados =
    filtrados.length > 0 && visiblesMarcados === filtrados.length;
  const algunosVisiblesMarcados =
    visiblesMarcados > 0 && !todosVisiblesMarcados;

  useEffect(() => {
    if (checkboxTodosRef.current) {
      checkboxTodosRef.current.indeterminate = algunosVisiblesMarcados;
    }
  }, [algunosVisiblesMarcados]);

  const pendientesFueraDirectorio = useMemo(
    () =>
      listarPendientesFueraDirectorio(clients, resumenEntradas.porCliente),
    [clients, resumenEntradas.porCliente],
  );

  const hayFiltroActivo =
    busqueda.trim() !== '' || canal !== 'Todos' || estado !== 'Todos';

  // Las filas se refrescan después de importar o borrar. Los diálogos y el menú
  // guardan solo el código del cliente y lo resuelven contra la lista vigente:
  // nunca muestran datos de una fila que ya no existe.
  const menuCliente = menuFila
    ? (clients.find((item) => item.nroCliente === menuFila.nroCliente) ?? null)
    : null;

  const clienteEditando =
    editandoId === null
      ? null
      : (clients.find((item) => item.nroCliente === editandoId) ?? null);

  const clienteAEliminar =
    eliminandoId === null
      ? null
      : (clients.find((item) => item.nroCliente === eliminandoId) ?? null);

  // El menú se posiciona con coordenadas fijas: si la página se mueve o cambia
  // de tamaño, quedaría desalineado. Se cierra en cualquiera de esos casos.
  useEffect(() => {
    if (!menuFila) return undefined;

    function cerrar() {
      setMenuFila(null);
    }

    function alPresionar(event) {
      if (event.key === 'Escape') cerrar();
    }

    window.addEventListener('resize', cerrar);
    window.addEventListener('scroll', cerrar, true);
    window.addEventListener('keydown', alPresionar);

    return () => {
      window.removeEventListener('resize', cerrar);
      window.removeEventListener('scroll', cerrar, true);
      window.removeEventListener('keydown', alPresionar);
    };
  }, [menuFila]);

  function limpiarFiltros() {
    setBusqueda('');
    setCanal('Todos');
    setEstado('Todos');
  }

  function toggleCliente(nroCliente) {
    setSeleccionadosIds((actuales) =>
      alternarSeleccionCliente(actuales, nroCliente),
    );
  }

  function toggleTodosVisibles() {
    setSeleccionadosIds((actuales) =>
      alternarSeleccionTodos(actuales, filtrados),
    );
  }

  function limpiarSeleccion() {
    setSeleccionadosIds([]);
  }

  function handleConfirmarNotificacion(payload) {
    return onNotifyClients?.(payload);
  }

  /**
   * Cierra el diálogo de notificación. La selección se limpia recién acá y no
   * al confirmar: el diálogo muestra el resultado por cliente y, si vaciáramos
   * la selección antes, se quedaría sin destinatarios que listar.
   */
  function handleCerrarNotificacion() {
    setNotificarAbierto(false);
    setSeleccionadosIds([]);
  }

  /**
   * Menú de acciones de una fila, posicionado junto al botón y siempre dentro
   * de la ventana. Se cierra al tocar afuera, al elegir una acción o al abrir
   * uno de los diálogos.
   */
  function alternarMenu(client, event) {
    event.stopPropagation();

    if (menuFila?.nroCliente === client.nroCliente) {
      setMenuFila(null);
      return;
    }

    const posicion = posicionMenu(event.currentTarget.getBoundingClientRect(), {
      anchoVentana: window.innerWidth,
      altoVentana: window.innerHeight,
    });

    setMenuFila({ nroCliente: client.nroCliente, ...posicion });
  }

  function accionMenu(accion) {
    const client = menuCliente;

    setMenuFila(null);
    if (!client) return;

    if (accion === 'notificar') {
      setSeleccionadosIds([client.nroCliente]);
      setNotificarAbierto(true);
    } else if (accion === 'editar') {
      setEditandoId(client.nroCliente);
    } else {
      setEliminandoId(client.nroCliente);
    }
  }

  return (
    <>
      <div className="grid grid-cols-1 divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 sm:grid-cols-2 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
        <SummaryMetric
          label="Clientes registrados"
          value={resumen.total}
          icon={Users}
        />
        <SummaryMetric
          label="Pendientes de notificar"
          value={resumenEntradas.pendientes}
          icon={Clock}
          tone={
            resumenEntradas.pendientes > 0
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-emerald-600 dark:text-emerald-400'
          }
        />
        <SummaryMetric
          label="Con correo electrónico"
          value={resumen.conEmail}
          icon={Mail}
          tone="text-zinc-900 dark:text-zinc-50"
        />
        <SummaryMetric
          label="Con teléfono"
          value={resumen.conTelefono}
          icon={Phone}
          tone="text-zinc-900 dark:text-zinc-50"
        />
        <SummaryMetric
          label="Sin medios de contacto"
          value={resumen.sinContacto}
          icon={AlertCircle}
          tone={
            resumen.sinContacto > 0
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-emerald-600 dark:text-emerald-400'
          }
        />
      </div>

      <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:flex-row sm:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-55 max-w-xs flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
            />
            <input
              type="text"
              value={busqueda}
              onChange={(event) => setBusqueda(event.target.value)}
              placeholder="Buscar por código, razón social, correo o teléfono..."
              aria-label="Buscar clientes"
              className="h-8 w-full rounded-md border border-zinc-200 bg-zinc-50 pl-8 pr-7 text-[13px] text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50 dark:focus:border-zinc-600"
            />
            {busqueda ? (
              <button
                type="button"
                onClick={() => setBusqueda('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <FiltroSegmentado
            etiqueta="Filtrar por canal de contacto"
            opciones={CANALES_CLIENTE}
            valor={canal}
            onCambiar={setCanal}
          />

          <FiltroSegmentado
            etiqueta="Filtrar por estado"
            opciones={ESTADOS_CLIENTE}
            valor={estado}
            onCambiar={setEstado}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputImport}
            type="file"
            accept={FAMILIAS_PLANILLA.join(',')}
            className="hidden"
            disabled={importing}
            onChange={(event) => {
              const archivo = event.target.files?.[0];
              event.target.value = '';
              if (archivo) onImport(archivo);
            }}
          />
          <Button
            variant="secondary"
            size="sm"
            icon={UploadCloud}
            onClick={() => inputImport.current?.click()}
            disabled={importing}
            title="Actualizar la cartera subiendo una planilla de contactos (cualquier formato de hoja de cálculo)"
          >
            {importing ? importingLabel : 'Importar cartera'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={Download}
            onClick={() => setExportarAbierto(true)}
            disabled={importing || status !== 'ready' || clients.length === 0}
            title="Descargar un Excel con el código, la razón social y los medios de comunicación de todos los clientes"
          >
            Exportar cartera
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            onClick={onRetry}
            disabled={status === 'loading' || importing}
          >
            Actualizar
          </Button>
          <Button variant="primary" size="sm" onClick={onGoToLotes}>
            Ir a Lotes y Comprobantes
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/60">
          <div>
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Directorio de contactos
            </span>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Contactos de clientes usados al cruzar cada lote de comprobantes.
              PDFs cuenta los pendientes con adjunto.
              {resumenEntradas.lote?.id
                ? ` Pendientes del lote #${resumenEntradas.lote.id}.`
                : ' Sin lotes cargados.'}
            </p>
            {pendientesFueraDirectorio.length > 0 && clients.length >= total ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                <span className="font-medium">
                  Con pendientes fuera del directorio:
                </span>
                {pendientesFueraDirectorio.map((item) => (
                  <span
                    key={String(item.nroCliente ?? item.razonSocial)}
                    title={`${item.pendientes} pendiente(s) en el lote`}
                    className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[11px] text-amber-700 dark:text-amber-300"
                  >
                    <span className="font-mono font-semibold">
                      {item.codigo}
                    </span>
                    <span>{item.razonSocial}</span>
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {clientesSeleccionados.length > 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 shadow-xs dark:border-zinc-800 dark:bg-zinc-950">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
                  {clientesSeleccionados.length === 1
                    ? '1 seleccionado'
                    : `${clientesSeleccionados.length} seleccionados`}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={limpiarSeleccion}
                  className="h-6 px-2 text-[11px]"
                >
                  Limpiar
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  icon={Send}
                  onClick={() => setNotificarAbierto(true)}
                >
                  Notificar
                </Button>
              </div>
            ) : null}
            {status === 'ready' && clients.length > 0 ? (
              <span className="font-mono text-xs text-zinc-500">
                {filtrados.length} de {clients.length}
              </span>
            ) : null}
          </div>
        </div>

        {status === 'loading' ? (
          <Estado>Cargando directorio de clientes…</Estado>
        ) : status === 'error' ? (
          <Estado>
            <div className="flex flex-col items-center gap-2">
              <AlertCircle
                aria-hidden="true"
                className="h-5 w-5 text-amber-500"
              />
              <p>{error ?? 'No se pudieron cargar los clientes.'}</p>
              <Button variant="secondary" size="sm" onClick={onRetry}>
                Reintentar
              </Button>
            </div>
          </Estado>
        ) : clients.length === 0 ? (
          <Estado>
            <div className="flex flex-col items-center gap-2">
              <p>Todavía no hay clientes cargados en la base de datos.</p>
              <Button
                variant="secondary"
                size="sm"
                icon={UploadCloud}
                onClick={() => inputImport.current?.click()}
                disabled={importing}
              >
                {importing ? importingLabel : 'Importar cartera'}
              </Button>
            </div>
          </Estado>
        ) : filtrados.length === 0 ? (
          <Estado>
            <div className="flex flex-col items-center gap-2">
              <p>Ningún cliente coincide con el filtro actual.</p>
              {hayFiltroActivo ? (
                <Button variant="secondary" size="sm" onClick={limpiarFiltros}>
                  Limpiar filtros
                </Button>
              ) : null}
            </div>
          </Estado>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-215 table-fixed border-collapse text-left">
                <colgroup>
                  <col className="w-11" />
                  <col className="w-24" />
                  <col />
                  <col className="w-44" />
                  <col className="w-36" />
                  <col className="w-24" />
                  <col className="w-36" />
                  <col className="w-24" />
                </colgroup>
                <thead>
                  <tr className="border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-zinc-800">
                    <th className="px-4 py-2.5">
                      <input
                        ref={checkboxTodosRef}
                        type="checkbox"
                        checked={todosVisiblesMarcados}
                        onChange={toggleTodosVisibles}
                        aria-label="Seleccionar todos los clientes visibles"
                        className="h-3.5 w-3.5 rounded border-zinc-300 accent-zinc-900 dark:border-zinc-700 dark:accent-zinc-100"
                      />
                    </th>
                    <th className="px-3 py-2.5">Código</th>
                    <th className="px-3 py-2.5">Razón social</th>
                    <th className="px-3 py-2.5">Correos electrónicos</th>
                    <th className="px-3 py-2.5">Teléfonos</th>
                    <th
                      className="px-3 py-2.5"
                      title="Comprobantes pendientes que tienen su PDF cargado"
                    >
                      PDFs
                    </th>
                    <th className="px-3 py-2.5">Estado</th>
                    <th className="px-4 py-2.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.map((client) => {
                    const seleccionado = seleccionadosSet.has(
                      String(client.nroCliente),
                    );

                    return (
                    <tr
                      key={client.nroCliente}
                      className={`border-b border-zinc-100 transition-colors last:border-b-0 dark:border-zinc-900 ${
                        seleccionado
                          ? 'bg-zinc-50/90 dark:bg-zinc-900/50'
                          : ''
                      }`}
                    >
                      <td className="px-4 py-3 align-top">
                        <input
                          type="checkbox"
                          checked={seleccionado}
                          onChange={() => toggleCliente(client.nroCliente)}
                          aria-label={`Seleccionar ${client.razonSocial}`}
                          className="mt-0.5 h-3.5 w-3.5 rounded border-zinc-300 accent-zinc-900 dark:border-zinc-700 dark:accent-zinc-100"
                        />
                      </td>

                      <td className="px-3 py-3 align-top">
                        <span className="inline-flex whitespace-nowrap rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-xs font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50">
                          {client.codigo}
                        </span>
                      </td>

                      <td className="px-3 py-3 align-top">
                        {client.nroCliente === null ? (
                          <p
                            title={client.razonSocial}
                            className="truncate text-[13px] font-medium text-zinc-900 dark:text-zinc-50"
                          >
                            {client.razonSocial}
                          </p>
                        ) : (
                          <Link
                            href={`/clientes/${client.nroCliente}`}
                            title={`Ver la ficha de ${client.razonSocial}`}
                            className="text-[13px] font-medium text-zinc-900 underline-offset-2 transition-colors hover:text-zinc-600 hover:underline dark:text-zinc-50 dark:hover:text-zinc-300"
                          >
                            {client.razonSocial}
                          </Link>
                        )}
                      </td>

                      <td className="px-3 py-3 align-top">
                        {client.tieneEmail ? (
                          <span className="inline-flex items-center whitespace-nowrap rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                            {`Correo${client.emails.length === 1 ? '' : 's'} (${client.emails.length})`}
                          </span>
                        ) : (
                          <span className="text-xs text-zinc-400 dark:text-zinc-600">
                            Sin correo
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-3 align-top">
                        {client.tieneTelefono ? (
                          <span className="inline-flex items-center whitespace-nowrap rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                            {`Teléfono${client.telefonos.length === 1 ? '' : 's'} (${client.telefonos.length})`}
                          </span>
                        ) : (
                          <span className="text-xs text-zinc-400 dark:text-zinc-600">
                            Sin teléfono
                          </span>
                        )}
                      </td>

                      
                      <td className="px-3 py-3 align-top">
                        {client.pdfsPendientes > 0 ? (
                          <span
                            title={`${client.pdfsPendientes} PDF(s) pendiente(s) de notificar en el lote`}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50"
                          >
                            <FileText
                              aria-hidden="true"
                              className="h-3 w-3 text-zinc-500"
                            />
                            {client.pdfsPendientes}
                          </span>
                        ) : (
                          <span className="text-xs text-zinc-400 dark:text-zinc-600">
                            Sin PDF
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-3 align-top">
                        {client.pendientes > 0 ? (
                          <span
                            title={`${client.entradas} entrada(s) en el lote`}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300"
                          >
                            {client.pendientes} pendiente
                            {client.pendientes === 1 ? '' : 's'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                            Al día
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right align-top">
                        <button
                          type="button"
                          onClick={(event) => alternarMenu(client, event)}
                          title="Acciones del cliente"
                          aria-label={`Acciones para ${client.razonSocial}`}
                          aria-haspopup="menu"
                          aria-expanded={
                            menuFila?.nroCliente === client.nroCliente
                          }
                          className={`inline-flex h-7 items-center justify-center rounded-md px-2 font-mono text-xs font-bold tracking-widest transition-colors ${
                            menuFila?.nroCliente === client.nroCliente
                              ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-50'
                              : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-900 dark:hover:text-zinc-50'
                          }`}
                        >
                          :::
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {total > clients.length ? (
              <p className="border-t border-zinc-200 px-4 py-2 text-[11px] text-zinc-500 dark:border-zinc-800">
                Mostrando los primeros {clients.length} de {total} clientes.
              </p>
            ) : null}
          </>
        )}
      </div>

      {menuCliente ? (
        <>
          <div
            aria-hidden="true"
            className="fixed inset-0 z-40"
            onClick={() => setMenuFila(null)}
          />
          <div
            role="menu"
            style={{ top: menuFila.top, left: menuFila.left, width: 184 }}
            className="fixed z-50 rounded-lg border border-zinc-200 bg-white py-1 text-left shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => accionMenu('notificar')}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-zinc-900 transition-colors hover:bg-zinc-100 dark:text-zinc-50 dark:hover:bg-zinc-900"
            >
              <Send aria-hidden="true" className="h-3.5 w-3.5 text-zinc-500" />
              Notificar cliente
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => accionMenu('editar')}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-zinc-900 transition-colors hover:bg-zinc-100 dark:text-zinc-50 dark:hover:bg-zinc-900"
            >
              <Pencil aria-hidden="true" className="h-3.5 w-3.5 text-zinc-500" />
              Editar cliente
            </button>
            <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
            <button
              type="button"
              role="menuitem"
              onClick={() => accionMenu('eliminar')}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-red-600 transition-colors hover:bg-zinc-100 dark:text-red-400 dark:hover:bg-zinc-900"
            >
              <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
              Eliminar cliente
            </button>
          </div>
        </>
      ) : null}

      <ExportarClientesDialog
        key={`exportar-${exportarAbierto ? 'abierto' : 'cerrado'}`}
        open={exportarAbierto}
        onClose={() => setExportarAbierto(false)}
        onExport={onExport}
      />

      <NotificarClientesDialog
        key={`notificar-${notificarAbierto ? 'abierto' : 'cerrado'}`}
        open={notificarAbierto}
        clients={clientesSeleccionados}
        loteId={resumenEntradas.lote?.id ?? null}
        onClose={handleCerrarNotificacion}
        onConfirm={handleConfirmarNotificacion}
      />

      <EditarClienteDialog
        key={`editar-${editandoId ?? 'ninguno'}`}
        client={clienteEditando}
        onClose={() => setEditandoId(null)}
        onSave={onSaveClient}
      />

      <EliminarClienteDialog
        key={`eliminar-${eliminandoId ?? 'ninguno'}`}
        client={clienteAEliminar}
        onClose={() => setEliminandoId(null)}
        onDelete={onDeleteClient}
      />
    </>
  );
}
