"use client";

/**
 * Columna de la bandeja de solicitudes (igual al mockup "Solicitudes"),
 * estilo lista de Mail:
 *  - Título grande y campo de búsqueda "Folio, alumno o trámite" que filtra
 *    al instante (sin recargar).
 *  - Cada fila: punto azul si nadie la ha tomado, nombre del alumno, fecha,
 *    trámite y "folio · estado". La seleccionada va rellena del color primario.
 * Los enlaces conservan el filtro activo (`?filtro=`, `?tipo=`, `?categoria=`).
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { Inbox, Search } from "lucide-react";

import { EmptyNote } from "@/components/portal/ui/primitives";
import { cn } from "@/lib/utils";

/** Datos mínimos de una solicitud para la lista (serializables desde el servidor). */
export interface InboxItem {
  id: string;
  studentName: string;
  studentCode: string;
  typeTitle: string;
  statusLabel: string;
  /** Fecha corta ("30 sep"). */
  date: string;
  /** Enviada y sin tomar: lleva el punto azul. */
  unread: boolean;
  overdue: boolean;
}

interface RequestsInboxProps {
  title: string;
  items: InboxItem[];
  selectedId?: string;
  /** Consulta a conservar en los enlaces ("?filtro=vencer"). */
  query: string;
  /** Pastilla del filtro activo con su enlace para quitarlo. */
  activeFilter?: { label: string; clearHref: string };
}

/** Quita acentos y pasa a minúsculas ("Hernández" = "hernandez"). */
const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function RequestsInbox({ title, items, selectedId, query, activeFilter }: RequestsInboxProps) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const needle = normalize(q.trim());
    if (!needle) return items;
    return items.filter((i) => [i.id, i.studentName, i.studentCode, i.typeTitle].some((f) => normalize(f).includes(needle)));
  }, [items, q]);

  return (
    <section aria-label="Bandeja de solicitudes" className="flex min-h-0 flex-col">
      <div className="flex flex-col gap-3 px-4 pt-[22px] pb-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="text-[26px] leading-tight font-bold tracking-[-0.02em]">{title}</h1>
          <span className="text-[13px] text-muted-foreground tabular-nums">{items.length}</span>
        </div>
        <label className="flex h-8 items-center gap-2 rounded-[9px] bg-foreground/[0.06] px-2.5 text-[13px] text-muted-foreground focus-within:ring-2 focus-within:ring-ring/50">
          <Search className="size-3.5 shrink-0" aria-hidden />
          <span className="sr-only">Buscar solicitudes</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Folio, alumno o trámite"
            className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
          />
        </label>
        {activeFilter && (
          <Link href={activeFilter.clearHref} className="st-press w-fit rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            {activeFilter.label} ✕
          </Link>
        )}
      </div>

      {shown.length === 0 ? (
        <EmptyNote icon={Inbox} title={q ? "Sin resultados" : "Bandeja vacía"} description={q ? "Prueba con otro folio o nombre." : "No hay solicitudes en este filtro."} />
      ) : (
        <ul className="st-stagger flex flex-col gap-0.5 overflow-y-auto px-2 pb-4">
          {shown.map((i) => {
            const selected = i.id === selectedId;
            return (
              <li key={i.id}>
                <Link
                  href={`/admin/solicitudes/${i.id}${query}`}
                  aria-current={selected ? "true" : undefined}
                  className={cn(
                    "flex flex-col gap-[3px] rounded-[10px] px-3.5 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                    selected ? "bg-primary text-primary-foreground" : "hover:bg-foreground/[0.04] active:bg-foreground/[0.07]",
                  )}
                >
                  <span className="flex items-center gap-2">
                    {/* Punto azul: enviada y sin tomar */}
                    <span aria-hidden className={cn("size-2 shrink-0 rounded-full", i.unread ? (selected ? "bg-primary-foreground" : "bg-primary") : "bg-transparent")} />
                    {i.unread && <span className="sr-only">Sin tomar:</span>}
                    <span className="flex-1 truncate text-sm font-semibold">{i.studentName}</span>
                    <span className={cn("text-xs tabular-nums", selected ? "text-primary-foreground/85" : "text-muted-foreground")}>{i.date}</span>
                  </span>
                  <span className="truncate pl-4 text-[13px]">{i.typeTitle}</span>
                  <span className={cn("pl-4 text-xs tabular-nums", selected ? "text-primary-foreground/85" : "text-muted-foreground")}>
                    {i.id} · {i.statusLabel}
                    {i.overdue && <span className={cn("font-semibold", !selected && "text-destructive")}> · fuera de plazo</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
