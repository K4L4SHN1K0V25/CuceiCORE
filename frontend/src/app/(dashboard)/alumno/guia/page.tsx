/**
 * Página "Guía" del portal ("/alumno/guia"): recorrido guiado, tareas comunes
 * paso a paso y qué hay en cada sección (ver `RoleGuide`).
 */
import type { Metadata } from "next";

import { RoleGuide } from "@/components/shared/role-guide";
import { requireRole } from "@/lib/auth/dal";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Guía" };

export default async function GuidePage() {
  await requireRole("alumno");
  return <RoleGuide role="alumno" />;
}
