/**
 * Layout del grupo de rutas `(auth)`.
 *
 * Los paréntesis hacen que "(auth)" NO forme parte de la URL: la página vive
 * en "/login". Dos columnas en escritorio:
 *  - Izquierda: marca y tablero de avisos públicos (calendario escolar,
 *    apertura de trámites), para que cualquiera vea las fechas sin entrar.
 *  - Derecha: el contenido de la página (formulario de acceso), centrado.
 * En móvil el formulario va primero y los avisos debajo.
 */
import { BrandLogo } from "@/components/layout/brand-logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { NoticeBoard } from "@/components/shared/notice-board";
import { getNotices } from "@/config/notices";
import { siteConfig } from "@/config/site";

/** Estructura de dos columnas que envuelve la página de acceso (`children`). */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const now = new Date();

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      {/* Panel institucional con el color del menú lateral (sigue al tema) */}
      <aside className="order-last flex flex-col gap-6 bg-sidebar p-4 text-sidebar-foreground sm:p-8 lg:order-first lg:p-10">
        <div className="hidden flex-col gap-4 lg:flex">
          <BrandLogo showSubtitle />
          <h2 className="max-w-md font-heading text-3xl leading-tight font-bold tracking-tight">
            Tus clases y trámites, en un solo lugar.
          </h2>
        </div>
        <NoticeBoard notices={getNotices("publico", now, 5)} now={now} className="w-full max-w-xl" />
        <p className="mt-auto text-xs text-muted-foreground">{siteConfig.institution}</p>
      </aside>

      {/* Columna del formulario, con el selector de tema arriba a la derecha */}
      <main className="relative flex items-center justify-center p-4 pt-16 sm:p-8 sm:pt-16">
        <div className="absolute top-3 right-3 sm:top-4 sm:right-4">
          <ThemeToggle />
        </div>
        {children}
      </main>
    </div>
  );
}
