/**
 * Edición de una actividad ("/profesor/clases/[classId]/tareas/[taskId]/editar").
 *
 * Reutiliza `TaskForm` en modo edición: el grupo queda fijo y la
 * ponderación disponible no cuenta el peso actual de la propia actividad.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";

import { LargeTitle } from "@/components/portal/ui/primitives";
import { TaskForm } from "@/components/teacher/task-form";
import { requireRole } from "@/lib/auth/dal";
import { toDateTimeLocal } from "@/lib/format";
import { getCommittedWeights, getTeacherTask, getTemplateOptions } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Editar actividad" };

interface PageProps {
  params: Promise<{ classId: string; taskId: string }>;
}

/** Formulario de edición precargado con la actividad. */
export default async function EditTaskPage({ params }: PageProps) {
  const { classId, taskId } = await params;
  await requireRole("profesor");
  const data = await getTeacherTask(classId, taskId);
  if (!data) notFound();
  const { task, group, course } = data;

  return (
    <div className="mx-auto max-w-[72rem]">
      <Link href={`/profesor/clases/${group.id}/tareas/${task.id}`} className="mb-3 inline-flex items-center gap-0.5 text-[13px] text-primary hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Volver a la actividad
      </Link>
      <LargeTitle title="Editar actividad" eyebrow={`${course.name} · ${group.section} · NRC ${group.id}`} />
      <section className="st-surface st-rise p-5 sm:p-6">
        <TaskForm
        task={task}
        groups={[{ id: group.id, label: `${course.name} · ${group.section}` }]}
        committedWeights={await getCommittedWeights(task.id)}
        templates={await getTemplateOptions()}
        defaultDueAt={toDateTimeLocal(task.dueAt)}
      />
      </section>
    </div>
  );
}
