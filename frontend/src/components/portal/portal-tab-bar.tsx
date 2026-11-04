"use client";

/**
 * Barra de pestañas inferior de los portales en móvil (estilo iOS).
 *
 * Material translúcido sobre el contenido, los destinos principales del rol
 * (`MOBILE_TABS`) con ícono y etiqueta; el activo se pinta del color primario
 * y su ícono se engrosa. Deja libre la barra de gestos del iPhone.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";

import { isNavActive } from "@/components/layout/sidebar-nav";
import { MOBILE_TABS, NAVIGATION } from "@/config/navigation";
import { cn } from "@/lib/utils";
import type { Role } from "@/types/roles";

export function PortalTabBar({ role }: { role: Role }) {
  const pathname = usePathname();
  // Reutiliza el ícono de cada destino del menú principal
  const items = NAVIGATION[role].flatMap((s) => s.items);
  const tabs = MOBILE_TABS[role].map((tab) => ({ ...tab, icon: items.find((i) => i.href === tab.href)!.icon }));

  return (
    <nav
      aria-label="Navegación principal (móvil)"
      className="st-material fixed inset-x-0 bottom-0 z-30 border-t border-border bg-[var(--st-bar)] pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
    >
      <ul className="flex px-1.5">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = isNavActive(pathname, href);
          return (
            <li key={href} className="flex-1">
              <Link
                prefetch={false}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "st-press flex h-[3.75rem] flex-col items-center justify-center gap-1 text-[10.5px] font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="size-6" strokeWidth={active ? 2.2 : 1.7} aria-hidden />
                <span className="max-w-full truncate px-1">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
