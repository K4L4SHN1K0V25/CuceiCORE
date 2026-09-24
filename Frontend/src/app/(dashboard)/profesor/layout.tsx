/**
 * Layout de todas las rutas "/profesor/*".
 * Envuelve las páginas del profesor con el AppShell configurado con la
 * navegación del rol "profesor".
 */
import { AppShell } from "@/components/layout/app-shell";

/**
 * Recibe como `children` la página activa bajo "/profesor" y la coloca en el
 * área de contenido del AppShell. Next.js conserva este layout al navegar entre
 * subpáginas, por lo que el sidebar no se vuelve a montar.
 */
export default function ProfesorLayout({ children }: { children: React.ReactNode }) {
  return <AppShell role="profesor">{children}</AppShell>;
}
