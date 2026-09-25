/**
 * Tarjeta de indicador (KPI): ícono, etiqueta, valor destacado y una nota
 * opcional. Se usa en los resúmenes de los dashboards (promedios, créditos…).
 */
import type { LucideIcon } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  /** Valor principal (ya formateado). */
  value: string;
  /** Texto secundario bajo el valor. */
  hint?: string;
  /** Contenido extra al pie (p. ej. una barra de progreso). */
  children?: React.ReactNode;
  className?: string;
}

/** Tarjeta con el valor destacado en tipografía grande y cifras tabulares. */
export function StatCard({ icon: Icon, label, value, hint, children, className }: StatCardProps) {
  return (
    <Card className={cn("gap-3", className)}>
      <CardContent className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Icon className="size-4" aria-hidden />
          {label}
        </div>
        {/* `tabular-nums` alinea los dígitos para que las cifras no "bailen" entre tarjetas */}
        <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        {children}
      </CardContent>
    </Card>
  );
}
