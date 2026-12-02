import { Suspense } from 'react';
import { requireAdmin } from '@/lib/auth/require-admin';
import PanelShell from '@/components/shell/panel-shell';

/**
 * Layout del panel autenticado. Envuelve a los módulos con el sidebar, la
 * topbar y el footer, que se mantienen montados al navegar entre rutas.
 *
 * La sesión se lee acá, en el servidor: con `cacheComponents: true` una cookie
 * no se puede prerenderizar, así que la lectura vive dentro de un <Suspense>.
 */
async function Panel({ children }) {
  const user = await requireAdmin();

  return (
    <PanelShell user={{ email: user.email, role: user.role }}>
      {children}
    </PanelShell>
  );
}

export default function PanelLayout({ children }) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center bg-zinc-50 dark:bg-black">
          <p className="text-sm text-zinc-500">Verificando sesión…</p>
        </div>
      }
    >
      <Panel>{children}</Panel>
    </Suspense>
  );
}
