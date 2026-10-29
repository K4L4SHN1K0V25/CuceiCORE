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

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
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
  /** Modo compacto del sidebar de escritorio: solo íconos, con el título en un tooltip. */
  collapsed?: boolean;
}

/**
 * Un enlace está activo si coincide exactamente con la ruta actual o si la
 * ruta actual es una subruta suya. La raíz de cada rol (p. ej. "/alumno")
 * solo se marca con coincidencia exacta; de lo contrario "Inicio" quedaría
 * resaltado en todas las subpáginas. La comparte la barra inferior móvil.
 */
export function isNavActive(pathname: string, href: string) {
  const isRoleRoot = href.split("/").filter(Boolean).length === 1;
  return isRoleRoot ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Pinta las secciones del menú del rol; cada enlace se resalta cuando
 * `isNavActive` detecta que corresponde a la ruta actual.
 */
export function SidebarNav({ role, onNavigate, collapsed = false }: SidebarNavProps) {
  const pathname = usePathname();
  const sections = NAVIGATION[role];
  const isActive = (href: string) => isNavActive(pathname, href);

  return (
    <nav className="flex flex-col gap-5" aria-label="Navegación principal">
      {sections.map((section, index) => (
        <div key={section.label ?? index} className="flex flex-col gap-1">
          {/* Compacto: el encabezado de sección se vuelve una línea divisoria */}
          {section.label &&
            (collapsed ? (
              <hr className="mx-2 mb-1" />
            ) : (
              <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">
                {section.label}
              </p>
            ))}
          {section.items.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            const link = (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                data-tour={`nav:${item.href}`}
                className={cn(
                  // Activo: línea de 2px a la izquierda + negritas (como un índice), sin pastilla rellena.
                  // Ícono de 20px y texto de ~15px para leer el menú sin esfuerzo
                  "relative flex items-start gap-3 rounded-md px-3 py-2 text-[0.95rem] transition-colors",
                  collapsed && "items-center justify-center px-0 py-2.5",
                  active
                    ? "bg-sidebar-accent font-semibold text-sidebar-foreground before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-sidebar-primary"
                    : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground",
                )}
              >
                <Icon className={cn("size-5 shrink-0", !collapsed && "mt-0.5")} aria-hidden />
                {/* sr-only en modo compacto: el lector de pantalla sigue leyendo el nombre */}
                <span className={cn("flex min-w-0 flex-col", collapsed && "sr-only")}>
                  {item.title}
                  {/* Descripción corta: qué hay en la sección, para no tener que adivinarlo */}
                  <span className="text-xs font-normal text-sidebar-foreground/70">{item.description}</span>
                </span>
              </Link>
            );
            if (!collapsed) return link;
            // `render` hace que el propio enlace sea el disparador del tooltip
            return (
              <Tooltip key={item.href}>
                <TooltipTrigger render={link} />
                <TooltipContent side="right" className="flex flex-col items-start">
                  <span className="font-medium">{item.title}</span>
                  <span className="opacity-80">{item.description}</span>
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
