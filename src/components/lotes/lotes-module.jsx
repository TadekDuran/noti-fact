'use client';

import { useCallback, useEffect, useState } from 'react';
import { mapearLogLote, mapearPdfExtraido } from '@/lib/lotes/vista.mjs';
import {
  fusionarRutasDeAlmacenamiento,
  seleccionarPdfsParaAlmacenar,
} from '@/lib/comprobantes/subida.mjs';
import {
  extraerPdfs,
  listarEntradas,
  listarLotes,
  procesarLote,
} from '@/components/panel/carga-api';
import LoteDetalle from '@/components/lotes/lote-detalle';
import LotesView from '@/components/lotes/lotes-view';
import { usePanel } from '@/components/panel/panel-context';
import UploadDialog from '@/components/lotes/upload-dialog';
import { Toast } from '@/components/ui';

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

/**
 * Módulo Lotes y Comprobantes: historial de lotes, carga y detalle.
 *
 * Los PDFs identificados en la sesión viven en el contexto del panel para que
 * navegar a Clientes y volver no los borre.
 */
export default function LotesModule() {
  const { extractedPdfs, setExtractedPdfs, refreshBadges } = usePanel();

  const [batches, setBatches] = useState([]);
  const [batchesTotal, setBatchesTotal] = useState(0);
  const [batchesStatus, setBatchesStatus] = useState('loading');
  const [batchesError, setBatchesError] = useState(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);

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

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 3400);
    return () => clearTimeout(timer);
  }, [toast]);

  function showToast(message, tone = 'positive') {
    setToast({ message, tone });
  }

  async function handleUploadConfirm({ planilla, pdfs }) {
    setUploading(true);
    setUploadProgress({ procesados: 0, total: pdfs.length });

    try {
      // Pasada 1: identidad sin escribir en Storage. Nada entra al bucket
      // todavía.
      const archivos = await extraerPdfs(pdfs, {
        onTanda: setUploadProgress,
        almacenar: false,
      });

      if (archivos.length > 0) {
        const mapeados = archivos.map(mapearPdfExtraido);
        setExtractedPdfs((previos) => [...mapeados, ...previos]);
      }

      // Preview: el lote decide qué PDFs merecen un lugar en Storage. No
      // persiste nada.
      const preview = await procesarLote({
        planilla,
        archivos,
        vistaPrevia: true,
      });

      // Pasada 2: se suben solo los PDFs que el lote va a asociar a una
      // entrada. Los demás nunca llegan al bucket.
      let archivosConRuta = archivos;
      const paraAlmacenar = seleccionarPdfsParaAlmacenar(
        pdfs,
        archivos,
        preview?.pdfsRequeridos ?? [],
      );

      if (paraAlmacenar.length > 0) {
        setUploadProgress({ procesados: 0, total: paraAlmacenar.length });
        const subidos = await extraerPdfs(paraAlmacenar, {
          onTanda: setUploadProgress,
          almacenar: true,
        });
        archivosConRuta = fusionarRutasDeAlmacenamiento(archivos, subidos);
      }

      const resultado = await procesarLote({
        planilla,
        archivos: archivosConRuta,
      });
      const resumen = resultado?.resumen ?? {};

      setUploadOpen(false);
      await cargarLotes();
      refreshBadges();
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

  return (
    <>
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

      <UploadDialog
        open={uploadOpen}
        busy={uploading}
        progress={uploadProgress}
        onClose={() => {
          if (!uploading) setUploadOpen(false);
        }}
        onConfirm={handleUploadConfirm}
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
    </>
  );
}
