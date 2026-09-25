/**
 * Fila de la lista de casos de problemáticas.
 *
 * Muestra la prioridad (con una barra de color), el folio, el título, el
 * área y el tema, el alumno relacionado, el responsable, la última
 * actividad, la fecha compromiso (en rojo si ya venció) y el estado.
 */
import Link from "next/link";
import { CalendarClock, User, UserX } from "lucide-react";

import { CasePriorityBadge, CaseStatusBadge } from "@/components/shared/status-badges";
import { CASE_CATEGORIES } from "@/config/cases";
import { formatDate, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AdminCaseView } from "@/services/admin";
import type { CasePriority } from "@/types/cases";

/** Color de la barra lateral según la prioridad. */
const PRIORITY_BAR: Record<CasePriority, string> = {
  urgente: "bg-destructive",
  alta: "bg-amber-500",
  media: "bg-sky-500",
  baja: "bg-muted-foreground/30",
};

/** Enlace de una fila completa hacia el detalle del caso. */
export function CaseRow({ view, now }: { view: AdminCaseView; now: Date }) {
  const { case: c, studentName, assigneeName, overdue } = view;
  return (
    <Link
      href={`/admin/problematicas/${c.id}`}
      className="flex gap-3 border-b px-2 py-3 transition-colors outline-none last:border-b-0 hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className={cn("w-1 shrink-0 rounded-full", c.status === "resuelto" ? "bg-emerald-500/40" : PRIORITY_BAR[c.priority])} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground">{c.id}</span>
          <CasePriorityBadge priority={c.priority} />
          <CaseStatusBadge status={c.status} />
        </div>
        <p className="mt-1 truncate font-medium">{c.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {CASE_CATEGORIES[c.category].title} · {c.topic}
          {studentName && ` · ${studentName}`}
        </p>
      </div>
      <div className="hidden shrink-0 flex-col items-end gap-1 text-xs text-muted-foreground sm:flex">
        <span className="flex items-center gap-1">
          {assigneeName ? <User className="size-3" aria-hidden /> : <UserX className="size-3" aria-hidden />}
          {assigneeName ?? "Sin asignar"}
        </span>
        {c.dueAt && c.status !== "resuelto" && (
          <span className={cn("flex items-center gap-1", overdue && "font-medium text-destructive")}>
            <CalendarClock className="size-3" aria-hidden />
            {overdue ? "Venció" : "Compromiso"} {formatDate(c.dueAt)}
          </span>
        )}
        <span>Actividad {formatRelative(c.updatedAt, now)}</span>
      </div>
    </Link>
  );
}
