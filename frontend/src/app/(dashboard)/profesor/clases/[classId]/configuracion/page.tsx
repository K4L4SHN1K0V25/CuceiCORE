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
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { ClassForm } from "@/components/teacher/class-form";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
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
  const user = await requireRole("profesor");
  const group = getTaughtGroup(user.code, classId);
  if (!group) notFound();
  const course = getCourse(group.courseKey);

  return (
    <>
      <Link href={`/profesor/clases/${group.id}`} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2")}>
        <ArrowLeft /> Volver a la clase
      </Link>
      <PageHeader
        title="Configurar clase"
        description={`${course.name} · ${course.key} · Sección ${group.section} · NRC ${group.id}`}
      />
      {/* Tras guardar, el formulario conserva lo capturado (que ya coincide con lo guardado) */}
      <ClassForm group={group} students={getStudentDirectory()} />
    </>
  );
}
