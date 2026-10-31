/**
 * Layout de todas las rutas "/profesor/*".
 * Verifica la sesión en el servidor y envuelve las páginas con el shell propio del portal (TeacherShell)
 * configurado con la navegación del rol "profesor".
 */
import { TeacherShell } from "@/components/teacher/teacher-shell";
import { requireRole } from "@/lib/auth/dal";

/**
 * `requireRole("profesor")` redirige al login si no hay sesión, o al dashboard
 * propio si el usuario no tiene este rol. Si pasa, devuelve el usuario, que
 * se entrega al shell propio del portal (TeacherShell) para mostrar su nombre y sus portales disponibles.
 * Next.js conserva este layout al navegar entre subpáginas, por lo que el
 * sidebar no se vuelve a montar.
 */
export default async function ProfesorLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("profesor");
  return (
    <TeacherShell user={user}>{children}</TeacherShell>
  );
}
