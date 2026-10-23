"use client";

/**
 * Formulario para crear o editar una actividad del aula virtual.
 *
 * Campos:
 *  - Grupos: al crear se puede publicar la misma actividad en varios grupos
 *    a la vez (útil cuando el profesor imparte la misma materia en varias
 *    secciones). Al editar, el grupo es fijo.
 *  - Modalidad: "En línea" (el alumno sube archivos) o "Presencial" (se
 *    realiza en el aula; el profesor solo asienta la calificación).
 *  - Categoría, título, instrucciones, ponderación y fecha límite.
 *  - Material: plantillas institucionales y archivos propios.
 *
 * La ponderación muestra cuánto queda por asignar en cada grupo elegido
 * (el total de un grupo no puede pasar de 100 %); el servidor lo vuelve a
 * validar en `saveTask`.
 */
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { FileText, FileUp, Loader2, MonitorUp, Paperclip, Save, Users, X } from "lucide-react";
import { toast } from "sonner";

import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { MAX_SUBMISSION_BYTES, MAX_SUBMISSION_FILES } from "@/config/lms";
import type { ActionState } from "@/lib/actions/student";
import { saveTask } from "@/lib/actions/teacher";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FileAttachment, Task, TaskCategory, TaskMode } from "@/types/lms";

const CATEGORIES: TaskCategory[] = ["Tarea", "Práctica", "Examen", "Proyecto", "Participación"];

/** Grupo elegible en el formulario. */
export interface TaskFormGroup {
  id: string;
  /** Texto visible, p. ej. "Inteligencia Artificial · D03". */
  label: string;
}

interface TaskFormProps {
  groups: TaskFormGroup[];
  /** Ponderación ya asignada en cada grupo (sin contar la tarea en edición). */
  committedWeights: Record<string, number>;
  templates: FileAttachment[];
  /** Grupos marcados al abrir el formulario (creación). */
  preselected?: string[];
  /** Fecha límite inicial en formato datetime-local (hora de Guadalajara). */
  defaultDueAt: string;
  /** Actividad a editar; si no se pasa, se crea una nueva. */
  task?: Task;
}

const INITIAL: ActionState = {};

