/**
 * Página "Mis clases" ("/alumno/clases").
 *
 * Lista en tarjetas los grupos en los que está inscrito el alumno durante el
 * calendario en curso. Cada tarjeta enlaza al aula virtual de la clase.
 */
import type { Metadata } from "next";
import { BookOpen } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ClassCard } from "@/components/student/class-card";
import { requireRole } from "@/lib/auth/dal";
import { CURRENT_CALENDAR } from "@/mocks/data/students";
import { getStudentClasses } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Mis clases" };

/** Rejilla responsiva de tarjetas de clase. */
export default async function StudentClassesPage() {
  const user = await requireRole("alumno");
  const classes = getStudentClasses(user.code);
  const now = new Date();

  return (
    <>
      <PageHeader title="Mis clases" description={`Calendario ${CURRENT_CALENDAR} · ${classes.length} materias inscritas`} />
      {classes.length === 0 ? (
        <EmptyState icon={BookOpen} title="No tienes clases inscritas" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {classes.map((view) => (
            <ClassCard key={view.group.id} view={view} now={now} />
          ))}
        </div>
      )}
    </>
  );
}
