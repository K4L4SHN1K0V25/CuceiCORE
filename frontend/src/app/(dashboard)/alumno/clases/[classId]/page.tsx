/**
 * Aula virtual de una clase ("/alumno/clases/[classId]", donde classId es el NRC).
 *
 * Estructura (similar a Google Classroom):
 *  - Portada con materia, profesor, horario y descripción de la clase.
 *  - Pestaña "Tablón": avisos del profesor y próximas entregas.
 *  - Pestaña "Trabajo de clase": todas las actividades agrupadas por categoría.
 *  - Pestaña "Calificaciones": tabla con ponderaciones, calificaciones y el
 *    cálculo del promedio actual.
 * Si el alumno no está inscrito en el NRC, se responde con 404.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Megaphone } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { TaskStatusBadge } from "@/components/shared/status-badges";
import { TaskListItem } from "@/components/student/task-list-item";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CLASS_COLORS } from "@/config/class-colors";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTime, formatGrade, formatRelative, WEEKDAY_NAMES } from "@/lib/format";
import { cn, getInitials } from "@/lib/utils";
import { getStudentClass } from "@/services/student";
import type { TaskCategory } from "@/types/lms";

interface PageProps {
  params: Promise<{ classId: string }>;
}

/** Orden en que se muestran las categorías en "Trabajo de clase". */
const CATEGORY_ORDER: TaskCategory[] = ["Proyecto", "Examen", "Práctica", "Tarea", "Participación"];

