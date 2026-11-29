'use client';

import {
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Layers,
  Search,
  Send,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { formatComprobante, formatCurrency, STATUS_OPTIONS } from './data';
import { Button, StatusDot } from './ui';

function SummaryMetric({ label, value, icon: Icon, tone = 'text-zinc-900 dark:text-zinc-50' }) {
  return (
    <div className="flex items-center justify-between px-4 py-3">
      <div>
        <p className="text-[11px] font-medium text-zinc-500">{label}</p>
        <p className={`mt-0.5 font-mono text-lg font-semibold ${tone}`}>{value}</p>
      </div>
      <Icon aria-hidden="true" className={`h-4 w-4 ${tone}`} />
    </div>
  );
}

export default function EntradasView({
  entries,
  totalEntries,
  stats,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusChange,
  selectedIds,
  onToggleRow,
  onToggleAll,
  allVisibleSelected,
  rowMenu,
  onOpenRowMenu,
  onCloseRowMenu,
  onRowAction,
  onNotifySelection,
  onClearSelection,
  onOpenUpload,
}) {
  const menuEntry = rowMenu
    ? entries.find((entry) => entry.id === rowMenu.id) ?? null
    : null;

  function handleMenuButton(entry, event) {
    event.stopPropagation();

    if (rowMenu?.id === entry.id) {
      onCloseRowMenu();
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const width = 208;
    const height = 150;
    const left = Math.max(
      8,
      Math.min(rect.right - width, window.innerWidth - width - 8),
    );
    const top =
      rect.bottom + 4 + height > window.innerHeight
        ? rect.top - height - 4
        : rect.bottom + 4;

    onOpenRowMenu({ id: entry.id, top, left });
  }

  return (
    <>
      <div className="grid grid-cols-1 divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <SummaryMetric
          label="Comprobantes en sistema"
          value={stats.total}
          icon={Layers}
        />
        <SummaryMetric
          label="Pendientes de notificar"
          value={stats.pendientes}
          icon={Clock}
          tone="text-amber-600 dark:text-amber-400"
        />
        <SummaryMetric
          label="Notificados"
          value={stats.notificados}
          icon={CheckCircle2}
          tone="text-emerald-600 dark:text-emerald-400"
        />
      </div>

      <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:flex-row sm:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] max-w-xs flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Filtrar por cliente, comprobante o lote..."
              aria-label="Filtrar entradas"
              className="h-8 w-full rounded-md border border-zinc-200 bg-zinc-50 pl-8 pr-7 text-[13px] text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50 dark:focus:border-zinc-600"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
            {STATUS_OPTIONS.map((status) => {
              const isActive = statusFilter === status;

              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => onStatusChange(status)}
                  aria-pressed={isActive}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-50'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-50'
                  }`}
                >
                  {status}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          {selectedIds.length > 0 ? (
            <Button
              variant="secondary"
              size="md"
              icon={Send}
              onClick={() => onNotifySelection(selectedIds)}
            >
              Notificar ({selectedIds.length})
            </Button>
          ) : null}

          <Button
            variant="primary"
            size="md"
            icon={UploadCloud}
            onClick={onOpenUpload}
            title="Cargar una planilla .xlsx"
          >
            Cargar planilla
          </Button>
        </div>
      </div>

      {selectedIds.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-300 bg-zinc-100 px-4 py-2.5 dark:border-zinc-700 dark:bg-zinc-900">
          <div className="flex items-center gap-2 text-[13px]">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-zinc-900 text-xs font-bold text-white dark:bg-zinc-50 dark:text-zinc-900">
              {selectedIds.length}
            </span>
            <span className="font-medium text-zinc-900 dark:text-zinc-50">
              {selectedIds.length === 1
                ? 'entrada seleccionada para gestión'
                : 'entradas seleccionadas para gestión'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onClearSelection}>
              Limpiar selección
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={Send}
              onClick={() => onNotifySelection(selectedIds)}
            >
              Notificar a clientes ({selectedIds.length})
            </Button>
          </div>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/60">
          <span className="text-xs font-semibold tracking-tight text-zinc-700 dark:text-zinc-300">
            Todas las entradas ingresadas al sistema
          </span>
          <span className="font-mono text-[11px] text-zinc-500">
            Mostrando {entries.length} de {totalEntries} registros
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-zinc-800">
                <th className="w-10 py-2.5 pl-4 pr-2">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={onToggleAll}
                    aria-label="Seleccionar todas las filas"
                    className="h-3.5 w-3.5 cursor-pointer rounded accent-zinc-900 dark:accent-zinc-100"
                  />
                </th>
                <th className="px-3 py-2.5">Cliente</th>
                <th className="px-3 py-2.5">Comprobante</th>
                <th className="hidden px-3 py-2.5 sm:table-cell">Saldo</th>
                <th className="hidden px-3 py-2.5 md:table-cell">Lote</th>
                <th className="px-3 py-2.5">Estado</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Acciones</th>
              </tr>
            </thead>

            <tbody>
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      No se encontraron entradas con los filtros actuales
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">
                      Probá limpiar la búsqueda o cargá una planilla .xlsx con
                      el botón Cargar planilla.
                    </p>
                  </td>
                </tr>
              ) : (
                entries.map((entry) => {
                  const isSelected = selectedIds.includes(entry.id);

                  return (
                    <tr
                      key={entry.id}
                      className={`border-b border-zinc-100 transition-colors last:border-b-0 dark:border-zinc-900 ${
                        isSelected
                          ? 'bg-zinc-50 dark:bg-zinc-900'
                          : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/50'
                      }`}
                    >
                      <td className="py-2.5 pl-4 pr-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => onToggleRow(entry.id)}
                          aria-label={`Seleccionar ${entry.razonSocial} comprobante ${formatComprobante(entry)}`}
                          className="h-3.5 w-3.5 cursor-pointer rounded accent-zinc-900 dark:accent-zinc-100"
                        />
                      </td>

                      <td className="px-3 py-2.5">
                        <p className="text-[13px] font-medium text-zinc-900 dark:text-zinc-50">
                          {entry.razonSocial}
                        </p>
                        <p className="text-[11px] text-zinc-500">{entry.email}</p>
                      </td>

                      <td className="px-3 py-2.5">
                        <span className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[13px] font-medium text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50">
                          {formatComprobante(entry)}
                        </span>
                      </td>

                      <td className="hidden px-3 py-2.5 font-mono text-[13px] text-zinc-600 dark:text-zinc-400 sm:table-cell">
                        {formatCurrency(entry.saldo)}
                      </td>

                      <td className="hidden px-3 py-2.5 text-xs text-zinc-500 md:table-cell">
                        {entry.loteId}
                      </td>

                      <td className="px-3 py-2.5">
                        <StatusDot status={entry.estado} />
                      </td>

                      <td className="relative py-2.5 pl-3 pr-4 text-right">
                        <button
                          type="button"
                          onClick={(event) => handleMenuButton(entry, event)}
                          title="Acciones de fila"
                          aria-label={`Acciones para ${entry.razonSocial}`}
                          aria-expanded={rowMenu?.id === entry.id}
                          className={`inline-flex h-7 items-center justify-center rounded-md px-2 font-mono text-xs font-bold tracking-widest transition-colors ${
                            rowMenu?.id === entry.id
                              ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-50'
                              : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-900 dark:hover:text-zinc-50'
                          }`}
                        >
                          :::
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {menuEntry ? (
        <div
          onClick={(event) => event.stopPropagation()}
          style={{ top: rowMenu.top, left: rowMenu.left, width: 208 }}
          className="fixed z-40 rounded-lg border border-zinc-200 bg-white py-1 text-left shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
        >
          <button
            type="button"
            onClick={() => onRowAction('detail', menuEntry)}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-zinc-900 transition-colors hover:bg-zinc-100 dark:text-zinc-50 dark:hover:bg-zinc-900"
          >
            <Eye aria-hidden="true" className="h-3.5 w-3.5 text-zinc-500" />
            Ver detalle de entrada
          </button>
          <button
            type="button"
            onClick={() => onRowAction('notify', menuEntry)}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-zinc-900 transition-colors hover:bg-zinc-100 dark:text-zinc-50 dark:hover:bg-zinc-900"
          >
            <Send aria-hidden="true" className="h-3.5 w-3.5 text-zinc-500" />
            Notificar individualmente
          </button>
          {menuEntry.estado === 'Pendiente' ? (
            <button
              type="button"
              onClick={() => onRowAction('mark_notified', menuEntry)}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-emerald-600 transition-colors hover:bg-zinc-100 dark:text-emerald-400 dark:hover:bg-zinc-900"
            >
              <Check aria-hidden="true" className="h-3.5 w-3.5" />
              Marcar como notificado
            </button>
          ) : null}
          <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
          <button
            type="button"
            onClick={() => onRowAction('delete', menuEntry)}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-red-600 transition-colors hover:bg-zinc-100 dark:text-red-400 dark:hover:bg-zinc-900"
          >
            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
            Eliminar registro
          </button>
        </div>
      ) : null}
    </>
  );
}
