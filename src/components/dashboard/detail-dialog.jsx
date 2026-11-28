'use client';

import { Send } from 'lucide-react';
import { formatComprobante, formatCurrency } from './data';
import { Button, Dialog, StatusDot } from './ui';

function DetailField({ label, children, wide = false }) {
  return (
    <div
      className={`rounded-lg bg-zinc-50 p-3 dark:bg-zinc-900/60 ${
        wide ? 'col-span-2' : ''
      }`}
    >
      <p className="text-[11px] text-zinc-500">{label}</p>
      <div className="mt-0.5 text-[13px] font-semibold text-zinc-900 dark:text-zinc-50">
        {children}
      </div>
    </div>
  );
}

export default function DetailDialog({ entry, onClose, onNotify }) {
  return (
    <Dialog
      open={Boolean(entry)}
      onClose={onClose}
      title={
        entry ? `Detalle de entrada · ${formatComprobante(entry)}` : 'Detalle'
      }
      subtitle={entry?.razonSocial}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
          {entry ? (
            <Button variant="primary" icon={Send} onClick={() => onNotify(entry)}>
              Notificar cliente
            </Button>
          ) : null}
        </>
      }
    >
      {entry ? (
        <div className="grid grid-cols-2 gap-3 text-xs">
          <DetailField label="Cliente">{entry.razonSocial}</DetailField>
          <DetailField label="N° de cliente">
            <span className="font-mono">#{entry.clienteCodigo}</span>
          </DetailField>
          <DetailField label="Comprobante">
            <span className="font-mono">{formatComprobante(entry)}</span>
          </DetailField>
          <DetailField label="Saldo">
            <span className="font-mono">{formatCurrency(entry.saldo)}</span>
          </DetailField>
          <DetailField label="Estado actual">
            <StatusDot status={entry.estado} />
          </DetailField>
          <DetailField label="PDF adjunto">
            {entry.pdf ? 'Sí' : 'No'}
          </DetailField>
          <DetailField label="Origen de carga" wide>
            <span className="font-mono">
              {entry.loteId} · Ingresado el {entry.fecha}
            </span>
          </DetailField>
          <DetailField label="Correo de contacto" wide>
            <span className="font-mono">{entry.email}</span>
          </DetailField>
        </div>
      ) : null}
    </Dialog>
  );
}
