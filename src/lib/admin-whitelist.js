import "server-only";

/**
 * Whitelist de correos con acceso administrativo.
 *
 * Vive en `ADMIN_EMAILS` (server-side, nunca `NEXT_PUBLIC_*`), con el formato
 * `a@gmail.com,b@gmail.com`. Se lee en cada llamada para que un cambio de
 * entorno no quede cacheado en un módulo ya importado.
 */
export function getAdminEmails() {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Única fuente de verdad de autorización. Compara normalizado: sin espacios
 * y sin distinguir mayúsculas, que es como la gente escribe su correo.
 */
export function isAllowedAdminEmail(email) {
  if (typeof email !== "string" || email.length === 0) return false;
  return getAdminEmails().includes(email.trim().toLowerCase());
}
