/**
 * Asignaciones del profesor ("/profesor/asignaciones").
 *
 * Grupos que el administrativo le asignó en el calendario, en tres bloques:
 *  1. Por responder: aceptar el grupo o proponer otro horario.
 *  2. Aceptados sin tablón: cuando cierra el registro, "Crear tablón".
 *  3. Con tablón: enlace a su aula.
 * Cada grupo muestra horario, cupo, inscritos y la respuesta a su propuesta.
 */
import type { Metadata } from "next";
import { CalendarCheck, Info } from "lucide-react";

import { Chip, CourseBadge, EmptyNote, LargeTitle, SectionCard } from "@/components/portal/ui/primitives";
import { AssignmentActions } from "@/components/teacher/assignment-actions";
import { ASSIGNMENT_STATUS } from "@/config/offer";
import { requireRole } from "@/lib/auth/dal";
import { formatSessions } from "@/lib/format";
import { getCurrentCalendar } from "@/services/student";
import { getAssignments } from "@/services/teacher";
import type { TeacherAssignment } from "@/types/offer";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Asignaciones · Profesor" };

/** Un grupo asignado con su estado y acciones. */
function AssignmentItem({ item, boardBlocker }: { item: TeacherAssignment; boardBlocker: string | null }) {
  const { group, course, proposal } = item;
  const status = ASSIGNMENT_STATUS[item.assignmentStatus];
  const title = `${course.name} · Sección ${group.section}`;
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start">
      <CourseBadge name={course.name} color={group.lms.color} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
          {course.name}
          {!item.lmsOpen && <Chip tone={status.tone}>{status.label}</Chip>}
        </p>
        <p className="text-[13px] text-muted-foreground">
          {course.key} · {group.section} · NRC {group.id} · {item.enrolled}/{item.capacity} alumnos
        </p>
        <p className="mt-1 text-[13px]">{formatSessions(group.sessions)}</p>
        {/* Propuesta pendiente o la respuesta del administrativo a la última */}
        {proposal && !item.lmsOpen && (
          <p className="mt-2 rounded-lg bg-foreground/[0.04] px-3 py-2 text-[12.5px] text-muted-foreground">
            {proposal.status === "pendiente" && <>Propusiste: {formatSessions(proposal.sessions)}. En espera de Control Escolar.</>}
            {proposal.status === "aceptada" && <>Control Escolar aceptó tu propuesta. {proposal.response}</>}
            {proposal.status === "rechazada" && <>Control Escolar rechazó tu propuesta: {proposal.response}</>}
          </p>
        )}
      </div>
      <AssignmentActions
        groupId={group.id}
        title={title}
        status={item.assignmentStatus}
        sessions={group.sessions}
        lmsOpen={item.lmsOpen}
        boardBlocker={boardBlocker}
      />
    </li>
  );
}

export default async function TeacherAssignmentsPage() {
  await requireRole("profesor");
  const [{ items, boardBlocker }, calendar] = await Promise.all([getAssignments(), getCurrentCalendar()]);
  const toAnswer = items.filter((i) => !i.lmsOpen && i.assignmentStatus !== "aceptada");
  const accepted = items.filter((i) => !i.lmsOpen && i.assignmentStatus === "aceptada");
  const opened = items.filter((i) => i.lmsOpen);

  const sections = [
    { title: "Por responder", list: toAnswer },
    { title: "Aceptados, sin tablón", list: accepted },
    { title: "Con tablón", list: opened },
  ].filter((s) => s.list.length > 0);

  return (
    <div className="mx-auto flex max-w-[72rem] flex-col gap-5">
      <LargeTitle eyebrow={`Calendario ${calendar} · ${items.length} grupos asignados`} title="Asignaciones" className="mb-0" />

      {/* Cuándo se pueden crear los tableros */}
      <p className="flex items-start gap-2 rounded-xl bg-primary/[0.07] px-4 py-3 text-[13px] text-foreground/80">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        {boardBlocker
          ? `${boardBlocker} Cuando cierre podrás crear el tablón de tus grupos aceptados; tus alumnos recibirán la invitación.`
          : "El registro de materias ya cerró: crea el tablón de tus grupos aceptados para invitar a tus alumnos."}
      </p>

      {items.length === 0 ? (
        <div className="st-surface">
          <EmptyNote icon={CalendarCheck} title="Sin grupos asignados" description="Cuando Control Escolar te asigne un grupo, aparecerá aquí y te llegará un aviso." />
        </div>
      ) : (
        sections.map((s) => (
          <SectionCard key={s.title} title={`${s.title} (${s.list.length})`} bodyClassName="border-t border-border">
            <ul className="st-stagger divide-y divide-border">
              {s.list.map((item) => (
                <AssignmentItem key={item.group.id} item={item} boardBlocker={boardBlocker} />
              ))}
            </ul>
          </SectionCard>
        ))
      )}
    </div>
  );
}
