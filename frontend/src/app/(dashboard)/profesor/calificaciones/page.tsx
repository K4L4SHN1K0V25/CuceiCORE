/**
 * Página "Calificaciones" del profesor ("/profesor/calificaciones").
 *
 * Administración académica de todos los grupos del semestre:
 *  - Resumen por grupo: promedio, alumnos aprobando / en riesgo y
 *    ponderación evaluada. Cada fila selecciona el grupo (`?grupo=NRC`).
 *  - Libreta completa del grupo elegido (por defecto, el primero), con
 *    puntos acumulados (calificación final sobre 100) y promedio actual, y
 *    exportación a CSV.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Download } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { GradebookTable } from "@/components/teacher/gradebook-table";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CLASS_COLORS } from "@/config/class-colors";
import { requireRole } from "@/lib/auth/dal";
import { formatGrade } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getGradebook, getTaughtGroupOptions } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Calificaciones · Profesor" };

interface PageProps {
  searchParams: Promise<{ grupo?: string }>;
}

/** Resumen de todos los grupos + libreta del grupo seleccionado. */
export default async function TeacherGradesPage({ searchParams }: PageProps) {
  const { grupo } = await searchParams;
  await requireRole("profesor");
  // Una libreta por grupo, pedidas en paralelo.
  const gradebooks = (await Promise.all((await getTaughtGroupOptions()).map(({ group }) => getGradebook(group.id)))).map((g) => g!);

  if (gradebooks.length === 0) {
    return (
      <>
        <PageHeader title="Calificaciones" />
        <EmptyState icon={BookOpen} title="No tienes grupos asignados" />
      </>
    );
  }

  const selected = gradebooks.find((g) => g.group.id === grupo) ?? gradebooks[0];

  return (
    <>
      <PageHeader title="Calificaciones" description="Promedios de tus grupos y libreta de calificaciones por grupo." />

      {/* --- Resumen por grupo --- */}
      <div className="mb-8 overflow-x-auto rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Grupo</TableHead>
              <TableHead className="text-right">Alumnos</TableHead>
              <TableHead className="text-right">Evaluado</TableHead>
              <TableHead className="text-right">Promedio</TableHead>
              <TableHead className="text-right">Aprobando</TableHead>
              <TableHead className="text-right">En riesgo</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {gradebooks.map((gb) => {
              // Ponderación evaluada del grupo: actividades con al menos una calificación.
              const evaluated = gb.tasks.filter((_, i) => gb.taskAverages[i] !== null).reduce((s, t) => s + t.weight, 0);
              const isSelected = gb.group.id === selected.group.id;
              return (
                <TableRow key={gb.group.id} className={cn(isSelected && "bg-primary/5")}>
                  <TableCell>
                    <Link
                      href={`/profesor/calificaciones?grupo=${gb.group.id}`}
                      aria-current={isSelected ? "page" : undefined}
                      className="flex items-center gap-3 hover:underline"
                    >
                      <span className={cn("h-8 w-1 shrink-0 rounded-full", CLASS_COLORS[gb.group.lms.color].cover)} aria-hidden />
                      <span>
                        <span className="block font-medium">{gb.course.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {gb.group.section} · NRC {gb.group.id}
                        </span>
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{gb.rows.length}</TableCell>
                  <TableCell className="text-right tabular-nums">{evaluated} %</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatGrade(gb.groupAverage)}</TableCell>
                  <TableCell className="text-right text-emerald-700 tabular-nums dark:text-emerald-300">{gb.passingCount}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", gb.failingCount > 0 && "text-destructive")}>{gb.failingCount}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* --- Libreta del grupo seleccionado --- */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-lg font-medium">
          {selected.course.name} · {selected.group.section}
        </h2>
        <div className="flex gap-2">
          <Link href={`/profesor/clases/${selected.group.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Ir al aula
          </Link>
          <a href={`/api/profesor/calificaciones/${selected.group.id}`} download className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Download /> Exportar CSV
          </a>
        </div>
      </div>
      <GradebookTable gradebook={selected} />
    </>
  );
}
