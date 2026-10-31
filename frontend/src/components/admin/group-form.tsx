"use client";

/**
 * Captura de grupos de la oferta desde la malla.
 *
 * Cada fila es un grupo: materia, sección, cupo, profesor y horario. Se
 * pueden agregar varias filas (N grupos para N profesores) y se guardan
 * todas o ninguna (`createGroups`). En modo edición hay una sola fila con la
 * materia fija (`updateGroup`).
 *
 * Las filas viven en estado de React y viajan en JSON en el campo `groups`.
 * Los errores llegan por fila con la clave `groups.<i>` (los mismos de la API:
 * sección repetida, choque del profesor o del aula).
 */
import { useActionState, useEffect, useState, useTransition } from "react";
import { Copy, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { NEW_SESSION, SessionsEditor } from "@/components/shared/sessions-editor";
import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import { createGroups, updateGroup } from "@/lib/actions/admin";
import type { ActionState } from "@/lib/actions/student";
import type { ClassSession, Course } from "@/types/academic";
import type { ProfessorOption } from "@/types/offer";

/** Un grupo en captura. */
export interface GroupDraft {
  courseKey: string;
  section: string;
  capacity: number;
  professorCode: string;
  sessions: ClassSession[];
}

interface GroupFormProps {
  courses: Course[];
  professors: ProfessorOption[];
  /** Edición de un grupo existente: su NRC y sus datos actuales. */
  edit?: { groupId: string; draft: GroupDraft };
}

const INITIAL: ActionState = {};

/** Siguiente sección: "D01" → "D02". */
function nextSection(section: string): string {
  const n = Number(section.slice(1));
  return Number.isInteger(n) && n < 99 ? `D${String(n + 1).padStart(2, "0")}` : section;
}

const EMPTY: GroupDraft = { courseKey: "", section: "D01", capacity: 30, professorCode: "", sessions: [NEW_SESSION] };

export function GroupForm({ courses, professors, edit }: GroupFormProps) {
  const [state, formAction, isPending] = useActionState(edit ? updateGroup : createGroups, INITIAL);
  const [, startTransition] = useTransition();
  const [rows, setRows] = useState<GroupDraft[]>([edit?.draft ?? EMPTY]);

  // La captura redirige al guardar; la edición regresa aquí con el resultado.
  useEffect(() => {
    if (state.ok) toast.success(state.message ?? "Guardado.");
    else if (state.error) toast.error(state.error);
  }, [state]);

  const update = (i: number, patch: Partial<GroupDraft>) => setRows((list) => list.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  /** Copia la fila con la siguiente sección (mismo horario: el profesor o el aula se cambian enseguida). */
  const duplicate = (i: number) => setRows((list) => [...list.slice(0, i + 1), { ...list[i], section: nextSection(list[i].section) }, ...list.slice(i + 1)]);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData();
    if (edit) data.set("groupId", edit.groupId);
    data.set("groups", JSON.stringify(rows));
    startTransition(() => formAction(data));
  };

  const semesters = [...new Set(courses.map((c) => c.semester))];
  const withAccount = professors.filter((p) => p.hasAccount);
  const withoutAccount = professors.filter((p) => !p.hasAccount);

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {rows.map((row, i) => {
        const errors = state.fieldErrors?.[`groups.${i}`];
        return (
          <fieldset key={i} className="st-surface st-rise flex flex-col gap-4 p-5 aria-invalid:shadow-[0_0_0_1.5px_var(--destructive)]" aria-invalid={errors ? true : undefined}>
            <div className="flex items-center justify-between gap-3">
              <legend className="text-[15px] font-semibold">{edit ? "Datos del grupo" : `Grupo ${i + 1}`}</legend>
              {!edit && (
                <div className="flex gap-1">
                  <Button type="button" variant="ghost" size="sm" onClick={() => duplicate(i)} aria-label={`Duplicar el grupo ${i + 1}`}>
                    <Copy /> Duplicar
                  </Button>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={rows.length === 1} onClick={() => setRows((list) => list.filter((_, j) => j !== i))} aria-label={`Quitar el grupo ${i + 1}`}>
                    <Trash2 />
                  </Button>
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-[1fr_7rem_7rem]">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`course-${i}`}>Materia de la malla</Label>
                <NativeSelect id={`course-${i}`} className="w-full" value={row.courseKey} disabled={!!edit} onChange={(e) => update(i, { courseKey: e.target.value })}>
                  <NativeSelectOption value="" disabled>
                    Elige una materia
                  </NativeSelectOption>
                  {semesters.map((semester) => (
                    <NativeSelectOptGroup key={semester} label={`${semester}.º semestre`}>
                      {courses
                        .filter((c) => c.semester === semester)
                        .map((c) => (
                          <NativeSelectOption key={c.key} value={c.key}>
                            {c.key} · {c.name} ({c.credits} cr.)
                          </NativeSelectOption>
                        ))}
                    </NativeSelectOptGroup>
                  ))}
                </NativeSelect>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`section-${i}`}>Sección</Label>
                <Input id={`section-${i}`} value={row.section} maxLength={3} placeholder="D01" onChange={(e) => update(i, { section: e.target.value.toUpperCase() })} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`capacity-${i}`}>Cupo</Label>
                <Input id={`capacity-${i}`} type="number" min={1} max={200} value={row.capacity} onChange={(e) => update(i, { capacity: Number(e.target.value) })} />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`professor-${i}`}>Profesor</Label>
              <NativeSelect id={`professor-${i}`} className="w-full" value={row.professorCode} onChange={(e) => update(i, { professorCode: e.target.value })}>
                <NativeSelectOption value="" disabled>
                  Elige un profesor
                </NativeSelectOption>
                <NativeSelectOptGroup label="Con cuenta (acepta o propone horario)">
                  {withAccount.map((p) => (
                    <NativeSelectOption key={p.code} value={p.code}>
                      {p.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelectOptGroup>
                <NativeSelectOptGroup label="Sin cuenta (queda aceptado en automático)">
                  {withoutAccount.map((p) => (
                    <NativeSelectOption key={p.code} value={p.code}>
                      {p.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelectOptGroup>
              </NativeSelect>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Horario</span>
              <SessionsEditor sessions={row.sessions} onChange={(sessions) => update(i, { sessions })} />
            </div>
            <FieldError messages={errors} />
          </fieldset>
        );
      })}

      {state.error && !state.fieldErrors && <p className="text-sm text-destructive">{state.error}</p>}

      <div className="flex flex-wrap justify-between gap-2">
        {!edit ? (
          <Button type="button" variant="outline" disabled={rows.length >= 40} onClick={() => setRows((list) => [...list, { ...EMPTY, sessions: [NEW_SESSION] }])}>
            <Plus /> Agregar otro grupo
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={isPending}>
          {isPending ? <Loader2 className="animate-spin" /> : <Save />}
          {edit ? "Guardar cambios" : rows.length === 1 ? "Crear grupo" : `Crear ${rows.length} grupos`}
        </Button>
      </div>
    </form>
  );
}
