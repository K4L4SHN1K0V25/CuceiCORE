/**
 * Configuración de una clase ("/profesor/clases/[classId]/configuracion").
 *
 * Reutiliza el formulario de creación en modo edición para cambiar la
 * portada (color y descripción), el horario y la lista de alumnos.
 * Responde 404 si el grupo no es del profesor.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";

import { LargeTitle } from "@/components/portal/ui/primitives";
import { ClassForm } from "@/components/teacher/class-form";
import { requireRole } from "@/lib/auth/dal";
import { getCourse } from "@/services/student";
import { getStudentDirectory, getTaughtGroup } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Configurar clase" };

interface PageProps {
  params: Promise<{ classId: string }>;
}

/** Formulario de configuración del grupo. */
export default async function ClassSettingsPage({ params }: PageProps) {
  const { classId } = await params;
  await requireRole("profesor");
  const group = await getTaughtGroup(classId);
  if (!group) notFound();
  const course = await getCourse(group.courseKey);

  return (
    <div className="mx-auto max-w-[72rem]">
      <Link href={`/profesor/clases/${group.id}`} className="mb-3 inline-flex items-center gap-0.5 text-[13px] text-primary hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Volver a la clase
      </Link>
      <LargeTitle title="Configurar clase" eyebrow={`${course.name} · ${course.key} · Sección ${group.section} · NRC ${group.id}`} />
      {/* Tras guardar, el formulario conserva lo capturado (que ya coincide con lo guardado) */}
      <section className="st-surface st-rise p-5 sm:p-6">
        <ClassForm group={group} students={await getStudentDirectory()} />
      </section>
    </div>
  );
}
