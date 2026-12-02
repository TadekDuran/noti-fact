'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  combinarPendientes,
  indexarResumenPorCliente,
  mapearCliente,
} from '@/lib/clientes/vista.mjs';
import { mensajeImportacion } from '@/lib/clientes/importacion.mjs';
import { describirResultado } from '@/lib/notificaciones/vista.mjs';
import {
  actualizarCliente,
  borrarCliente,
  importarClientes,
  listarClientes,
  listarResumenEntradas,
  notificarClientes,
  previsualizarImportacion,
} from '@/components/panel/carga-api';
import ClientesView from '@/components/clientes/clientes-view';
import ConfirmarImportacionDialog from '@/components/clientes/confirmar-importacion-dialog';
import { usePanel } from '@/components/panel/panel-context';
import { Toast } from '@/components/ui';

const RESUMEN_ENTRADAS_VACIO = {
  lote: null,
  total: 0,
  pendientes: 0,
  notificadas: 0,
  porCliente: [],
};

function aClientes(filas, porCliente) {
  const indice = indexarResumenPorCliente(porCliente);

  return filas.map((fila) =>
    combinarPendientes(
      mapearCliente(fila),
      indice.get(String(fila?.nro_cliente)),
    ),
  );
}

/**
 * Módulo Clientes: directorio, alta por planilla, edición y baja.
 *
 * El estado de este módulo vive en la ruta `/clientes`; el shell del panel
 * (sidebar, topbar, footer) vive en el layout compartido.
 */
export default function ClientesModule() {
  const router = useRouter();
  const { refreshBadges } = usePanel();

  const [clients, setClients] = useState([]);
  const [clientsTotal, setClientsTotal] = useState(0);
  const [clientsStatus, setClientsStatus] = useState('loading');
  const [clientsError, setClientsError] = useState(null);
  const [entradasResumen, setEntradasResumen] = useState(
    RESUMEN_ENTRADAS_VACIO,
  );

  const [importandoCartera, setImportandoCartera] = useState(false);
  const [previsualizandoCartera, setPrevisualizandoCartera] = useState(false);
  const [importPreview, setImportPreview] = useState(null);
  const [importError, setImportError] = useState(null);

  // Guardas sincrónicas: dos eventos seguidos (doble clic, dos `change` de
  // archivo) llegan antes de que React aplique el estado, así que además del
  // estado se usa un ref para no pisar una operación en curso.
  const importandoRef = useRef(false);
  const previsualizandoRef = useRef(false);

  const [toast, setToast] = useState(null);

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
    refreshBadges();
    showToast(`Cliente #${nroCliente} eliminado.`, 'neutral');
  }

  /**
   * Confirmación del diálogo de notificación masiva. Envía de verdad y
   * devuelve el resultado al diálogo, que lo muestra por cliente. La selección
   * se limpia cuando el diálogo se cierra, no acá.
   */
  async function handleNotificarClientes({ canal, clients, loteId }) {
    const resultado = await notificarClientes({
      loteId,
      canal,
      clientes: clients.map((cliente) => cliente.nroCliente),
    });

    await cargarClientes();
    refreshBadges();

    const { tono, mensaje } = describirResultado(resultado);
    showToast(mensaje, tono);

    return resultado;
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
      refreshBadges();
      setImportPreview(null);
      const { mensaje, tono } = mensajeImportacion(resultado);
      showToast(mensaje, tono);
    } catch (falla) {
      setImportError(falla?.message ?? 'No se pudo importar la cartera.');
    } finally {
      importandoRef.current = false;
      setImportandoCartera(false);
    }
  }

  return (
    <>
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
        onGoToLotes={() => router.push('/lotes')}
        onSaveClient={handleGuardarCliente}
        onDeleteClient={handleEliminarCliente}
        onNotifyClients={handleNotificarClientes}
      />

      <ConfirmarImportacionDialog
        preview={importPreview}
        busy={importandoCartera}
        error={importError}
        onClose={cerrarConfirmacionImportacion}
        onConfirm={confirmarImportacion}
      />

      <Toast toast={toast} />
    </>
  );
}
