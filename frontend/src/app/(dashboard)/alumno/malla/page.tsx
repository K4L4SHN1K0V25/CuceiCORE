/**
 * Página "Malla curricular" ("/alumno/malla").
 *
 * Representación gráfica del plan de estudios: una columna por semestre y
 * una tarjeta por materia, coloreada según el estado del alumno (aprobada,
 * cursando, reprobada, disponible o bloqueada). Cada tarjeta muestra clave,
 * créditos, prerrequisitos y, si la cursó, su mejor calificación.
 */
import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import type { CurriculumStatus } from "@/lib/academic";
import { requireRole } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { getCurriculumView } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Malla curricular" };

/** Etiqueta y estilos de cada estado (borde izquierdo de color + fondo tenue). */
const STATUS_STYLES: Record<CurriculumStatus, { label: string; card: string; dot: string }> = {
  aprobada: { label: "Aprobada", card: "border-l-emerald-500 bg-emerald-500/10", dot: "bg-emerald-500" },
  cursando: { label: "Cursando", card: "border-l-primary bg-primary/10", dot: "bg-primary" },
  reprobada: { label: "Reprobada", card: "border-l-destructive bg-destructive/10", dot: "bg-destructive" },
  disponible: { label: "Disponible", card: "border-l-amber-500 bg-amber-500/10", dot: "bg-amber-500" },
  bloqueada: { label: "Bloqueada", card: "border-l-muted-foreground/40 bg-muted/40 text-muted-foreground", dot: "bg-muted-foreground/40" },
};

/** Orden de la leyenda. */
const LEGEND_ORDER: CurriculumStatus[] = ["aprobada", "cursando", "reprobada", "disponible", "bloqueada"];

/** Malla en columnas por semestre con leyenda y conteos. */
export default async function StudentCurriculumPage() {
  await requireRole("alumno");
  const semesters = await getCurriculumView();
  const all = semesters.flatMap((s) => s.courses);

  return (
    <>
      <PageHeader title="Malla curricular" description="Ingeniería en Computación · plan de estudios por semestre." />

      {/* Leyenda con el número de materias en cada estado */}
      <ul className="mb-5 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {LEGEND_ORDER.map((status) => (
          <li key={status} className="flex items-center gap-2">
            <span className={cn("size-3 rounded-sm", STATUS_STYLES[status].dot)} aria-hidden />
            {STATUS_STYLES[status].label}
            <span className="text-muted-foreground tabular-nums">({all.filter((c) => c.status === status).length})</span>
          </li>
        ))}
      </ul>

      {/* md+: 8 columnas (una por semestre) con scroll horizontal si no caben.
          Móvil: semestres apilados, cada uno con sus materias en 2 columnas */}
      <div className="pb-2 md:overflow-x-auto">
        <div className="grid gap-6 md:min-w-[1100px] md:grid-cols-8 md:gap-3">
          {semesters.map(({ semester, courses }) => (
            <section key={semester} aria-label={`Semestre ${semester}`} className="grid grid-cols-2 gap-2 md:flex md:flex-col">
              <h2 className="col-span-2 rounded-md bg-muted py-1.5 text-center text-sm font-medium">
                Semestre {semester}
                <span className="block text-xs font-normal text-muted-foreground">
                  {courses.reduce((s, c) => s + c.course.credits, 0)} créditos
                </span>
              </h2>
              {courses.map(({ course, status, bestGrade }) => (
                <article
                  key={course.key}
                  className={cn("flex min-h-28 flex-col gap-1 rounded-md border border-l-4 p-2 text-xs", STATUS_STYLES[status].card)}
                  // `title` muestra un resumen al pasar el cursor.
                  title={`${course.name} — ${STATUS_STYLES[status].label}`}
                >
                  <div className="flex items-center justify-between font-mono text-[0.7rem]">
                    <span>{course.key}</span>
                    <span>{course.credits} cr</span>
                  </div>
                  <p className="line-clamp-3 leading-tight font-medium text-foreground">{course.name}</p>
                  <div className="mt-auto flex items-end justify-between gap-1">
                    <span className="text-[0.65rem] text-muted-foreground">
                      {course.prerequisites.length > 0 ? `Req: ${course.prerequisites.join(", ")}` : "Sin requisitos"}
                    </span>
                    {bestGrade !== undefined && <span className="font-semibold tabular-nums">{bestGrade}</span>}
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
