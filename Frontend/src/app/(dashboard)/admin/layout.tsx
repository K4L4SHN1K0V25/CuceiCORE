/**
 * Layout de todas las rutas "/admin/*".
 * Verifica la sesión en el servidor y envuelve las páginas con el AppShell
 * configurado con la navegación del rol "admin".
 */
import { AppShell } from "@/components/layout/app-shell";
import { requireRole } from "@/lib/auth/dal";

/**
 * `requireRole("admin")` redirige al login si no hay sesión, o al dashboard
 * propio si el usuario no tiene este rol. Si pasa, devuelve el usuario, que
 * se entrega al AppShell para mostrar su nombre y sus portales disponibles.
 * Next.js conserva este layout al navegar entre subpáginas, por lo que el
 * sidebar no se vuelve a montar.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("admin");
  return (
    <AppShell role="admin" user={user}>
      {children}
    </AppShell>
  );
}
