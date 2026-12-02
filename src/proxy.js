import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

/**
 * Proxy (lo que en Next < 16 se llamaba middleware).
 *
 * IMPORTANTE: esto es comodidad de navegación, NO seguridad. Solo evita que
 * un usuario sin sesión vea un flash de la app antes de ser redirigido.
 * La autorización de verdad está en `src/lib/require-admin.js`, pegada a los
 * datos, porque el proxy se puede saltear (matcher, server actions, etc.).
 */
export const proxy = auth((req) => {
  const { nextUrl } = req;
  const estaLogueado = Boolean(req.auth);
  const esPaginaDeLogin = nextUrl.pathname === "/login";

  if (esPaginaDeLogin) {
    // Con sesión activa no tiene sentido ver el login.
    if (estaLogueado) return NextResponse.redirect(new URL("/clientes", nextUrl));
    return NextResponse.next();
  }

  if (!estaLogueado) {
    return NextResponse.redirect(new URL("/login", nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  // Se excluyen las rutas de API: cada route handler valida su propia sesión
  // y debe responder 401 en JSON, no un redirect a una página HTML.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
