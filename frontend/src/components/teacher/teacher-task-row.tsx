/**
 * Fila de una actividad en las listas del profesor ("Trabajo de clase" y
 * "Tareas"). Muestra la modalidad, el título, la fecha límite, la
 * ponderación y el avance: entregas recibidas (en línea) y calificaciones
 * asentadas. Enlaza a la lista de evaluación de la actividad.
 */
import Link from "next/link";
import { ClipboardList, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { CLASS_COLORS } from "@/config/class-colors";
import { formatDateTime, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TeacherTaskView } from "@/services/teacher";

interface TeacherTaskRowProps {
  view: TeacherTaskView;
  now: Date;
  /** Muestra la materia y la sección (listas con varios grupos). */
  showGroup?: boolean;
}

/** Enlace a `/profesor/clases/[NRC]/tareas/[id]` con el resumen de avance. */
export function TeacherTaskRow({ view, now, showGroup = false }: TeacherTaskRowProps) {
  const { task, group, course, studentCount, submittedCount, gradedCount, toReviewCount } = view;
  const Icon = task.mode === "presencial" ? Users : ClipboardList;
  const past = new Date(task.dueAt) < now;

  return (
    <Link
      href={`/profesor/clases/${group.id}/tareas/${task.id}`}
      className="flex items-center gap-3 rounded-lg px-3 py-3 transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {/* Ícono de la modalidad con el color de la materia, sin burbuja de fondo */}
      <span className={cn("flex w-5 shrink-0 justify-center", CLASS_COLORS[group.lms.color].accent)}>
        <Icon className="size-4" aria-hidden />
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{task.title}</p>
        <p className="truncate text-xs text-muted-foreground" title={formatDateTime(task.dueAt)}>
          {showGroup && `${course.name} · ${group.section} · `}
          {task.category} · {task.weight} % · {past ? "venció" : "vence"} {formatRelative(task.dueAt, now)}
        </p>
      </div>

      <div className="hidden shrink-0 flex-col items-end gap-0.5 text-xs text-muted-foreground tabular-nums sm:flex">
        {task.mode === "online" && (
          <span>
            {submittedCount}/{studentCount} entregas
          </span>
        )}
        <span>
          {gradedCount}/{studentCount} calificadas
        </span>
      </div>
      {toReviewCount > 0 && (
        <Badge className="shrink-0 border-transparent bg-amber-500/15 text-amber-800 tabular-nums dark:text-amber-300">
          {toReviewCount} por revisar
        </Badge>
      )}
    </Link>
  );
}
