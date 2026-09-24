"use client";

/**
 * Lista de enlaces del menú lateral.
 *
 * Es un Client Component porque necesita `usePathname()` para resaltar el
 * enlace activo. Se reutiliza tanto en el sidebar de escritorio como dentro
 * del panel deslizable (Sheet) en móviles.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";

import { NAVIGATION } from "@/config/navigation";
import { cn } from "@/lib/utils";
import type { Role } from "@/types/roles";

interface SidebarNavProps {
  /**
   * Rol cuyo menú se muestra. Se recibe el rol (y no las secciones ya
   * resueltas) porque los íconos son componentes/funciones y React no permite
   * pasarlos como props desde un Server Component a un Client Component.
   */
  role: Role;
  /** Callback opcional al hacer clic (el menú móvil lo usa para cerrarse). */
  onNavigate?: () => void;
}

/**
 * Pinta las secciones del menú del rol; cada enlace se resalta cuando
 * `isActive` detecta que corresponde a la ruta actual.
 */
export function SidebarNav({ role, onNavigate }: SidebarNavProps) {
  const pathname = usePathname();
  const sections = NAVIGATION[role];

  /**
   * Un enlace está activo si coincide exactamente con la ruta actual o si la
   * ruta actual es una subruta suya. La raíz de cada rol (p. ej. "/alumno")
   * solo se marca con coincidencia exacta; de lo contrario "Inicio" quedaría
   * resaltado en todas las subpáginas.
   */
  const isActive = (href: string) => {
    const isRoleRoot = href.split("/").filter(Boolean).length === 1;
    return isRoleRoot ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <nav className="flex flex-col gap-5" aria-label="Navegación principal">
      {sections.map((section, index) => (
        <div key={section.label ?? index} className="flex flex-col gap-1">
          {section.label && (
            <p className="px-3 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {section.label}
            </p>
          )}
          {section.items.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-sidebar-primary text-sidebar-primary-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                {item.title}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
