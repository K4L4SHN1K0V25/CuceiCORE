/**
 * Piezas visuales del portal del alumno (diseño estilo Apple).
 *
 * Todas son de servidor y solo presentan: título grande de página, tarjeta de
 * sección con encabezado, filas de lista agrupada, pastillas (chips),
 * insignia de materia, barra de progreso que crece y estado vacío.
 * El movimiento sale de las utilidades `st-*` de globals.css.
 */
import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";

import { CLASS_COLORS } from "@/config/class-colors";
import { cn } from "@/lib/utils";
import type { ClassColor } from "@/types/academic";

/* ------------------------------------------------------------------ Título */

/** Título grande de página: antetítulo gris, título de 34px y acciones a la derecha. */
export function LargeTitle({ eyebrow, title, actions, className }: { eyebrow?: React.ReactNode; title: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <header className={cn("mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-[13px] text-muted-foreground">{eyebrow}</p>}
        <h1 className="text-[28px] leading-[1.1] font-bold tracking-[-0.024em] sm:text-[34px]">{title}</h1>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

/* ------------------------------------------------------------- Superficies */

/** Tarjeta de sección: superficie blanca con título de 19px y un enlace opcional. */
export function SectionCard({
  title,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode;
  action?: { href: string; label: string };
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("st-surface flex flex-col overflow-hidden", className)}>
      {title && (
        <div className="flex items-baseline justify-between gap-3 px-5 pt-5 pb-3">
          <h2 className="text-[19px] font-semibold tracking-[-0.012em]">{title}</h2>
          {action && (
            <Link href={action.href} className="text-[13px] font-medium text-primary hover:underline">
              {action.label}
            </Link>
          )}
        </div>
      )}
      <div className={cn("flex-1", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Rótulo de grupo dentro de una lista (versalitas grises, como en Ajustes). */
export function GroupLabel({ children }: { children: React.ReactNode }) {
  return <h3 className="px-5 pt-4 pb-1.5 text-xs font-semibold tracking-[0.04em] text-muted-foreground uppercase">{children}</h3>;
}

/** Lista agrupada: filas separadas por líneas finas que no tocan el borde izquierdo. */
export function RowList({ children, className }: { children: React.ReactNode; className?: string }) {
  return <ul className={cn("st-stagger divide-y divide-border [&>li]:ml-5 [&>li>*]:-ml-5", className)}>{children}</ul>;
}

/**
 * Fila de lista: elemento inicial (ícono o insignia), título, subtítulo y lo
 * que va a la derecha. Si lleva `href` es un enlace con chevrón opcional.
 */
export function Row({
  href,
  leading,
  title,
  subtitle,
  trailing,
  chevron = false,
  highlighted = false,
  className,
}: {
  href?: string;
  leading?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  trailing?: React.ReactNode;
  chevron?: boolean;
  highlighted?: boolean;
  className?: string;
}) {
  const content = (
    <>
      {leading}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-snug font-semibold">{title}</span>
        {subtitle && <span className="block text-[13px] text-muted-foreground">{subtitle}</span>}
      </span>
      {trailing && <span className="shrink-0">{trailing}</span>}
      {chevron && <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" aria-hidden />}
    </>
  );
  const base = cn("flex items-center gap-3.5 px-5 py-3", highlighted && "bg-highlight/12", className);
  return (
    <li>
      {href ? (
        <Link href={href} className={cn(base, "transition-colors outline-none hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.05] active:bg-foreground/[0.06]")}>
          {content}
        </Link>
      ) : (
        <div className={base}>{content}</div>
      )}
    </li>
  );
}

/* ------------------------------------------------------------------ Chips */

const CHIP_TONES = {
  neutral: "bg-foreground/[0.07] text-foreground/75",
  blue: "bg-primary/10 text-primary",
  amber: "bg-[#b25e00]/12 text-[#8a4a00] dark:bg-amber-400/15 dark:text-amber-300",
  red: "bg-[#b3261e]/10 text-[#9a2019] dark:bg-red-400/15 dark:text-red-300",
  green: "bg-[#1e7b4f]/12 text-[#17633f] dark:bg-emerald-400/15 dark:text-emerald-300",
  gold: "bg-highlight text-highlight-foreground",
  violet: "bg-violet-600/10 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
} as const;

export type ChipTone = keyof typeof CHIP_TONES;

/** Pastilla redondeada de 12px semibold (fechas, estados, valores). */
export function Chip({ tone = "neutral", children, className }: { tone?: ChipTone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-[3px] text-xs font-semibold whitespace-nowrap", CHIP_TONES[tone], className)}>
      {children}
    </span>
  );
}

/* ------------------------------------------------------------ Materias */

/** Palabras que no cuentan para las iniciales ("Ingeniería de Software II" → "IS"). */
const STOP_WORDS = new Set(["de", "del", "la", "las", "el", "los", "y", "e", "a", "en"]);

/** Iniciales (máx. 2) de las palabras significativas de una materia. */
export function courseInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter((w) => w && !STOP_WORDS.has(w.toLowerCase()))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

/** Insignia cuadrada con las iniciales de la materia, teñida con su color. */
export function CourseBadge({ name, color, size = "md" }: { name: string; color: ClassColor; size?: "sm" | "md" | "lg" }) {
  const colors = CLASS_COLORS[color];
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center font-bold",
        size === "sm" && "size-8 rounded-lg text-[11px]",
        size === "md" && "size-9 rounded-[10px] text-xs",
        size === "lg" && "size-12 rounded-[14px] text-sm",
        colors.tint,
        colors.accent,
      )}
    >
      {courseInitials(name)}
    </span>
  );
}

/** Cuadro de color con ícono blanco (como los íconos de Ajustes de iOS). */
export function IconTile({ icon: Icon, className }: { icon: LucideIcon; className: string }) {
  return (
    <span aria-hidden className={cn("flex size-8 shrink-0 items-center justify-center rounded-[9px] text-white", className)}>
      <Icon className="size-[18px]" strokeWidth={2} />
    </span>
  );
}

/* --------------------------------------------------------------- Progreso */

/** Barra de progreso fina que crece desde cero al aparecer. */
export function ProgressBar({ value, label, barClassName, className }: { value: number; label: string; barClassName?: string; className?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <span role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className={cn("block h-1.5 overflow-hidden rounded-full bg-foreground/[0.08]", className)}>
      <span className={cn("st-grow-x block h-full rounded-full bg-primary", barClassName)} style={{ width: `${pct}%` }} />
    </span>
  );
}

/* ------------------------------------------------------------- Vacío */

/** Estado vacío: ícono en círculo suave, título y descripción centrados. */
export function EmptyNote({ icon: Icon, title, description, className }: { icon: LucideIcon; title: string; description?: string; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-2 px-6 py-10 text-center", className)}>
      <span className="mb-1 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon className="size-6" aria-hidden />
      </span>
      <p className="text-[15px] font-semibold">{title}</p>
      {description && <p className="max-w-xs text-[13px] text-muted-foreground">{description}</p>}
    </div>
  );
}
