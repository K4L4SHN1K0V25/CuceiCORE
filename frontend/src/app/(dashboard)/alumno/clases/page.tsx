/**
 * "Mis clases" ("/alumno/clases"): las materias del calendario en curso como
 * tarjetas (franja e insignia de color, nombre, profesor, siguiente entrega y
 * promedio). Entran escalonadas; cada una lleva al aula virtual de la clase.
 * Arriba, las invitaciones a aulas recién abiertas: la clase aparece al unirse.
 */
import type { Metadata } from "next";
import { BookOpen } from "lucide-react";

import { ClassCard } from "@/components/student/class-card";
import { InvitationList } from "@/components/student/invitation-list";
import { EmptyNote, LargeTitle } from "@/components/portal/ui/primitives";
import { requireRole } from "@/lib/auth/dal";
import { getCurrentCalendar, getInvitations, getStudentClasses } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Mis clases" };

/** Rejilla de tarjetas de clase. */
export default async function StudentClassesPage() {
  await requireRole("alumno");
  const [classes, calendar, invitations] = await Promise.all([getStudentClasses(), getCurrentCalendar(), getInvitations()]);
  const now = new Date();
  const pending = classes.reduce((sum, c) => sum + c.actionableCount, 0);

  return (
    <>
      <LargeTitle
        eyebrow={`Calendario ${calendar} · ${classes.length} materias · ${pending} entregas pendientes`}
        title="Mis clases"
      />
      {invitations.length > 0 && (
        <div className="mb-6">
          <InvitationList invitations={invitations} />
        </div>
      )}
      {classes.length === 0 ? (
        <div className="st-surface">
          <EmptyNote icon={BookOpen} title="No tienes clases inscritas" description="Agenda tus materias en Armar horario; cuando el profesor abra el aula te llegará la invitación." />
        </div>
      ) : (
        <div className="st-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {classes.map((view) => (
            <ClassCard key={view.group.id} view={view} now={now} />
          ))}
        </div>
      )}
    </>
  );
}
