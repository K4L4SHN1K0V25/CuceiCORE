/**
 * Tarjeta de un grupo en "Mis clases" del profesor (estilo Classroom).
 *
 * Portada con el color de la clase, materia, sección y NRC; debajo, los
 * indicadores de seguimiento: alumnos, actividades, promedio del grupo y lo
 * que falta por calificar. Toda la tarjeta enlaza al aula del grupo.
 */
import Link from "next/link";
import { CircleAlert, ClipboardList, Users } from "lucide-react";

import { Card } from "@/components/ui/card";
import { CLASS_COLORS } from "@/config/class-colors";
import { formatGrade, WEEKDAY_NAMES } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TeacherClassView } from "@/services/teacher";

/** Tarjeta enlazada a `/profesor/clases/[NRC]`. */
export function TeacherClassCard({ view }: { view: TeacherClassView }) {
  const { group, course, studentCount, taskCount, totalWeight, toReviewCount, presencialPendingCount, groupAverage } = view;
  const pending = toReviewCount + presencialPendingCount;

  return (
    <Link href={`/profesor/clases/${group.id}`} className="group min-w-0 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      {/* Franja superior + encabezado teñido con el color de la materia; al pasar el cursor la
          tarjeta se eleva 2px y el borde toma el azul primario */}
      <Card className={cn("h-full gap-0 border-t-4 py-0 transition group-hover:-translate-y-0.5 group-hover:shadow-lg group-hover:shadow-primary/10 group-hover:ring-primary/40", CLASS_COLORS[group.lms.color].border)}>
        <div className={cn("flex flex-col gap-1 border-b p-4", CLASS_COLORS[group.lms.color].tint)}>
          <p className="line-clamp-2 font-heading text-lg leading-tight font-semibold group-hover:underline">{course.name}</p>
          <p className="font-mono text-xs text-muted-foreground">
            {course.key} · {group.section} · NRC {group.id}
          </p>
          {/* Días de clase abreviados: "Lun · Mié" */}
          <p className="truncate text-sm">
            {group.sessions.map((s) => WEEKDAY_NAMES[s.day].slice(0, 3)).join(" · ")} · {group.sessions[0]?.start}
          </p>
        </div>

        <div className="flex flex-1 flex-col gap-3 p-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Promedio del grupo</span>
            <span className="font-semibold tabular-nums">{formatGrade(groupAverage)}</span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Users className="size-4" aria-hidden /> {studentCount} alumnos
            </span>
            <span className="flex items-center gap-1.5">
              <ClipboardList className="size-4" aria-hidden /> {taskCount} actividades · {totalWeight} %
            </span>
          </div>
          {pending > 0 ? (
            <p className="mt-auto flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
              <CircleAlert className="size-4" aria-hidden />
              {pending} {pending === 1 ? "calificación pendiente" : "calificaciones pendientes"}
            </p>
          ) : (
            <p className="mt-auto text-muted-foreground">Todo calificado.</p>
          )}
        </div>
      </Card>
    </Link>
  );
}
