/**
 * Página "Alumnos" del profesor ("/profesor/alumnos").
 *
 * Lista a los alumnos de todos sus grupos (una fila por alumno y grupo) con
 * su promedio actual, la ponderación ya evaluada y alertas de faltantes o
 * retrasos. Los filtros (búsqueda, grupo, "solo en riesgo") se aplican en el
 * navegador con `StudentsTable`.
 */
import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { StudentsTable, type StudentTableRow } from "@/components/teacher/students-table";
import { requireRole } from "@/lib/auth/dal";
import { getTaughtGroupOptions, getTeacherStudents } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Alumnos · Profesor" };

/** Directorio de alumnos del profesor. */
export default async function TeacherStudentsPage() {
  const user = await requireRole("profesor");
  const students = getTeacherStudents(user.code);

  // Se aplanan los datos a una forma serializable para el Client Component.
  const rows: StudentTableRow[] = students
    .map((s) => ({
      code: s.student.code,
      name: s.student.name,
      groupId: s.group.id,
      groupLabel: `${s.course.name} · ${s.group.section}`,
      average: s.grades.currentAverage,
      gradedWeight: s.grades.gradedWeight,
      missingCount: s.missingCount,
      lateCount: s.lateCount,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "es") || a.groupLabel.localeCompare(b.groupLabel, "es"));
  const groups = getTaughtGroupOptions(user.code).map(({ group, course }) => ({ id: group.id, label: `${course.name} · ${group.section}` }));
  const distinct = new Set(rows.map((r) => r.code)).size;

  return (
    <>
      <PageHeader title="Alumnos" description={`${distinct} alumnos en ${groups.length} grupos.`} />
      <StudentsTable rows={rows} groups={groups} />
    </>
  );
}
