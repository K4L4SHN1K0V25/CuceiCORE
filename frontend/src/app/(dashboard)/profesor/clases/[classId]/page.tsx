/**
 * Aula de un grupo del profesor ("/profesor/clases/[classId]").
 *
 * Diseño estilo Apple (mismo lenguaje que el aula del alumno):
 *  - Portada azul en degradado con migas, la materia en título grande, datos
 *    del grupo, horario y los botones "Configurar" y "Nueva actividad".
 *  - Control segmentado (el indicador se desliza; `?tab=` elige el inicial):
 *    · Tablón: publicar y borrar avisos.
 *    · Trabajo de clase: ponderación asignada (barra que crece) y las
 *      actividades por categoría en listas agrupadas.
 *    · Alumnos: lista con avatar, promedio y pastillas de seguimiento.
 *    · Calificaciones: libreta completa y exportación a CSV.
 * Responde 404 si el grupo no es del profesor.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ClipboardList, Download, Megaphone, Plus, Settings, Users } from "lucide-react";

import { CountUp } from "@/components/portal/ui/count-up";
import { Chip, EmptyNote, GroupLabel, ProgressBar, RowList } from "@/components/portal/ui/primitives";
import { SegmentPanel, Segmented } from "@/components/portal/ui/segmented";
import { AnnouncementComposer, DeleteAnnouncementButton } from "@/components/teacher/announcement-composer";
import { GradebookTable } from "@/components/teacher/gradebook-table";
import { TeacherTaskRow } from "@/components/teacher/teacher-task-row";
import { isPassing } from "@/lib/academic";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTime, formatGrade, WEEKDAY_NAMES } from "@/lib/format";
import { cn, getInitials } from "@/lib/utils";
import { getGradebook, getTeacherClass } from "@/services/teacher";
import type { TaskCategory } from "@/types/lms";

interface PageProps {
  params: Promise<{ classId: string }>;
  searchParams: Promise<{ tab?: string }>;
}

/** Opciones del control y valores válidos de `?tab=`. */
const TABS = [
  { value: "tablon", label: "Tablón" },
  { value: "trabajo", label: "Trabajo de clase" },
  { value: "alumnos", label: "Alumnos" },
  { value: "calificaciones", label: "Calificaciones" },
];

/** Orden de las categorías en "Trabajo de clase". */
const CATEGORY_ORDER: TaskCategory[] = ["Proyecto", "Examen", "Práctica", "Tarea", "Participación"];

/** Título dinámico de la pestaña: materia y sección. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { classId } = await params;
  await requireRole("profesor");
  const data = await getTeacherClass(classId);
  return { title: data ? `${data.course.name} · ${data.group.section}` : "Clase" };
}

/** Botón de la portada (sobre el azul). */
const COVER_BUTTON = "st-press inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3.5 text-sm font-semibold";

