/**
 * Registro de un caso nuevo ("/admin/problematicas/nuevo").
 *
 * Acepta valores iniciales por URL, que usan la detección temprana y el
 * detalle de una solicitud:
 *  - `?alumno=` código del alumno relacionado (también rellena "Reportado por").
 *  - `?area=` área responsable (control-escolar, coordinacion, tutorias).
 *  - `?canal=` canal de recepción (p. ej. "deteccion").
 * Los valores desconocidos se ignoran.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { CaseForm } from "@/components/admin/case-form";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { CASE_CATEGORY_ORDER, CASE_CHANNELS } from "@/config/cases";
import { requireRole } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { getStaffOptions } from "@/services/admin";
import { getStudentDirectory } from "@/services/teacher";
import type { CaseChannel } from "@/types/cases";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Nuevo caso · Administrativo" };

interface PageProps {
  searchParams: Promise<{ alumno?: string; area?: string; canal?: string }>;
}

/** Formulario de caso con los catálogos y los valores iniciales validados. */
export default async function NewCasePage({ searchParams }: PageProps) {
  const { alumno, area, canal } = await searchParams;
  const user = await requireRole("admin");
  const students = await getStudentDirectory();

  const student = students.find((s) => s.code === alumno);
  const category = CASE_CATEGORY_ORDER.find((c) => c === area);
  const channel = canal && canal in CASE_CHANNELS ? (canal as CaseChannel) : undefined;
  // Si el caso viene de la detección temprana, lo "reporta" el propio sistema.
  const reportedBy = channel === "deteccion" ? "Detección temprana de CuceiCORE" : student?.name;

  return (
    <>
      <Link href="/admin/problematicas" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2")}>
        <ArrowLeft /> Problemáticas
      </Link>
      <PageHeader title="Nuevo caso" description="Registra una situación para darle seguimiento hasta resolverla." />
      <div className="max-w-3xl">
        <CaseForm
          students={students}
          staff={await getStaffOptions()}
          currentUserCode={user.code}
          defaults={{ studentCode: student?.code, category, channel, reportedBy }}
        />
      </div>
    </>
  );
}
