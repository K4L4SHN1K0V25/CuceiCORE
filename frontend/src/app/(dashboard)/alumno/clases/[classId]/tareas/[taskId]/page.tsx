/**
 * Detalle de una tarea ("/alumno/clases/[classId]/tareas/[taskId]").
 *
 * Columna principal: instrucciones, fecha límite, ponderación y plantillas
 * descargables. Columna lateral:
 *  - Tareas en línea → panel "Tu trabajo" para entregar (SubmissionPanel).
 *  - Tareas presenciales → aviso de que se evalúan en el aula y, si ya
 *    existe, la calificación registrada por el profesor.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarClock, Download, FileText, Percent, Users } from "lucide-react";

import { TASK_STATUS, TaskStatusBadge } from "@/components/shared/status-badges";
import { SubmissionPanel } from "@/components/student/submission-panel";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTime, formatFileSize, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getStudentTask } from "@/services/student";

interface PageProps {
  params: Promise<{ classId: string; taskId: string }>;
}

/** Título dinámico: nombre de la tarea. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { classId, taskId } = await params;
  await requireRole("alumno");
  return { title: (await getStudentTask(classId, taskId))?.task.title ?? "Tarea" };
}

/** Renderiza instrucciones y el panel de entrega o calificación. */
export default async function StudentTaskPage({ params }: PageProps) {
  const { classId, taskId } = await params;
  await requireRole("alumno");
  const view = await getStudentTask(classId, taskId);
  if (!view) notFound();

  const { task, course, group, submission, status } = view;
  const now = new Date();
  const statusColor = TASK_STATUS[status].className;

  return (
    <>
      {/* max-w-full + truncate: un nombre de materia largo no debe desbordar la página en móvil */}
      <Link href={`/alumno/clases/${group.id}`} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2 max-w-full")}>
        <ArrowLeft /> <span className="truncate">{course.name}</span>
      </Link>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* --- Instrucciones --- */}
        <div className="flex flex-col gap-6 lg:col-span-2">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <TaskStatusBadge status={status} />
              <span className="text-sm text-muted-foreground">{task.category}</span>
            </div>
            <h1 className="font-heading text-2xl font-semibold tracking-tight">{task.title}</h1>
            <p className="text-sm text-muted-foreground">
              {group.professorName} · publicada el {formatDateTime(task.createdAt)}
            </p>
          </div>

          {/* Datos clave de la actividad: el encabezado de cada caja lleva el color del estado del entregable */}
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="overflow-hidden rounded-lg border">
              <dt className={cn("flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium", statusColor)}>
                <CalendarClock className="size-3.5" aria-hidden /> Fecha límite
              </dt>
              <dd className="px-3 pt-2 text-sm font-medium">{formatDateTime(task.dueAt)}</dd>
              <dd className="px-3 pb-2 text-xs text-muted-foreground">{formatRelative(task.dueAt, now)}</dd>
            </div>
            <div className="overflow-hidden rounded-lg border">
              <dt className={cn("flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium", statusColor)}>
                <Percent className="size-3.5" aria-hidden /> Ponderación
              </dt>
              <dd className="p-3 pt-2 text-sm font-medium">{task.weight} % de la calificación final</dd>
            </div>
            <div className="overflow-hidden rounded-lg border">
              <dt className={cn("flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium", statusColor)}>
                <Users className="size-3.5" aria-hidden /> Modalidad
              </dt>
              <dd className="p-3 pt-2 text-sm font-medium">{task.mode === "online" ? "Entrega en línea" : "Presencial"}</dd>
            </div>
          </dl>

          <section>
            <h2 className="mb-2 font-medium">Instrucciones</h2>
            {/* `whitespace-pre-line` respeta los saltos de línea del texto del profesor */}
            <p className="text-sm leading-relaxed whitespace-pre-line">{task.description}</p>
          </section>

          {task.attachments.length > 0 && (
            <section>
              <h2 className="mb-2 font-medium">Material y plantillas</h2>
              <ul className="grid gap-2 sm:grid-cols-2">
                {task.attachments.map((file) => (
                  <li key={file.id}>
                    {/* Enlace a la ruta de descarga; `download` sugiere guardar el archivo */}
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
            </section>
          )}
        </div>

        {/* --- Panel lateral --- */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>{task.mode === "online" ? "Tu trabajo" : "Evaluación presencial"}</CardTitle>
            <CardAction>
              <TaskStatusBadge status={status} />
            </CardAction>
          </CardHeader>
          <CardContent>
            {task.mode === "online" ? (
              // `key={status}` remonta el panel al cambiar el estado (p. ej. tras
              // entregar o anular), reiniciando su estado interno de archivos.
              <SubmissionPanel key={status} classId={group.id} taskId={task.id} status={status} submission={submission} />
            ) : submission?.grade !== undefined ? (
              <div className="rounded-lg bg-primary/10 p-4 text-center">
                <p className="text-sm text-muted-foreground">Calificación registrada</p>
                <p className="font-heading text-4xl font-semibold text-primary tabular-nums">
                  {submission.grade}
                  <span className="text-lg text-muted-foreground">/100</span>
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Esta actividad se realiza en el aula. No requiere entregar archivos; el profesor registrará tu
                calificación directamente.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
