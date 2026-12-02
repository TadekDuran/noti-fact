import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

/**
 * Data Access Layer de autorización.
 *
 * Esta es la frontera de seguridad real. El proxy y la UI son comodidad:
 * ambos viven del lado del cliente y se pueden saltear. Cualquier page,
 * server action o route handler que toque datos tiene que pasar por acá.
 *
 * Devuelve la sesión o `null`. Úsala en route handlers, donde necesitás
 * responder 401/403 en JSON en lugar de redirigir.
 */
export async function getAdminSession() {
  const session = await auth();
  if (!session?.user || session.user.role !== "admin") return null;
  return session;
}

/**
 * Igual que `getAdminSession`, pero para páginas: redirige en lugar de
 * devolver null. El `redirect` de Next lanza, así que corta el render.
 */
export async function requireAdmin() {
  const session = await getAdminSession();
  if (!session) redirect("/login");
  return session.user;
}
