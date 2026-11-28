import { Suspense } from 'react';
import { requireAdmin } from '@/lib/require-admin';
import Dashboard from '@/components/dashboard/dashboard';

export const metadata = {
  title: 'Auto-Fact',
};

/**
 * Lee la sesión en el servidor. Con `cacheComponents: true` esto tiene que
 * vivir dentro de un <Suspense>, porque depende de una cookie del request y no
 * se puede prerenderizar en el shell estático.
 */
async function PanelDashboard() {
  const user = await requireAdmin();
  return <Dashboard user={{ email: user.email, role: user.role }} />;
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center bg-zinc-50 dark:bg-black">
          <p className="text-sm text-zinc-500">Verificando sesión…</p>
        </div>
      }
    >
      <PanelDashboard />
    </Suspense>
  );
}