/** Formulario de creación / edición de actividades. */
export function TaskForm({ groups, committedWeights, templates, preselected = [], defaultDueAt, task }: TaskFormProps) {
  const isEdit = task !== undefined;
  const [state, formAction, isPending] = useActionState(saveTask, INITIAL);
  const [, startTransition] = useTransition();

  const [classIds, setClassIds] = useState<string[]>(isEdit ? [task.classId] : preselected);
  const [mode, setMode] = useState<TaskMode>(task?.mode ?? "online");
  const [weight, setWeight] = useState(String(task?.weight ?? 10));
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Las acciones exitosas redirigen; aquí solo llegan los errores.
  useEffect(() => {
    if (state.error) toast.error(state.error);
  }, [state]);

  const templateIds = new Set(templates.map((t) => t.id));
  // Adjuntos propios (no plantillas) de la tarea en edición.
  const uploadedAttachments = task?.attachments.filter((a) => !templateIds.has(a.id)) ?? [];

  /** Porcentaje libre en el grupo más ajustado de los elegidos. */
  const available = classIds.length ? Math.min(...classIds.map((id) => 100 - (committedWeights[id] ?? 0))) : 100;
  const weightNumber = Number(weight);
  const overWeight = Number.isFinite(weightNumber) && weightNumber > available;

  /** Agrega archivos validando cantidad y tamaño total. */
  const handleFiles = (list: FileList | null) => {
    if (!list) return;
    const next = [...files, ...Array.from(list)];
    if (next.length > MAX_SUBMISSION_FILES) setFileError(`Máximo ${MAX_SUBMISSION_FILES} archivos.`);
    else if (next.reduce((s, f) => s + f.size, 0) > MAX_SUBMISSION_BYTES) setFileError("El total no puede superar 5 MB.");
    else {
      setFileError(null);
      setFiles(next);
    }
    if (inputRef.current) inputRef.current.value = "";
  };

  /** Completa el FormData con los grupos y archivos del estado, y ejecuta la acción. */
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    classIds.forEach((id) => formData.append("classIds", id));
    files.forEach((f) => formData.append("files", f));
    startTransition(() => formAction(formData));
  };

  const errors = state.fieldErrors ?? {};

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_20rem]">
      {isEdit && <input type="hidden" name="taskId" value={task.id} />}

      <div className="flex flex-col gap-6">
        {/* ---------------------------------------------------------------- Contenido */}
        <Card>
          <CardHeader>
            <CardTitle>Actividad</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {/* Modalidad: dos tarjetas seleccionables (radios) */}
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Modalidad</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    { value: "online", icon: MonitorUp, title: "En línea", text: "Los alumnos suben sus archivos a la plataforma." },
                    { value: "presencial", icon: Users, title: "Presencial", text: "Se realiza en el aula; solo asientas la calificación." },
                  ] as const
                ).map((opt) => (
                  <label
                    key={opt.value}
                    className={cn(
                      "flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                      mode === opt.value ? "border-primary bg-primary/5" : "hover:bg-muted/60",
                    )}
                  >
                    <input
                      type="radio"
                      name="mode"
                      value={opt.value}
                      checked={mode === opt.value}
                      onChange={() => setMode(opt.value)}
                      className="sr-only"
                    />
                    <opt.icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                    <span>
                      <span className="block text-sm font-medium">{opt.title}</span>
                      <span className="text-xs text-muted-foreground">{opt.text}</span>
                    </span>
                  </label>
                ))}
              </div>
              <FieldError messages={errors.mode} />
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
              <div className="flex flex-col gap-2">
                <Label htmlFor="title">Título</Label>
                <Input id="title" name="title" required maxLength={120} defaultValue={task?.title} aria-invalid={!!errors.title} />
                <FieldError messages={errors.title} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="category">Categoría</Label>
                <NativeSelect id="category" name="category" className="w-full" defaultValue={task?.category ?? "Tarea"}>
                  {CATEGORIES.map((c) => (
                    <NativeSelectOption key={c} value={c}>
                      {c}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="description">Instrucciones</Label>
              <Textarea
                id="description"
                name="description"
                rows={7}
                maxLength={4000}
                defaultValue={task?.description}
                placeholder={
                  mode === "online"
                    ? "Qué deben entregar, formato de los archivos, criterios de evaluación…"
                    : "Qué se realizará en clase, material necesario, criterios de evaluación…"
                }
              />
              <FieldError messages={errors.description} />
            </div>
          </CardContent>
        </Card>

        {/* ---------------------------------------------------------------- Material */}
        <Card>
          <CardHeader>
            <CardTitle>Material y plantillas</CardTitle>
            <CardDescription>Los alumnos del grupo podrán descargarlos desde la actividad.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-sm font-medium">Plantillas institucionales</legend>
              {templates.map((t) => (
                <label key={t.id} className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted/60">
                  <input
                    type="checkbox"
                    name="templateIds"
                    value={t.id}
                    defaultChecked={task?.attachments.some((a) => a.id === t.id)}
                    className="size-4 accent-primary"
                  />
                  <FileText className="size-4 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{t.name}</span>
                </label>
              ))}
            </fieldset>

            {uploadedAttachments.length > 0 && (
              <fieldset className="flex flex-col gap-1">
                <legend className="mb-1 text-sm font-medium">Archivos adjuntos (desmarca para quitar)</legend>
                {uploadedAttachments.map((a) => (
                  <label key={a.id} className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted/60">
                    <input type="checkbox" name="keepAttachmentIds" value={a.id} defaultChecked className="size-4 accent-primary" />
                    <Paperclip className="size-4 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{a.name}</span>
                    <span className="text-xs text-muted-foreground">{formatFileSize(a.size)}</span>
                  </label>
                ))}
              </fieldset>
            )}

            <input ref={inputRef} type="file" multiple className="sr-only" onChange={(e) => handleFiles(e.target.files)} />
            <Button type="button" variant="outline" className="w-fit" onClick={() => inputRef.current?.click()}>
              <FileUp /> Subir material
            </Button>
            {files.length > 0 && (
              <ul className="flex flex-col gap-2">
                {files.map((file, i) => (
                  <li key={`${file.name}-${i}`} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                    <Paperclip className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{file.name}</span>
                    <span className="text-xs text-muted-foreground">{formatFileSize(file.size)}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Quitar ${file.name}`}
                      onClick={() => setFiles(files.filter((_, j) => j !== i))}
                    >
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <FieldError messages={fileError ? [fileError] : errors.files} />
          </CardContent>
        </Card>
      </div>

      {/* ---------------------------------------------------------------- Panel lateral */}
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Publicación</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-sm font-medium">{isEdit ? "Grupo" : "Publicar en"}</legend>
              {groups.map((g) => (
                <label
                  key={g.id}
                  className={cn("flex items-center gap-3 rounded-md px-2 py-1.5 text-sm", !isEdit && "cursor-pointer hover:bg-muted/60")}
                >
                  <input
                    type="checkbox"
                    checked={classIds.includes(g.id)}
                    disabled={isEdit}
                    onChange={(e) =>
                      setClassIds((ids) => (e.target.checked ? [...ids, g.id] : ids.filter((id) => id !== g.id)))
                    }
                    className="size-4 accent-primary"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{g.label}</span>
                    <span className="text-xs text-muted-foreground">
                      NRC {g.id} · {100 - (committedWeights[g.id] ?? 0)} % libre
                    </span>
                  </span>
                </label>
              ))}
              <FieldError messages={errors.classIds} />
            </fieldset>

            <div className="flex flex-col gap-2">
              <Label htmlFor="weight">Ponderación (%)</Label>
              <Input
                id="weight"
                name="weight"
                type="number"
                min={0}
                max={100}
                step={1}
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                aria-invalid={overWeight || !!errors.weight}
              />
              <p className={cn("text-xs", overWeight ? "text-destructive" : "text-muted-foreground")}>
                {classIds.length === 0 ? "Elige un grupo." : `Disponible: ${available} % de la calificación final.`}
              </p>
              <FieldError messages={errors.weight} />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="dueAt">{mode === "online" ? "Fecha límite de entrega" : "Fecha de realización"}</Label>
              <Input id="dueAt" name="dueAt" type="datetime-local" required defaultValue={defaultDueAt} aria-invalid={!!errors.dueAt} />
              <p className="text-xs text-muted-foreground">Hora de Guadalajara.</p>
              <FieldError messages={errors.dueAt} />
            </div>

            {!isEdit && (
              <label className="flex cursor-pointer items-center gap-3 text-sm">
                <input type="checkbox" name="announce" defaultChecked className="size-4 accent-primary" />
                Anunciar en el tablón
              </label>
            )}
          </CardContent>
        </Card>

        <Button type="submit" disabled={isPending || classIds.length === 0 || overWeight}>
          {isPending ? <Loader2 className="animate-spin" /> : <Save />}
          {isEdit ? "Guardar cambios" : "Publicar actividad"}
        </Button>
      </div>
    </form>
  );
}
