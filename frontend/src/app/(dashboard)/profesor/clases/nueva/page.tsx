/**
 * Página "Nueva clase" ("/profesor/clases/nueva").
 *
 * Muestra el formulario de creación: materia de la malla, sección,
 * personalización del aula, horario y alumnos. Al guardar, la acción
 * `createClass` asigna el NRC y redirige al aula del grupo nuevo.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { ClassForm } from "@/components/teacher/class-form";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/dal";
import { getCurrentCalendar } from "@/services/student";
import { cn } from "@/lib/utils";
import { getCourseOptions, getStudentDirectory } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Nueva clase" };

/** Formulario de creación de clase. */
export default async function NewClassPage() {
  await requireRole("profesor");
  return (
    <>
      <Link href="/profesor/clases" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2")}>
        <ArrowLeft /> Mis clases
      </Link>
      <PageHeader title="Nueva clase" description={`Se creará en el calendario ${(await getCurrentCalendar())}.`} />
      <ClassForm courses={await getCourseOptions()} students={await getStudentDirectory()} />
    </>
  );
}
