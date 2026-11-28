'use client';

import { ChevronRight, LogOut } from 'lucide-react';
import { cerrarSesion } from '@/app/actions';
import { Button } from './ui';

export default function Topbar({ title, user }) {
  return (
    <header className="sticky top-0 z-10 flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-white/90 px-4 py-2 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90 md:px-6">
      <div className="flex items-center gap-2 text-[13px]">
        <span className="text-zinc-500">Sistema</span>
        <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 text-zinc-400" />
        <span className="font-semibold text-zinc-900 dark:text-zinc-50">
          {title}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden text-right sm:block">
          <p className="text-[11px] leading-tight text-zinc-500">Sesión</p>
          <p className="max-w-[220px] truncate text-xs font-medium text-zinc-900 dark:text-zinc-50">
            {user.email}
          </p>
        </div>

        <form action={cerrarSesion}>
          <Button type="submit" variant="secondary" size="sm" icon={LogOut}>
            Salir
          </Button>
        </form>
      </div>
    </header>
  );
}
