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
import { ChevronLeft, BookOpen } from "lucide-react";

import { EmptyNote, LargeTitle } from "@/components/portal/ui/primitives";
import { TaskForm } from "@/components/teacher/task-form";
import { requireRole } from "@/lib/auth/dal";
import { toDateTimeLocal } from "@/lib/format";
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
  await requireRole("profesor");
  const options = await getTaughtGroupOptions();
  // Solo se preselecciona el grupo si realmente es del profesor.
  const preselected = grupo && options.some((o) => o.group.id === grupo) ? [grupo] : [];
  const backHref = preselected.length ? `/profesor/clases/${preselected[0]}?tab=trabajo` : "/profesor/tareas";

  return (
    <div className="mx-auto max-w-[72rem]">
      <Link href={backHref} className="mb-3 inline-flex items-center gap-0.5 text-[13px] text-primary hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Volver
      </Link>
      <LargeTitle title="Nueva actividad" eyebrow="Publica una tarea en línea o registra una actividad presencial. Puedes publicarla en varios grupos a la vez." />
      {options.length === 0 ? (
        <div className="st-surface">
          <EmptyNote icon={BookOpen} title="Primero crea una clase" description="Las actividades se publican en tus grupos." />
        </div>
      ) : (
        <section className="st-surface st-rise p-5 sm:p-6">
          <TaskForm
          groups={options.map(({ group, course }) => ({ id: group.id, label: `${course.name} · ${group.section}` }))}
          committedWeights={await getCommittedWeights()}
          templates={await getTemplateOptions()}
          preselected={preselected}
          defaultDueAt={suggestedDueAt()}
          />
        </section>
      )}
    </div>
  );
}
