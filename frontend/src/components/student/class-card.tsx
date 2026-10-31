/**
 * Tarjeta de una clase en "Mis clases" (estilo Apple).
 *
 * Arriba, una franja con el color de la materia y su insignia; luego el nombre
 * como protagonista, profesor y datos del grupo. Al pie, la siguiente entrega
 * y el promedio actual en cifra grande. Se eleva al pasar el cursor y se
 * hunde al presionar. Toda la tarjeta es un enlace.
 */
import Link from "next/link";

import { Chip, CourseBadge } from "@/components/portal/ui/primitives";
import { CLASS_COLORS } from "@/config/class-colors";
import { formatGrade } from "@/lib/format";
import { cn } from "@/lib/utils";
import { dueLabel } from "@/components/student/task-list-item";
import type { StudentClassView } from "@/services/student";

interface ClassCardProps {
  view: StudentClassView;
  /** Momento de referencia para la fecha de la siguiente entrega. */
  now: Date;
}

/** Tarjeta enlazada a `/alumno/clases/[NRC]`. */
export function ClassCard({ view, now }: ClassCardProps) {
  const { group, course, grades, actionableCount, nextTask } = view;
  const colors = CLASS_COLORS[group.lms.color];

  return (
    <Link
      href={`/alumno/clases/${group.id}`}
      className="st-surface st-lift st-press-lg group flex min-w-0 flex-col overflow-hidden outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {/* Franja de color de la materia: la identifica igual que en el horario */}
      <span aria-hidden className={cn("h-1.5", colors.cover)} />
      <span className="flex flex-1 flex-col gap-1 p-5">
        <span className="mb-3 flex items-start justify-between gap-3">
          <CourseBadge name={course.name} color={group.lms.color} size="lg" />
          {actionableCount > 0 ? <Chip tone="amber">{actionableCount} por entregar</Chip> : <Chip tone="green">Al día</Chip>}
        </span>
        <span className="line-clamp-2 text-[17px] leading-snug font-semibold tracking-[-0.01em]">{course.name}</span>
        <span className="truncate text-[13px] text-muted-foreground" title={group.professorName}>
          {group.professorName}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {course.key} · {group.section} · NRC {group.id}
        </span>
      </span>
      <span className="flex items-end justify-between gap-3 border-t border-border px-5 py-4">
        <span className="min-w-0 text-[13px] text-muted-foreground">
          {nextTask ? (
            <>
              <span className="line-clamp-1 font-medium text-foreground">{nextTask.task.title}</span>
              {dueLabel(nextTask.task.dueAt, now)}
            </>
          ) : (
            "Sin entregas próximas"
          )}
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-[11px] text-muted-foreground">Promedio</span>
          <span className="text-[26px] leading-none font-bold tracking-[-0.025em] tabular-nums">{formatGrade(grades.currentAverage)}</span>
        </span>
      </span>
    </Link>
  );
}