export default async function TeacherClassPage({ params, searchParams }: PageProps) {
  const [{ classId }, { tab }] = await Promise.all([params, searchParams]);
  await requireRole("profesor");
  const [data, gradebook] = await Promise.all([getTeacherClass(classId), getGradebook(classId)]);
  if (!data || !gradebook) notFound();

  const { group, course, tasks, announcements, roster, totalWeight, groupAverage } = data;
  const now = new Date();
  const initialTab = TABS.find((t) => t.value === tab)?.value ?? "tablon";

  return (
    <div className="mx-auto flex max-w-[72rem] flex-col gap-5">
      {/* --- Portada --- */}
      <header className="-mx-4 -mt-6 flex flex-col gap-3 bg-gradient-to-b from-[#1f5fad] to-[#174a87] px-4 pt-6 pb-6 text-white sm:mx-0 sm:mt-0 sm:rounded-[20px] sm:px-8 sm:pt-7 dark:from-[#16325e] dark:to-[#0b1e3f]">
        <Link href="/profesor/clases" className="inline-flex w-fit items-center gap-0.5 text-[13px] text-white/85 hover:text-white">
          <ChevronLeft className="size-4" aria-hidden /> Mis clases
        </Link>
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <h1 className="text-[28px] leading-[1.1] font-bold tracking-[-0.024em] sm:text-[34px]">{course.name}</h1>
            <p className="mt-1.5 text-sm text-white/85 tabular-nums">
              {course.key} · {group.section} · NRC {group.id} · {roster.length} alumnos · promedio {formatGrade(groupAverage)}
            </p>
            <p className="mt-0.5 text-[13px] text-white/75">{group.sessions.map((s) => `${WEEKDAY_NAMES[s.day]!.slice(0, 3)} ${s.start}–${s.end} · ${s.room}`).join("   ")}</p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Link href={`/profesor/clases/${group.id}/configuracion`} className={`${COVER_BUTTON} bg-white/15 text-white hover:bg-white/20`}>
              <Settings className="size-4" aria-hidden /> Configurar
            </Link>
            <Link href={`/profesor/tareas/nueva?grupo=${group.id}`} className={`${COVER_BUTTON} bg-white text-[#174a87]`}>
              <Plus className="size-4" aria-hidden /> Nueva actividad
            </Link>
          </div>
        </div>
        {group.lms.description && <p className="max-w-2xl text-sm text-white/80">{group.lms.description}</p>}
      </header>

      <Segmented label="Secciones del aula" defaultValue={initialTab} items={TABS}>
        {/* ======================= Tablón ======================= */}
        <SegmentPanel value="tablon" className="flex flex-col gap-3">
          <section className="st-surface p-5">
            <AnnouncementComposer classId={group.id} />
          </section>
          {announcements.length === 0 ? (
            <div className="st-surface">
              <EmptyNote icon={Megaphone} title="Sin avisos" description="Los avisos que publiques aparecerán en el tablón de tus alumnos." />
            </div>
          ) : (
            <ul className="st-stagger flex flex-col gap-3">
              {announcements.map((a) => (
                <li key={a.id} className="st-surface flex gap-3 px-5 py-4">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {getInitials(a.authorName.replace(/^(Dra?|Mtr[oa]|Ing|Lic)\.\s*/, ""))}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{a.authorName}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(a.createdAt)}</p>
                    <p className="mt-2 text-[15px] leading-relaxed whitespace-pre-line">{a.body}</p>
                  </div>
                  <DeleteAnnouncementButton classId={group.id} announcementId={a.id} />
                </li>
              ))}
            </ul>
          )}
        </SegmentPanel>

        {/* ======================= Trabajo de clase ======================= */}
        <SegmentPanel value="trabajo" className="flex flex-col gap-4">
          <section className="st-surface flex flex-col gap-2.5 p-5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[13px] text-muted-foreground">Ponderación asignada</p>
              <p className={cn("text-[26px] leading-none font-bold tracking-[-0.02em] tabular-nums", totalWeight !== 100 && "text-[#8a4a00] dark:text-amber-300")}>
                <CountUp value={totalWeight} /> %
              </p>
            </div>
            <ProgressBar value={totalWeight} label="Ponderación asignada" barClassName={totalWeight > 100 ? "bg-destructive" : undefined} />
            <p className="text-xs text-muted-foreground">
              {totalWeight === 100 ? "La calificación final está completa." : totalWeight < 100 ? `Faltan ${100 - totalWeight} % por asignar en actividades.` : "Las ponderaciones rebasan el 100 %."}
            </p>
          </section>
          {tasks.length === 0 ? (
            <div className="st-surface">
              <EmptyNote icon={ClipboardList} title="Sin actividades" description="Publica la primera con “Nueva actividad”." />
            </div>
          ) : (
            <section className="st-surface overflow-hidden pb-1.5">
              {CATEGORY_ORDER.map((category) => {
                const items = tasks.filter((t) => t.task.category === category);
                if (items.length === 0) return null;
                return (
                  <div key={category}>
                    <GroupLabel>{category}</GroupLabel>
                    <RowList>
                      {items.map((v) => (
                        <TeacherTaskRow key={v.task.id} view={v} now={now} />
                      ))}
                    </RowList>
                  </div>
                );
              })}
            </section>
          )}
        </SegmentPanel>

        {/* ======================= Alumnos ======================= */}
        <SegmentPanel value="alumnos">
          {roster.length === 0 ? (
            <div className="st-surface">
              <EmptyNote icon={Users} title="Sin alumnos inscritos" description="Inscríbelos desde Configurar." />
            </div>
          ) : (
            <section className="st-surface overflow-hidden py-1.5">
              <RowList>
                {roster.map((r) => {
                  const avg = r.grades.currentAverage;
                  return (
                    <li key={r.student.code} className="flex items-center gap-3.5 px-5 py-3">
                      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                        {getInitials(r.student.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold">{r.student.name}</span>
                        <span className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground">
                          <span className="tabular-nums">{r.student.code}</span> · {r.grades.gradedWeight} % evaluado
                          {r.missingCount > 0 && <Chip tone="red">{r.missingCount} {r.missingCount === 1 ? "faltante" : "faltantes"}</Chip>}
                          {r.lateCount > 0 && <Chip tone="amber">{r.lateCount} con retraso</Chip>}
                        </span>
                      </span>
                      <span className={cn("text-[22px] font-bold tracking-[-0.02em] tabular-nums", avg !== null && !isPassing(avg) && "text-destructive")}>{formatGrade(avg)}</span>
                    </li>
                  );
                })}
              </RowList>
            </section>
          )}
        </SegmentPanel>

        {/* ======================= Calificaciones ======================= */}
        <SegmentPanel value="calificaciones" className="flex flex-col gap-3">
          <a
            href={`/api/profesor/calificaciones/${group.id}`}
            download
            className="st-press inline-flex h-[34px] w-fit items-center gap-1.5 rounded-[9px] bg-primary/10 px-3.5 text-[13px] font-semibold text-primary hover:bg-primary/15"
          >
            <Download className="size-4" aria-hidden /> Exportar CSV
          </a>
          <GradebookTable gradebook={gradebook} />
        </SegmentPanel>
      </Segmented>
    </div>
  );
}
