"use client";

/**
 * Menú de navegación para pantallas pequeñas.
 *
 * En móviles el sidebar se oculta; este botón (visible solo < lg) abre un
 * panel deslizable desde la izquierda con los mismos enlaces. El estado
 * `open` es controlado para poder cerrarlo al elegir una opción.
 */
import { useState } from "react";
import { Menu } from "lucide-react";

import { BrandLogo } from "@/components/layout/brand-logo";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { Role } from "@/types/roles";

/**
 * Botón hamburguesa y panel lateral con el menú del rol. El estado `open`
 * controla el panel: el botón lo abre y `SidebarNav` lo cierra mediante
 * `onNavigate` al elegir un enlace.
 */
export function MobileNav({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {/* Base UI usa la prop `render` (en lugar de `asChild`) para reutilizar nuestro Button */}
      <SheetTrigger
        render={<Button variant="outline" className="lg:hidden" aria-label="Abrir menú" data-tour="menu-movil" />}
      >
        {/* Con texto visible: "Menú" se entiende mejor que el ícono de tres líneas solo */}
        <Menu />
        Menú
      </SheetTrigger>
      <SheetContent side="left" className="w-72 bg-sidebar p-0 text-sidebar-foreground">
        <SheetHeader className="border-b">
          {/* El título es requerido por accesibilidad; mostramos el logo dentro */}
          <SheetTitle>
            <BrandLogo showSubtitle />
          </SheetTitle>
        </SheetHeader>
        <div className="overflow-y-auto px-3 pb-6">
          <SidebarNav role={role} onNavigate={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
