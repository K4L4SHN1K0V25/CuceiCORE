/**
 * "Malla curricular" ("/alumno/malla"): el plan de estudios como mosaico.
 *
 *  - Arriba, el avance de la carrera: anillo con el porcentaje de materias
 *    aprobadas y la leyenda de estados con sus conteos.
 *  - Una columna por semestre con mosaicos blancos por materia: punto de
 *    estado, clave, créditos, nombre, requisitos y la mejor calificación.
 *    Cursando lleva anillo azul; reprobada, rojo; bloqueada va atenuada.
 *  - Móvil: semestres apilados, dos mosaicos por fila.
 */
import type { Metadata } from "next";

import { LargeTitle } from "@/components/portal/ui/primitives";
import type { CurriculumStatus } from "@/lib/academic";
import { requireRole } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { getCurriculumView, getStudentProfile } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Malla curricular" };

/** Etiqueta, color del punto y acento del mosaico de cada estado. */
const STATUS: Record<CurriculumStatus, { label: string; dot: string; tile: string }> = {
  aprobada: { label: "Aprobada", dot: "bg-[#1e7b4f] dark:bg-emerald-400", tile: "" },
  cursando: { label: "Cursando", dot: "bg-primary", tile: "ring-2 ring-primary" },
  reprobada: { label: "Reprobada", dot: "bg-destructive", tile: "ring-2 ring-destructive/70" },
  disponible: { label: "Disponible", dot: "bg-highlight", tile: "" },
  bloqueada: { label: "Bloqueada", dot: "bg-foreground/25", tile: "opacity-50" },
};

/** Orden de la leyenda. */
const LEGEND: CurriculumStatus[] = ["aprobada", "cursando", "reprobada", "disponible", "bloqueada"];

/** Mosaico de la malla con su resumen de avance. */
export default async function StudentCurriculumPage() {
  await requireRole("alumno");
  const [semesters, profile] = await Promise.all([getCurriculumView(), getStudentProfile()]);
  const all = semesters.flatMap((s) => s.courses);
  const approved = all.filter((c) => c.status === "aprobada").length;
  const pct = all.length ? (approved / all.length) * 100 : 0;
  // Anillo de avance (circunferencia de un círculo de radio 26)
  const circumference = 2 * Math.PI * 26;

  return (
    <>
      <LargeTitle eyebrow={`${profile?.career ?? "Tu carrera"} · plan de estudios`} title="Malla curricular" />

      {/* --- Avance y leyenda --- */}
      <div className="st-surface st-rise mb-6 flex flex-wrap items-center gap-x-8 gap-y-4 p-5">
        <div className="flex items-center gap-4">
          <svg viewBox="0 0 64 64" className="size-16 -rotate-90" role="img" aria-label={`${Math.round(pct)} % de las materias aprobadas`}>
            <circle cx="32" cy="32" r="26" fill="none" strokeWidth="7" className="stroke-foreground/[0.08]" />
            {/* El trazo se dibuja al aparecer (stroke-dashoffset animado) */}
            <circle
              cx="32"
              cy="32"
              r="26"
              fill="none"
              strokeWidth="7"
              strokeLinecap="round"
              className="stroke-[#1e7b4f] transition-[stroke-dashoffset] dark:stroke-emerald-400"
              strokeDasharray={circumference}
              style={{ strokeDashoffset: circumference * (1 - pct / 100), ["--ring-len" as string]: circumference, animation: "st-ring 1.1s var(--ease-spring) both" }}
            />
          </svg>
          <div>
            <p className="text-[30px] leading-none font-bold tracking-[-0.025em] tabular-nums">{Math.round(pct)} %</p>
            <p className="text-[13px] text-muted-foreground">
              {approved} de {all.length} materias aprobadas
            </p>
          </div>
        </div>
        <ul className="flex flex-wrap gap-2 text-[13px]">
          {LEGEND.map((status) => (
            <li key={status} className="flex items-center gap-2 rounded-full bg-foreground/[0.05] px-3 py-1">
              <span className={cn("size-2.5 rounded-full", STATUS[status].dot)} aria-hidden />
              {STATUS[status].label}
              <span className="text-muted-foreground tabular-nums">{all.filter((c) => c.status === status).length}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* md+: una columna por semestre (con scroll horizontal si no caben). Móvil: semestres apilados */}
      <div className="pb-2 md:overflow-x-auto">
        <div className="grid gap-6 md:min-w-[1100px] md:grid-cols-8 md:gap-3">
          {semesters.map(({ semester, courses }) => (
            <section key={semester} aria-label={`Semestre ${semester}`} className="st-stagger grid grid-cols-2 gap-2.5 md:flex md:flex-col">
              <h2 className="col-span-2 px-1 pb-0.5">
                <span className="block text-sm font-semibold">Semestre {semester}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{courses.reduce((s, c) => s + c.course.credits, 0)} créditos</span>
              </h2>
              {courses.map(({ course, status, bestGrade }) => (
                <article
                  key={course.key}
                  title={`${course.name} — ${STATUS[status].label}`}
                  className={cn("st-surface flex min-h-[7.5rem] flex-col gap-1 p-3 text-xs", STATUS[status].tile)}
                >
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1.5 font-mono">
                      <span className={cn("size-2 rounded-full", STATUS[status].dot)} aria-hidden />
                      {course.key}
                    </span>
                    <span className="tabular-nums">{course.credits} cr</span>
                  </div>
                  <p className="line-clamp-3 text-[13px] leading-snug font-semibold">{course.name}</p>
                  <span className="sr-only">{STATUS[status].label}</span>
                  <div className="mt-auto flex items-end justify-between gap-1">
                    <span className="text-[10.5px] text-muted-foreground">
                      {course.prerequisites.length > 0 ? `Req: ${course.prerequisites.join(", ")}` : "Sin requisitos"}
                    </span>
                    {bestGrade !== undefined && <span className="text-[15px] font-bold tabular-nums">{bestGrade}</span>}
                  </div>
                </article>
              ))}
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