/** Título dinámico de la pestaña: nombre de la materia. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { classId } = await params;
  await requireRole("alumno");
  return { title: (await getStudentClass(classId))?.course.name ?? "Clase" };
}

/** Renderiza la portada y las tres pestañas de la clase. */
export default async function StudentClassPage({ params }: PageProps) {
  const { classId } = await params;
  await requireRole("alumno");
  const data = await getStudentClass(classId);
  if (!data) notFound();

  const { group, course, grades, tasks, announcements, studentCount } = data;
  const now = new Date();
  const upcoming = tasks.filter((t) => t.status === "pendiente").slice(0, 4);
  const color = CLASS_COLORS[group.lms.color];

  return (
    <>
      <Link href="/alumno/clases" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2")}>
        <ArrowLeft /> Mis clases
      </Link>

      {/* --- Portada: encabezado tipográfico con franja del color de la materia --- */}
      <header className={cn("mb-6 border-l-4 pl-4", color.border)}>
        <p className="font-mono text-xs text-muted-foreground">
          {course.key} · Sección {group.section} · NRC {group.id} · {course.credits} créditos
        </p>
        <h1 className="mt-1 font-heading text-2xl font-semibold tracking-tight sm:text-3xl">{course.name}</h1>
        <p className="mt-1">{group.professorName}</p>
        {group.lms.description && <p className="mt-3 max-w-2xl text-sm text-muted-foreground">{group.lms.description}</p>}
        {/* Sesiones semanales y tamaño del grupo: una pastilla con el tinte de la materia por sesión */}
        <p className="mt-3 flex flex-wrap gap-2 text-sm">
          {group.sessions.map((s) => (
            <span key={s.day} className={cn("rounded-md px-2 py-0.5 tabular-nums", color.tint)}>
              <span className={cn("font-medium", color.accent)}>{WEEKDAY_NAMES[s.day]}</span> {s.start}–{s.end} · {s.room}
            </span>
          ))}
          <span className="rounded-md bg-muted px-2 py-0.5 text-muted-foreground">{studentCount} alumnos</span>
        </p>
      </header>

      <Tabs defaultValue="tablon">
        {/* Base UI Tabs: cada TabsTrigger activa el TabsContent con el mismo `value` */}
        {/* Control segmentado más alto; la pestaña activa se rellena con el color de la materia */}
        <TabsList
          variant="default"
          className="mb-4 max-w-full justify-start overflow-x-auto [scrollbar-width:none] group-data-horizontal/tabs:h-10"
        >
          {[
            ["tablon", "Tablón"],
            ["trabajo", "Trabajo de clase"],
            ["calificaciones", "Calificaciones"],
          ].map(([value, label]) => (
            <TabsTrigger key={value} value={value} className={cn("px-4 dark:data-active:border-transparent", color.tab)}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* ======================= Tablón ======================= */}
        <TabsContent value="tablon" className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:order-2">
            <CardHeader>
              <CardTitle>Próximas entregas</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              {upcoming.length === 0 ? (
                <p className="text-muted-foreground">No hay entregas próximas.</p>
              ) : (
                // Cada entrega es una nota con el tinte y la franja de la materia
                upcoming.map((v) => (
                  <Link
                    key={v.task.id}
                    href={`/alumno/clases/${group.id}/tareas/${v.task.id}`}
                    className={cn("rounded-md border-l-4 px-3 py-2 transition-opacity hover:opacity-80", color.tint, color.border)}
                  >
                    <span className="block font-medium">{v.task.title}</span>
                    <span className="text-xs text-muted-foreground">Vence {formatRelative(v.task.dueAt, now)}</span>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <div className="flex flex-col gap-4 lg:col-span-2">
            {announcements.length === 0 ? (
              <EmptyState icon={Megaphone} title="Sin avisos" description="El profesor aún no ha publicado avisos." />
            ) : (
              announcements.map((a) => (
                <Card key={a.id}>
                  <CardContent className="flex gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                      {getInitials(a.authorName.replace(/^(Dra?|Mtr[oa]|Ing|Lic)\.\s*/, ""))}
                    </span>
                    <div>
                      <p className="text-sm font-medium">{a.authorName}</p>
                      <p className="text-xs text-muted-foreground">{formatDateTime(a.createdAt)}</p>
                      <p className="mt-2 text-sm whitespace-pre-line">{a.body}</p>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        {/* ======================= Trabajo de clase ======================= */}
        <TabsContent value="trabajo" className="flex flex-col gap-6">
          {CATEGORY_ORDER.map((category) => {
            const items = tasks.filter((t) => t.task.category === category);
            if (items.length === 0) return null;
            return (
              <section key={category}>
                <h2 className="mb-1 border-b pb-2 font-heading text-lg font-medium">{category}</h2>
                <div className="flex flex-col">
                  {items.map((v) => (
                    <TaskListItem key={v.task.id} view={v} now={now} />
                  ))}
                </div>
              </section>
            );
          })}
        </TabsContent>

        {/* ======================= Calificaciones ======================= */}
        <TabsContent value="calificaciones" className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Promedio actual: {formatGrade(grades.currentAverage)}</CardTitle>
              <CardDescription>
                Llevas {grades.earnedPoints.toFixed(1)} de {grades.gradedWeight} puntos posibles en lo evaluado ({grades.gradedWeight} % del curso).
                La calificación final se obtiene al completar el 100 %.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Progress value={grades.gradedWeight} aria-label="Porcentaje del curso evaluado" />
            </CardContent>
          </Card>

          {/* Contenedor con scroll horizontal para que la tabla no desborde en móviles */}
          <div className="overflow-x-auto rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Actividad</TableHead>
                  <TableHead>Categoría</TableHead>
                  <TableHead className="text-right">Ponderación</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Calificación</TableHead>
                  <TableHead className="text-right">Puntos</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tasks.map(({ task, submission, status }) => (
                  <TableRow key={task.id}>
                    <TableCell className="max-w-64 truncate font-medium">
                      <Link href={`/alumno/clases/${group.id}/tareas/${task.id}`} className="hover:underline">
                        {task.title}
                      </Link>
                    </TableCell>
                    <TableCell>{task.category}</TableCell>
                    <TableCell className="text-right tabular-nums">{task.weight} %</TableCell>
                    <TableCell>
                      <TaskStatusBadge status={status} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{submission?.grade ?? "—"}</TableCell>
                    {/* Puntos = calificación × ponderación / 100 */}
                    <TableCell className="text-right tabular-nums">
                      {submission?.grade !== undefined ? ((submission.grade * task.weight) / 100).toFixed(1) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={2}>Total</TableCell>
                  <TableCell className="text-right tabular-nums">{grades.totalWeight} %</TableCell>
                  <TableCell colSpan={2} />
                  <TableCell className="text-right tabular-nums">{grades.earnedPoints.toFixed(1)}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </>
  );
}
