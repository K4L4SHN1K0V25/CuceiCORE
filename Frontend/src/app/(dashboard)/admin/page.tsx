/**
 * Página principal del portal administrativo ("/admin").
 *
 * Server Component que compone el encabezado de la página (`PageHeader`) y la
 * cuadrícula de módulos del rol (`ModulePreviewGrid`), la cual se construye a
 * partir del menú definido en `config/navigation.ts`.
 */
import type { Metadata } from "next";

import { ModulePreviewGrid } from "@/components/layout/module-preview-grid";
import { PageHeader } from "@/components/layout/page-header";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Inicio · Administrativo" };

/**
 * Renderiza el título y la descripción del panel, seguidos de las tarjetas
 * de los módulos del rol "admin".
 */
export default function AdminDashboardPage() {
  return (
    <>
      <PageHeader
        title="Panel administrativo"
        description="Atiende solicitudes de trámites y da seguimiento a problemáticas escolares."
      />
      <ModulePreviewGrid role="admin" phase={5} />
    </>
  );
}
