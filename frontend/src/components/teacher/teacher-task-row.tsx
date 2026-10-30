/**
 * Fila de una actividad del profesor en listas agrupadas (tareas, aula).
 *
 * Insignia de la materia (con varios grupos), título, una línea con tipo,
 * valor y fecha, el avance de entregas/calificaciones y una pastilla ámbar
 * con las entregas por revisar. Toda la fila lleva al detalle de la actividad.
 */
import { CourseBadge, Chip, Row } from "@/components/portal/ui/primitives";
import { dueLabel } from "@/components/student/task-list-item";
import type { TeacherTaskView } from "@/services/teacher";

interface TeacherTaskRowProps {
  view: TeacherTaskView;
  now: Date;
  /** Muestra la materia y la sección (listas con varios grupos). */
  showGroup?: boolean;
}

export function TeacherTaskRow({ view, now, showGroup = false }: TeacherTaskRowProps) {
  const { task, group, course, studentCount, submittedCount, gradedCount, toReviewCount } = view;
  const past = new Date(task.dueAt) < now;

  return (
    <Row
      href={`/profesor/clases/${group.id}/tareas/${task.id}`}
      leading={showGroup ? <CourseBadge name={course.name} color={group.lms.color} /> : undefined}
      title={<span className="line-clamp-2">{task.title}</span>}
      subtitle={
        <span className="block truncate">
          {showGroup && `${course.name} · ${group.section} · `}
          {task.category} · {task.mode === "presencial" ? "Presencial" : "En línea"} · {task.weight} % · {past ? "venció" : "vence"}{" "}
          {dueLabel(task.dueAt, now).toLowerCase()}
        </span>
      }
      trailing={
        <span className="flex items-center gap-3">
          <span className="hidden text-right text-xs text-muted-foreground tabular-nums sm:block">
            {task.mode === "online" && (
              <span className="block">
                {submittedCount}/{studentCount} entregas
              </span>
            )}
            {gradedCount}/{studentCount} calificadas
          </span>
          {toReviewCount > 0 && <Chip tone="amber">{toReviewCount} por revisar</Chip>}
        </span>
      }
    />
  );
}
