'use client';

import { PanelLeft, PanelLeftClose } from 'lucide-react';

export default function Sidebar({
  modules,
  activeModule,
  onSelect,
  collapsed,
  onToggle,
}) {
  return (
    <aside
      className={`z-20 flex w-full shrink-0 flex-col border-b border-zinc-200 bg-white transition-[width] duration-200 dark:border-zinc-800 dark:bg-zinc-950 md:sticky md:top-0 md:h-screen md:border-b-0 md:border-r ${
        collapsed ? 'md:w-16' : 'md:w-60'
      }`}
    >
      <div className="flex h-14 items-center justify-between border-b border-zinc-200 px-3 dark:border-zinc-800">
        {!collapsed ? (
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-900 text-[11px] font-bold text-white dark:bg-zinc-50 dark:text-zinc-900">
              AF
            </div>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold leading-tight text-zinc-900 dark:text-zinc-50">
                Auto-Fact
              </p>
              <p className="truncate text-[10px] text-zinc-500">
                Gestión de comprobantes
              </p>
            </div>
          </div>
        ) : null}

        <button
          type="button"
          onClick={onToggle}
          title={collapsed ? 'Expandir módulos' : 'Colapsar módulos'}
          aria-label={collapsed ? 'Expandir módulos' : 'Colapsar módulos'}
          className="hidden rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-900 dark:hover:text-zinc-50 md:inline-flex"
        >
          {collapsed ? (
            <PanelLeft className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      </div>

      {!collapsed ? (
        <p className="px-4 pb-1.5 pt-4 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          Módulos
        </p>
      ) : null}

      <nav className="flex gap-1 overflow-x-auto p-2 md:flex-col">
        {modules.map((module) => {
          const Icon = module.icon;
          const isActive = activeModule === module.id;

          return (
            <button
              key={module.id}
              type="button"
              onClick={() => onSelect(module.id)}
              title={module.label}
              aria-current={isActive ? 'page' : undefined}
              className={`flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors md:w-full ${
                isActive
                  ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-50'
                  : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900/60 dark:hover:text-zinc-50'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0"
                  strokeWidth={isActive ? 2.2 : 1.8}
                />
                {!collapsed ? <span>{module.label}</span> : null}
              </span>

              {!collapsed && module.badge !== null ? (
                <span className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                  {module.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {!collapsed ? (
        <div className="mt-auto hidden p-3 md:block">
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-[11px] dark:border-zinc-800 dark:bg-zinc-900/60">
            <p className="font-semibold text-zinc-900 dark:text-zinc-50">
              Datos de demostración
            </p>
            <p className="mt-1 leading-relaxed text-zinc-500">
              Todavía no está conectado a la API. Los registros se reinician al
              recargar.
            </p>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
