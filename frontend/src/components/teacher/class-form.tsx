"use client";

/**
 * Portada del aula de un grupo: color y descripción.
 *
 * Dos usos:
 *  - Crear el tablón (`/profesor/clases/nueva`): se elige uno de los grupos
 *    aceptados que aún no tienen aula y se puede escribir un aviso de
 *    bienvenida; al crearlo, sus alumnos reciben la invitación (`openBoard`).
 *  - Configurar una clase existente (`/profesor/clases/[id]/configuracion`):
 *    solo la portada (`updateClass`).
 * El horario y la lista ya no se editan aquí: el horario lo define el
 * administrativo (el profesor puede proponer otro) y los alumnos se registran solos.
 */
import { useActionState, useEffect } from "react";
import { Loader2, Save, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { CLASS_COLORS } from "@/config/class-colors";
import type { ActionState } from "@/lib/actions/student";
import { openBoard, updateClass } from "@/lib/actions/teacher";
import { cn } from "@/lib/utils";
import type { ClassColor, ClassGroup, Course } from "@/types/academic";

/** Nombres de los colores para lectores de pantalla. */
const COLOR_LABELS: Record<ClassColor, string> = {
  blue: "Azul",
  emerald: "Esmeralda",
  violet: "Violeta",
  amber: "Ámbar",
  rose: "Rosa",
  cyan: "Cian",
};

type ClassFormProps =
  /** Configurar la portada de una clase con tablón. */
  | { group: ClassGroup; options?: never; defaultGroupId?: never }
  /** Crear el tablón de uno de los grupos aceptados. */
  | { group?: never; options: { group: ClassGroup; course: Course }[]; defaultGroupId?: string };

const INITIAL: ActionState = {};

export function ClassForm({ group, options, defaultGroupId }: ClassFormProps) {
  const isEdit = group !== undefined;
  const [state, formAction, isPending] = useActionState(isEdit ? updateClass : openBoard, INITIAL);

  // Toast con el resultado (solo la edición regresa aquí; crear el tablón redirige al aula).
  useEffect(() => {
    if (state.ok) toast.success(state.message ?? "Cambios guardados.");
    else if (state.error) toast.error(state.error);
  }, [state]);

  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="flex flex-col gap-6">
      {isEdit && <input type="hidden" name="classId" value={group.id} />}

      {/* ---------------------------------------------------------------- Grupo */}
      {!isEdit && (
        <Card>
          <CardHeader>
            <CardTitle>Grupo</CardTitle>
            <CardDescription>Grupos que aceptaste y que todavía no tienen tablón.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Label htmlFor="classId">Grupo</Label>
            <NativeSelect id="classId" name="classId" className="w-full" defaultValue={defaultGroupId ?? options[0]?.group.id ?? ""} aria-invalid={!!errors.classId}>
              {options.map(({ group: g, course }) => (
                <NativeSelectOption key={g.id} value={g.id}>
                  {course.name} · {g.section} · NRC {g.id} · {g.studentCodes.length} alumnos
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldError messages={errors.classId} />
          </CardContent>
        </Card>
      )}

      {/* ---------------------------------------------------------------- Personalización */}
      <Card>
        <CardHeader>
          <CardTitle>Personalización del aula</CardTitle>
          <CardDescription>Así verán los alumnos la portada de la clase.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Color de la portada</legend>
            <div className="flex flex-wrap gap-3">
              {(Object.keys(CLASS_COLORS) as ClassColor[]).map((color) => (
                <label key={color} className="cursor-pointer">
                  {/* Radio oculto; el círculo de color muestra el estado con `peer-checked` */}
                  <input type="radio" name="color" value={color} defaultChecked={(group?.lms.color ?? "blue") === color} className="peer sr-only" />
                  <span
                    className={cn(
                      "block size-9 rounded-full ring-offset-2 ring-offset-background transition peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring",
                      CLASS_COLORS[color].cover,
                    )}
                  />
                  <span className="sr-only">{COLOR_LABELS[color]}</span>
                </label>
              ))}
            </div>
            <FieldError messages={errors.color} />
          </fieldset>

          <div className="flex flex-col gap-2">
            <Label htmlFor="description">Descripción</Label>
            <Textarea
              id="description"
              name="description"
              rows={3}
              maxLength={500}
              defaultValue={group?.lms.description}
              placeholder="Temario, forma de trabajo, reglas de la clase…"
            />
            <FieldError messages={errors.description} />
          </div>

          {!isEdit && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="welcome">Aviso de bienvenida (opcional)</Label>
              <Textarea id="welcome" name="welcome" rows={3} maxLength={2000} placeholder="Se publica en el tablón en cuanto lo crees." />
              <FieldError messages={errors.welcome} />
            </div>
          )}
        </CardContent>
      </Card>

      {state.error && !state.fieldErrors && <p className="text-sm text-destructive">{state.error}</p>}

      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? <Loader2 className="animate-spin" /> : isEdit ? <Save /> : <Sparkles />}
          {isEdit ? "Guardar cambios" : "Crear tablón e invitar alumnos"}
        </Button>
      </div>
    </form>
  );
}
