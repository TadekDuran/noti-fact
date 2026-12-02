'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { UploadCloud, Users } from 'lucide-react';
import { migasDePan, moduloActual } from '@/lib/ui/migas.mjs';
import Sidebar from '@/components/shell/sidebar';
import Topbar from '@/components/shell/topbar';
import { PanelProvider, usePanel } from '@/components/panel/panel-context';

/**
 * Módulos del panel. El `href` es la ruta real: la navegación del sidebar usa
 * `<Link>`, así que recargar el sitio conserva el módulo activo. `detalle` es
 * el prefijo que usan las migas de pan para las subrutas.
 */
const MODULES = [
  {
    id: 'clientes',
    href: '/clientes',
    label: 'Clientes',
    title: 'Directorio de clientes',
    detalle: 'Cliente',
    icon: Users,
  },
  {
    id: 'lotes',
    href: '/lotes',
    label: 'Lotes y Comprobantes',
    title: 'Lotes de carga y comprobantes',
    detalle: 'Lote',
    icon: UploadCloud,
  },
];

function Shell({ user, children }) {
  const pathname = usePathname();
  const { badges, extractedPdfs } = usePanel();
  const [collapsed, setCollapsed] = useState(false);

  const actual = moduloActual(pathname, MODULES);
  const modules = MODULES.map((modulo) => ({
    ...modulo,
    badge:
      modulo.id === 'clientes'
        ? badges.clientes
        : badges.lotes + extractedPdfs.length,
  }));

  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 dark:bg-black md:flex-row">
      <Sidebar
        modules={modules}
        activeModule={actual.id}
        collapsed={collapsed}
        onToggle={() => setCollapsed((current) => !current)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar crumbs={migasDePan(pathname, MODULES)} user={user} />

        <main className="mx-auto w-full max-w-340 flex-1 space-y-4 p-4 md:p-6">
          {children}
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 px-4 py-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 md:px-6">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-emerald-500"
            />
            <span>Sistema operativo</span>
          </div>
          <div className="font-mono">Auto-Fact · {user.role}</div>
        </footer>
      </div>
    </div>
  );
}

export default function PanelShell({ user, children }) {
  return (
    <PanelProvider>
      <Shell user={user}>{children}</Shell>
    </PanelProvider>
  );
}
