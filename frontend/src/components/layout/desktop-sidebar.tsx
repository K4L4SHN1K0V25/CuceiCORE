"use client";

/**
 * Sidebar fijo de escritorio (≥ lg) que se puede colapsar a solo íconos.
 *
 * La preferencia se guarda en la cookie `SIDEBAR_COOKIE` (y no en
 * localStorage) para que `AppShell`, que es Server Component, la lea y pinte
 * el ancho correcto desde el primer render, sin parpadeo al hidratar.
 */
import { useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

import { BrandLogo } from "@/components/layout/brand-logo";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { Button } from "@/components/ui/button";
import { SIDEBAR_COOKIE } from "@/config/navigation";
import { cn } from "@/lib/utils";
import type { Role } from "@/types/roles";

interface DesktopSidebarProps {
  role: Role;
  /** Estado inicial leído de la cookie por el servidor. */
  initialCollapsed: boolean;
}

export function DesktopSidebar({ role, initialCollapsed }: DesktopSidebarProps) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  /** Alterna el modo y lo recuerda un año en la cookie. */
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  };

  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <aside
      data-tour="menu"
      className={cn(
        // Sigue al tema: gris azulado en claro, azul marino de marca en oscuro (tokens `sidebar-*`)
        "sticky top-0 hidden h-svh shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground transition-[width] duration-200 lg:flex print:hidden",
        collapsed ? "w-16" : "w-64",
      )}
    >
      {/* Compacto: solo el ícono del logo (se oculta el texto) */}
      <div className={cn("flex h-16 items-center border-b", collapsed ? "justify-center" : "px-5")}>
        <BrandLogo showSubtitle className={cn(collapsed && "[&>span:last-child]:hidden")} />
      </div>
      <div className={cn("flex-1 overflow-y-auto py-5", collapsed ? "px-2" : "px-3")}>
        <SidebarNav role={role} collapsed={collapsed} />
      </div>
      {/* Pie: botón para colapsar/expandir y, expandido, el nombre de la institución */}
      <div className={cn("flex items-center gap-2 border-t py-2", collapsed ? "justify-center" : "pr-2 pl-5")}>
        {/* Expandido, el botón dice lo que hace; compacto, solo el ícono (con aria-label) */}
        <Button
          variant="ghost"
          size={collapsed ? "icon-sm" : "sm"}
          onClick={toggle}
          aria-label={collapsed ? "Expandir menú lateral" : "Contraer menú lateral"}
          aria-expanded={!collapsed}
          className={cn(!collapsed && "flex-1 justify-start text-muted-foreground")}
        >
          <Icon />
          {!collapsed && "Contraer menú"}
        </Button>
      </div>
    </aside>
  );
}
