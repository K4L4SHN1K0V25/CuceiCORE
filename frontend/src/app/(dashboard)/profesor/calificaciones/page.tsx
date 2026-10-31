/**
 * "Calificaciones" del profesor ("/profesor/calificaciones"), igual al mockup:
 *  - Antetítulo con clave, sección y NRC; la materia en título grande.
 *  - A la derecha, control segmentado para cambiar de grupo (`?grupo=NRC`,
 *    por defecto el primero) y "Exportar CSV".
 *  - Indicadores (cifras que cuentan): promedio del grupo, ponderación
 *    asignada, % evaluado y alumnos en riesgo.
 *  - La libreta completa del grupo (`GradebookTable`).
 */
import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Download } from "lucide-react";

import { CountUp } from "@/components/portal/ui/count-up";
import { courseInitials, EmptyNote, LargeTitle } from "@/components/portal/ui/primitives";
import { GradebookTable } from "@/components/teacher/gradebook-table";
import { requireRole } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { getGradebook, getTaughtGroupOptions } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Calificaciones · Profesor" };

interface PageProps {
  searchParams: Promise<{ grupo?: string }>;
}

/**
 * Nombre corto para el control segmentado (como en el mockup):
 * "Ingeniería de Software II" → "Software II", "Estructuras de Datos II" →
 * "Datos II" (última palabra + número romano) e "Inteligencia Artificial" → "IA".
 */
function shortName(name: string): string {
  const words = name.split(/\s+/);
  if (/^[IVX]+$/.test(words.at(-1) ?? "") && words.length >= 2) return words.slice(-2).join(" ");
  return name.length > 14 ? courseInitials(name) : name;
}

export default async function TeacherGradesPage({ searchParams }: PageProps) {
  const { grupo } = await searchParams;
  await requireRole("profesor");
  // Una libreta por grupo, pedidas en paralelo
  const gradebooks = (await Promise.all((await getTaughtGroupOptions()).map(({ group }) => getGradebook(group.id)))).filter((g) => g !== null);
  if (gradebooks.length === 0) {
    return (
      <div className="mx-auto max-w-[72rem]">
        <LargeTitle title="Calificaciones" />
        <div className="st-surface">
          <EmptyNote icon={BookOpen} title="No tienes grupos asignados" />
        </div>
      </div>
    );
  }
  const selected = gradebooks.find((g) => g.group.id === grupo) ?? gradebooks[0]!;
  const assigned = selected.tasks.reduce((s, t) => s + t.weight, 0);
  // Ponderación evaluada: actividades con al menos una calificación
  const evaluated = selected.tasks.filter((_, i) => selected.taskAverages[i] !== null).reduce((s, t) => s + t.weight, 0);
  const big = "text-[28px] leading-tight font-bold tracking-[-0.02em] tabular-nums";

  return (
    <div className="mx-auto flex max-w-[72rem] flex-col gap-[18px]">
      <LargeTitle
        className="mb-0"
        eyebrow={`${selected.course.key} · ${selected.group.section} · NRC ${selected.group.id}`}
        title={selected.course.name}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Control segmentado de grupos (enlaces) */}
            {gradebooks.length > 1 && (
              <nav aria-label="Grupo" className="inline-flex max-w-full overflow-x-auto rounded-[9px] bg-foreground/[0.07] p-0.5 [scrollbar-width:none]">
                {gradebooks.map((gb) => {
                  const active = gb.group.id === selected.group.id;
                  return (
                    <Link
                      key={gb.group.id}
                      href={`/profesor/calificaciones?grupo=${gb.group.id}`}
                      aria-current={active ? "page" : undefined}
                      title={`${gb.course.name} · ${gb.group.section}`}
                      className={cn(
                        "flex h-7 items-center rounded-[7px] px-3.5 text-[13px] font-medium whitespace-nowrap",
                        active ? "bg-card shadow-[0_1px_3px_rgb(15_27_51/14%),0_0_0_0.5px_rgb(15_27_51/6%)] dark:bg-[#2a3346]" : "text-foreground/70 hover:text-foreground",
                      )}
                    >
                      {shortName(gb.course.name)}
                    </Link>
                  );
                })}
              </nav>
            )}
            <a
              href={`/api/profesor/calificaciones/${selected.group.id}`}
              download
              className="st-press inline-flex h-[34px] items-center gap-1.5 rounded-[9px] bg-primary/10 px-3.5 text-[13px] font-semibold text-primary hover:bg-primary/15"
            >
              <Download className="size-4" aria-hidden /> Exportar CSV
            </a>
          </div>
        }
      />

      {/* --- Indicadores --- */}
      <div className="st-stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="st-surface px-[18px] py-3.5">
          <p className="text-[13px] text-muted-foreground">Promedio del grupo</p>
          <p className={big}>{selected.groupAverage === null ? "—" : <CountUp value={selected.groupAverage} decimals={1} />}</p>
        </div>
        <div className="st-surface px-[18px] py-3.5">
          <p className="text-[13px] text-muted-foreground">Ponderación asignada</p>
          <p className={cn(big, assigned !== 100 && "text-[#8a4a00] dark:text-amber-300")}>
            <CountUp value={assigned} /> %
          </p>
        </div>
        <div className="st-surface px-[18px] py-3.5">
          <p className="text-[13px] text-muted-foreground">Evaluado</p>
          <p className={big}>
            <CountUp value={evaluated} /> %
          </p>
        </div>
        <div className="st-surface px-[18px] py-3.5">
          <p className="text-[13px] text-muted-foreground">En riesgo</p>
          <p className={cn(big, selected.failingCount > 0 && "text-destructive")}>
            <CountUp value={selected.failingCount} />
          </p>
        </div>
      </div>

      <GradebookTable gradebook={selected} />
      <Link href={`/profesor/clases/${selected.group.id}`} className="w-fit text-[13px] font-medium text-primary hover:underline">
        Ir al aula del grupo →
      </Link>
    </div>
  );
}
