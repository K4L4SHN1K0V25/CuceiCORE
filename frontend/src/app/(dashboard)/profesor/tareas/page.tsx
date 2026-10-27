/**
 * Página "Tareas" del profesor ("/profesor/tareas").
 *
 * Reúne las actividades de todos sus grupos. Se puede filtrar por grupo con
 * `?grupo=NRC` (chips en la parte superior) y se organizan en pestañas:
 *  - Por calificar: con entregas sin revisar o presenciales ya realizadas
 *    sin todas las calificaciones.
 *  - Próximas: aún no vencen.
 *  - Cerradas: vencidas y totalmente calificadas.
 *  - Todas.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { TeacherTaskRow } from "@/components/teacher/teacher-task-row";
import { buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requireRole } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { getAllTeacherTasks, getTaughtGroupOptions, type TeacherTaskView } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Tareas · Profesor" };

interface PageProps {
  searchParams: Promise<{ grupo?: string }>;
}

/** ¿La actividad tiene algo pendiente por calificar? */
function needsGrading(v: TeacherTaskView, now: Date): boolean {
  if (v.toReviewCount > 0) return true;
  // Presencial ya realizada con alumnos sin calificación.
  return v.task.mode === "presencial" && new Date(v.task.dueAt) < now && v.gradedCount < v.studentCount;
}

/** Listado de actividades con filtros por grupo y estado. */
export default async function TeacherTasksPage({ searchParams }: PageProps) {
  const { grupo } = await searchParams;
  await requireRole("profesor");
  const now = new Date();
  const groups = await getTaughtGroupOptions();
  const selected = groups.find((g) => g.group.id === grupo)?.group.id;

  const all = (await getAllTeacherTasks()).filter((v) => !selected || v.group.id === selected);
  const views = {
    calificar: all.filter((v) => needsGrading(v, now)),
    proximas: all.filter((v) => new Date(v.task.dueAt) >= now),
    // Más recientes primero en las vencidas.
    cerradas: all.filter((v) => new Date(v.task.dueAt) < now && !needsGrading(v, now)).reverse(),
    todas: all,
  };
  const labels: Record<keyof typeof views, string> = {
    calificar: "Por calificar",
    proximas: "Próximas",
    cerradas: "Cerradas",
    todas: "Todas",
  };

  return (
    <>
      <PageHeader
        title="Tareas"
        description="Actividades en línea y presenciales de todos tus grupos."
        actions={
          <Link href={`/profesor/tareas/nueva${selected ? `?grupo=${selected}` : ""}`} className={buttonVariants()}>
            <Plus /> Nueva actividad
          </Link>
        }
      />

      {/* Filtro por grupo: enlaces que cambian `?grupo=` */}
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Filtrar por grupo">
        {[{ id: undefined, label: "Todos los grupos" }, ...groups.map((g) => ({ id: g.group.id, label: `${g.course.name} · ${g.group.section}` }))].map(
          (chip) => (
            <Link
              key={chip.id ?? "all"}
              href={chip.id ? `/profesor/tareas?grupo=${chip.id}` : "/profesor/tareas"}
              aria-current={selected === chip.id ? "page" : undefined}
              className={cn(
                "rounded-sm border px-3 py-1 text-xs transition-colors",
                selected === chip.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {chip.label}
            </Link>
          ),
        )}
      </nav>

      <Tabs defaultValue={views.calificar.length > 0 ? "calificar" : "proximas"}>
        <TabsList className="mb-4 max-w-full justify-start overflow-x-auto [scrollbar-width:none]">
          {(Object.keys(views) as (keyof typeof views)[]).map((key) => (
            <TabsTrigger key={key} value={key}>
              {labels[key]} ({views[key].length})
            </TabsTrigger>
          ))}
        </TabsList>
        {(Object.keys(views) as (keyof typeof views)[]).map((key) => (
          <TabsContent key={key} value={key}>
            {views[key].length === 0 ? (
              <EmptyState icon={ClipboardList} title="Nada por aquí" description="No hay actividades en esta vista." />
            ) : (
              <div className="flex flex-col">
                {views[key].map((v) => (
                  <TeacherTaskRow key={v.task.id} view={v} now={now} showGroup={!selected} />
                ))}
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}
