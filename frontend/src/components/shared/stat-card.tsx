/**
 * Tarjeta de indicador (KPI): etiqueta, cifra destacada y una nota opcional.
 * Se usa en los resúmenes de los dashboards (promedios, créditos…).
 *
 * Sin ícono a propósito: la etiqueta ya dice qué es la cifra, y un ícono por
 * tarjeta solo agrega ruido visual. La cifra va en serif (como en un kardex
 * o un acta) para que sea lo primero que se lee.
 */
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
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
export function StatCard({ label, value, hint, children, className }: StatCardProps) {
  return (
    <Card className={cn("gap-3", className)}>
      <CardContent className="flex flex-col gap-1.5">
        <p className="text-sm text-muted-foreground">{label}</p>
        {/* `tabular-nums` alinea los dígitos para que las cifras no "bailen" entre tarjetas;
            en móvil van dos por fila, por eso la cifra es un poco menor */}
        <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">{value}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        {children}
      </CardContent>
    </Card>
  );
}
