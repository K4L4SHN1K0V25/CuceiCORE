/**
 * Registro de un caso nuevo ("/admin/problematicas/nuevo").
 *
 * Acepta valores iniciales por URL, que usan la detección temprana y el
 * detalle de una solicitud:
 *  - `?alumno=` código del alumno relacionado (también rellena "Reportado por").
 *  - `?area=` área responsable (control-escolar, coordinacion, tutorias).
 *  - `?canal=` canal de recepción (p. ej. "deteccion").
 * Los valores desconocidos se ignoran. Diseño: título grande, el formulario
 * en una superficie y, al lado, una guía corta de cómo registrar bien un caso.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

import { CaseForm } from "@/components/admin/case-form";
import { LargeTitle } from "@/components/portal/ui/primitives";
import { CASE_CATEGORIES, CASE_CATEGORY_ORDER, CASE_CHANNELS } from "@/config/cases";
import { requireRole } from "@/lib/auth/dal";
import { getCaseTopics, getStaffOptions } from "@/services/admin";
import { getStudentDirectory } from "@/services/teacher";
import type { CaseChannel } from "@/types/cases";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Nuevo caso · Administrativo" };

interface PageProps {
  searchParams: Promise<{ alumno?: string; area?: string; canal?: string }>;
}

export default async function NewCasePage({ searchParams }: PageProps) {
  const { alumno, area, canal } = await searchParams;
  const user = await requireRole("admin");
  const [students, staff, topics] = await Promise.all([getStudentDirectory(), getStaffOptions(), getCaseTopics()]);
  const student = students.find((s) => s.code === alumno);
  const category = CASE_CATEGORY_ORDER.find((c) => c === area);
  const channel = canal && canal in CASE_CHANNELS ? (canal as CaseChannel) : undefined;
  // Si el caso viene de la detección temprana, lo "reporta" el propio sistema
  const reportedBy = channel === "deteccion" ? "Detección temprana de CuceiCORE" : student?.name;

  return (
    <div className="mx-auto max-w-[72rem]">
      <Link href="/admin/problematicas" className="mb-3 inline-flex items-center gap-0.5 text-[13px] text-primary hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Problemáticas
      </Link>
      <LargeTitle eyebrow="Registra una situación para darle seguimiento hasta resolverla" title="Nuevo caso" />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_300px]">
        <section className="st-surface st-rise p-5 sm:p-6">
          <CaseForm students={students} staff={staff} topics={topics} currentUserCode={user.code} defaults={{ studentCode: student?.code, category, channel, reportedBy }} />
        </section>
        {/* Guía: qué atiende cada área */}
        <aside className="st-stagger flex flex-col gap-3 lg:sticky lg:top-6">
          {CASE_CATEGORY_ORDER.map((c) => {
            const info = CASE_CATEGORIES[c];
            const Icon = info.icon;
            return (
              <div key={c} className="st-surface flex gap-3 p-4">
                <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-primary/10 text-primary">
                  <Icon className="size-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold">{info.title}</p>
                  <p className="text-xs text-muted-foreground">{info.description}</p>
                </div>
              </div>
            );
          })}
        </aside>
      </div>
    </div>
  );
}
