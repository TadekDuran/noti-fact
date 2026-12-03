'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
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
  exportarClientes,
  importarClientes,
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

/**
 * Dispara la descarga de un blob en el navegador. El object URL se libera
 * después del clic para que el navegador termine de leerlo.
 */
function descargarArchivo(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');

  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();

  setTimeout(() => URL.revokeObjectURL(url), 0);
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

/**
 * Módulo Clientes: directorio, alta por planilla, edición y baja.
 *
 * El estado de este módulo vive en la ruta `/clientes`; el shell del panel
 * (sidebar, topbar, footer) vive en el layout compartido.
 */
export default function ClientesModule() {
  const router = useRouter();
  const { clientes: datosClientes, cargarClientes } = usePanel();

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

  // El directorio vive en el contexto del panel: volver a esta pestaña no lo
  // vuelve a pedir. Acá solo se traduce a la forma que renderiza la vista.
  const clients = useMemo(
    () =>
      aClientes(
        datosClientes.filas,
        (datosClientes.resumen ?? RESUMEN_ENTRADAS_VACIO).porCliente,
      ),
    [datosClientes.filas, datosClientes.resumen],
  );

  useEffect(() => {
    cargarClientes();
  }, [cargarClientes]);

  function reintentarClientes() {
    cargarClientes({ forzar: true });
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
    await cargarClientes({ forzar: true });
    showToast(`Cliente #${nroCliente} actualizado.`);
    return cliente;
  }

  /**
   * Baja del cliente. El borrado es duro: el diálogo pide confirmación antes
   * de llegar acá y el refresco saca la fila del directorio.
   */
  async function handleEliminarCliente(nroCliente) {
    await borrarCliente(nroCliente);
    await cargarClientes({ forzar: true });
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

    await cargarClientes({ forzar: true });

    const { tono, mensaje } = describirResultado(resultado);
    showToast(mensaje, tono);

    return resultado;
  }

  /**
   * Exportación a Excel de toda la cartera. El servidor arma el archivo con los
   * clientes persistidos, no con las filas cargadas en pantalla; acá solo se
   * dispara la descarga del navegador.
   */
  async function handleExportarClientes() {
    const { blob, nombre } = await exportarClientes();
    descargarArchivo(blob, nombre);
    showToast('Cartera de clientes exportada.');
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
      await cargarClientes({ forzar: true });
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
        total={datosClientes.total}
        resumenEntradas={datosClientes.resumen ?? RESUMEN_ENTRADAS_VACIO}
        status={datosClientes.status}
        error={datosClientes.error}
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
        onExport={handleExportarClientes}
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
