/**
 * Detalle de una actividad del profesor
 * ("/profesor/clases/[classId]/tareas/[taskId]").
 *
 * Diseño estilo Apple:
 *  - Migas al aula, pastillas (modalidad, categoría, valor), el título grande
 *    y la fecha; acciones "Editar" y "Eliminar".
 *  - Indicadores con anillo de avance que se dibuja al aparecer: entregas
 *    (en línea), calificadas y el promedio de la actividad.
 *  - Instrucciones y material descargable.
 *  - La lista de evaluación (`GradingForm`): entregas y calificaciones, o
 *    asentar calificaciones presenciales sin archivo.
 * Responde 404 si la actividad no es de un grupo del profesor.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Download, Pencil } from "lucide-react";

import { CountUp } from "@/components/portal/ui/count-up";
import { Chip, SectionCard } from "@/components/portal/ui/primitives";
import { DeleteTaskButton } from "@/components/teacher/delete-task-button";
import { GradingForm } from "@/components/teacher/grading-form";
import { average } from "@/lib/academic";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTime, formatFileSize, formatRelative } from "@/lib/format";
import { getTeacherTask } from "@/services/teacher";

interface PageProps {
  params: Promise<{ classId: string; taskId: string }>;
}

/** Título dinámico de la pestaña: título de la actividad. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { classId, taskId } = await params;
  await requireRole("profesor");
  return { title: (await getTeacherTask(classId, taskId))?.task.title ?? "Actividad" };
}

/** Indicador con anillo de avance (circunferencia de radio 22). */
function RingStat({ label, value, total, note }: { label: string; value: number; total: number; note: string }) {
  const circumference = 2 * Math.PI * 22;
  const pct = total ? value / total : 0;
  return (
    <div className="st-surface flex items-center gap-4 p-[18px]">
      <svg viewBox="0 0 56 56" className="size-14 shrink-0 -rotate-90" role="img" aria-label={`${label}: ${value} de ${total}`}>
        <circle cx="28" cy="28" r="22" fill="none" strokeWidth="6" className="stroke-foreground/[0.08]" />
        {/* El trazo se dibuja al aparecer (animación st-ring) */}
        <circle
          cx="28"
          cy="28"
          r="22"
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          className="stroke-primary"
          strokeDasharray={circumference}
          style={{ strokeDashoffset: circumference * (1 - pct), ["--ring-len" as string]: circumference, animation: "st-ring 1s var(--ease-spring) both" }}
        />
      </svg>
      <div>
        <p className="text-[13px] text-muted-foreground">{label}</p>
        <p className="text-[26px] leading-tight font-bold tracking-[-0.02em] tabular-nums">
          <CountUp value={value} />
          <span className="text-[15px] font-medium text-muted-foreground">/{total}</span>
        </p>
        <p className="text-xs text-muted-foreground">{note}</p>
      </div>
    </div>
  );
}

export default async function TeacherTaskPage({ params }: PageProps) {
  const { classId, taskId } = await params;
  await requireRole("profesor");
  const data = await getTeacherTask(classId, taskId);
  if (!data) notFound();

  const { task, group, course, rows, studentCount, submittedCount, gradedCount, toReviewCount } = data;
  const now = new Date();
  const taskAverage = average(rows.flatMap((r) => r.submission?.grade ?? []));
  // Registros que se perderían al eliminar la actividad
  const affected = rows.filter((r) => r.submission).length;

  return (
    <div className="mx-auto flex max-w-[72rem] flex-col gap-5">
      <Link href={`/profesor/clases/${group.id}?tab=trabajo`} className="inline-flex max-w-full items-center gap-0.5 text-[13px] text-primary hover:underline">
        <ChevronLeft className="size-4 shrink-0" aria-hidden /> <span className="truncate">{course.name} · {group.section}</span>
      </Link>

      {/* --- Encabezado --- */}
      <header className="st-rise flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap gap-2">
            <Chip tone={task.mode === "online" ? "blue" : "violet"}>{task.mode === "online" ? "En línea" : "Presencial"}</Chip>
            <Chip>{task.category}</Chip>
            <Chip>Vale {task.weight} %</Chip>
          </div>
          <h1 className="text-[28px] leading-[1.1] font-bold tracking-[-0.024em] sm:text-[32px]">{task.title}</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {task.mode === "online" ? "Fecha límite" : "Se realiza"}: {formatDateTime(task.dueAt)} · {formatRelative(task.dueAt, now)}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/profesor/clases/${group.id}/tareas/${task.id}/editar`}
            className="st-press inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-primary/10 px-3.5 text-sm font-semibold text-primary hover:bg-primary/15"
          >
            <Pencil className="size-4" aria-hidden /> Editar
          </Link>
          <DeleteTaskButton classId={group.id} taskId={task.id} title={task.title} affected={affected} />
        </div>
      </header>

      {/* --- Indicadores --- */}
      <div className="st-stagger grid gap-3 sm:grid-cols-3">
        {task.mode === "online" ? (
          <RingStat label="Entregas" value={submittedCount} total={studentCount} note={`${toReviewCount} por revisar`} />
        ) : (
          <div className="st-surface flex flex-col justify-center p-[18px]">
            <p className="text-[13px] text-muted-foreground">Modalidad</p>
            <p className="text-[22px] font-bold">Presencial</p>
            <p className="text-xs text-muted-foreground">Sin entrega de archivos</p>
          </div>
        )}
        <RingStat label="Calificadas" value={gradedCount} total={studentCount} note={`${studentCount - gradedCount} sin calificación`} />
        <div className="st-surface flex flex-col justify-center p-[18px]">
          <p className="text-[13px] text-muted-foreground">Promedio de la actividad</p>
          <p className="text-[30px] leading-tight font-bold tracking-[-0.025em] tabular-nums">{taskAverage === null ? "—" : <CountUp value={taskAverage} decimals={1} />}</p>
          <p className="text-xs text-muted-foreground">Solo alumnos calificados</p>
        </div>
      </div>

      {/* --- Instrucciones y material --- */}
      <SectionCard title="Instrucciones" bodyClassName="flex flex-col gap-4 px-5 pb-5">
        <p className="text-[15px] leading-relaxed whitespace-pre-line">{task.description || "Sin instrucciones."}</p>
        {task.attachments.length > 0 && (
          <ul className="grid gap-2 sm:grid-cols-2">
            {task.attachments.map((file) => (
              <li key={file.id}>
                <a href={`/api/archivos/${file.id}`} download className="flex items-center gap-3 rounded-xl bg-foreground/[0.04] px-3.5 py-3 transition-colors hover:bg-foreground/[0.07]">
                  <span aria-hidden className="flex h-10 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-[9px] font-bold text-primary uppercase">
                    {file.name.split(".").pop()?.slice(0, 4)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{file.name}</span>
                    <span className="text-xs text-muted-foreground">{formatFileSize(file.size)}</span>
                  </span>
                  <Download className="size-4 text-primary" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      {/* --- Lista de evaluación --- */}
      <section className="flex flex-col gap-3">
        <h2 className="text-[19px] font-semibold tracking-[-0.012em]">{task.mode === "online" ? "Entregas y calificaciones" : "Asentar calificaciones"}</h2>
        {rows.length === 0 ? (
          <p className="st-surface p-5 text-sm text-muted-foreground">El grupo no tiene alumnos inscritos.</p>
        ) : (
          <div className="st-surface p-3 sm:p-4">
            <GradingForm classId={group.id} taskId={task.id} mode={task.mode} rows={rows} />
          </div>
        )}
      </section>
    </div>
  );
}
