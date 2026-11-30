'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { UploadCloud, Users } from 'lucide-react';
import {
  combinarPendientes,
  indexarResumenPorCliente,
  mapearCliente,
} from '@/lib/clientes/vista.mjs';
import { mapearLogLote, mapearPdfExtraido } from '@/lib/lotes/vista.mjs';
import { mensajeImportacion } from '@/lib/clientes/importacion.mjs';
import {
  actualizarCliente,
  borrarCliente,
  extraerPdfs,
  importarClientes,
  listarClientes,
  listarEntradas,
  listarLotes,
  listarResumenEntradas,
  previsualizarImportacion,
  procesarLote,
} from './carga-api';
import Sidebar from './sidebar';
import Topbar from './topbar';
import ClientesView from './clientes-view';
import ConfirmarImportacionDialog from './confirmar-importacion-dialog';
import LoteDetalle from './lote-detalle';
import LotesView from './lotes-view';
import UploadDialog from './upload-dialog';
import { Toast } from './ui';

const MODULE_TITLES = {
  clientes: 'Directorio de clientes',
  lotes: 'Lotes de carga y comprobantes',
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

function aClientes(filas, porCliente) {
  const indice = indexarResumenPorCliente(porCliente);

  return filas.map((fila) =>
    combinarPendientes(
      mapearCliente(fila),
      indice.get(String(fila?.nro_cliente)),
    ),
  );
}

export default function Dashboard({ user }) {
  const [activeModule, setActiveModule] = useState('clientes');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [clients, setClients] = useState([]);
  const [clientsTotal, setClientsTotal] = useState(0);
  const [clientsStatus, setClientsStatus] = useState('loading');
  const [clientsError, setClientsError] = useState(null);
  const [entradasResumen, setEntradasResumen] = useState({
    lote: null,
    total: 0,
    pendientes: 0,
    notificadas: 0,
    porCliente: [],
  });

  const [batches, setBatches] = useState([]);
  const [batchesTotal, setBatchesTotal] = useState(0);
  const [batchesStatus, setBatchesStatus] = useState('loading');
  const [batchesError, setBatchesError] = useState(null);
  const [extractedPdfs, setExtractedPdfs] = useState([]);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [importandoCartera, setImportandoCartera] = useState(false);
  const [previsualizandoCartera, setPrevisualizandoCartera] = useState(false);
  const [importPreview, setImportPreview] = useState(null);
  const [importError, setImportError] = useState(null);

  // Guardas sincrónicas: dos eventos seguidos (doble clic, dos `change` de
  // archivo) llegan antes de que React aplique el estado, así que además del
  // estado se usa un ref para no pisar una operación en curso.
  const importandoRef = useRef(false);
  const previsualizandoRef = useRef(false);

  const [loteAbierto, setLoteAbierto] = useState(null);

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

  const abrirLote = useCallback(async (batch) => {
    if (!batch?.loteId) return;

    setLoteAbierto({
      lote: batch,
      entradas: [],
      status: 'loading',
      error: null,
    });

    try {
      const { entradas } = await listarEntradas({ lote: batch.loteId });
      setLoteAbierto((actual) =>
        actual?.lote?.loteId === batch.loteId
          ? { ...actual, entradas, status: 'ready', error: null }
          : actual,
      );
    } catch (falla) {
      setLoteAbierto((actual) =>
        actual?.lote?.loteId === batch.loteId
          ? {
              ...actual,
              status: 'error',
              error:
                falla?.message ?? 'No se pudieron cargar los comprobantes.',
            }
          : actual,
      );
    }
  }, []);

  const cargarClientes = useCallback(async () => {
    try {
      const [directorio, resumen] = await Promise.all([
        listarClientes({ limit: 200 }),
        listarResumenEntradas(),
      ]);

      setClientsTotal(directorio.total);
      setEntradasResumen(resumen);
      setClients(aClientes(directorio.clientes, resumen.porCliente));
      setClientsError(null);
      setClientsStatus('ready');
    } catch (falla) {
      setClientsError(falla?.message ?? 'No se pudieron cargar los clientes.');
      setClientsStatus('error');
    }
  }, []);

  useEffect(() => {
    let vigente = true;

    Promise.all([listarClientes({ limit: 200 }), listarResumenEntradas()])
      .then(([directorio, resumen]) => {
        if (!vigente) return;

        setClientsTotal(directorio.total);
        setEntradasResumen(resumen);
        setClients(aClientes(directorio.clientes, resumen.porCliente));
        setClientsError(null);
        setClientsStatus('ready');
      })
      .catch((falla) => {
        if (!vigente) return;

        setClientsError(
          falla?.message ?? 'No se pudieron cargar los clientes.',
        );
        setClientsStatus('error');
      });

    return () => {
      vigente = false;
    };
  }, []);

  function reintentarClientes() {
    setClientsStatus('loading');
    setClientsError(null);
    cargarClientes();
  }

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 3400);
    return () => clearTimeout(timer);
  }, [toast]);

  function showToast(message, tone = 'positive') {
    setToast({ message, tone });
  }

  /**
   * Guarda una edición parcial del cliente y refresca el directorio. Si el
   * PATCH falla, el error sube al diálogo, que es quien lo muestra.
   */
  async function handleGuardarCliente(nroCliente, cambios) {
    const cliente = await actualizarCliente(nroCliente, cambios);
    await cargarClientes();
    showToast(`Cliente #${nroCliente} actualizado.`);
    return cliente;
  }

  /**
   * Baja del cliente. El borrado es duro: el diálogo pide confirmación antes
   * de llegar acá y el refresco saca la fila del directorio.
   */
  async function handleEliminarCliente(nroCliente) {
    await borrarCliente(nroCliente);
    await cargarClientes();
    showToast(`Cliente #${nroCliente} eliminado.`, 'neutral');
  }

  function handleNotificarClientes({ canal, resumen }) {
    const etiquetasCanal = {
      ambos: 'correo y teléfono',
      email: 'correo electrónico',
      telefono: 'teléfono',
    };
    const canalTexto = etiquetasCanal[canal] ?? canal;
    const cantidad = resumen?.alcanzables ?? 0;

    showToast(
      `Notificación preparada por ${canalTexto} para ${cantidad} cliente${cantidad === 1 ? '' : 's'} (vista previa).`,
    );
  }

  /**
   * Primer paso de la importación: lee la planilla y cuenta qué cambiaría, sin
   * escribir. El diálogo de confirmación muestra esos números y recién ahí se
   * dispara la importación real.
   */
  async function handleImportarCartera(archivo) {
    if (!archivo) return;

    if (previsualizandoRef.current || importandoRef.current) {
      showToast('Ya hay una operación de cartera en curso.', 'warning');
      return;
    }

    previsualizandoRef.current = true;
    setPrevisualizandoCartera(true);
    setImportError(null);
    setImportPreview(null);

    try {
      const resumen = await previsualizarImportacion(archivo);
      setImportPreview({ archivo, resumen });
    } catch (falla) {
      setImportPreview(null);
      showToast(falla?.message ?? 'No se pudo leer la planilla.', 'warning');
    } finally {
      previsualizandoRef.current = false;
      setPrevisualizandoCartera(false);
    }
  }

  function cerrarConfirmacionImportacion() {
    if (importandoRef.current) return;
    setImportPreview(null);
    setImportError(null);
  }

  async function confirmarImportacion() {
    if (!importPreview || importandoRef.current) return;

    importandoRef.current = true;
    setImportandoCartera(true);
    setImportError(null);

    try {
      const resultado = await importarClientes(importPreview.archivo);
      await cargarClientes();
      setImportPreview(null);
      const { mensaje, tono } = mensajeImportacion(resultado);
      showToast(mensaje, tono);
    } catch (falla) {
      setImportError(
        falla?.message ?? 'No se pudo importar la cartera.',
      );
    } finally {
      importandoRef.current = false;
      setImportandoCartera(false);
    }
  }

  async function handleUploadConfirm({ planilla, pdfs }) {
    setUploading(true);
    setUploadProgress({ procesados: 0, total: pdfs.length });

    try {
      const archivos = await extraerPdfs(pdfs, { onTanda: setUploadProgress });

      if (archivos.length > 0) {
        const mapeados = archivos.map(mapearPdfExtraido);
        setExtractedPdfs((previos) => [...mapeados, ...previos]);
      }

      const resultado = await procesarLote({ planilla, archivos });
      const resumen = resultado?.resumen ?? {};

      setUploadOpen(false);
      setActiveModule('lotes');
      await Promise.all([cargarLotes(), cargarClientes()]);
      showToast(
        `Lote procesado: ${resumen.comprobantes ?? 0} comprobantes, ${resumen.clientes ?? 0} clientes, ${resumen.notificables ?? 0} notificables.`,
      );
      return true;
    } catch (falla) {
      showToast(
        falla?.message ?? 'No se pudieron procesar los archivos.',
        'warning',
      );
      return false;
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  }

  const modules = [
    {
      id: 'clientes',
      label: 'Clientes',
      icon: Users,
      badge: clientsTotal || clients.length,
    },
    {
      id: 'lotes',
      label: 'Lotes y Comprobantes',
      icon: UploadCloud,
      badge: batches.length + extractedPdfs.length,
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

        <main className="mx-auto w-full max-w-340 flex-1 space-y-4 p-4 md:p-6">
          {activeModule === 'clientes' ? (
            <ClientesView
              clients={clients}
              total={clientsTotal}
              resumenEntradas={entradasResumen}
              status={clientsStatus}
              error={clientsError}
              importing={importandoCartera || previsualizandoCartera}
              importingLabel={
                previsualizandoCartera ? 'Leyendo planilla…' : 'Importando…'
              }
              onRetry={reintentarClientes}
              onImport={handleImportarCartera}
              onGoToLotes={() => setActiveModule('lotes')}
              onSaveClient={handleGuardarCliente}
              onDeleteClient={handleEliminarCliente}
              onNotifyClients={handleNotificarClientes}
            />
          ) : null}

          {activeModule === 'lotes' ? (
            <LotesView
              batches={batches}
              total={batchesTotal}
              status={batchesStatus}
              error={batchesError}
              extractedPdfs={extractedPdfs}
              onRetry={reintentarLotes}
              onOpenUpload={() => setUploadOpen(true)}
              onOpenLote={abrirLote}
            />
          ) : null}
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 px-4 py-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 md:px-6">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-emerald-500"
            />
            <span>Sistema operativo</span>
          </div>
          <div className="font-mono">Auto-Fact · {user.role}</div>
        </footer>
      </div>

      <UploadDialog
        open={uploadOpen}
        busy={uploading}
        progress={uploadProgress}
        onClose={() => {
          if (!uploading) setUploadOpen(false);
        }}
        onConfirm={handleUploadConfirm}
      />

      <ConfirmarImportacionDialog
        preview={importPreview}
        busy={importandoCartera}
        error={importError}
        onClose={cerrarConfirmacionImportacion}
        onConfirm={confirmarImportacion}
      />

      <LoteDetalle
        open={Boolean(loteAbierto)}
        lote={loteAbierto?.lote ?? null}
        entradas={loteAbierto?.entradas ?? []}
        status={loteAbierto?.status ?? 'loading'}
        error={loteAbierto?.error ?? null}
        onClose={() => setLoteAbierto(null)}
        onRetry={() => abrirLote(loteAbierto?.lote)}
      />

      <Toast toast={toast} />
    </div>
  );
}
