/**
 * Aula de un grupo en el portal del profesor ("/profesor/clases/[classId]").
 *
 * Estructura (similar a la vista de profesor de Google Classroom):
 *  - Portada con materia, horario, descripción y botones "Configurar" y
 *    "Nueva actividad".
 *  - Pestaña "Tablón": publicar y borrar avisos.
 *  - Pestaña "Trabajo de clase": actividades por categoría con su avance y
 *    el uso de la ponderación (cuánto del 100 % ya está asignado).
 *  - Pestaña "Alumnos": lista del grupo con promedio, faltantes y retrasos.
 *  - Pestaña "Calificaciones": libreta completa del grupo.
 * La pestaña inicial se puede elegir con `?tab=` (p. ej. al volver de borrar
 * una actividad). Responde 404 si el grupo no es del profesor.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ClipboardList, Download, Megaphone, Plus, Settings, Users } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { AnnouncementComposer, DeleteAnnouncementButton } from "@/components/teacher/announcement-composer";
import { GradebookTable } from "@/components/teacher/gradebook-table";
import { TeacherTaskRow } from "@/components/teacher/teacher-task-row";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CLASS_COLORS } from "@/config/class-colors";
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

/** Pestañas válidas para `?tab=`. */
const TABS = ["tablon", "trabajo", "alumnos", "calificaciones"] as const;

/** Orden en que se muestran las categorías en "Trabajo de clase". */
const CATEGORY_ORDER: TaskCategory[] = ["Proyecto", "Examen", "Práctica", "Tarea", "Participación"];

