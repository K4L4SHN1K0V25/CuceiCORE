/**
 * Actividad en el portal del profesor ("/profesor/clases/[classId]/tareas/[taskId]").
 *
 * Muestra:
 *  - Encabezado con modalidad, categoría, ponderación, fecha límite y los
 *    botones "Editar" y "Eliminar".
 *  - Instrucciones y material adjunto (descargable).
 *  - Indicadores: entregas recibidas, calificaciones asentadas y promedio.
 *  - Lista de evaluación (`GradingForm`): una fila por alumno para descargar
 *    su entrega y asentar calificación y retroalimentación. En actividades
 *    presenciales no hay entrega: solo se asienta la calificación.
 * Responde 404 si la actividad no pertenece a un grupo del profesor.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarClock, Download, FileText, Pencil } from "lucide-react";

import { StatCard } from "@/components/shared/stat-card";
import { DeleteTaskButton } from "@/components/teacher/delete-task-button";
import { GradingForm } from "@/components/teacher/grading-form";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { average } from "@/lib/academic";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTime, formatFileSize, formatGrade, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getTeacherTask } from "@/services/teacher";

interface PageProps {
  params: Promise<{ classId: string; taskId: string }>;
}

/** Título dinámico de la pestaña: título de la actividad. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { classId, taskId } = await params;
  await requireRole("profesor");
  return { title: (await getTeacherTask(classId, taskId))?.task.title ?? "Actividad" };
}

/** Detalle de la actividad con la lista de evaluación. */
export default async function TeacherTaskPage({ params }: PageProps) {
  const { classId, taskId } = await params;
  await requireRole("profesor");
  const data = await getTeacherTask(classId, taskId);
  if (!data) notFound();

  const { task, group, course, rows, studentCount, submittedCount, gradedCount, toReviewCount } = data;
  const now = new Date();
  const taskAverage = average(rows.flatMap((r) => r.submission?.grade ?? []));
  // Registros que se perderían al eliminar la actividad.
  const affected = rows.filter((r) => r.submission).length;

  return (
    <>
      <Link
        href={`/profesor/clases/${group.id}?tab=trabajo`}
        // max-w-full + truncate: un nombre de materia largo no debe desbordar la página en móvil
        className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2 max-w-full")}
      >
        <ArrowLeft /> <span className="truncate">{course.name} · {group.section}</span>
      </Link>

      {/* --- Encabezado --- */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap gap-2">
            <Badge variant="outline">{task.mode === "online" ? "En línea" : "Presencial"}</Badge>
            <Badge variant="secondary">{task.category}</Badge>
            <Badge variant="secondary">{task.weight} % de la calificación</Badge>
          </div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{task.title}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <CalendarClock className="size-4" aria-hidden />
            {task.mode === "online" ? "Fecha límite" : "Fecha de realización"}: {formatDateTime(task.dueAt)} ·{" "}
            {formatRelative(task.dueAt, now)}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/profesor/clases/${group.id}/tareas/${task.id}/editar`} className={buttonVariants({ variant: "outline" })}>
            <Pencil /> Editar
          </Link>
          <DeleteTaskButton classId={group.id} taskId={task.id} title={task.title} affected={affected} />
        </div>
      </div>

      {/* --- Indicadores --- */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {task.mode === "online" ? (
          <StatCard label="Entregas" value={`${submittedCount}/${studentCount}`} hint={`${toReviewCount} por revisar`} />
        ) : (
          <StatCard label="Modalidad" value="Presencial" hint="Sin entrega de archivos" />
        )}
        <StatCard
          label="Calificadas"
          value={`${gradedCount}/${studentCount}`}
          hint={`${studentCount - gradedCount} sin calificación`}
        />
        <StatCard label="Promedio de la actividad" value={formatGrade(taskAverage)} hint="Solo alumnos calificados" />
      </div>

      {/* --- Instrucciones y material --- */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Instrucciones</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm leading-relaxed whitespace-pre-line">{task.description || "Sin instrucciones."}</p>
          {task.attachments.length > 0 && (
            <ul className="grid gap-2 sm:grid-cols-2">
              {task.attachments.map((file) => (
                <li key={file.id}>
                  <a
                    href={`/api/archivos/${file.id}`}
                    download
                    className="flex items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/60"
                  >
                    <FileText className="size-5 shrink-0 text-primary" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{file.name}</span>
                      <span className="text-xs text-muted-foreground">{formatFileSize(file.size)}</span>
                    </span>
                    <Download className="size-4 text-muted-foreground" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* --- Lista de evaluación --- */}
      <h2 className="mb-3 font-heading text-lg font-medium">
        {task.mode === "online" ? "Entregas y calificaciones" : "Asentar calificaciones"}
      </h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">El grupo no tiene alumnos inscritos.</p>
      ) : (
        <GradingForm classId={group.id} taskId={task.id} mode={task.mode} rows={rows} />
      )}
    </>
  );
}
