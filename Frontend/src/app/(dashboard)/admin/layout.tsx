/**
 * Layout de todas las rutas "/admin/*".
 * Envuelve las páginas administrativas con el AppShell configurado con la
 * navegación del rol "admin".
 */
import { AppShell } from "@/components/layout/app-shell";

/**
 * Recibe como `children` la página activa bajo "/admin" y la coloca en el área
 * de contenido del AppShell. Next.js conserva este layout al navegar entre
 * subpáginas, por lo que el sidebar no se vuelve a montar.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AppShell role="admin">{children}</AppShell>;
}