/** Título dinámico de la pestaña: nombre de la materia y sección. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { classId } = await params;
  const user = await requireRole("profesor");
  const data = getTeacherClass(user.code, classId);
  return { title: data ? `${data.course.name} · ${data.group.section}` : "Clase" };
}

/** Renderiza la portada y las cuatro pestañas del grupo. */
export default async function TeacherClassPage({ params, searchParams }: PageProps) {
  const [{ classId }, { tab }] = await Promise.all([params, searchParams]);
  const user = await requireRole("profesor");
  const data = getTeacherClass(user.code, classId);
  const gradebook = getGradebook(user.code, classId);
  if (!data || !gradebook) notFound();

  const { group, course, tasks, announcements, roster, totalWeight, groupAverage } = data;
  const now = new Date();
  const initialTab = TABS.find((t) => t === tab) ?? "tablon";

  return (
    <>
      <Link href="/profesor/clases" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2")}>
        <ArrowLeft /> Mis clases
      </Link>

      {/* --- Portada --- */}
      <div className={cn("mb-6 rounded-xl p-6 text-white", CLASS_COLORS[group.lms.color].cover)}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm text-white/85">
              {course.key} · Sección {group.section} · NRC {group.id} · {course.credits} créditos
            </p>
            <h1 className="mt-1 font-heading text-2xl font-semibold sm:text-3xl">{course.name}</h1>
          </div>
          <div className="flex gap-2">
            {/* Botones claros sobre la portada de color */}
            <Link
              href={`/profesor/clases/${group.id}/configuracion`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "border-white/40 bg-white/10 text-white hover:bg-white/20")}
            >
              <Settings /> Configurar
            </Link>
            <Link
              href={`/profesor/tareas/nueva?grupo=${group.id}`}
              className={cn(buttonVariants({ size: "sm" }), "bg-white text-foreground hover:bg-white/90")}
            >
              <Plus /> Nueva actividad
            </Link>
          </div>
        </div>
        <p className="mt-4 max-w-2xl text-sm text-white/90">{group.lms.description || "Sin descripción."}</p>
        <div className="mt-4 flex flex-wrap gap-2 text-xs">
          {group.sessions.map((s) => (
            <span key={s.day} className="rounded-full bg-white/15 px-2.5 py-1">
              {WEEKDAY_NAMES[s.day]} {s.start}–{s.end} · {s.room}
            </span>
          ))}
          <span className="flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1">
            <Users className="size-3" aria-hidden /> {roster.length} alumnos
          </span>
        </div>
      </div>

      <Tabs defaultValue={initialTab}>
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="tablon">Tablón</TabsTrigger>
          <TabsTrigger value="trabajo">Trabajo de clase</TabsTrigger>
          <TabsTrigger value="alumnos">Alumnos</TabsTrigger>
          <TabsTrigger value="calificaciones">Calificaciones</TabsTrigger>
        </TabsList>

        {/* ======================= Tablón ======================= */}
        <TabsContent value="tablon" className="flex flex-col gap-4">
          <Card>
            <CardContent>
              <AnnouncementComposer classId={group.id} />
            </CardContent>
          </Card>
          {announcements.length === 0 ? (
            <EmptyState icon={Megaphone} title="Sin avisos" description="Los avisos que publiques aparecerán en el tablón de tus alumnos." />
          ) : (
            announcements.map((a) => (
              <Card key={a.id}>
                <CardContent className="flex gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                    {getInitials(a.authorName.replace(/^(Dra?|Mtr[oa]|Ing|Lic)\.\s*/, ""))}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{a.authorName}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(a.createdAt)}</p>
                    <p className="mt-2 text-sm whitespace-pre-line">{a.body}</p>
                  </div>
                  <DeleteAnnouncementButton classId={group.id} announcementId={a.id} />
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* ======================= Trabajo de clase ======================= */}
        <TabsContent value="trabajo" className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Ponderación asignada: {totalWeight} %</CardTitle>
              <CardDescription>
                {totalWeight < 100
                  ? `Quedan ${100 - totalWeight} % por repartir entre nuevas actividades.`
                  : "El 100 % de la calificación ya está repartido."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Progress value={totalWeight} aria-label="Ponderación asignada" />
            </CardContent>
          </Card>

          {tasks.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="Sin actividades"
              description="Publica tareas en línea o registra actividades presenciales."
              action={
                <Link href={`/profesor/tareas/nueva?grupo=${group.id}`} className={buttonVariants()}>
                  <Plus /> Nueva actividad
                </Link>
              }
            />
          ) : (
            CATEGORY_ORDER.map((category) => {
              const items = tasks.filter((t) => t.task.category === category);
              if (items.length === 0) return null;
              return (
                <section key={category}>
                  <h2 className="mb-1 flex items-center justify-between border-b pb-2 font-heading text-lg font-medium">
                    {category}
                    <span className="text-sm font-normal text-muted-foreground tabular-nums">
                      {items.reduce((s, t) => s + t.task.weight, 0)} %
                    </span>
                  </h2>
                  {items.map((v) => (
                    <TeacherTaskRow key={v.task.id} view={v} now={now} />
                  ))}
                </section>
              );
            })
          )}
        </TabsContent>

        {/* ======================= Alumnos ======================= */}
        <TabsContent value="alumnos">
          {roster.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Sin alumnos inscritos"
              action={
                <Link href={`/profesor/clases/${group.id}/configuracion`} className={buttonVariants({ variant: "outline" })}>
                  Inscribir alumnos
                </Link>
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Alumno</TableHead>
                    <TableHead>Código</TableHead>
                    <TableHead className="text-right">Evaluado</TableHead>
                    <TableHead className="text-right">Promedio</TableHead>
                    <TableHead>Seguimiento</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roster.map((r, i) => (
                    <TableRow key={r.student.code}>
                      <TableCell className="text-muted-foreground tabular-nums">{i + 1}</TableCell>
                      <TableCell className="font-medium">{r.student.name}</TableCell>
                      <TableCell className="font-mono text-xs">{r.student.code}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.grades.gradedWeight} %</TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-medium tabular-nums",
                          r.grades.currentAverage !== null && !isPassing(r.grades.currentAverage) && "text-destructive",
                        )}
                      >
                        {formatGrade(r.grades.currentAverage)}
                      </TableCell>
                      <TableCell className="flex flex-wrap gap-1">
                        {r.missingCount > 0 && (
                          <Badge className="border-transparent bg-destructive/10 text-destructive">
                            {r.missingCount} {r.missingCount === 1 ? "faltante" : "faltantes"}
                          </Badge>
                        )}
                        {r.lateCount > 0 && (
                          <Badge className="border-transparent bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            {r.lateCount} con retraso
                          </Badge>
                        )}
                        {r.missingCount === 0 && r.lateCount === 0 && <span className="text-xs text-muted-foreground">Al corriente</span>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        {/* ======================= Calificaciones ======================= */}
        <TabsContent value="calificaciones" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              Promedio del grupo: <span className="font-medium text-foreground tabular-nums">{formatGrade(groupAverage)}</span> ·{" "}
              {gradebook.passingCount} aprobando · {gradebook.failingCount} en riesgo · {gradebook.ungradedCount} sin evaluar
            </p>
            {/* Descarga directa (Route Handler); `download` evita navegar fuera de la página */}
            <a href={`/api/profesor/calificaciones/${group.id}`} download className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Download /> Exportar CSV
            </a>
          </div>
          <GradebookTable gradebook={gradebook} />
        </TabsContent>
      </Tabs>
    </>
  );
}
