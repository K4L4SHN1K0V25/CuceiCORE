/**
 * "Guía" del portal del alumno ("/alumno/guia"): recorrido guiado, tareas comunes
 * paso a paso y qué hay en cada sección (ver `PortalGuide`).
 */
import type { Metadata } from "next";

import { PortalGuide } from "@/components/portal/portal-guide";
import { requireRole } from "@/lib/auth/dal";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Guía" };

export default async function GuidePage() {
  await requireRole("alumno");
  return <PortalGuide role="alumno" />;
}
