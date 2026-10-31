/**
 * "Crear grupos" ("/admin/oferta/nueva").
 *
 * Captura de uno o varios grupos desde la malla: materia, sección, cupo,
 * profesor y horario. Se guardan todos o ninguno; cada profesor recibe un
 * aviso para aceptar su grupo o proponer otro horario.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

import { GroupForm } from "@/components/admin/group-form";
import { LargeTitle } from "@/components/portal/ui/primitives";
import { requireRole } from "@/lib/auth/dal";
import { getCourseOptions, getProfessorOptions } from "@/services/admin";
import { getCurrentCalendar } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Crear grupos · Administrativo" };

export default async function NewGroupsPage() {
  await requireRole("admin");
  const [courses, professors, calendar] = await Promise.all([getCourseOptions(), getProfessorOptions(), getCurrentCalendar()]);
  return (
    <div className="mx-auto max-w-[72rem]">
      <Link href="/admin/oferta" className="mb-3 inline-flex items-center gap-0.5 text-[13px] text-primary hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Oferta académica
      </Link>
      <LargeTitle
        title="Crear grupos"
        eyebrow={`Calendario ${calendar} · agrega varios grupos y guárdalos juntos; no pueden chocar el profesor ni el aula.`}
      />
      <GroupForm courses={courses} professors={professors} />
    </div>
  );
}
