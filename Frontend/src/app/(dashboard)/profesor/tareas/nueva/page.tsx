/**
 * Nueva actividad ("/profesor/tareas/nueva?grupo=NRC").
 *
 * Formulario para publicar una actividad en uno o varios grupos del
 * profesor. Con `?grupo=` llega preseleccionado el grupo desde el que se
 * abrió (p. ej. desde el aula de la clase). La fecha límite propuesta es
 * dentro de una semana a las 23:59.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, BookOpen } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { TaskForm } from "@/components/teacher/task-form";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/dal";
import { toDateTimeLocal } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getCommittedWeights, getTaughtGroupOptions, getTemplateOptions } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Nueva actividad" };

interface PageProps {
  searchParams: Promise<{ grupo?: string }>;
}

/** Fecha límite sugerida: dentro de 7 días a las 23:59 (hora de Guadalajara). */
function suggestedDueAt(): string {
  const inAWeek = toDateTimeLocal(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString());
  return `${inAWeek.slice(0, 10)}T23:59`;
}

/** Formulario de creación de actividades. */
export default async function NewTaskPage({ searchParams }: PageProps) {
  const { grupo } = await searchParams;
  const user = await requireRole("profesor");
  const options = getTaughtGroupOptions(user.code);
  // Solo se preselecciona el grupo si realmente es del profesor.
  const preselected = grupo && options.some((o) => o.group.id === grupo) ? [grupo] : [];
  const backHref = preselected.length ? `/profesor/clases/${preselected[0]}?tab=trabajo` : "/profesor/tareas";

  return (
    <>
      <Link href={backHref} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2")}>
        <ArrowLeft /> Volver
      </Link>
      <PageHeader
        title="Nueva actividad"
        description="Publica una tarea en línea o registra una actividad presencial. Puedes publicarla en varios grupos a la vez."
      />
      {options.length === 0 ? (
        <EmptyState icon={BookOpen} title="Primero crea una clase" />
      ) : (
        <TaskForm
          groups={options.map(({ group, course }) => ({ id: group.id, label: `${course.name} · ${group.section}` }))}
          committedWeights={getCommittedWeights(user.code)}
          templates={getTemplateOptions()}
          preselected={preselected}
          defaultDueAt={suggestedDueAt()}
        />
      )}
    </>
  );
}
