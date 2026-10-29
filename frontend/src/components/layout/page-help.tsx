"use client";

/**
 * Recuadro "Qué puedes hacer aquí" arriba de cada sección.
 *
 * Toma la ayuda de la entrada del menú que corresponde a la ruta actual
 * (`config/navigation.ts`), así cada página explica en 2-4 acciones para qué
 * sirve. Se puede ocultar (se recuerda por sección en este navegador) y
 * volver a mostrar con el botón pequeño que queda en su lugar.
 */
import { usePathname } from "next/navigation";
import { CircleHelp, Lightbulb, X } from "lucide-react";

import { isNavActive } from "@/components/layout/sidebar-nav";
import { Button } from "@/components/ui/button";
import { NAVIGATION } from "@/config/navigation";
import { useLocalFlag } from "@/lib/use-local-flag";
import type { Role } from "@/types/roles";

export function PageHelp({ role }: { role: Role }) {
  const pathname = usePathname();
  // La entrada más específica que coincide (p. ej. "Trámites" para /alumno/tramites/nuevo).
  const item = NAVIGATION[role]
    .flatMap((section) => section.items)
    .filter((i) => isNavActive(pathname, i.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const [hidden, setHidden] = useLocalFlag(`ayuda-oculta:${item?.href ?? ""}`);

  if (!item) return null;

  if (hidden) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="mb-3 -ml-2 text-muted-foreground print:hidden"
        onClick={() => setHidden(false)}
        data-tour="ayuda"
      >
        <CircleHelp /> ¿Qué puedo hacer aquí?
      </Button>
    );
  }

  return (
    <aside
      data-tour="ayuda"
      aria-label="Qué puedes hacer aquí"
      className="mb-5 flex gap-3 rounded-lg border border-primary/25 bg-primary/5 p-4 print:hidden"
    >
      <Lightbulb className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-medium">Qué puedes hacer en {item.title}</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
          {item.help.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
      <Button variant="ghost" size="sm" className="shrink-0 text-muted-foreground" onClick={() => setHidden(true)}>
        <X /> Ocultar
      </Button>
    </aside>
  );
}
