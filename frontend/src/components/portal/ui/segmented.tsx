"use client";

/**
 * Control segmentado estilo iOS sobre las pestañas de Base UI.
 *
 * Pista gris con las opciones; la activa se marca con una pastilla blanca que
 * se desliza con resorte hasta la opción elegida (`Tabs.Indicator` expone su
 * posición en variables CSS, ver `.st-seg-indicator` en globals.css). Cada
 * `SegmentPanel` muestra su contenido cuando su opción está activa; los
 * paneles pueden venir renderizados desde el servidor.
 */
import { Tabs } from "@base-ui/react/tabs";

import { cn } from "@/lib/utils";

interface SegmentedProps {
  items: { value: string; label: string; count?: number }[];
  defaultValue: string;
  /** Etiqueta accesible del grupo de opciones. */
  label: string;
  children: React.ReactNode;
  className?: string;
}

export function Segmented({ items, defaultValue, label, children, className }: SegmentedProps) {
  return (
    <Tabs.Root defaultValue={defaultValue} className={cn("flex flex-col gap-4", className)}>
      {/* La pista se desplaza en horizontal si las opciones no caben (móvil) */}
      <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        <Tabs.List aria-label={label} className="relative inline-flex rounded-[10px] bg-foreground/[0.07] p-0.5">
          <Tabs.Indicator className="st-seg-indicator" />
          {items.map(({ value, label: text, count }) => (
            <Tabs.Tab
              key={value}
              value={value}
              className="relative z-10 flex h-8 items-center gap-1.5 rounded-[8px] px-4 text-[13px] font-medium whitespace-nowrap text-foreground/70 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 data-[active]:text-foreground"
            >
              {text}
              {count !== undefined && <span className="text-[11px] text-muted-foreground tabular-nums">{count}</span>}
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </div>
      {children}
    </Tabs.Root>
  );
}

/** Contenido de una opción del control segmentado; entra con un fundido corto. */
export function SegmentPanel({ value, children, className }: { value: string; children: React.ReactNode; className?: string }) {
  return (
    <Tabs.Panel value={value} className={cn("st-fade outline-none", className)}>
      {children}
    </Tabs.Panel>
  );
}
