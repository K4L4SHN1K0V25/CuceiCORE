/**
 * "Armar horario" ("/alumno/registro").
 *
 * Prepara en el servidor la oferta del calendario (la misma del trámite de
 * alta) y el horario actual del alumno, y los pasa al componente de cliente
 * `ScheduleBuilder`: oferta en listas agrupadas con botón +/✓, "Mi selección"
 * como carrito y la vista previa de la semana.
 */
import type { Metadata } from "next";

import { ScheduleBuilder } from "@/components/student/schedule-builder";
import { LargeTitle } from "@/components/portal/ui/primitives";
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
      <LargeTitle
        eyebrow={`Calendario ${calendar} · un grupo por materia; los que no tienen cupo o chocan con tu horario se bloquean`}
        title="Armar horario"
      />
      <ScheduleBuilder offer={offer} current={current} calendar={calendar} />
    </>
  );
}
