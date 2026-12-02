'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

const BUTTON_BASE =
  'inline-flex select-none items-center justify-center font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-45 dark:focus-visible:ring-zinc-500 dark:focus-visible:ring-offset-zinc-950';

const BUTTON_SIZES = {
  sm: 'h-7 gap-1.5 rounded-md px-2.5 text-xs',
  md: 'h-8 gap-1.5 rounded-md px-3 text-[13px]',
  lg: 'h-9 gap-2 rounded-lg px-4 text-[13px]',
};

const BUTTON_VARIANTS = {
  primary:
    'bg-zinc-900 text-white shadow-sm hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200',
  secondary:
    'border border-zinc-200 bg-white text-zinc-900 shadow-sm hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:hover:bg-zinc-900',
  subtle:
    'bg-zinc-100 text-zinc-900 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-50 dark:hover:bg-zinc-800',
  ghost:
    'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900',
  danger:
    'border border-zinc-200 text-red-600 hover:bg-red-50 dark:border-zinc-800 dark:text-red-400 dark:hover:bg-red-950/40',
  // Variante de cancelación: rojo suave para que se lea como acción de salida
  // sin competir con el botón primario. No reemplaza a `danger`, que marca la
  // acción destructiva.
  dangerSoft:
    'border border-red-500/50 bg-red-500/15 text-red-700 hover:bg-red-500/25 dark:border-red-500/50 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25',
};

export function Button({
  children,
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      className={`${BUTTON_BASE} ${BUTTON_SIZES[size]} ${BUTTON_VARIANTS[variant]} ${className}`}
      {...props}
    >
      {Icon ? (
        <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
      ) : null}
      {children}
    </button>
  );
}

export function Dialog({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidth = 'max-w-lg',
}) {
  const onCloseRef = useRef(onClose);

  // Mantiene la referencia fresca sin volver a suscribir el listener en cada
  // render del padre.
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape') onCloseRef.current();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  // Bloquea el scroll del fondo mientras el diálogo está abierto: sin esto la
  // página de atrás se mueve y el modal parece quedar descolgado.
  useEffect(() => {
    if (!open) return undefined;

    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = anterior;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex w-full ${maxWidth} flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-5">{children}</div>

        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-5 py-3 dark:border-zinc-800 dark:bg-zinc-900/60">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

const STATUS_TONES = {
  Pendiente: {
    label: 'Pendiente',
    dot: 'bg-amber-500',
    ring: 'ring-amber-500/20',
  },
  Notificado: {
    label: 'Notificado',
    dot: 'bg-emerald-500',
    ring: 'ring-emerald-500/20',
  },
};

export function StatusDot({ status }) {
  const tone = STATUS_TONES[status] ?? STATUS_TONES.Pendiente;

  return (
    <span className="inline-flex items-center gap-2 text-[13px] font-medium text-zinc-900 dark:text-zinc-50">
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ring-4 ${tone.dot} ${tone.ring}`}
      />
      {tone.label}
    </span>
  );
}

const TOAST_DOTS = {
  positive: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-red-500',
  neutral: 'bg-zinc-400',
};

export function Toast({ toast }) {
  if (!toast) return null;

  return (
    <div
      role="status"
      className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-xs font-medium text-zinc-900 shadow-xl dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ${
          TOAST_DOTS[toast.tone] ?? TOAST_DOTS.neutral
        }`}
      />
      <span>{toast.message}</span>
    </div>
  );
}
