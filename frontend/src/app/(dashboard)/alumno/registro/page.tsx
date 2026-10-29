/**
 * Página "Armar horario" ("/alumno/registro").
 *
 * Prepara en el servidor la oferta del calendario (la misma del trámite de
 * alta) y el horario actual del alumno, y los pasa al componente de cliente
 * `ScheduleBuilder`, donde se eligen grupos y se registra la selección.
 */
import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { ScheduleBuilder } from "@/components/student/schedule-builder";
import { requireRole } from "@/lib/auth/dal";
import { getAltaOptions, getCurrentCalendar, getSchedule } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Armar horario" };

/** Oferta + horario actual → armador interactivo. */
export default async function StudentRegistrationPage() {
  await requireRole("alumno");
  const [offer, current, calendar] = await Promise.all([getAltaOptions(), getSchedule(), getCurrentCalendar()]);

  return (
    <>
      <PageHeader
        title="Armar horario"
        description={`Calendario ${calendar} · Elige un grupo por materia; los que no tienen cupo o se traslapan con tu horario aparecen bloqueados.`}
      />
      <ScheduleBuilder offer={offer} current={current} calendar={calendar} />
    </>
  );
}
