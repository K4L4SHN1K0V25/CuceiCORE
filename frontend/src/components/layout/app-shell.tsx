/**
 * Estructura visual compartida por los tres dashboards (alumno, profesor,
 * administrativo):
 *
 *   ┌──────────┬──────────────────────────────┐
 *   │          │ Encabezado (título + usuario)│
 *   │ Sidebar  ├──────────────────────────────┤
 *   │ (lg+,    │ Contenido de la página       │
 *   │ plegable)│                              │
 *   └──────────┴──────────────────────────────┘
 *   En móvil (< lg) el sidebar se sustituye por el menú hamburguesa y la
 *   barra inferior (BottomNav).
 *
 * Cada rol la usa desde su propio `layout.tsx`, pasando su `role`; los
 * componentes de navegación obtienen el menú de `config/navigation.ts`.
 */
import { cookies } from "next/headers";
import Link from "next/link";

import { BottomNav } from "@/components/layout/bottom-nav";
import { CommandPalette } from "@/components/layout/command-palette";
import { DesktopSidebar } from "@/components/layout/desktop-sidebar";
import { GuidedTour } from "@/components/layout/guided-tour";
import { MobileNav } from "@/components/layout/mobile-nav";
import { PageHelp } from "@/components/layout/page-help";
import { PageTransition } from "@/components/layout/page-transition";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import { Badge } from "@/components/ui/badge";
import { SIDEBAR_COOKIE } from "@/config/navigation";
import { dashboardPathFor } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, type Role } from "@/types/roles";
import type { User } from "@/types/user";

interface AppShellProps {
  /** Rol cuya navegación y etiqueta se mostrarán. */
  role: Role;
  /** Usuario autenticado (obtenido por el layout con `requireRole`). */
  user: User;
  children: React.ReactNode;
}

/**
 * Contenedor de los dashboards. Es un Server Component: la interactividad
 * (menú móvil, cambio de tema, menú de usuario, enlace activo) la delega a
 * sus componentes hijos de cliente.
 */
export async function AppShell({ role, user, children }: AppShellProps) {
  const roleLabel = ROLE_LABELS[role];
  // Preferencia de sidebar colapsado (la escribe DesktopSidebar en una cookie)
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "1";

  return (
    <div className="flex min-h-svh">
      {/* Enlace oculto que aparece al recibir foco con Tab: permite a usuarios
          de teclado y lectores de pantalla saltarse el menú lateral. */}
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Saltar al contenido
      </a>
      {/* Sidebar fijo de escritorio (≥ 1024px), colapsable a solo íconos */}
      <DesktopSidebar role={role} initialCollapsed={collapsed} />

      {/* Columna principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur sm:px-6 print:hidden">
          {/* Botón de menú hamburguesa (solo móvil) */}
          <MobileNav role={role} />
          {/* Con varios roles (p. ej. profesor + admin) el portal se cambia aquí, a la vista;
              con un solo rol basta una insignia que indica en qué portal está */}
          {user.roles.length > 1 ? (
            <nav aria-label="Cambiar de portal" className="flex rounded-lg bg-muted p-0.5 text-xs font-medium">
              {user.roles.map((r) => (
                <Link
                  key={r}
                  href={dashboardPathFor(r)}
                  aria-current={r === role ? "page" : undefined}
                  className={cn(
                    "rounded-md px-2.5 py-1 transition-colors",
                    r === role ? "bg-background text-foreground ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {ROLE_LABELS[r]}
                </Link>
              ))}
            </nav>
          ) : (
            <Badge variant="secondary">Portal {roleLabel}</Badge>
          )}
          <div className="ml-auto flex items-center gap-1">
            {/* Búsqueda rápida (Ctrl+K / ⌘K) sobre todos los portales del usuario */}
            <CommandPalette roles={user.roles} />
            <ThemeToggle />
            <UserMenu user={user} activeRole={role} />
          </div>
        </header>

        {/* pb-28 en móvil: espacio para que la barra inferior no tape el final de la página */}
        <main id="contenido" tabIndex={-1} className="flex-1 outline-none px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pb-6 print:p-0">
          {/* Ancho máximo para que el contenido no se estire en monitores anchos */}
          <div className="mx-auto w-full max-w-6xl">
            {/* "Qué puedes hacer aquí" de la sección actual (se puede ocultar) */}
            <PageHelp role={role} />
            {/* Entrada suave del contenido en cada navegación */}
            <PageTransition>{children}</PageTransition>
          </div>
        </main>

        {/* Barra inferior con los destinos principales (solo < lg) */}
        <BottomNav role={role} />
        {/* Tutorial: se abre solo la primera vez en el inicio, o desde Guía / menú de usuario */}
        <GuidedTour role={role} />
      </div>
    </div>
  );
}
