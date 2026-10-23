"use client";

/**
 * Barra de navegación inferior para móviles (< lg), estilo app.
 *
 * Muestra los destinos principales del rol (`MOBILE_TABS`) al alcance del
 * pulgar; el resto del menú sigue en el botón hamburguesa del encabezado.
 * Es Client Component porque usa `usePathname()` para marcar el destino activo.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";

import { isNavActive } from "@/components/layout/sidebar-nav";
import { MOBILE_TABS, NAVIGATION } from "@/config/navigation";
import { cn } from "@/lib/utils";
import type { Role } from "@/types/roles";

export function BottomNav({ role }: { role: Role }) {
  const pathname = usePathname();
  // Busca cada ruta de MOBILE_TABS en el menú del rol para reutilizar su ícono.
  const items = NAVIGATION[role].flatMap((s) => s.items);
  const tabs = MOBILE_TABS[role].map((tab) => ({ ...tab, icon: items.find((i) => i.href === tab.href)!.icon }));

  return (
    <nav
      aria-label="Navegación principal (móvil)"
      // pb con safe-area: deja libre la barra de gestos del iPhone
      className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden print:hidden"
    >
      <ul className="flex">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = isNavActive(pathname, href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {/* Activo: línea superior en el color primario (mismo lenguaje que el sidebar) */}
                <span aria-hidden className={cn("absolute inset-x-4 top-0 h-0.5 rounded-full", active ? "bg-primary" : "bg-transparent")} />
                <Icon className="size-5" aria-hidden />
                <span className="max-w-full truncate px-1">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
