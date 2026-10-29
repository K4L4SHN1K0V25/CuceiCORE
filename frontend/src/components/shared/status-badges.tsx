/**
 * Insignias de estado reutilizables para tareas, solicitudes y casos de
 * problemáticas (estado y prioridad).
 *
 * Cada estado tiene una etiqueta y un color fijos, para que se lean igual en
 * todas las pantallas.
 */
import { Badge } from "@/components/ui/badge";
import { CASE_PRIORITY, CASE_STATUS } from "@/config/cases";
import { REQUEST_STATUS } from "@/config/request-types";
import { cn } from "@/lib/utils";
import type { CasePriority, CaseStatus } from "@/types/cases";
import type { StudentTaskStatus } from "@/types/lms";
import type { RequestStatus } from "@/types/requests";

/** Etiqueta y clases de color de cada estado de tarea (también tiñe los datos clave del detalle). */
export const TASK_STATUS: Record<StudentTaskStatus, { label: string; className: string }> = {
  pendiente: { label: "Pendiente", className: "bg-sky-500/10 text-sky-800 dark:text-sky-300" },
  faltante: { label: "Faltante", className: "bg-destructive/10 text-destructive" },
  entregada: { label: "Entregada", className: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300" },
  "entregada-tarde": { label: "Entregada tarde", className: "bg-amber-500/15 text-amber-800 dark:text-amber-300" },
  calificada: { label: "Calificada", className: "bg-primary/10 text-primary" },
  presencial: { label: "Presencial", className: "bg-violet-500/10 text-violet-800 dark:text-violet-300" },
};

/** Insignia del estado de una tarea desde el punto de vista del alumno. */
export function TaskStatusBadge({ status, className }: { status: StudentTaskStatus; className?: string }) {
  const { label, className: color } = TASK_STATUS[status];
  return <Badge className={cn("border-transparent", color, className)}>{label}</Badge>;
}

/** Insignia del estado de una solicitud de trámite. */
export function RequestStatusBadge({ status, className }: { status: RequestStatus; className?: string }) {
  const { label, className: color } = REQUEST_STATUS[status];
  return <Badge className={cn("border-transparent", color, className)}>{label}</Badge>;
}

/** Insignia del estado de un caso de problemáticas. */
export function CaseStatusBadge({ status, className }: { status: CaseStatus; className?: string }) {
  const { label, className: color } = CASE_STATUS[status];
  return <Badge className={cn("border-transparent", color, className)}>{label}</Badge>;
}

/** Insignia de la prioridad de un caso de problemáticas. */
export function CasePriorityBadge({ priority, className }: { priority: CasePriority; className?: string }) {
  const { label, className: color } = CASE_PRIORITY[priority];
  return <Badge className={cn("border-transparent", color, className)}>{label}</Badge>;
}
