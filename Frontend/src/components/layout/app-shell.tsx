/**
 * Estructura visual compartida por los tres dashboards (alumno, profesor,
 * administrativo):
 *
 *   ┌──────────┬──────────────────────────────┐
 *   │          │ Encabezado (título + usuario)│
 *   │ Sidebar  ├──────────────────────────────┤
 *   │ (lg+)    │ Contenido de la página       │
 *   └──────────┴──────────────────────────────┘
 *
 * Cada rol la usa desde su propio `layout.tsx`, pasando su `role`; los
 * componentes de navegación obtienen el menú de `config/navigation.ts`.
 */
import { BrandLogo } from "@/components/layout/brand-logo";
import { MobileNav } from "@/components/layout/mobile-nav";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import { Badge } from "@/components/ui/badge";
import { siteConfig } from "@/config/site";
import { ROLE_LABELS, type Role } from "@/types/roles";

interface AppShellProps {
  /** Rol cuya navegación y etiqueta se mostrarán. */
  role: Role;
  /**
   * Nombre del usuario mostrado en el menú de usuario (y sus iniciales en el
   * avatar). Si no se proporciona, se usa un nombre genérico por defecto.
   */
  userName?: string;
  children: React.ReactNode;
}

/**
 * Contenedor de los dashboards. Es un Server Component: la interactividad
 * (menú móvil, cambio de tema, menú de usuario, enlace activo) la delega a
 * sus componentes hijos de cliente.
 */
export function AppShell({ role, userName = "Usuario de prueba", children }: AppShellProps) {
  const roleLabel = ROLE_LABELS[role];

  return (
    <div className="flex min-h-svh">
      {/* Sidebar fijo: solo visible en pantallas grandes (≥ 1024px) */}
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col border-r bg-sidebar lg:flex">
        <div className="flex h-16 items-center border-b px-5">
          <BrandLogo showSubtitle />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-5">
          <SidebarNav role={role} />
        </div>
        {/* Pie del sidebar con el nombre de la institución */}
        <p className="border-t px-5 py-3 text-xs text-muted-foreground">{siteConfig.institution}</p>
      </aside>

      {/* Columna principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur sm:px-6">
          {/* Botón de menú hamburguesa (solo móvil) */}
          <MobileNav role={role} />
          {/* Insignia que indica en qué portal (rol) se encuentra el usuario */}
          <Badge variant="secondary">Portal {roleLabel}</Badge>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <UserMenu name={userName} roleLabel={roleLabel} />
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {/* Ancho máximo para que el contenido no se estire en monitores anchos */}
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
