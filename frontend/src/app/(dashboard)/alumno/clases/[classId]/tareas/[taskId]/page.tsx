/**
 * Detalle de una tarea ("/alumno/clases/[classId]/tareas/[taskId]").
 *
 * Se presenta como una hoja de iOS (igual al mockup): fondo atenuado y una
 * hoja que sube con resorte, con su asa, el nombre de la materia y un botón
 * para cerrarla (regresa a la clase). Dentro:
 *  - Columna principal: título grande, pastillas (vencimiento, modalidad,
 *    valor), instrucciones en texto amplio y el material como lista de archivos.
 *  - Columna lateral "Tu entrega": panel para entregar (en línea) o la
 *    calificación registrada (presencial).
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, X } from "lucide-react";

import { dueLabel } from "@/components/student/task-list-item";
import { SubmissionPanel } from "@/components/student/submission-panel";
import { CountUp } from "@/components/portal/ui/count-up";
import { Chip, type ChipTone } from "@/components/portal/ui/primitives";
import { requireRole } from "@/lib/auth/dal";
import { formatFileSize } from "@/lib/format";
import { getStudentTask } from "@/services/student";
import type { StudentTaskStatus } from "@/types/lms";

interface PageProps {
  params: Promise<{ classId: string; taskId: string }>;
}

/** Título dinámico: nombre de la tarea. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { classId, taskId } = await params;
  await requireRole("alumno");
  return { title: (await getStudentTask(classId, taskId))?.task.title ?? "Tarea" };
}

/** Pastilla del estado de la entrega. */
const STATUS: Record<StudentTaskStatus, { tone: ChipTone; label: string }> = {
  pendiente: { tone: "neutral", label: "Sin entregar" },
  faltante: { tone: "red", label: "Vencida" },
  entregada: { tone: "green", label: "Entregada" },
  "entregada-tarde": { tone: "amber", label: "Entregada tarde" },
  calificada: { tone: "green", label: "Calificada" },
  presencial: { tone: "violet", label: "Presencial" },
};

/** Hoja con las instrucciones y el panel de entrega o calificación. */
export default async function StudentTaskPage({ params }: PageProps) {
  const { classId, taskId } = await params;
  await requireRole("alumno");
  const view = await getStudentTask(classId, taskId);
  if (!view) notFound();

  const { task, course, group, submission, status } = view;
  const now = new Date();
  const overdue = new Date(task.dueAt) < now;
  // "vence lun 5 oct · 23:59" (en minúscula dentro de la frase)
  const due = dueLabel(task.dueAt, now, true);

  return (
    // Fondo atenuado de la hoja (cubre el área de contenido)
    <div className="st-fade -mx-4 -mt-6 -mb-32 min-h-[calc(100svh-3.5rem)] bg-[#0b1e3f]/[0.38] pt-6 sm:-mx-8 sm:px-8 lg:-mb-12">
      <section
        aria-labelledby="titulo-tarea"
        className="st-sheet mx-auto flex min-h-[calc(100svh-5rem)] max-w-[860px] flex-col rounded-t-[22px] bg-background shadow-[0_-10px_50px_rgb(11_30_63/30%)]"
      >
        {/* Asa de la hoja */}
        <div className="flex justify-center pt-2" aria-hidden>
          <span className="h-[5px] w-10 rounded-full bg-foreground/20" />
        </div>
        <div className="flex items-center justify-between gap-3 px-5 pt-3 pb-1 sm:px-7">
          <p className="truncate text-[13px] text-muted-foreground">
            {course.name} · {task.category}
          </p>
          {/* Cerrar: regresa a la clase */}
          <Link
            href={`/alumno/clases/${group.id}`}
            aria-label="Cerrar y volver a la clase"
            className="st-press flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground/[0.08] text-foreground/70 hover:bg-foreground/[0.12]"
          >
            <X className="size-4" aria-hidden />
          </Link>
        </div>

        <div className="grid items-start gap-5 px-5 pt-1 pb-10 sm:px-7 lg:grid-cols-[1fr_300px]">
          {/* --- Instrucciones --- */}
          <div className="st-stagger flex min-w-0 flex-col gap-[18px]">
            <h1 id="titulo-tarea" className="text-[26px] leading-[1.12] font-bold tracking-[-0.022em] sm:text-[30px]">
              {task.title}
            </h1>
            <div className="flex flex-wrap gap-2">
              <Chip tone={overdue ? "red" : "amber"}>
                {overdue ? "Venció" : "Vence"} {due.charAt(0).toLowerCase() + due.slice(1)}
              </Chip>
              <Chip>{task.mode === "online" ? "En línea" : "Presencial"}</Chip>
              <Chip>Vale {task.weight} %</Chip>
            </div>
            {/* `whitespace-pre-line` respeta los saltos de línea del texto del profesor */}
            <p className="text-base leading-[1.55] whitespace-pre-line">{task.description}</p>

            {task.attachments.length > 0 && (
              <ul className="st-surface overflow-hidden py-1.5">
                {task.attachments.map((file, i) => (
                  <li key={file.id} className={i > 0 ? "border-t border-border" : undefined}>
                    <a
                      href={`/api/archivos/${file.id}`}
                      download
                      className="flex items-center gap-3.5 px-[18px] py-3 transition-colors hover:bg-foreground/[0.03] active:bg-foreground/[0.06]"
                    >
                      {/* Ícono de documento con su extensión, como en Archivos */}
                      <span aria-hidden className="flex h-11 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-[10px] font-bold text-primary uppercase">
                        {file.name.split(".").pop()?.slice(0, 4)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{file.name}</span>
                        <span className="text-[13px] text-muted-foreground">Material del profesor · {formatFileSize(file.size)}</span>
                      </span>
                      <span className="flex items-center gap-1 text-[13px] font-medium text-primary">
                        <Download className="size-4" aria-hidden /> <span className="hidden sm:inline">Descargar</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* --- Tu entrega --- */}
          <aside className="st-surface st-rise flex flex-col gap-3.5 p-[18px] lg:sticky lg:top-20">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold">{task.mode === "online" ? "Tu entrega" : "Evaluación presencial"}</h2>
              <Chip tone={STATUS[status].tone}>{STATUS[status].label}</Chip>
            </div>
            {task.mode === "online" ? (
              // `key={status}` remonta el panel al cambiar el estado (tras entregar o anular)
              <SubmissionPanel key={status} classId={group.id} taskId={task.id} status={status} submission={submission} />
            ) : submission?.grade !== undefined ? (
              <div className="rounded-xl bg-primary/8 p-4 text-center">
                <p className="text-[13px] text-muted-foreground">Calificación registrada</p>
                <p className="text-[40px] leading-none font-bold tracking-[-0.03em] text-primary tabular-nums">
                  <CountUp value={submission.grade} />
                  <span className="text-lg font-medium text-muted-foreground">/100</span>
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Esta actividad se realiza en el aula. No requiere entregar archivos; el profesor registrará tu calificación directamente.
              </p>
            )}
            {task.mode === "online" && <p className="text-xs leading-relaxed text-muted-foreground">Puedes reemplazar tu entrega hasta la fecha límite.</p>}
          </aside>
        </div>
      </section>
    </div>
  );
}
