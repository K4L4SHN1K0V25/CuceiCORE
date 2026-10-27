/**
 * Tarjeta de una clase en el listado "Mis clases" (estilo Classroom).
 *
 * Muestra una portada de color con el nombre de la materia, el profesor y el
 * grupo; debajo, el promedio actual, la cantidad de pendientes y la próxima
 * entrega. Toda la tarjeta es un enlace al detalle de la clase.
 */
import Link from "next/link";
import { CalendarClock, CircleAlert } from "lucide-react";

import { Card } from "@/components/ui/card";
import { CLASS_COLORS } from "@/config/class-colors";
import { formatGrade, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { StudentClassView } from "@/services/student";

interface ClassCardProps {
  view: StudentClassView;
  /** Momento de referencia para calcular "vence en X días". */
  now: Date;
}

/** Tarjeta enlazada a `/alumno/clases/[NRC]`. */
export function ClassCard({ view, now }: ClassCardProps) {
  const { group, course, grades, actionableCount, nextTask } = view;
  const colors = CLASS_COLORS[group.lms.color];

  return (
    <Link
      href={`/alumno/clases/${group.id}`}
      className="group min-w-0 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {/* Franja superior + encabezado teñido con el color de la materia; al pasar el cursor la
          tarjeta se eleva 2px y el borde toma el azul primario */}
      <Card className={cn("h-full gap-0 border-t-4 py-0 transition group-hover:-translate-y-0.5 group-hover:shadow-lg group-hover:shadow-primary/10 group-hover:ring-primary/40", colors.border)}>
        <div className={cn("flex flex-col gap-1 border-b p-4", colors.tint)}>
          <p className="line-clamp-2 font-heading text-lg leading-tight font-semibold group-hover:underline">{course.name}</p>
          <p className="font-mono text-xs text-muted-foreground">
            {course.key} · {group.section} · NRC {group.id}
          </p>
          <p className="truncate text-sm" title={group.professorName}>{group.professorName}</p>
        </div>

        {/* Resumen del alumno en la clase */}
        <div className="flex flex-1 flex-col gap-3 p-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Promedio actual</span>
            <span className="font-semibold tabular-nums">{formatGrade(grades.currentAverage)}</span>
          </div>
          {actionableCount > 0 && (
            <p className="flex items-center gap-1.5 text-destructive">
              <CircleAlert className="size-4" aria-hidden />
              {actionableCount} {actionableCount === 1 ? "actividad por entregar" : "actividades por entregar"}
            </p>
          )}
          {nextTask ? (
            <p className="mt-auto flex items-start gap-1.5 text-muted-foreground">
              <CalendarClock className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                <span className="text-foreground">{nextTask.task.title}</span> · vence{" "}
                {formatRelative(nextTask.task.dueAt, now)}
              </span>
            </p>
          ) : (
            <p className="mt-auto text-muted-foreground">Sin entregas próximas.</p>
          )}
        </div>
      </Card>
    </Link>
  );
}
