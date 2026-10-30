/**
 * Página "Nueva clase" ("/profesor/clases/nueva").
 *
 * Muestra el formulario de creación: materia de la malla, sección,
 * personalización del aula, horario y alumnos. Al guardar, la acción
 * `createClass` asigna el NRC y redirige al aula del grupo nuevo.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

import { LargeTitle } from "@/components/portal/ui/primitives";
import { ClassForm } from "@/components/teacher/class-form";
import { requireRole } from "@/lib/auth/dal";
import { getCurrentCalendar } from "@/services/student";
import { getCourseOptions, getStudentDirectory } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Nueva clase" };

/** Formulario de creación de clase. */
export default async function NewClassPage() {
  await requireRole("profesor");
  return (
    <div className="mx-auto max-w-[72rem]">
      <Link href="/profesor/clases" className="mb-3 inline-flex items-center gap-0.5 text-[13px] text-primary hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Mis clases
      </Link>
      <LargeTitle title="Nueva clase" eyebrow={`Se creará en el calendario ${(await getCurrentCalendar())}.`} />
      <section className="st-surface st-rise p-5 sm:p-6">
        <ClassForm courses={await getCourseOptions()} students={await getStudentDirectory()} />
      </section>
    </div>
  );
}
