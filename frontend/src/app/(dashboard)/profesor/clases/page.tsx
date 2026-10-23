/**
 * Página "Mis clases" del profesor ("/profesor/clases").
 *
 * Muestra una tarjeta por cada grupo que imparte en el calendario en curso
 * (varios grupos simultáneos, incluso de la misma materia) y el botón para
 * crear una clase nueva.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { TeacherClassCard } from "@/components/teacher/teacher-class-card";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/dal";
import { getCurrentCalendar } from "@/services/student";
import { countDistinctStudents, getTeacherClasses } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Mis clases · Profesor" };

/** Cuadrícula de grupos del profesor. */
export default async function TeacherClassesPage() {
  await requireRole("profesor");
  const classes = await getTeacherClasses();
  const newClassButton = (
    <Link href="/profesor/clases/nueva" className={buttonVariants()}>
      <Plus /> Nueva clase
    </Link>
  );

  return (
    <>
      <PageHeader
        title="Mis clases"
        description={`Calendario ${(await getCurrentCalendar())} · ${classes.length} grupos · ${countDistinctStudents(classes)} alumnos`}
        actions={newClassButton}
      />
      {classes.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Aún no tienes clases"
          description="Crea tu primera clase para publicar actividades y avisos."
          action={newClassButton}
        />
      ) : (
        <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {classes.map((view) => (
            <TeacherClassCard key={view.group.id} view={view} />
          ))}
        </div>
      )}
    </>
  );
}
