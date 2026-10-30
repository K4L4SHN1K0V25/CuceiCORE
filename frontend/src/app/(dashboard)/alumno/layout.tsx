/**
 * Layout de todas las rutas "/alumno/*".
 * Verifica la sesión en el servidor y envuelve las páginas con el shell propio
 * del portal del alumno (`StudentShell`, diseño estilo Apple).
 */
import { StudentShell } from "@/components/student/shell/student-shell";
import { requireRole } from "@/lib/auth/dal";

/**
 * `requireRole("alumno")` redirige al login si no hay sesión, o al dashboard
 * propio si el usuario no tiene este rol. Si pasa, devuelve el usuario, que
 * se entrega al shell para mostrar su nombre y sus portales disponibles.
 * Next.js conserva este layout al navegar entre subpáginas, por lo que el
 * sidebar no se vuelve a montar.
 */
export default async function AlumnoLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("alumno");
  return (
    <StudentShell user={user}>{children}</StudentShell>
  );
}
