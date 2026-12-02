import { Suspense } from 'react';
import { AlertCircle } from 'lucide-react';
import { signIn } from '@/lib/auth';

export const metadata = {
  title: "Ingresar | Noti Fact",
};

// Mensajes por código de error de Auth.js. Cualquier código desconocido cae
// en el mensaje genérico: no filtramos detalles internos al usuario.
const MENSAJES_DE_ERROR = {
  AccessDenied: "Ese correo no está autorizado para usar el sistema.",
  OAuthAccountNotLinked:
    "Ese correo ya está asociado a otro método de acceso. Pedí ayuda a un administrador.",
};

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.86c2.26-2.09 3.58-5.17 3.58-8.85z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
      />
    </svg>
  );
}

async function ingresarConGoogle() {
  "use server";
  // `redirectTo` es fijo: nunca tomamos la URL de destino del cliente, así
  // no hay superficie de open redirect.
  await signIn("google", { redirectTo: "/clientes" });
}

async function MensajeDeError({ searchParams }) {
  const params = await searchParams;
  const codigo = typeof params.error === "string" ? params.error : null;
  if (!codigo) return null;

  return (
    <p
      role="alert"
      // Fondo blanco para despegarse del cuadro rojo que lo contiene: así el
      // error se lee como capa aparte y no se pierde en el tinte.
      className="w-full rounded-lg border border-red-400 bg-white px-4 py-3 text-sm font-medium text-red-700 dark:border-red-500/60 dark:bg-red-950 dark:text-red-200"
    >
      {MENSAJES_DE_ERROR[codigo] ??
        "No se pudo iniciar sesión. Intentá de nuevo."}
    </p>
  );
}

export default function LoginPage({ searchParams }) {
  return (
    <main className="flex flex-1 items-center justify-center bg-zinc-50 px-6 py-16 dark:bg-black">
      <div className="flex w-full max-w-sm flex-col rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-sm font-bold text-white dark:bg-zinc-50 dark:text-zinc-900">
            NF
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Noti Fact
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Notificá a tus clientes los comprobantes pendientes.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-5 rounded-xl border border-red-300 bg-red-50 p-5 dark:border-red-500/40 dark:bg-red-500/10">
          <p className="flex items-start gap-2 text-sm text-red-800 dark:text-red-300">
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            Acceso restringido. Iniciá sesión con una cuenta autorizada.
          </p>

          <Suspense fallback={null}>
            <MensajeDeError searchParams={searchParams} />
          </Suspense>

          <form action={ingresarConGoogle}>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-3 rounded-lg border border-zinc-300 bg-white px-4 py-3 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:ring-offset-2 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 dark:focus-visible:ring-zinc-500 dark:focus-visible:ring-offset-zinc-950"
            >
              <GoogleIcon />
              Continuar con Google
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-zinc-500">
          El acceso está limitado a los correos autorizados por un administrador.
        </p>
      </div>
    </main>
  );
}
