/**
 * Aula virtual de una clase ("/alumno/clases/[classId]", donde classId es el NRC).
 *
 * Diseño estilo Apple (igual al mockup):
 *  - Portada azul en degradado con migas, nombre de la materia en título
 *    grande, datos del grupo y el horario a la derecha.
 *  - Control segmentado con indicador que se desliza: "Tareas" (lista agrupada
 *    en Próximas / Entregadas / Calificadas), "Tablón" (avisos) y
 *    "Calificaciones" (tabla con ponderaciones).
 *  - Columna lateral: promedio parcial (cifra que cuenta y barra que crece) y
 *    el último aviso del profesor.
 * Si el alumno no está inscrito en el NRC, se responde con 404.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ClipboardList, Megaphone } from "lucide-react";

import { RoomMapLink } from "@/components/campus/room-map-link";
import { TaskListItem } from "@/components/student/task-list-item";
import { CountUp } from "@/components/portal/ui/count-up";
import { Chip, EmptyNote, GroupLabel, ProgressBar, RowList } from "@/components/portal/ui/primitives";
import { SegmentPanel, Segmented } from "@/components/portal/ui/segmented";
import { isActionable } from "@/lib/academic";
import { requireRole } from "@/lib/auth/dal";
import { formatDate, formatDateTime, formatGrade, WEEKDAY_NAMES } from "@/lib/format";
import { getInitials } from "@/lib/utils";
import { getStudentClass, type StudentTaskView } from "@/services/student";

interface PageProps {
  params: Promise<{ classId: string }>;
}

/** Título dinámico de la pestaña: nombre de la materia. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { classId } = await params;
  await requireRole("alumno");
  return { title: (await getStudentClass(classId))?.course.name ?? "Clase" };
}

/** Grupo de filas con su rótulo; no se pinta si está vacío. */
function TaskGroup({ label, items, now }: { label: string; items: StudentTaskView[]; now: Date }) {
  if (items.length === 0) return null;
  return (
    <>
      <GroupLabel>{label}</GroupLabel>
      <RowList>
        {items.map((v) => (
          <TaskListItem key={v.task.id} view={v} now={now} showBadge={false} />
        ))}
      </RowList>
    </>
  );
}

/** "Lun y Mié 07:00–08:55" cuando todas las sesiones comparten horario y aula. */
function sessionsSummary(sessions: { day: number; start: string; end: string; room: string }[]) {
  const same = sessions.every((s) => s.start === sessions[0]!.start && s.end === sessions[0]!.end && s.room === sessions[0]!.room);
  if (!same || sessions.length === 0) return null;
  const days = sessions.map((s) => WEEKDAY_NAMES[s.day]!.slice(0, 3)).join(" y ");
  return { line1: `${days} ${sessions[0]!.start}–${sessions[0]!.end}`, line2: sessions[0]!.room };
}

