/**
 * Página principal del portal del alumno ("/alumno").
 *
 * Server Component que compone el encabezado de la página (`PageHeader`) y la
 * cuadrícula de módulos del rol (`ModulePreviewGrid`), la cual se construye a
 * partir del menú definido en `config/navigation.ts`.
 */
import type { Metadata } from "next";

import { ModulePreviewGrid } from "@/components/layout/module-preview-grid";
import { PageHeader } from "@/components/layout/page-header";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Inicio · Alumno" };

/**
 * Renderiza el título y la descripción del panel, seguidos de las tarjetas
 * de los módulos del rol "alumno".
 */
export default function AlumnoDashboardPage() {
  return (
    <>
      <PageHeader
        title="Panel del alumno"
        description="Tus clases, información académica y trámites en un solo lugar."
      />
      <ModulePreviewGrid role="alumno" phase={3} />
    </>
  );
}
