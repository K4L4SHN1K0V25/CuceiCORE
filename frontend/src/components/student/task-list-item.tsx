/**
 * Fila de una tarea en las listas agrupadas del alumno (inicio, pendientes,
 * clase). Estilo lista de iOS:
 *  - Insignia de la materia (opcional; en la página de la clase sobra).
 *  - Título en negritas y una línea secundaria (materia, o tipo · modalidad · valor).
 *  - A la derecha, lo que importa según el estado: la calificación, la fecha
 *    de entrega (en ámbar si vence en menos de 48 h) o una pastilla de estado.
 */
import { Chip, CourseBadge, Row, type ChipTone } from "@/components/portal/ui/primitives";
import { TIME_ZONE } from "@/lib/format";
import type { StudentTaskView } from "@/services/student";
import type { StudentTaskStatus } from "@/types/lms";

interface TaskListItemProps {
  view: StudentTaskView;
  now: Date;
  /** Si es `true`, la línea secundaria es la materia (listas de varias clases). */
  showCourse?: boolean;
  /** Muestra la insignia de color de la materia al inicio de la fila. */
  showBadge?: boolean;
}

/** Vence pronto: menos de 48 h. */
const SOON_MS = 48 * 3_600_000;

/** Pastilla para los estados que no son "pendiente". */
const STATUS_CHIP: Partial<Record<StudentTaskStatus, { tone: ChipTone; label: string }>> = {
  faltante: { tone: "red", label: "Vencida" },
  entregada: { tone: "green", label: "Entregada" },
  "entregada-tarde": { tone: "amber", label: "Entregada tarde" },
  presencial: { tone: "violet", label: "Presencial" },
  calificada: { tone: "green", label: "Calificada" },
};

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const timeFmt = new Intl.DateTimeFormat("es-MX", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const shortFmt = new Intl.DateTimeFormat("es-MX", { timeZone: TIME_ZONE, weekday: "short", day: "numeric", month: "short" });

/**
 * Fecha de entrega corta, como en Recordatorios: "Hoy 23:59", "Mañana 23:59"
 * o "Dom 4 oct" (sin puntos ni comas de Intl). Con `withTime`, los demás días
 * también llevan la hora: "Dom 4 oct · 23:59".
 */
export function dueLabel(iso: string, now: Date, withTime = false): string {
  const due = new Date(iso);
  const days = Math.round((Date.parse(dayKey.format(due)) - Date.parse(dayKey.format(now))) / 86_400_000);
  if (days === 0) return `Hoy ${timeFmt.format(due)}`;
  if (days === 1) return `Mañana ${timeFmt.format(due)}`;
  const text = shortFmt.format(due).replace(/[.,]/g, "").replace(/ de /g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1) + (withTime ? ` · ${timeFmt.format(due)}` : "");
}

/** Fila enlazada a `/alumno/clases/[NRC]/tareas/[id]`. */
export function TaskListItem({ view, now, showCourse = false, showBadge = true }: TaskListItemProps) {
  const { task, group, course, submission, status } = view;
  const soon = new Date(task.dueAt).getTime() - now.getTime() < SOON_MS;
  const chip = STATUS_CHIP[status];

  let trailing: React.ReactNode;
  if (submission?.grade !== undefined) {
    trailing = (
      <span className="text-[17px] font-semibold tabular-nums" aria-label={`Calificación ${submission.grade}`}>
        {submission.grade}
      </span>
    );
  } else if (status === "pendiente") {
    trailing = soon ? <Chip tone="amber">{dueLabel(task.dueAt, now)}</Chip> : <span className="text-[13px] text-muted-foreground tabular-nums">{dueLabel(task.dueAt, now)}</span>;
  } else if (chip) {
    trailing = <Chip tone={chip.tone}>{chip.label}</Chip>;
  }

  return (
    <Row
      href={`/alumno/clases/${group.id}/tareas/${task.id}`}
      leading={showBadge ? <CourseBadge name={course.name} color={group.lms.color} /> : undefined}
      title={<span className="line-clamp-2">{task.title}</span>}
      subtitle={<span className="block truncate">{showCourse ? course.name : `${task.category} · ${task.mode === "presencial" ? "Presencial" : "En línea"} · ${task.weight} %`}</span>}
      trailing={trailing}
    />
  );
}
