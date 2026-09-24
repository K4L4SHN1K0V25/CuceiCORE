/**
 * Layout de todas las rutas "/alumno/*".
 * Envuelve las páginas del alumno con el AppShell (sidebar + encabezado)
 * configurado con la navegación del rol "alumno".
 */
import { AppShell } from "@/components/layout/app-shell";

/**
 * Recibe como `children` la página activa bajo "/alumno" y la coloca en el área
 * de contenido del AppShell. Next.js conserva este layout al navegar entre
 * subpáginas, por lo que el sidebar no se vuelve a montar.
 */
export default function AlumnoLayout({ children }: { children: React.ReactNode }) {
  return <AppShell role="alumno">{children}</AppShell>;
}
