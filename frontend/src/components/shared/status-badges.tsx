/**
 * Insignias de estado reutilizables para tareas, solicitudes y casos de
 * problemáticas (estado y prioridad).
 *
 * Cada estado tiene una etiqueta, un color y un ícono fijos, para que se lean
 * igual en todas las pantallas. El ícono hace que el estado no dependa solo
 * del color (daltonismo) y se reconozca de un vistazo sin leer.
 */
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CircleDot,
  Clock,
  type LucideIcon,
  MapPin,
  MinusCircle,
  Search,
  Send,
  Siren,
  Star,
  XCircle,
} from "lucide-react";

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

/** Ícono de cada estado; complementa al color y la etiqueta. */
const TASK_ICONS: Record<StudentTaskStatus, LucideIcon> = {
  pendiente: Clock,
  faltante: AlertTriangle,
  entregada: CheckCircle2,
  "entregada-tarde": Clock,
  calificada: Star,
  presencial: MapPin,
};
const REQUEST_ICONS: Record<RequestStatus, LucideIcon> = {
  enviada: Send,
  "en-revision": Search,
  aprobada: CheckCircle2,
  rechazada: XCircle,
  cancelada: Ban,
};
const CASE_ICONS: Record<CaseStatus, LucideIcon> = {
  abierto: CircleDot,
  "en-seguimiento": Search,
  resuelto: CheckCircle2,
};
const PRIORITY_ICONS: Record<CasePriority, LucideIcon> = {
  urgente: Siren,
  alta: AlertTriangle,
  media: CircleDot,
  baja: MinusCircle,
};

/** Insignia común: ícono + etiqueta con el color del estado. */
function StatusBadge({ icon: Icon, label, color, className }: { icon: LucideIcon; label: string; color: string; className?: string }) {
  return (
    <Badge className={cn("border-transparent", color, className)}>
      <Icon aria-hidden />
      {label}
    </Badge>
  );
}

/** Insignia del estado de una tarea desde el punto de vista del alumno. */
export function TaskStatusBadge({ status, className }: { status: StudentTaskStatus; className?: string }) {
  const { label, className: color } = TASK_STATUS[status];
  return <StatusBadge icon={TASK_ICONS[status]} label={label} color={color} className={className} />;
}

/** Insignia del estado de una solicitud de trámite. */
export function RequestStatusBadge({ status, className }: { status: RequestStatus; className?: string }) {
  const { label, className: color } = REQUEST_STATUS[status];
  return <StatusBadge icon={REQUEST_ICONS[status]} label={label} color={color} className={className} />;
}

/** Insignia del estado de un caso de problemáticas. */
export function CaseStatusBadge({ status, className }: { status: CaseStatus; className?: string }) {
  const { label, className: color } = CASE_STATUS[status];
  return <StatusBadge icon={CASE_ICONS[status]} label={label} color={color} className={className} />;
}

/** Insignia de la prioridad de un caso de problemáticas. */
export function CasePriorityBadge({ priority, className }: { priority: CasePriority; className?: string }) {
  const { label, className: color } = CASE_PRIORITY[priority];
  return <StatusBadge icon={PRIORITY_ICONS[priority]} label={label} color={color} className={className} />;
}
