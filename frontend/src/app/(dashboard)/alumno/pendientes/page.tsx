/**
 * Página "Pendientes" ("/alumno/pendientes").
 *
 * Reúne las actividades de TODAS las clases en cuatro pestañas según su
 * estado para el alumno:
 *  - Por entregar: pendientes a tiempo y actividades presenciales que aún no ocurren.
 *  - Vencidas: faltantes (la fecha límite pasó sin entrega).
 *  - En revisión: entregadas (a tiempo o tarde) y presenciales ya realizadas,
 *    todas esperando calificación.
 *  - Calificadas.
 */
import type { Metadata } from "next";
import { CheckCircle2 } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { TaskListItem } from "@/components/student/task-list-item";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requireRole } from "@/lib/auth/dal";
import { getStudentTasks, type StudentTaskView } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Pendientes" };

/** Indica si la fecha límite de la tarea ya pasó. */
const isPast = (t: StudentTaskView, now: Date) => new Date(t.task.dueAt) < now;

/** Definición de cada pestaña: valor, etiqueta y función que decide qué tareas incluye. */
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

/** Lista de tareas agrupadas en pestañas con contador. */
export default async function StudentPendingPage() {
  await requireRole("alumno");
  const tasks = await getStudentTasks();
  const now = new Date();

  /** Filtra las tareas de una pestaña. Las calificadas se muestran de la más reciente a la más antigua. */
  const tasksFor = (tab: (typeof TABS)[number]): StudentTaskView[] => {
    const list = tasks.filter((t) => tab.match(t, now));
    return tab.value === "calificadas" ? list.reverse() : list;
  };

  return (
    <>
      <PageHeader title="Pendientes" description="Actividades de todas tus clases, organizadas por estado." />
      <Tabs defaultValue="pendientes">
        {/* En móviles la barra de pestañas puede desplazarse horizontalmente;
            overflow-y-hidden evita una barra vertical fantasma por 1px de desborde */}
        <div className="mb-4 overflow-x-auto overflow-y-hidden">
          <TabsList>
            {TABS.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value}>
                {tab.label}
                <span className="ml-1 rounded-sm bg-muted px-1.5 text-xs tabular-nums">
                  {tasksFor(tab).length}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {TABS.map((tab) => {
          const list = tasksFor(tab);
          return (
            <TabsContent key={tab.value} value={tab.value}>
              {list.length === 0 ? (
                <EmptyState icon={CheckCircle2} title="Nada por aquí" description="No hay actividades en esta categoría." />
              ) : (
                <Card className="py-2">
                  <CardContent className="px-2">
                    {list.map((view) => (
                      <TaskListItem key={view.task.id} view={view} now={now} showCourse />
                    ))}
                  </CardContent>
                </Card>
              )}
            </TabsContent>
          );
        })}
      </Tabs>
    </>
  );
}
