"use client";

/**
 * Navegación de los portales con diseño estilo Apple (barra lateral de macOS).
 *
 * Filas compactas de una línea con ícono en azul; el destino activo es una
 * píldora rellena del color primario. Las secciones llevan un rótulo pequeño
 * y gris. `badges` pinta contadores junto a un destino (p. ej. pendientes del
 * alumno, solicitudes por atender del administrativo) y `extra` agrega una
 * sección de accesos con punto de color (los filtros del administrativo).
 * La usan el sidebar de escritorio y el panel del menú móvil.
 */
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { isNavActive } from "@/components/layout/sidebar-nav";
import { NAVIGATION } from "@/config/navigation";
import { cn } from "@/lib/utils";
import type { Role } from "@/types/roles";

/** Acceso extra con punto de color (p. ej. "Por vencer" → /admin/solicitudes?filtro=vencer). */
export interface NavShortcut {
  href: string;
  label: string;
  /** Clase del punto de color. */
  dot: string;
}

export interface PortalNavProps {
  role: Role;
  /** Contador por ruta del menú (solo se muestra si es mayor a 0). */
  badges?: Record<string, number>;
  /** Sección extra de accesos, con su rótulo. */
  extra?: { label: string; items: NavShortcut[] };
  /** Se llama al elegir un destino (el menú móvil lo usa para cerrarse). */
  onNavigate?: () => void;
}

/** Fila del menú (destino principal o acceso extra). */
const ROW = "st-press flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] outline-none focus-visible:ring-2 focus-visible:ring-ring/60";

export function PortalNav({ role, badges = {}, extra, onNavigate }: PortalNavProps) {
  const pathname = usePathname();
  const search = useSearchParams();

  /** Un acceso extra está activo si su ruta y su consulta coinciden con la actual. */
  const shortcutActive = (href: string) => {
    const url = new URL(href, "http://x");
    return url.pathname === pathname && [...url.searchParams].every(([k, v]) => search.get(k) === v);
  };
  const anyShortcut = extra?.items.some((s) => shortcutActive(s.href)) ?? false;

  return (
    <nav aria-label="Navegación principal" className="flex flex-col gap-0.5">
      {NAVIGATION[role].map((section, index) => (
        <div key={section.label ?? index} className="flex flex-col gap-0.5">
          {section.label && <p className="px-2.5 pt-4 pb-1 text-[11px] font-semibold text-muted-foreground">{section.label}</p>}
          {section.items.map(({ href, title, icon: Icon }) => {
            // Con un filtro activo, el destino base no se marca: la píldora la lleva el filtro
            const active = isNavActive(pathname, href) && !anyShortcut;
            const count = badges[href] ?? 0;
            return (
              <Link
                prefetch={false}
                key={href}
                href={href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                data-tour={`nav:${href}`}
                className={cn(ROW, active ? "bg-primary font-medium text-primary-foreground" : "text-foreground hover:bg-foreground/5")}
              >
                <Icon className={cn("size-4 shrink-0", active ? "text-current" : "text-primary")} strokeWidth={1.9} aria-hidden />
                <span className="truncate">{title}</span>
                {/* Contador, como los globos de las apps de Apple */}
                {count > 0 && (
                  <span className={cn("ml-auto rounded-full px-1.5 text-[11px] font-semibold tabular-nums", active ? "bg-white/25" : "bg-primary/12 text-primary")}>
                    {count}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}

      {extra && (
        <div className="flex flex-col gap-0.5">
          <p className="px-2.5 pt-4 pb-1 text-[11px] font-semibold text-muted-foreground">{extra.label}</p>
          {extra.items.map(({ href, label, dot }) => {
            const active = shortcutActive(href);
            return (
              <Link
                prefetch={false}
                key={href}
                href={href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(ROW, active ? "bg-primary font-medium text-primary-foreground" : "text-foreground hover:bg-foreground/5")}
              >
                <span aria-hidden className={cn("ml-1 size-2 shrink-0 rounded-full", active ? "bg-current" : dot)} />
                <span className="truncate">{label}</span>
                {badges[href] ? <span className="ml-auto text-[11px] font-semibold tabular-nums opacity-80">{badges[href]}</span> : null}
              </Link>
            );
          })}
        </div>
      )}
    </nav>
  );
}
