'use client';

import Link from 'next/link';
import { ChevronRight, LogOut } from 'lucide-react';
import { cerrarSesion } from '@/app/actions';
import { Button } from '@/components/ui';

/**
 * Barra superior con las migas de pan de la ruta actual.
 *
 * La última miga es la página visible: va en negrita y sin enlace. Las
 * anteriores enlazan a su módulo, así desde la ficha de un cliente se vuelve
 * al directorio con un clic.
 */
export default function Topbar({ crumbs = [], user }) {
  return (
    <header className="sticky top-0 z-10 flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-white/90 px-4 py-2 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90 md:px-6">
      <nav
        aria-label="Migas de pan"
        className="flex min-w-0 flex-wrap items-center gap-2 text-[13px]"
      >
        {crumbs.map((crumb, indice) => {
          const ultima = indice === crumbs.length - 1;

          return (
            <span
              key={`${indice}-${crumb.label}`}
              className="flex min-w-0 items-center gap-2"
            >
              {indice > 0 ? (
                <ChevronRight
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 text-zinc-400"
                />
              ) : null}

              {!ultima && crumb.href ? (
                <Link
                  href={crumb.href}
                  className="truncate text-zinc-500 transition-colors hover:text-zinc-900 dark:hover:text-zinc-50"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span
                  aria-current={ultima ? 'page' : undefined}
                  className={
                    ultima
                      ? 'truncate font-semibold text-zinc-900 dark:text-zinc-50'
                      : 'truncate text-zinc-500'
                  }
                >
                  {crumb.label}
                </span>
              )}
            </span>
          );
        })}
      </nav>

      <div className="flex items-center gap-3">
        <div className="hidden text-right sm:block">
          <p className="text-[11px] leading-tight text-zinc-500">Sesión</p>
          <p className="max-w-55 truncate text-xs font-medium text-zinc-900 dark:text-zinc-50">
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
