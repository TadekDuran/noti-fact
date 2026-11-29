'use client';

import { useState } from 'react';
import { FileSpreadsheet, FileText, UploadCloud, X } from 'lucide-react';
import { Button, Dialog } from './ui';

const FILE_INPUT_ID = 'dashboard-upload-input';

function formatSize(bytes) {
  return `${Math.max(12, Math.round(bytes / 1024))} KB`;
}

export default function UploadDialog({ open, onClose, onConfirm, busy = false }) {
  const [queued, setQueued] = useState([]);
  const [dragging, setDragging] = useState(false);

  function addFiles(fileList) {
    if (busy) return;

    const files = Array.from(fileList ?? []);
    if (files.length === 0) return;

    setQueued((previous) => [
      ...previous,
      ...files.map((file, index) => ({
        id: `${file.name}-${file.size}-${file.lastModified}-${index}-${Date.now()}`,
        file,
        name: file.name,
        size: formatSize(file.size),
      })),
    ]);
  }

  async function handleConfirm() {
    if (queued.length === 0 || busy) return;

    // Si la carga falla, la cola queda intacta para reintentar.
    let subido = false;
    try {
      subido = await onConfirm(queued.map((item) => item.file));
    } catch {
      subido = false;
    }

    if (subido) setQueued([]);
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Cargar lote o comprobantes"
      subtitle="Subí la planilla de lote (.xlsx) y/o los comprobantes en PDF (facturas, notas de crédito o notas de débito)."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            icon={UploadCloud}
            onClick={handleConfirm}
            disabled={queued.length === 0 || busy}
          >
            {busy ? 'Procesando…' : 'Subir'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            addFiles(event.dataTransfer.files);
          }}
          className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
            dragging
              ? 'border-zinc-900 bg-zinc-100 dark:border-zinc-100 dark:bg-zinc-900'
              : 'border-zinc-300 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900/60'
          }`}
        >
          <UploadCloud
            aria-hidden="true"
            className="mx-auto mb-2 h-7 w-7 text-zinc-400"
          />
          <p className="text-[13px] font-medium text-zinc-900 dark:text-zinc-50">
            Arrastrá la planilla .xlsx y/o los PDFs de comprobantes acá o
            seleccionalos desde tu equipo
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Podés subir solo PDFs (facturas, notas de crédito o notas de débito),
            solo la planilla .xlsx, o ambos juntos.
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Para planillas solo se acepta .xlsx (no CSV ni .xls).
          </p>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <label
              htmlFor={FILE_INPUT_ID}
              className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-900 shadow-sm transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:hover:bg-zinc-900"
            >
              <FileText aria-hidden="true" className="h-3.5 w-3.5" />
              Elegir archivo
            </label>
            <input
              id={FILE_INPUT_ID}
              type="file"
              multiple
              accept=".xlsx,.pdf"
              disabled={busy}
              className="hidden"
              onChange={(event) => {
                addFiles(event.target.files);
                event.target.value = '';
              }}
            />
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Archivos preparados ({queued.length})
            </span>
            {queued.length > 0 ? (
              <button
                type="button"
                onClick={() => setQueued([])}
                disabled={busy}
                className="text-[11px] text-zinc-500 underline-offset-2 hover:text-zinc-900 hover:underline disabled:pointer-events-none disabled:opacity-45 dark:hover:text-zinc-50"
              >
                Vaciar cola
              </button>
            ) : null}
          </div>

          {queued.length === 0 ? (
            <div className="rounded-lg bg-zinc-50 py-4 text-center text-xs text-zinc-500 dark:bg-zinc-900/60">
              No hay archivos en cola todavía.
            </div>
          ) : (
            <div className="space-y-1.5">
              {queued.map((item, index) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900/60"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {item.name.toLowerCase().endsWith('.pdf') ? (
                      <FileText
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-zinc-500"
                      />
                    ) : (
                      <FileSpreadsheet
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-zinc-500"
                      />
                    )}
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
                      setQueued((previous) =>
                        previous.filter((_, position) => position !== index),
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
        </div>
      </div>
    </Dialog>
  );
}
