'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, Send, UploadCloud, Users } from 'lucide-react';
import {
  INITIAL_ENTRIES,
  INITIAL_NOTIFICATIONS,
  formatComprobante,
  groupByCliente,
} from './data';
import { clasificarArchivos } from '@/lib/comprobantes/archivos.mjs';
import { mapearLogLote } from '@/lib/lotes/vista.mjs';
import { extraerPdfs, listarLotes, procesarLote } from './carga-api';
import Sidebar from './sidebar';
import Topbar from './topbar';
import EntradasView from './entradas-view';
import ClientesView from './clientes-view';
import LotesView from './lotes-view';
import NotificacionesView from './notificaciones-view';
import UploadDialog from './upload-dialog';
import NotifyDialog from './notify-dialog';
import DetailDialog from './detail-dialog';
import { Toast } from './ui';

const MODULE_TITLES = {
  entradas: 'Todas las entradas ingresadas al sistema',
  clientes: 'Directorio de clientes',
  lotes: 'Lotes de carga importados',
  notificaciones: 'Historial de notificaciones enviadas',
};

const DATE_TIME_FORMAT = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatearFecha(valor) {
  if (!valor) return '—';

  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? '—' : DATE_TIME_FORMAT.format(fecha);
}

function aLotes(logs) {
  return logs.map((log) => ({
    ...mapearLogLote(log),
    fecha: formatearFecha(log?.created_at),
  }));
}

