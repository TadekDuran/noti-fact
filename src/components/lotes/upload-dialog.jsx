'use client';

import { useRef, useState } from 'react';
import { FileSpreadsheet, FileText, UploadCloud, X } from 'lucide-react';
import {
  seleccionarPdfs,
  seleccionarPlanilla,
} from '@/lib/comprobantes/archivos.mjs';
import { FAMILIAS_PLANILLA } from '@/lib/planillas.mjs';
import { Button, Dialog } from '@/components/ui';

function formatSize(bytes) {
  return `${Math.max(12, Math.round(bytes / 1024))} KB`;
}

function Cargador({
  titulo,
  descripcion,
  icono: Icono,
  accept,
  multiple = false,
  arrastrando = false,
  disabled = false,
  etiquetaAccion,
  onArchivos,
  onArrastrando,
  inputRef,
  children,
}) {
  return (
    <section
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) onArrastrando(true);
      }}
      onDragLeave={() => onArrastrando(false)}
      onDrop={(event) => {
        event.preventDefault();
        onArrastrando(false);
        if (!disabled) onArchivos(event.dataTransfer.files);
      }}
      className={`rounded-xl border-2 border-dashed p-4 transition-colors ${
        arrastrando
          ? 'border-zinc-900 bg-zinc-100 dark:border-zinc-100 dark:bg-zinc-900'
          : 'border-zinc-300 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/60'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <Icono aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-zinc-900 dark:text-zinc-50">
            {titulo}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">{descripcion}</p>
        </div>
        <button
          type="button"
          aria-label={`Elegir ${etiquetaAccion}`}
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-900 shadow-sm transition-colors hover:bg-zinc-50 disabled:pointer-events-none disabled:opacity-45 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:hover:bg-zinc-900"
        >
          Elegir archivo
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          className="hidden"
          onChange={(event) => {
            onArchivos(event.target.files);
            event.target.value = '';
          }}
        />
      </div>

      {children ? <div className="mt-3">{children}</div> : null}
    </section>
  );
}

export default function UploadDialog({
  open,
  onClose,
  onConfirm,
  busy = false,
  progress = null,
}) {
  const [planilla, setPlanilla] = useState(null);
  const [pdfs, setPdfs] = useState([]);
  const [error, setError] = useState(null);
  const [arrastrando, setArrastrando] = useState(null);

  const inputPlanilla = useRef(null);
  const inputPdfs = useRef(null);

  // Cerrar descarta el aviso de un archivo rechazado. La selección sí se
  // conserva: si la subida falló, se reintenta sin volver a elegir.
  function cerrar() {
    setError(null);
    onClose();
  }

  function elegirPlanilla(fileList) {
    if (busy) return;

    const resultado = seleccionarPlanilla(Array.from(fileList ?? []));

    if (resultado.error) {
      setError(resultado.error);
      return;
    }

    setError(null);

    if (!resultado.planilla) return;

    setPlanilla({
      file: resultado.planilla,
      name: resultado.planilla.name,
      size: formatSize(resultado.planilla.size),
    });
  }

  function agregarPdfs(fileList) {
    if (busy) return;

    const resultado = seleccionarPdfs(Array.from(fileList ?? []));

    if (resultado.error) {
      setError(resultado.error);
      return;
    }

    setError(null);

    if (resultado.pdfs.length === 0) return;

    setPdfs((previos) => [
      ...previos,
      ...resultado.pdfs.map((file, index) => ({
        id: `${file.name}-${file.size}-${file.lastModified}-${index}-${Date.now()}`,
        file,
        name: file.name,
        size: formatSize(file.size),
      })),
    ]);
  }

  async function handleConfirm() {
    if (!planilla || pdfs.length === 0 || busy) return;

    // Si la carga falla, la selección queda intacta para reintentar.
    let subido = false;
    try {
      subido = await onConfirm({
        planilla: planilla.file,
        pdfs: pdfs.map((item) => item.file),
      });
    } catch {
      subido = false;
    }

    if (subido) {
      setPlanilla(null);
      setPdfs([]);
      setError(null);
    }
  }

  const completo = Boolean(planilla) && pdfs.length > 0;
  const faltantes = [
    planilla ? null : 'la planilla del lote',
    pdfs.length > 0 ? null : 'los comprobantes PDF',
  ].filter(Boolean);

  const aviso = completo
    ? `Todo listo: 1 planilla y ${pdfs.length} comprobante(s).`
    : `${faltantes.length > 1 ? 'Faltan' : 'Falta'} ${faltantes.join(' y ')}.`;

  const etiquetaBoton = busy
    ? progress?.total
      ? `Procesando ${progress.procesados}/${progress.total}…`
      : 'Procesando…'
    : 'Confirmar subida';

  return (
    <Dialog
      open={open}
      onClose={cerrar}
      title="Cargar lote y comprobantes"
      subtitle="Subí la planilla del lote y los PDFs de sus comprobantes. Se procesa todo junto cuando están los dos."
      maxWidth="max-w-2xl"
      footer={
        <>
          <span
            className={`mr-auto text-[11px] ${error ? 'text-red-600 dark:text-red-400' : 'text-zinc-500'}`}
          >
            {error ?? aviso}
          </span>
          <Button variant="secondary" onClick={cerrar} disabled={busy}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            icon={UploadCloud}
            onClick={handleConfirm}
            disabled={!completo || busy}
          >
            {etiquetaBoton}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Cargador
          inputRef={inputPlanilla}
          titulo="Planilla del lote"
          descripcion="Un solo archivo por lote: Excel, LibreOffice, CSV o export HTML. El formato se detecta por el contenido."
          icono={FileSpreadsheet}
          accept={FAMILIAS_PLANILLA.join(',')}
          etiquetaAccion="la planilla del lote"
          arrastrando={arrastrando === 'planilla'}
          onArrastrando={(valor) => setArrastrando(valor ? 'planilla' : null)}
          onArchivos={elegirPlanilla}
          disabled={busy}
        >
          {planilla ? (
            <div className="flex items-center justify-between gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex min-w-0 items-center gap-2">
                <FileSpreadsheet
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-zinc-500"
                />
                <span className="truncate font-medium text-zinc-900 dark:text-zinc-50">
                  {planilla.name}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                  ({planilla.size})
                </span>
              </div>
              <button
                type="button"
                aria-label={`Quitar ${planilla.name}`}
                disabled={busy}
                onClick={() => setPlanilla(null)}
                className="text-zinc-500 hover:text-zinc-900 disabled:pointer-events-none disabled:opacity-45 dark:hover:text-zinc-50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <p className="rounded-md bg-white/70 py-2 text-center text-[11px] text-zinc-500 dark:bg-zinc-950/40">
              Todavía no elegiste la planilla.
            </p>
          )}
        </Cargador>

        <Cargador
          inputRef={inputPdfs}
          titulo="Comprobantes PDF (facturas, notas de crédito y de débito)"
          descripcion="Los PDFs que quieras: se suben en tandas, sin límite de cantidad por parte del cliente."
          icono={FileText}
          accept=".pdf"
          multiple
          etiquetaAccion="los comprobantes PDF"
          arrastrando={arrastrando === 'pdfs'}
          onArrastrando={(valor) => setArrastrando(valor ? 'pdfs' : null)}
          onArchivos={agregarPdfs}
          disabled={busy}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
              Comprobantes elegidos ({pdfs.length})
            </span>
            {pdfs.length > 0 ? (
              <button
                type="button"
                onClick={() => setPdfs([])}
                disabled={busy}
                className="text-[11px] text-zinc-500 underline-offset-2 hover:text-zinc-900 hover:underline disabled:pointer-events-none disabled:opacity-45 dark:hover:text-zinc-50"
              >
                Vaciar
              </button>
            ) : null}
          </div>

          {pdfs.length === 0 ? (
            <p className="rounded-md bg-white/70 py-2 text-center text-[11px] text-zinc-500 dark:bg-zinc-950/40">
              Todavía no hay comprobantes en cola.
            </p>
          ) : (
            <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
              {pdfs.map((item, index) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 text-zinc-500"
                    />
                    <span className="truncate font-medium text-zinc-900 dark:text-zinc-50">
                      {item.name}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                      ({item.size})
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Quitar ${item.name}`}
                    disabled={busy}
                    onClick={() =>
                      setPdfs((previos) =>
                        previos.filter((_, position) => position !== index),
                      )
                    }
                    className="text-zinc-500 hover:text-zinc-900 disabled:pointer-events-none disabled:opacity-45 dark:hover:text-zinc-50"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Cargador>
      </div>
    </Dialog>
  );
}