/** Portada, pestañas y columna lateral de la clase. */
export default async function StudentClassPage({ params }: PageProps) {
  const { classId } = await params;
  await requireRole("alumno");
  const data = await getStudentClass(classId);
  if (!data) notFound();

  const { group, course, grades, tasks, announcements, studentCount } = data;
  const now = new Date();
  // Por estado: lo que falta hacer, lo entregado sin nota y lo ya calificado
  const pending = tasks.filter((t) => isActionable(t.status));
  const graded = tasks.filter((t) => t.submission?.grade !== undefined);
  const delivered = tasks.filter((t) => !pending.includes(t) && !graded.includes(t));
  const lastNotice = announcements[0];
  const summary = sessionsSummary(group.sessions);

  return (
    <div className="flex flex-col gap-5">
      {/* --- Portada azul en degradado (marino en oscuro) --- */}
      <header className="-mx-4 -mt-6 flex flex-col gap-3 bg-gradient-to-b from-[#1f5fad] to-[#174a87] px-4 pt-6 pb-6 text-white sm:mx-0 sm:mt-0 sm:rounded-[20px] sm:px-8 sm:pt-7 dark:from-[#16325e] dark:to-[#0b1e3f]">
        <Link href="/alumno/clases" className="inline-flex w-fit items-center gap-0.5 text-[13px] text-white/85 hover:text-white">
          <ChevronLeft className="size-4" aria-hidden /> Mis clases
        </Link>
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <h1 className="text-[28px] leading-[1.1] font-bold tracking-[-0.024em] sm:text-[34px]">{course.name}</h1>
            <p className="mt-1.5 text-sm text-white/85 tabular-nums">
              {course.key} · {group.section} · NRC {group.id} · {group.professorName}
            </p>
          </div>
          <p className="shrink-0 text-[13px] text-white/85 md:text-right">
            {summary ? (
              <>
                {summary.line1}
                <br />
                {summary.line2}
                <RoomMapLink room={summary.line2} className="ml-2 underline underline-offset-2">
                  Cómo llegar
                </RoomMapLink>
              </>
            ) : (
              group.sessions.map((s) => (
                <span key={s.day} className="block tabular-nums">
                  {WEEKDAY_NAMES[s.day]} {s.start}–{s.end} · {s.room}
                  <RoomMapLink room={s.room} className="ml-2 underline underline-offset-2">
                    Cómo llegar
                  </RoomMapLink>
                </span>
              ))
            )}
          </p>
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_300px]">
        <Segmented
          label="Secciones de la clase"
          defaultValue="tareas"
          items={[
            { value: "tablon", label: "Tablón" },
            { value: "tareas", label: "Tareas" },
            { value: "calificaciones", label: "Calificaciones" },
          ]}
          className="min-w-0"
        >
          {/* ======================= Tablón ======================= */}
          <SegmentPanel value="tablon" className="flex flex-col gap-3">
            {group.lms.description && <p className="st-surface px-5 py-4 text-[15px] leading-relaxed">{group.lms.description}</p>}
            {announcements.length === 0 ? (
              <div className="st-surface">
                <EmptyNote icon={Megaphone} title="Sin avisos" description="El profesor aún no ha publicado avisos." />
              </div>
            ) : (
              <ul className="st-stagger flex flex-col gap-3">
                {announcements.map((a) => (
                  <li key={a.id} className="st-surface flex gap-3 px-5 py-4">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                      {getInitials(a.authorName.replace(/^(Dra?|Mtr[oa]|Ing|Lic)\.\s*/, ""))}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{a.authorName}</p>
                      <p className="text-xs text-muted-foreground">{formatDateTime(a.createdAt)}</p>
                      <p className="mt-2 text-[15px] leading-relaxed whitespace-pre-line">{a.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SegmentPanel>

          {/* ======================= Tareas ======================= */}
          <SegmentPanel value="tareas">
            <section className="st-surface overflow-hidden pb-1.5">
              {tasks.length === 0 ? (
                <EmptyNote icon={ClipboardList} title="Aún no hay actividades" description="Cuando el profesor publique tareas aparecerán aquí." />
              ) : (
                <>
                  <TaskGroup label="Próximas" items={pending} now={now} />
                  <TaskGroup label="Entregadas" items={delivered} now={now} />
                  <TaskGroup label="Calificadas" items={graded} now={now} />
                </>
              )}
            </section>
          </SegmentPanel>

          {/* ======================= Calificaciones ======================= */}
          <SegmentPanel value="calificaciones">
            {/* Scroll horizontal para que la tabla no desborde en móviles */}
            <div className="st-surface overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead>
                  <tr className="text-left text-xs font-semibold text-muted-foreground">
                    <th className="px-5 py-3 font-semibold">Actividad</th>
                    <th className="py-3 font-semibold">Tipo</th>
                    <th className="py-3 text-right font-semibold">Valor</th>
                    <th className="py-3 text-right font-semibold">Calificación</th>
                    <th className="px-5 py-3 text-right font-semibold">Puntos</th>
                  </tr>
                </thead>
                <tbody className="st-stagger">
                  {tasks.map(({ task, submission }) => (
                    <tr key={task.id} className="border-t border-border">
                      <td className="max-w-64 truncate px-5 py-3 font-medium">
                        <Link href={`/alumno/clases/${group.id}/tareas/${task.id}`} className="hover:underline">
                          {task.title}
                        </Link>
                      </td>
                      <td className="py-3 text-muted-foreground">{task.category}</td>
                      <td className="py-3 text-right tabular-nums">{task.weight} %</td>
                      <td className="py-3 text-right font-semibold tabular-nums">{submission?.grade ?? "—"}</td>
                      {/* Puntos = calificación × ponderación / 100 */}
                      <td className="px-5 py-3 text-right tabular-nums">
                        {submission?.grade !== undefined ? ((submission.grade * task.weight) / 100).toFixed(1) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border font-semibold">
                    <td className="px-5 py-3" colSpan={2}>
                      Total
                    </td>
                    <td className="py-3 text-right tabular-nums">{grades.totalWeight} %</td>
                    <td />
                    <td className="px-5 py-3 text-right tabular-nums">{grades.earnedPoints.toFixed(1)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </SegmentPanel>
        </Segmented>

        {/* --- Columna lateral --- */}
        <aside className="st-stagger flex flex-col gap-4 lg:pt-12">
          <div className="st-surface flex flex-col gap-2.5 p-[18px]">
            <p className="text-[13px] text-muted-foreground">Tu promedio parcial</p>
            <CountUp value={grades.currentAverage ?? 0} decimals={1} className="text-[40px] leading-none font-bold tracking-[-0.03em] tabular-nums" />
            <ProgressBar value={grades.gradedWeight} label="Porcentaje del curso evaluado" />
            <p className="text-[13px] text-muted-foreground">
              {grades.gradedWeight} % del curso evaluado · {formatGrade(grades.currentAverage)} de 100
            </p>
          </div>
          <div className="st-surface flex flex-col gap-2.5 p-[18px]">
            <h2 className="text-[15px] font-semibold">Último aviso</h2>
            {lastNotice ? (
              <>
                <p className="line-clamp-5 text-sm leading-relaxed whitespace-pre-line">{lastNotice.body}</p>
                <p className="text-[13px] text-muted-foreground">
                  {lastNotice.authorName.split(" ").slice(0, 2).join(" ")} · {formatDate(lastNotice.createdAt)}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">El profesor aún no ha publicado avisos.</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Chip>{studentCount} alumnos</Chip>
            <Chip>{course.credits} créditos</Chip>
          </div>
        </aside>
      </div>
    </div>
  );
}
