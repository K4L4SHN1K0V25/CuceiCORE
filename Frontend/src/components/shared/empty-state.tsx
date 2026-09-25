/**
 * Estado vacío: se muestra cuando una lista no tiene elementos (sin tareas,
 * sin solicitudes…), con un mensaje y una acción opcional.
 */
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  /** Botón o enlace sugerido (p. ej. "Nueva solicitud"). */
  action?: React.ReactNode;
  className?: string;
}

/** Bloque centrado con borde punteado. */
export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-10 text-center", className)}>
      <Icon className="size-8 text-muted-foreground" aria-hidden />
      <p className="font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
