/**
 * "Guía" del portal del profesor ("/profesor/guia"): recorrido guiado, tareas
 * comunes paso a paso y qué hay en cada sección (ver `PortalGuide`).
 */
import type { Metadata } from "next";

import { PortalGuide } from "@/components/portal/portal-guide";
import { requireRole } from "@/lib/auth/dal";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Guía" };

export default async function GuidePage() {
  await requireRole("profesor");
  return <PortalGuide role="profesor" />;
}
