/**
 * "Calificaciones" ("/alumno/calificaciones"): cómo va el semestre en curso.
 *
 *  - Indicadores: promedio del semestre (cifra que cuenta), curso evaluado y
 *    clases en riesgo.
 *  - Gráfica de barras horizontales con el promedio actual de cada materia
 *    (crecen al aparecer; rojo si es reprobatorio).
 *  - Lista agrupada por materia con puntos acumulados, avance evaluado y el
 *    promedio en grande; cada fila lleva a su clase.
 */
import type { Metadata } from "next";
import { GraduationCap } from "lucide-react";

import { CountUp } from "@/components/portal/ui/count-up";
import { CourseBadge, EmptyNote, LargeTitle, ProgressBar, Row, RowList, SectionCard } from "@/components/portal/ui/primitives";
import { CLASS_COLORS } from "@/config/class-colors";
import { isPassing } from "@/lib/academic";
import { requireRole } from "@/lib/auth/dal";
import { formatGrade } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getStudentClasses, semesterAverage } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Calificaciones" };

/** Desempeño por clase con indicadores del semestre. */
export default async function StudentGradesPage() {
  await requireRole("alumno");
  const classes = await getStudentClasses();
  const avg = semesterAverage(classes);
  // Porcentaje promedio del curso ya evaluado entre todas las clases
  const evaluatedPct = classes.reduce((s, c) => s + c.grades.gradedWeight, 0) / Math.max(classes.length, 1);
  const atRisk = classes.filter((c) => c.grades.currentAverage !== null && !isPassing(c.grades.currentAverage)).length;
  const big = "text-[34px] leading-none font-bold tracking-[-0.025em] tabular-nums";

  return (
    <>
      <LargeTitle eyebrow="Semestre en curso" title="Calificaciones" />

      {classes.length === 0 ? (
        <div className="st-surface">
          <EmptyNote icon={GraduationCap} title="Sin clases inscritas" />
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {/* --- Indicadores --- */}
          <div className="st-stagger grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="st-surface flex flex-col gap-1.5 p-[18px]">
              <p className="text-[13px] text-muted-foreground">Promedio del semestre</p>
              <CountUp value={avg ?? 0} decimals={1} className={big} />
            </div>
            <div className="st-surface flex flex-col gap-1.5 p-[18px]">
              <p className="text-[13px] text-muted-foreground">Curso evaluado</p>
              <p className={big}>
                <CountUp value={evaluatedPct} />
                <span className="text-[17px] font-medium text-muted-foreground"> %</span>
              </p>
              <ProgressBar value={evaluatedPct} label="Promedio del curso evaluado" className="mt-1" />
            </div>
            <div className="st-surface col-span-2 flex flex-col gap-1.5 p-[18px] sm:col-span-1">
              <p className="text-[13px] text-muted-foreground">Clases en riesgo</p>
              <p className={cn(big, atRisk > 0 && "text-destructive")}>{atRisk}</p>
              <p className="text-[13px] text-muted-foreground">Promedio actual menor a 60</p>
            </div>
          </div>

          <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.15fr]">
            {/* --- Gráfica: promedio por materia --- */}
            <SectionCard title="Promedio por materia" bodyClassName="px-5 pb-5">
              <ul className="flex flex-col gap-3.5" aria-label="Promedio actual de cada materia">
                {classes.map(({ group, course, grades }) => {
                  const value = grades.currentAverage ?? 0;
                  const failing = grades.currentAverage !== null && !isPassing(value);
                  return (
                    <li key={group.id} className="flex flex-col gap-1">
                      <span className="flex items-baseline justify-between gap-3 text-[13px]">
                        <span className="truncate">{course.name}</span>
                        <span className={cn("font-semibold tabular-nums", failing && "text-destructive")}>{formatGrade(grades.currentAverage)}</span>
                      </span>
                      <ProgressBar value={value} label={`Promedio de ${course.name}`} className="h-2" barClassName={failing ? "bg-destructive" : CLASS_COLORS[group.lms.color].cover} />
                    </li>
                  );
                })}
              </ul>
            </SectionCard>

            {/* --- Detalle por materia --- */}
            <SectionCard title="Detalle" bodyClassName="pb-1.5">
              <RowList className="border-t border-border">
                {classes.map(({ group, course, grades }) => (
                  <Row
                    key={group.id}
                    href={`/alumno/clases/${group.id}`}
                    leading={<CourseBadge name={course.name} color={group.lms.color} />}
                    title={course.name}
                    subtitle={`${grades.earnedPoints.toFixed(1)} de ${grades.gradedWeight} puntos · ${grades.gradedWeight} % evaluado`}
                    trailing={
                      <span
                        className={cn(
                          "text-[22px] font-bold tracking-[-0.02em] tabular-nums",
                          grades.currentAverage !== null && !isPassing(grades.currentAverage) && "text-destructive",
                        )}
                      >
                        {formatGrade(grades.currentAverage)}
                      </span>
                    }
                    chevron
                  />
                ))}
              </RowList>
            </SectionCard>
          </div>
          <p className="text-xs text-muted-foreground">
            Promedio actual = puntos acumulados ÷ porcentaje evaluado × 100. La calificación final se define al completar el 100 % de las actividades.
          </p>
        </div>
      )}
    </>
  );
}
