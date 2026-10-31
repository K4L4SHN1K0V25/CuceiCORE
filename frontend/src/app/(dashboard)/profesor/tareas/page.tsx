/**
 * "Tareas" del profesor ("/profesor/tareas"): actividades en línea y
 * presenciales de todos sus grupos.
 *  - Píldoras para filtrar por grupo (`?grupo=NRC`) y "Nueva actividad".
 *  - Control segmentado con contadores: Por calificar · Próximas · Cerradas
 *    · Todas; cada opción es una lista agrupada de actividades.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";

import { EmptyNote, LargeTitle, RowList } from "@/components/portal/ui/primitives";
import { SegmentPanel, Segmented } from "@/components/portal/ui/segmented";
import { TeacherTaskRow } from "@/components/teacher/teacher-task-row";
import { requireRole } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { getAllTeacherTasks, getTaughtGroupOptions, type TeacherTaskView } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Tareas · Profesor" };

interface PageProps {
  searchParams: Promise<{ grupo?: string }>;
}

/** Hay algo por calificar: entregas sin revisar o una presencial ya realizada sin todas las notas. */
function needsGrading(v: TeacherTaskView, now: Date): boolean {
  if (v.toReviewCount > 0) return true;
  return v.task.mode === "presencial" && new Date(v.task.dueAt) < now && v.gradedCount < v.studentCount;
}

export default async function TeacherTasksPage({ searchParams }: PageProps) {
  const { grupo } = await searchParams;
  await requireRole("profesor");
  const now = new Date();
  const groups = await getTaughtGroupOptions();
  const selected = groups.find((g) => g.group.id === grupo)?.group.id;
  const all = (await getAllTeacherTasks()).filter((v) => !selected || v.group.id === selected);
  const views: { value: string; label: string; list: TeacherTaskView[] }[] = [
    { value: "calificar", label: "Por calificar", list: all.filter((v) => needsGrading(v, now)) },
    { value: "proximas", label: "Próximas", list: all.filter((v) => new Date(v.task.dueAt) >= now) },
    // Las cerradas, de la más reciente a la más antigua
    { value: "cerradas", label: "Cerradas", list: all.filter((v) => new Date(v.task.dueAt) < now && !needsGrading(v, now)).reverse() },
    { value: "todas", label: "Todas", list: all },
  ];
  const chips = [{ id: undefined, label: "Todos los grupos" }, ...groups.map((g) => ({ id: g.group.id, label: `${g.course.name} · ${g.group.section}` }))];

  return (
    <div className="mx-auto max-w-[72rem]">
      <LargeTitle
        eyebrow="Actividades en línea y presenciales de todos tus grupos"
        title="Tareas"
        actions={
          <Link
            href={`/profesor/tareas/nueva${selected ? `?grupo=${selected}` : ""}`}
            className="st-press inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-primary px-3.5 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="size-4" aria-hidden /> Nueva actividad
          </Link>
        }
      />
      {/* Píldoras de grupo (`?grupo=`) */}
      <nav aria-label="Filtrar por grupo" className="-mx-4 mb-4 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0.5">
        <ul className="flex w-max gap-2">
          {chips.map((chip) => (
            <li key={chip.id ?? "all"}>
              <Link
                href={chip.id ? `/profesor/tareas?grupo=${chip.id}` : "/profesor/tareas"}
                aria-current={selected === chip.id ? "page" : undefined}
                className={cn(
                  "st-press flex h-8 items-center rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap",
                  selected === chip.id ? "bg-[var(--st-ink)] text-background" : "bg-card shadow-[0_0_0_0.5px_var(--border)] hover:bg-foreground/[0.04]",
                )}
              >
                {chip.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <Segmented
        label="Estado de las actividades"
        defaultValue={views[0]!.list.length > 0 ? "calificar" : "proximas"}
        items={views.map((v) => ({ value: v.value, label: v.label, count: v.list.length }))}
      >
        {views.map((v) => (
          <SegmentPanel key={v.value} value={v.value}>
            <section className="st-surface overflow-hidden py-1.5">
              {v.list.length === 0 ? (
                <EmptyNote icon={ClipboardList} title="Nada por aquí" description="No hay actividades en esta vista." />
              ) : (
                <RowList>
                  {v.list.map((t) => (
                    <TeacherTaskRow key={`${t.group.id}-${t.task.id}`} view={t} now={now} showGroup={!selected} />
                  ))}
                </RowList>
              )}
            </section>
          </SegmentPanel>
        ))}
      </Segmented>
    </div>
  );
}
