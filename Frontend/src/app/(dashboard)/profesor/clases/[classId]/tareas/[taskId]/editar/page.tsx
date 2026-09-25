/**
 * Edición de una actividad ("/profesor/clases/[classId]/tareas/[taskId]/editar").
 *
 * Reutiliza `TaskForm` en modo edición: el grupo queda fijo y la
 * ponderación disponible no cuenta el peso actual de la propia actividad.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { TaskForm } from "@/components/teacher/task-form";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/dal";
import { toDateTimeLocal } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getCommittedWeights, getTeacherTask, getTemplateOptions } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Editar actividad" };

interface PageProps {
  params: Promise<{ classId: string; taskId: string }>;
}

/** Formulario de edición precargado con la actividad. */
export default async function EditTaskPage({ params }: PageProps) {
  const { classId, taskId } = await params;
  const user = await requireRole("profesor");
  const data = getTeacherTask(user.code, classId, taskId);
  if (!data) notFound();
  const { task, group, course } = data;

  return (
    <>
      <Link
        href={`/profesor/clases/${group.id}/tareas/${task.id}`}
        className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2")}
      >
        <ArrowLeft /> Volver a la actividad
      </Link>
      <PageHeader title="Editar actividad" description={`${course.name} · ${group.section} · NRC ${group.id}`} />
      <TaskForm
        task={task}
        groups={[{ id: group.id, label: `${course.name} · ${group.section}` }]}
        committedWeights={getCommittedWeights(user.code, task.id)}
        templates={getTemplateOptions()}
        defaultDueAt={toDateTimeLocal(task.dueAt)}
      />
    </>
  );
}
