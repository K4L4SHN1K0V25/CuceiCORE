"use client";

/**
 * Menú completo del portal en móvil: un botón con el ícono de menú abre un
 * panel lateral con la misma navegación del sidebar de escritorio. La barra
 * inferior solo lleva los destinos principales; aquí está todo lo demás.
 */
import { useState } from "react";
import { Menu } from "lucide-react";

import { LionMark } from "@/components/brand/lion-mark";
import { PortalNav, type PortalNavProps } from "@/components/portal/portal-nav";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export function PortalMobileMenu(props: Omit<PortalNavProps, "onNavigate">) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {/* Base UI usa `render` para reutilizar nuestro botón como disparador */}
      <SheetTrigger
        render={
          <button
            type="button"
            className="st-press -ml-1.5 flex size-10 items-center justify-center rounded-full text-foreground hover:bg-foreground/5 lg:hidden"
            aria-label="Abrir menú"
            data-tour="menu-movil"
          />
        }
      >
        <Menu className="size-5" aria-hidden />
      </SheetTrigger>
      <SheetContent side="left" className="st-material w-72 gap-0 border-r-0 bg-[var(--st-sidebar)] p-0">
        <SheetHeader className="px-5 pt-5 pb-1">
          {/* El título es obligatorio para lectores de pantalla; muestra la marca */}
          <SheetTitle className="flex items-center gap-2.5 text-[15px] font-semibold">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#0b1e3f]">
              <LionMark className="size-5" />
            </span>
            CuceiCORE
          </SheetTitle>
        </SheetHeader>
        <div className="overflow-y-auto px-3 pb-8">
          <PortalNav {...props} onNavigate={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
