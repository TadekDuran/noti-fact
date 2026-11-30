/**
 * Fallback de la ficha de cliente.
 *
 * Con `cacheComponents: true` los `params` son datos de request: la página los
 * espera y este archivo aporta el boundary de <Suspense> que Next exige.
 */
export default function Loading() {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white px-4 py-16 text-center text-sm text-zinc-500 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      Cargando cliente…
    </div>
  );
}
