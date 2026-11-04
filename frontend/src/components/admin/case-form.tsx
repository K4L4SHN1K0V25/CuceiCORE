"use client";

/**
 * Formulario para registrar un caso de problemática escolar.
 *
 * El área se elige con tarjetas; al cambiarla, la lista de temas se
 * actualiza con los temas frecuentes de esa área. El alumno es opcional
 * (hay casos de un grupo completo o generales). Se puede llegar con valores
 * prellenados desde la detección temprana (`?alumno=…&area=…&canal=…`).
 * Envía los datos a la Server Action `createCase`, que redirige al detalle.
 */
import { useActionState, useState, useTransition } from "react";
import { Loader2, Save } from "lucide-react";

import { FieldError } from "@/components/shared/field-error";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { CASE_CATEGORIES, CASE_CATEGORY_ORDER, CASE_CHANNELS, CASE_PRIORITY, CASE_PRIORITY_ORDER } from "@/config/cases";
import { createCase } from "@/lib/actions/admin";
import type { ActionState } from "@/lib/actions/student";
import { cn } from "@/lib/utils";
import type { StaffMember } from "@/services/admin";
import type { StudentSummary } from "@/types/academic";
import type { CaseCategory, CaseChannel } from "@/types/cases";

const INITIAL: ActionState = {};

interface CaseFormProps {
  students: StudentSummary[];
  staff: StaffMember[];
  /** Temas habilitados de cada área (`adm.case_topics`). */
  topics: Record<CaseCategory, string[]>;
  /** Código del administrativo en sesión (responsable sugerido). */
  currentUserCode: string;
  /** Valores iniciales opcionales (desde la detección temprana). */
  defaults: { studentCode?: string; category?: CaseCategory; channel?: CaseChannel; reportedBy?: string };
}

/** Formulario completo en dos tarjetas: clasificación y descripción. */
export function CaseForm({ students, staff, topics, currentUserCode, defaults }: CaseFormProps) {
  const [state, formAction, isPending] = useActionState(createCase, INITIAL);
  const [, startTransition] = useTransition();
  const [category, setCategory] = useState<CaseCategory>(defaults.category ?? "control-escolar");

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startTransition(() => formAction(new FormData(event.currentTarget)));
  };
  const errors = state.fieldErrors ?? {};

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {state.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      {/* --- Clasificación --- */}
      <Card>
        <CardHeader>
          <CardTitle>Clasificación</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Área responsable</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {CASE_CATEGORY_ORDER.map((key) => {
                const info = CASE_CATEGORIES[key];
                const Icon = info.icon;
                return (
                  <label
                    key={key}
                    className={cn(
                      "flex cursor-pointer flex-col gap-1 rounded-lg border p-3 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                      category === key ? "border-primary bg-primary/5" : "hover:bg-muted/60",
                    )}
                  >
                    <input
                      type="radio"
                      name="category"
                      value={key}
                      checked={category === key}
                      onChange={() => setCategory(key)}
                      className="sr-only"
                    />
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <Icon className="size-4 text-primary" aria-hidden /> {info.title}
                    </span>
                    <span className="text-xs text-muted-foreground">{info.description}</span>
                  </label>
                );
              })}
            </div>
            <FieldError messages={errors.category} />
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="topic">Tema</Label>
              {/* `key` reinicia el selector al cambiar de área, para no conservar un tema de otra */}
              <NativeSelect key={category} id="topic" name="topic" className="w-full" aria-invalid={!!errors.topic}>
                {topics[category].map((t) => (
                  <NativeSelectOption key={t} value={t}>
                    {t}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <FieldError messages={errors.topic} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="priority">Prioridad</Label>
              <NativeSelect id="priority" name="priority" defaultValue="media" className="w-full">
                {CASE_PRIORITY_ORDER.map((p) => (
                  <NativeSelectOption key={p} value={p}>
                    {CASE_PRIORITY[p].label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <FieldError messages={errors.priority} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="assigneeCode">Responsable</Label>
              <NativeSelect id="assigneeCode" name="assigneeCode" defaultValue={currentUserCode} className="w-full">
                <NativeSelectOption value="">Sin asignar</NativeSelectOption>
                {staff.map((s) => (
                  <NativeSelectOption key={s.code} value={s.code}>
                    {s.name} · {s.department}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <FieldError messages={errors.assigneeCode} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="dueAt">Fecha compromiso (opcional)</Label>
              <Input id="dueAt" name="dueAt" type="date" aria-invalid={!!errors.dueAt} />
              <FieldError messages={errors.dueAt} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* --- Descripción --- */}
      <Card>
        <CardHeader>
          <CardTitle>Descripción</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="title">Título</Label>
            <Input id="title" name="title" maxLength={120} placeholder="Resumen breve de la situación" aria-invalid={!!errors.title} />
            <FieldError messages={errors.title} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="studentCode">Alumno relacionado</Label>
              <NativeSelect id="studentCode" name="studentCode" defaultValue={defaults.studentCode ?? ""} className="w-full">
                <NativeSelectOption value="">Ninguno (grupo o caso general)</NativeSelectOption>
                {students.map((s) => (
                  <NativeSelectOption key={s.code} value={s.code}>
                    {s.name} · {s.code}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <FieldError messages={errors.studentCode} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="channel">Canal de recepción</Label>
              <NativeSelect id="channel" name="channel" defaultValue={defaults.channel ?? "ventanilla"} className="w-full">
                {/* "alumno" solo lo usa el portal del alumno al escribirle a su tutor */}
                {(Object.keys(CASE_CHANNELS) as CaseChannel[]).filter((c) => c !== "alumno").map((c) => (
                  <NativeSelectOption key={c} value={c}>
                    {CASE_CHANNELS[c]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <FieldError messages={errors.channel} />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="reportedBy">Reportado por</Label>
            <Input
              id="reportedBy"
              name="reportedBy"
              maxLength={120}
              defaultValue={defaults.reportedBy}
              placeholder="Nombre de quien reporta (alumno, profesor, tutor…)"
              aria-invalid={!!errors.reportedBy}
            />
            <FieldError messages={errors.reportedBy} />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="description">Descripción de la situación</Label>
            <Textarea
              id="description"
              name="description"
              rows={5}
              maxLength={2000}
              placeholder="Qué ocurre, desde cuándo y qué se necesita para resolverlo."
              aria-invalid={!!errors.description}
            />
            <FieldError messages={errors.description} />
          </div>
        </CardContent>
      </Card>

      <Button type="submit" className="w-fit self-end" disabled={isPending}>
        {isPending ? <Loader2 className="animate-spin" /> : <Save />}
        Registrar caso
      </Button>
    </form>
  );
}
