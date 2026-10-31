/**
 * Layout de todas las rutas "/admin/*".
 * Verifica la sesión en el servidor y envuelve las páginas con el shell propio del portal (AdminShell)
 * configurado con la navegación del rol "admin".
 */
import { AdminShell } from "@/components/admin/admin-shell";
import { requireRole } from "@/lib/auth/dal";

/**
 * `requireRole("admin")` redirige al login si no hay sesión, o al dashboard
 * propio si el usuario no tiene este rol. Si pasa, devuelve el usuario, que
 * se entrega al shell propio del portal (AdminShell) para mostrar su nombre y sus portales disponibles.
 * Next.js conserva este layout al navegar entre subpáginas, por lo que el
 * sidebar no se vuelve a montar.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("admin");
  return (
    <AdminShell user={user}>{children}</AdminShell>
  );
}
