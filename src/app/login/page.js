import { Suspense } from "react";
import { signIn } from "@/auth";

export const metadata = {
  title: "Ingresar | Auto-Fact",
};

// Mensajes por código de error de Auth.js. Cualquier código desconocido cae
// en el mensaje genérico: no filtramos detalles internos al usuario.
const MENSAJES_DE_ERROR = {
  AccessDenied: "Ese correo no está autorizado para usar el sistema.",
  OAuthAccountNotLinked:
    "Ese correo ya está asociado a otro método de acceso. Pedí ayuda a un administrador.",
};

async function ingresarConGoogle() {
  "use server";
  // `redirectTo` es fijo: nunca tomamos la URL de destino del cliente, así
  // no hay superficie de open redirect.
  await signIn("google", { redirectTo: "/" });
}

async function MensajeDeError({ searchParams }) {
  const params = await searchParams;
  const codigo = typeof params.error === "string" ? params.error : null;
  if (!codigo) return null;

  return (
    <p
      role="alert"
      className="w-full rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
    >
      {MENSAJES_DE_ERROR[codigo] ??
        "No se pudo iniciar sesión. Intentá de nuevo."}
    </p>
  );
}

export default function LoginPage({ searchParams }) {
  return (
    <main className="flex flex-1 items-center justify-center bg-zinc-50 px-6 dark:bg-black">
      <div className="flex w-full max-w-sm flex-col items-center gap-6 rounded-2xl bg-white p-8 shadow-sm dark:bg-zinc-950">
        <div className="flex flex-col items-center gap-2 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-black dark:text-zinc-50">
            Auto-Fact
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Acceso restringido. Iniciá sesión con una cuenta autorizada.
          </p>
        </div>

        <Suspense fallback={null}>
          <MensajeDeError searchParams={searchParams} />
        </Suspense>

        <form action={ingresarConGoogle} className="w-full">
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-3 rounded-lg border border-zinc-300 bg-white px-4 py-3 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            Continuar con Google
          </button>
        </form>
      </div>
    </main>
  );
}