export default function Dashboard({ user }) {
  const [activeModule, setActiveModule] = useState('entradas');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [entries, setEntries] = useState(INITIAL_ENTRIES);
  const [batches, setBatches] = useState([]);
  const [batchesTotal, setBatchesTotal] = useState(0);
  const [batchesStatus, setBatchesStatus] = useState('loading');
  const [batchesError, setBatchesError] = useState(null);
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [selectedIds, setSelectedIds] = useState([]);
  const [rowMenu, setRowMenu] = useState(null);
  const [detailEntry, setDetailEntry] = useState(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [notifyTargetIds, setNotifyTargetIds] = useState([]);

  const [toast, setToast] = useState(null);

  const cargarLotes = useCallback(async () => {
    try {
      const { total, logs } = await listarLotes({ limit: 200 });
      setBatchesTotal(total);
      setBatches(aLotes(logs));
      setBatchesError(null);
      setBatchesStatus('ready');
    } catch (falla) {
      setBatchesError(falla?.message ?? 'No se pudieron cargar los lotes.');
      setBatchesStatus('error');
    }
  }, []);

  useEffect(() => {
    let vigente = true;

    listarLotes({ limit: 200 })
      .then(({ total, logs }) => {
        if (!vigente) return;

        setBatchesTotal(total);
        setBatches(aLotes(logs));
        setBatchesError(null);
        setBatchesStatus('ready');
      })
      .catch((falla) => {
        if (!vigente) return;

        setBatchesError(falla?.message ?? 'No se pudieron cargar los lotes.');
        setBatchesStatus('error');
      });

    return () => {
      vigente = false;
    };
  }, []);

  function reintentarLotes() {
    setBatchesStatus('loading');
    setBatchesError(null);
    cargarLotes();
  }

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 3400);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    function closeRowMenu() {
      setRowMenu(null);
    }

    window.addEventListener('click', closeRowMenu);
    return () => window.removeEventListener('click', closeRowMenu);
  }, []);

  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return entries.filter((entry) => {
      const matchesStatus =
        statusFilter === 'Todos' || entry.estado === statusFilter;

      const matchesQuery =
        !query ||
        entry.razonSocial.toLowerCase().includes(query) ||
        entry.email.toLowerCase().includes(query) ||
        formatComprobante(entry).toLowerCase().includes(query) ||
        String(entry.numero).includes(query) ||
        entry.loteId.toLowerCase().includes(query);

      return matchesStatus && matchesQuery;
    });
  }, [entries, searchQuery, statusFilter]);

  const stats = useMemo(
    () => ({
      total: entries.length,
      pendientes: entries.filter((entry) => entry.estado === 'Pendiente').length,
      notificados: entries.filter((entry) => entry.estado === 'Notificado')
        .length,
    }),
    [entries],
  );

  const clients = useMemo(() => groupByCliente(entries), [entries]);

  const notifyTargets = useMemo(
    () => entries.filter((entry) => notifyTargetIds.includes(entry.id)),
    [entries, notifyTargetIds],
  );

  const allVisibleSelected =
    filteredEntries.length > 0 &&
    filteredEntries.every((entry) => selectedIds.includes(entry.id));

  function showToast(message, tone = 'positive') {
    setToast({ message, tone });
  }

  function toggleSelectAll() {
    if (allVisibleSelected) {
      const visible = new Set(filteredEntries.map((entry) => entry.id));
      setSelectedIds((previous) =>
        previous.filter((id) => !visible.has(id)),
      );
      return;
    }

    setSelectedIds((previous) =>
      Array.from(new Set([...previous, ...filteredEntries.map((entry) => entry.id)])),
    );
  }

  function toggleSelectRow(id) {
    setSelectedIds((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id],
    );
  }

  function openNotificationFlow(ids) {
    const targets = ids.length > 0 ? ids : selectedIds;

    if (targets.length === 0) {
      showToast('Seleccioná al menos un comprobante para notificar.', 'warning');
      return;
    }

    setNotifyTargetIds(targets);
    setNotifyOpen(true);
  }

  function handleNotifyConfirm() {
    const targetSet = new Set(notifyTargetIds);

    setEntries((previous) =>
      previous.map((entry) =>
        targetSet.has(entry.id) ? { ...entry, estado: 'Notificado' } : entry,
      ),
    );

    const groups = groupByCliente(
      entries.filter((entry) => targetSet.has(entry.id)),
    );
    const stamp = DATE_TIME_FORMAT.format(new Date());

    const logs = groups.map((group, index) => ({
      id: `not-${Date.now()}-${index}`,
      razonSocial: group.razonSocial,
      comprobantes: group.comprobantes.map(formatComprobante),
      fecha: stamp,
      destinatario: group.email,
    }));

    setNotifications((previous) => [...logs, ...previous]);
    setNotifyOpen(false);
    setNotifyTargetIds([]);
    setSelectedIds([]);
    showToast(
      `Notificación enviada a ${logs.length} cliente(s). Estado actualizado a Notificado.`,
    );
  }

  function handleRowAction(action, entry) {
    setRowMenu(null);

    if (action === 'detail') {
      setDetailEntry(entry);
      return;
    }

    if (action === 'notify') {
      openNotificationFlow([entry.id]);
      return;
    }

    if (action === 'mark_notified') {
      setEntries((previous) =>
        previous.map((item) =>
          item.id === entry.id ? { ...item, estado: 'Notificado' } : item,
        ),
      );
      showToast(
        `Comprobante ${formatComprobante(entry)} de ${entry.razonSocial} marcado como notificado.`,
      );
      return;
    }

    if (action === 'delete') {
      setEntries((previous) => previous.filter((item) => item.id !== entry.id));
      setSelectedIds((previous) => previous.filter((id) => id !== entry.id));
      showToast('Entrada eliminada del sistema.', 'neutral');
    }
  }

  async function handleUploadConfirm(files) {
    const {
      planilla,
      pdfs,
      error: errorArchivos,
    } = clasificarArchivos(files);

    if (errorArchivos) {
      showToast(errorArchivos, 'warning');
      return false;
    }

    setUploading(true);

    try {
      // Los PDFs primero: el lote necesita su identidad para cruzarlos.
      const archivos = pdfs.length > 0 ? await extraerPdfs(pdfs) : [];
      const resultado = await procesarLote({ planilla, archivos });
      const resumen = resultado?.resumen ?? {};

      setUploadOpen(false);
      await cargarLotes();
      showToast(
        `Lote procesado: ${resumen.comprobantes ?? 0} comprobantes, ${resumen.clientes ?? 0} clientes, ${resumen.notificables ?? 0} notificables.`,
      );
      return true;
    } catch (falla) {
      showToast(falla?.message ?? 'No se pudo procesar el lote.', 'warning');
      return false;
    } finally {
      setUploading(false);
    }
  }

  const modules = [
    {
      id: 'entradas',
      label: 'Entradas y Facturas',
      icon: FileSpreadsheet,
      badge: stats.pendientes > 0 ? stats.pendientes : null,
    },
    {
      id: 'clientes',
      label: 'Clientes',
      icon: Users,
      badge: clients.length,
    },
    {
      id: 'lotes',
      label: 'Lotes de Carga',
      icon: UploadCloud,
      badge: batches.length,
    },
    {
      id: 'notificaciones',
      label: 'Notificaciones',
      icon: Send,
      badge: notifications.length,
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 dark:bg-black md:flex-row">
      <Sidebar
        modules={modules}
        activeModule={activeModule}
        onSelect={setActiveModule}
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((current) => !current)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar title={MODULE_TITLES[activeModule]} user={user} />

        <main className="mx-auto w-full max-w-[1360px] flex-1 space-y-4 p-4 md:p-6">
          {activeModule === 'entradas' ? (
            <EntradasView
              entries={filteredEntries}
              totalEntries={entries.length}
              stats={stats}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              statusFilter={statusFilter}
              onStatusChange={setStatusFilter}
              selectedIds={selectedIds}
              onToggleRow={toggleSelectRow}
              onToggleAll={toggleSelectAll}
              allVisibleSelected={allVisibleSelected}
              rowMenu={rowMenu}
              onOpenRowMenu={setRowMenu}
              onCloseRowMenu={() => setRowMenu(null)}
              onRowAction={handleRowAction}
              onNotifySelection={openNotificationFlow}
              onClearSelection={() => setSelectedIds([])}
              onOpenUpload={() => setUploadOpen(true)}
            />
          ) : null}

          {activeModule === 'clientes' ? (
            <ClientesView
              clients={clients}
              onGoToEntradas={() => setActiveModule('entradas')}
            />
          ) : null}

          {activeModule === 'lotes' ? (
            <LotesView
              batches={batches}
              total={batchesTotal}
              status={batchesStatus}
              error={batchesError}
              onRetry={reintentarLotes}
              onOpenUpload={() => setUploadOpen(true)}
            />
          ) : null}

          {activeModule === 'notificaciones' ? (
            <NotificacionesView notifications={notifications} />
          ) : null}
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 px-4 py-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 md:px-6">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-emerald-500"
            />
            <span>Sistema operativo · Datos de demostración</span>
          </div>
          <div className="font-mono">Auto-Fact · {user.role}</div>
        </footer>
      </div>

      <UploadDialog
        open={uploadOpen}
        busy={uploading}
        onClose={() => {
          if (!uploading) setUploadOpen(false);
        }}
        onConfirm={handleUploadConfirm}
      />

      <NotifyDialog
        open={notifyOpen}
        entries={notifyTargets}
        onClose={() => setNotifyOpen(false)}
        onConfirm={handleNotifyConfirm}
      />

      <DetailDialog
        entry={detailEntry}
        onClose={() => setDetailEntry(null)}
        onNotify={(entry) => {
          setDetailEntry(null);
          openNotificationFlow([entry.id]);
        }}
      />

      <Toast toast={toast} />
    </div>
  );
}
