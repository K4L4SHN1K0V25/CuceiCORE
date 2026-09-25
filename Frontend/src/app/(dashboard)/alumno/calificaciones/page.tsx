/**
 * Página "Calificaciones" ("/alumno/calificaciones").
 *
 * Resumen del semestre en curso: por cada clase muestra qué porcentaje del
 * curso ya se evaluó, los puntos acumulados y el promedio actual. Arriba se
 * calcula el promedio del semestre (media de los promedios de cada clase).
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardCheck, Percent, TrendingUp } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CLASS_COLORS } from "@/config/class-colors";
import { isPassing } from "@/lib/academic";
import { requireRole } from "@/lib/auth/dal";
import { formatGrade } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getStudentClasses, semesterAverage } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Calificaciones" };

/** Tabla de desempeño por clase con indicadores del semestre. */
export default async function StudentGradesPage() {
  const user = await requireRole("alumno");
  const classes = getStudentClasses(user.code);
  const avg = semesterAverage(classes);
  // Porcentaje promedio del curso ya evaluado entre todas las clases.
  const evaluatedPct = classes.reduce((s, c) => s + c.grades.gradedWeight, 0) / Math.max(classes.length, 1);

  return (
    <>
      <PageHeader title="Calificaciones" description="Tu desempeño en las clases del semestre en curso." />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard icon={TrendingUp} label="Promedio del semestre" value={formatGrade(avg)} />
        <StatCard icon={Percent} label="Curso evaluado (promedio)" value={`${evaluatedPct.toFixed(0)} %`} />
        <StatCard
          icon={ClipboardCheck}
          label="Clases en riesgo"
          value={String(classes.filter((c) => c.grades.currentAverage !== null && !isPassing(c.grades.currentAverage)).length)}
          hint="Promedio actual menor a 60"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Materia</TableHead>
              <TableHead className="min-w-40">Curso evaluado</TableHead>
              <TableHead className="text-right">Puntos acumulados</TableHead>
              <TableHead className="text-right">Promedio actual</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {classes.map(({ group, course, grades }) => (
              <TableRow key={group.id}>
                <TableCell>
                  <Link href={`/alumno/clases/${group.id}`} className="flex items-center gap-2 font-medium hover:underline">
                    {/* Punto de color que identifica la clase */}
                    <span className={cn("size-2.5 shrink-0 rounded-full", CLASS_COLORS[group.lms.color].cover)} aria-hidden />
                    {course.name}
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    {course.key} · NRC {group.id}
                  </span>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Progress value={grades.gradedWeight} className="flex-1" aria-label={`Evaluado de ${course.name}`} />
                    <span className="w-10 text-right text-xs tabular-nums">{grades.gradedWeight} %</span>
                  </div>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {grades.earnedPoints.toFixed(1)} / {grades.gradedWeight}
                </TableCell>
                <TableCell
                  className={cn(
                    "text-right font-semibold tabular-nums",
                    // Rojo si el promedio actual es reprobatorio.
                    grades.currentAverage !== null && !isPassing(grades.currentAverage) && "text-destructive",
                  )}
                >
                  {formatGrade(grades.currentAverage)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Promedio actual = puntos acumulados ÷ porcentaje evaluado × 100. La calificación final se define al completar el
        100 % de las actividades.
      </p>
    </>
  );
}
