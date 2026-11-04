"use client";

/**
 * Pestañas tipo píldora de la sección Trámites del alumno (igual al mockup).
 *
 * Son enlaces a cada página; la activa se rellena en tinta oscura y las demás
 * son píldoras blancas con contorno fino. "Mis solicitudes" lleva cuántas
 * siguen abiertas. En móvil la fila se desplaza en horizontal.
 * Client Component: usa la ruta y `?tipo=` para saber cuál está activa.
 */
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { INQUIRY_TYPES } from "@/config/request-types";
import { cn } from "@/lib/utils";

/** Destinos de la sección; `match` decide cuándo está activa cada píldora. */
const TABS: { href: string; label: string; match: (path: string, tipo: string | null) => boolean }[] = [
  { href: "/alumno/tramites/documentos", label: "Documentos", match: (p) => p.startsWith("/alumno/tramites/documentos") },
  {
    href: "/alumno/tramites/aclaraciones",
    label: "Aclaraciones",
    match: (p, tipo) => p.startsWith("/alumno/tramites/aclaraciones") || (p.startsWith("/alumno/tramites/nuevo") && INQUIRY_TYPES.some((t) => t === tipo)),
  },
  { href: "/alumno/tramites/articulos", label: "Artículos", match: (p) => p.startsWith("/alumno/tramites/articulos") },
  { href: "/alumno/tramites/credencial", label: "Credencial", match: (p) => p.startsWith("/alumno/tramites/credencial") },
  {
    href: "/alumno/tramites/nuevo?tipo=alta-materia",
    label: "Altas y bajas",
    match: (p, tipo) => p.startsWith("/alumno/tramites/nuevo") && (tipo === "alta-materia" || tipo === "baja-materia"),
  },
  { href: "/alumno/tramites", label: "Mis solicitudes", match: (p) => p === "/alumno/tramites" || /^\/alumno\/tramites\/TR-/.test(p) },
];

export function TramitesNav({ openCount }: { openCount?: number }) {
  const pathname = usePathname();
  const tipo = useSearchParams().get("tipo");

  return (
    <nav aria-label="Secciones de trámites" className="-mx-4 mb-5 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0.5">
      <ul className="flex w-max gap-2">
        {TABS.map(({ href, label, match }) => {
          const active = match(pathname, tipo);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "st-press flex h-[34px] items-center gap-2 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap",
                  active ? "bg-[var(--st-ink)] text-background" : "bg-card text-foreground shadow-[0_0_0_0.5px_var(--border)] hover:bg-foreground/[0.04]",
                )}
              >
                {label}
                {href === "/alumno/tramites" && !!openCount && (
                  <span className={cn("rounded-full px-1.5 text-[11px] font-semibold tabular-nums", active ? "bg-background/20" : "bg-foreground/[0.08]")}>
                    {openCount}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
