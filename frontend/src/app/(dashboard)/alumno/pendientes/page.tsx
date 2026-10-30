/**
 * "Pendientes" ("/alumno/pendientes"): todas las actividades de todas las
 * clases, separadas por estado en un control segmentado con contadores
 * (Por entregar · Vencidas · En revisión · Calificadas). Cada opción muestra
 * una lista agrupada con la insignia de la materia y la fecha o la nota.
 */
import type { Metadata } from "next";
import { CheckCircle2 } from "lucide-react";

import { TaskListItem } from "@/components/student/task-list-item";
import { EmptyNote, LargeTitle, RowList } from "@/components/portal/ui/primitives";
import { SegmentPanel, Segmented } from "@/components/portal/ui/segmented";
import { requireRole } from "@/lib/auth/dal";
import { getStudentTasks, type StudentTaskView } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Pendientes" };

/** Indica si la fecha límite de la tarea ya pasó. */
const isPast = (t: StudentTaskView, now: Date) => new Date(t.task.dueAt) < now;

/** Opciones del control: valor, etiqueta y qué tareas incluye. */
const TABS: { value: string; label: string; match: (t: StudentTaskView, now: Date) => boolean }[] = [
  { value: "pendientes", label: "Por entregar", match: (t, now) => t.status === "pendiente" || (t.status === "presencial" && !isPast(t, now)) },
  { value: "vencidas", label: "Vencidas", match: (t) => t.status === "faltante" },
  {
    value: "entregadas",
    label: "En revisión",
    match: (t, now) => t.status === "entregada" || t.status === "entregada-tarde" || (t.status === "presencial" && isPast(t, now)),
  },
  { value: "calificadas", label: "Calificadas", match: (t) => t.status === "calificada" },
];

/** Texto del estado vacío de cada opción. */
const EMPTY: Record<string, string> = {
  pendientes: "No tienes nada por entregar. ¡Buen trabajo!",
  vencidas: "No tienes actividades vencidas.",
  entregadas: "No hay entregas esperando calificación.",
  calificadas: "Aún no tienes actividades calificadas.",
};

/** Actividades por estado. */
export default async function StudentPendingPage() {
  await requireRole("alumno");
  const tasks = await getStudentTasks();
  const now = new Date();

  /** Tareas de una opción; las calificadas de la más reciente a la más antigua. */
  const tasksFor = (tab: (typeof TABS)[number]): StudentTaskView[] => {
    const list = tasks.filter((t) => tab.match(t, now));
    return tab.value === "calificadas" ? list.reverse() : list;
  };

  return (
    <>
      <LargeTitle eyebrow="Actividades de todas tus clases" title="Pendientes" />
      <Segmented label="Filtrar por estado" defaultValue="pendientes" items={TABS.map((t) => ({ value: t.value, label: t.label, count: tasksFor(t).length }))}>
        {TABS.map((tab) => {
          const list = tasksFor(tab);
          return (
            <SegmentPanel key={tab.value} value={tab.value}>
              <section className="st-surface overflow-hidden py-1.5">
                {list.length === 0 ? (
                  <EmptyNote icon={CheckCircle2} title="Nada por aquí" description={EMPTY[tab.value]} />
                ) : (
                  <RowList>
                    {list.map((view) => (
                      <TaskListItem key={view.task.id} view={view} now={now} showCourse />
                    ))}
                  </RowList>
                )}
              </section>
            </SegmentPanel>
          );
        })}
      </Segmented>
    </>
  );
}
