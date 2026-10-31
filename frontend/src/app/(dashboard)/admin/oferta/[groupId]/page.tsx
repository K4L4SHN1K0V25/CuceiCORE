/**
 * Detalle de un grupo de la oferta ("/admin/oferta/[groupId]").
 *
 * Resumen (profesor, estado, inscritos, lugares liberados, propuesta) y el
 * mismo formulario de captura con una sola fila para cambiar sección, cupo,
 * profesor u horario. Si cambia el profesor o el horario, el profesor debe
 * volver a aceptarlo. Un grupo sin alumnos ni actividades se puede borrar.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";

import { GroupForm } from "@/components/admin/group-form";
import { DeleteGroupButton } from "@/components/admin/offer-parts";
import { Chip, LargeTitle } from "@/components/portal/ui/primitives";
import { ASSIGNMENT_STATUS } from "@/config/offer";
import { requireRole } from "@/lib/auth/dal";
import { formatSessions } from "@/lib/format";
import { getAdminGroup, getCourseOptions, getProfessorOptions } from "@/services/admin";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Grupo · Administrativo" };

interface PageProps {
  params: Promise<{ groupId: string }>;
}

export default async function AdminGroupPage({ params }: PageProps) {
  await requireRole("admin");
  const { groupId } = await params;
  const [view, courses, professors] = await Promise.all([getAdminGroup(groupId), getCourseOptions(), getProfessorOptions()]);
  if (!view) notFound();
  const { group, course } = view;
  const status = ASSIGNMENT_STATUS[view.assignmentStatus];

  const facts = [
    { label: "Profesor", value: view.professor?.name ?? "Sin profesor" },
    { label: "Inscritos", value: `${view.enrolled} de ${view.capacity}` },
    { label: "Lugares liberados", value: String(view.released) },
    { label: "Aula virtual", value: view.lmsOpen ? "Tablón creado" : "Sin tablón" },
  ];

  return (
    <div className="mx-auto flex max-w-[72rem] flex-col gap-5">
      <div>
        <Link href="/admin/oferta" className="mb-3 inline-flex items-center gap-0.5 text-[13px] text-primary hover:underline">
          <ChevronLeft className="size-4" aria-hidden /> Oferta académica
        </Link>
        <LargeTitle
          className="mb-0"
          eyebrow={`${course.key} · NRC ${group.id} · ${formatSessions(group.sessions)}`}
          title={`${course.name} · ${group.section}`}
          actions={<DeleteGroupButton groupId={group.id} disabled={view.enrolled > 0 || view.lmsOpen} />}
        />
      </div>

      <section className="st-surface grid gap-4 p-5 sm:grid-cols-5">
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Respuesta del profesor</span>
          <Chip tone={status.tone} className="w-fit">
            {status.label}
          </Chip>
        </div>
        {facts.map((f) => (
          <div key={f.label} className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">{f.label}</span>
            <span className="text-[15px] font-semibold">{f.value}</span>
          </div>
        ))}
        {view.proposal?.status === "pendiente" && (
          <p className="text-[13px] sm:col-span-5">
            Propuesta pendiente: {formatSessions(view.proposal.sessions)}.{" "}
            <Link href="/admin/oferta?vista=propuestas" className="font-medium text-primary hover:underline">
              Resolverla
            </Link>
          </p>
        )}
      </section>

      <GroupForm
        courses={courses}
        professors={professors}
        edit={{
          groupId: group.id,
          draft: {
            courseKey: group.courseKey,
            section: group.section,
            capacity: view.capacity,
            professorCode: view.professor?.code ?? "",
            sessions: group.sessions,
          },
        }}
      />
    </div>
  );
}
