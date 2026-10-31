/**
 * "Crear tablón" ("/profesor/clases/nueva").
 *
 * El profesor ya no crea grupos: el administrativo los arma y se los asigna.
 * Aquí elige uno de sus grupos aceptados sin aula (`?grupo=NRC` lo
 * preselecciona), le pone portada y un aviso de bienvenida opcional. Solo se
 * puede una vez cerrado el registro de materias; al crearlo, sus alumnos
 * reciben la invitación para unirse.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, ChevronLeft, Inbox } from "lucide-react";

import { EmptyNote, LargeTitle } from "@/components/portal/ui/primitives";
import { ClassForm } from "@/components/teacher/class-form";
import { requireRole } from "@/lib/auth/dal";
import { getAssignments } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Crear tablón" };

interface PageProps {
  searchParams: Promise<{ grupo?: string }>;
}

export default async function NewBoardPage({ searchParams }: PageProps) {
  await requireRole("profesor");
  const { grupo } = await searchParams;
  const { items, boardBlocker } = await getAssignments();
  const options = items.filter((i) => i.assignmentStatus === "aceptada" && !i.lmsOpen).map(({ group, course }) => ({ group, course }));

  return (
    <div className="mx-auto max-w-[72rem]">
      <Link href="/profesor/asignaciones" className="mb-3 inline-flex items-center gap-0.5 text-[13px] text-primary hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Asignaciones
      </Link>
      <LargeTitle title="Crear tablón" eyebrow="Al crearlo, tus alumnos inscritos reciben la invitación para unirse a la clase." />
      {boardBlocker ? (
        <div className="st-surface">
          <EmptyNote icon={CalendarClock} title="Todavía no puedes crear tableros" description={`${boardBlocker} Podrás hacerlo cuando cierre el registro de materias.`} />
        </div>
      ) : options.length === 0 ? (
        <div className="st-surface">
          <EmptyNote icon={Inbox} title="No hay grupos pendientes de tablón" description="Acepta primero tus grupos en Asignaciones; los que ya tienen tablón están en Mis clases." />
        </div>
      ) : (
        <section className="st-surface st-rise p-5 sm:p-6">
          <ClassForm options={options} defaultGroupId={options.some((o) => o.group.id === grupo) ? grupo : undefined} />
        </section>
      )}
    </div>
  );
}
