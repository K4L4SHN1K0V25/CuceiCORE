/**
 * Indicador del plazo de respuesta de una solicitud, en días hábiles.
 *
 *  - Activa y dentro del plazo: "Día 2 de 3" (gris; ámbar en el último día).
 *  - Activa y fuera del plazo: "Fuera de plazo · +2" (rojo).
 *  - Cerrada: "Resuelta en N días".
 */
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { AdminRequestView } from "@/services/admin";

type DeadlineProps = Pick<AdminRequestView, "isActive" | "businessDays" | "processingDays" | "overdue">;

/** Insignia o texto con el avance respecto al plazo del trámite. */
export function RequestDeadline({ isActive, businessDays, processingDays, overdue }: DeadlineProps) {
  if (!isActive) {
    return (
      <span className="text-xs text-muted-foreground">
        {businessDays === 0 ? "Cerrada el mismo día" : `Cerrada en ${businessDays} ${businessDays === 1 ? "día hábil" : "días hábiles"}`}
      </span>
    );
  }
  if (overdue) {
    return (
      <Badge className="border-transparent bg-destructive/10 text-destructive tabular-nums">
        Fuera de plazo · +{businessDays - processingDays}
      </Badge>
    );
  }
  // El día hábil en curso cuenta como el siguiente: una solicitud de hoy está en su "día 1".
  const day = businessDays + 1;
  return (
    <Badge
      variant="outline"
      className={cn("tabular-nums", day >= processingDays && "border-transparent bg-amber-500/15 text-amber-800 dark:text-amber-300")}
    >
      Día {Math.min(day, processingDays)} de {processingDays}
    </Badge>
  );
}
