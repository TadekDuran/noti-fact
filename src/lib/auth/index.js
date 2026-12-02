import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { isAllowedAdminEmail } from "@/lib/auth/admin-whitelist";

/**
 * Sesión en JWT (cookie HttpOnly, cifrada con AUTH_SECRET).
 *
 * Nota sobre revocación: un JWT no se puede invalidar criptográficamente antes
 * de expirar. Por eso el callback `jwt` revalida contra la whitelist en cada
 * request: si el correo ya no está autorizado, devolvemos `null` y Auth.js
 * destruye la cookie. Un token robado tampoco sirve, porque esa revalidación
 * corre igual en cada lectura de sesión.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  // Necesario para que Auth.js confíe en el host en local y en deploys
  // detrás de un proxy (Vercel, Supabase, Docker).
  trustHost: true,

session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 14, // 14 días de duración total
    updateAge: 60 * 60 * 24,   // Se renueva el vencimiento cada 24 horas de actividad (valor por defecto)
  },

  pages: {
    signIn: "/login",
    error: "/login",
  },

  providers: [
    Google({
      // Fuerza a elegir cuenta en cada login: evita entrar sin querer con
      // una sesión de Google ajena que quedó abierta en el navegador.
      authorization: { params: { prompt: "select_account" } },
    }),
  ],

  callbacks: {
    /**
     * Frontera real de acceso. Se ejecuta en el servidor ANTES de crear la
     * sesión: si devuelve false, el usuario nunca obtiene cookie de sesión.
     * Un correo fuera de la whitelist no llega ni a existir como usuario.
     */
    signIn({ profile }) {
      return isAllowedAdminEmail(profile?.email);
    },

    /**
     * Corre en cada lectura de sesión. Dos trabajos:
     *  1. Revalidar la whitelist (revocación inmediata, ver arriba).
     *  2. Derivar el rol en el servidor. Nunca se acepta un rol que venga
     *     del cliente o del perfil del proveedor.
     */
    jwt({ token }) {
      if (!isAllowedAdminEmail(token.email)) return null;
      token.role = "admin";
      return token;
    },

    /** Expone solo lo necesario al cliente. */
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? null;
        session.user.role = token.role ?? null;
      }
      return session;
    },
  },
});
