import { Suspense } from "react";
import { signOut } from "@/auth";
import { requireAdmin } from "@/lib/require-admin";

export const metadata = {
  title: "Auto-Fact",
};

async function cerrarSesion() {
  "use server";
  await signOut({ redirectTo: "/login" });
}

/**
 * Lee la sesión en el servidor. Con `cacheComponents: true` esto tiene que
 * vivir dentro de un <Suspense>, porque no se puede prerenderizar en el shell
 * estático: depende de una cookie del request.
 */
async function PanelAdmin() {
  const user = await requireAdmin();

  return (
    <div className="flex w-full max-w-2xl flex-col gap-6">
      <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Sesión iniciada como
        </p>
        <p className="text-lg font-medium text-black dark:text-zinc-50">
          {user.email}
        </p>
        <p className="mt-1 text-xs uppercase tracking-wide text-zinc-500">
          Rol: {user.role}
        </p>
      </div>

      <form action={cerrarSesion}>
        <button
          type="submit"
          className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 bg-zinc-50 px-6 py-16 dark:bg-black">
      <h1 className="text-2xl font-semibold tracking-tight text-black dark:text-zinc-50">
        Auto-Fact
      </h1>
      <Suspense
        fallback={
          <p className="text-sm text-zinc-500">Verificando sesión…</p>
        }
      >
        <PanelAdmin />
      </Suspense>
    </main>
  );
}
