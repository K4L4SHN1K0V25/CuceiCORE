/**
 * Fila de una tarea en listas (pendientes, detalle de clase, inicio).
 *
 * Muestra un ícono según la modalidad, el título, la materia (opcional), la
 * fecha límite y el estado. Si la tarea está calificada, muestra la
 * calificación en lugar de la fecha relativa.
 */
import Link from "next/link";
import { ClipboardList, Users } from "lucide-react";

import { TaskStatusBadge } from "@/components/shared/status-badges";
import { CLASS_COLORS } from "@/config/class-colors";
import { formatDateTime, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { StudentTaskView } from "@/services/student";

interface TaskListItemProps {
  view: StudentTaskView;
  now: Date;
  /** Si es `true`, muestra el nombre de la materia (útil en listas de varias clases). */
  showCourse?: boolean;
}

/** Enlace a `/alumno/clases/[NRC]/tareas/[id]` con el resumen de la tarea. */
export function TaskListItem({ view, now, showCourse = false }: TaskListItemProps) {
  const { task, group, course, submission, status } = view;
  // Las presenciales llevan ícono de grupo; las en línea, de portapapeles.
  const Icon = task.mode === "presencial" ? Users : ClipboardList;

  return (
    <Link
      href={`/alumno/clases/${group.id}/tareas/${task.id}`}
      className="flex items-center gap-3 rounded-lg px-3 py-3 transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {/* Ícono de la modalidad con el color de la materia, sin burbuja de fondo */}
      <span className={cn("flex w-5 shrink-0 justify-center", CLASS_COLORS[group.lms.color].accent)}>
        <Icon className="size-4" aria-hidden />
      </span>

      <div className="min-w-0 flex-1">
        {/* Hasta dos líneas: en móvil una sola cortaba casi todos los títulos */}
        <p className="line-clamp-2 text-sm font-medium">{task.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {showCourse && <>{course.name} · </>}
          {task.category} · {task.weight}% · vence {formatDateTime(task.dueAt)}
        </p>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1">
        <TaskStatusBadge status={status} />
        {/* Calificación si existe; si no, tiempo restante para tareas pendientes */}
        {submission?.grade !== undefined ? (
          <span className="text-xs font-semibold tabular-nums">{submission.grade}/100</span>
        ) : status === "pendiente" ? (
          <span className="text-xs text-muted-foreground">{formatRelative(task.dueAt, now)}</span>
        ) : null}
      </div>
    </Link>
  );
}
