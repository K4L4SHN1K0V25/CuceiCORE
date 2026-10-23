"use client";

/**
 * Formulario para crear una clase o configurar una existente.
 *
 * Secciones:
 *  1. Datos del grupo: materia y sección (solo al crear; después identifican al grupo).
 *  2. Personalización del aula: color de la portada y descripción.
 *  3. Horario: editor de sesiones semanales (día, hora de inicio y fin, aula).
 *  4. Alumnos: lista con buscador para inscribir o quitar alumnos.
 *
 * Las sesiones y los alumnos viven en estado de React (se agregan y quitan
 * dinámicamente), así que el `FormData` se completa a mano al enviar: las
 * sesiones viajan como JSON en el campo `sessions` y los alumnos como varios
 * valores `studentCodes`. El servidor valida todo de nuevo
 * (`createClass` / `updateClass` en `lib/actions/teacher.ts`).
 */
import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { Loader2, Plus, Save, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { CLASS_COLORS } from "@/config/class-colors";
import type { ActionState } from "@/lib/actions/student";
import { createClass, updateClass } from "@/lib/actions/teacher";
import { WEEKDAY_NAMES } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ClassColor, ClassGroup, ClassSession, Course, StudentSummary } from "@/types/academic";

/** Nombres de los colores para lectores de pantalla. */
const COLOR_LABELS: Record<ClassColor, string> = {
  blue: "Azul",
  emerald: "Esmeralda",
  violet: "Violeta",
  amber: "Ámbar",
  rose: "Rosa",
  cyan: "Cian",
};

/** Sesión en edición; `key` estable para que React no mezcle filas al borrar. */
type SessionDraft = ClassSession & { key: number };

interface ClassFormProps {
  /** Directorio de alumnos inscribibles. */
  students: StudentSummary[];
  /** Materias de la malla (solo se usan al crear). */
  courses?: Course[];
  /** Grupo a configurar; si no se pasa, el formulario crea una clase nueva. */
  group?: ClassGroup;
}

const INITIAL: ActionState = {};

/** Sesión por defecto para una fila nueva. */
const NEW_SESSION: ClassSession = { day: 1, start: "07:00", end: "08:55", room: "" };

/** Formulario de creación / configuración de una clase. */
export function ClassForm({ students, courses = [], group }: ClassFormProps) {
  const isEdit = group !== undefined;
  const [state, formAction, isPending] = useActionState(isEdit ? updateClass : createClass, INITIAL);
  const [, startTransition] = useTransition();

  // Contador para las `key` de las filas de sesión.
  const [nextKey, setNextKey] = useState(group?.sessions.length ?? 1);
  const [sessions, setSessions] = useState<SessionDraft[]>(
    (group?.sessions ?? [NEW_SESSION]).map((s, i) => ({ ...s, key: i })),
  );
  const [selected, setSelected] = useState<Set<string>>(new Set(group?.studentCodes ?? []));
  const [query, setQuery] = useState("");

  // Toast con el resultado (solo la edición regresa aquí; la creación redirige).
  useEffect(() => {
    if (state.ok) toast.success(state.message ?? "Cambios guardados.");
    else if (state.error) toast.error(state.error);
  }, [state]);

  /** Alumnos que coinciden con el buscador (por nombre o código, sin distinguir acentos). */
  const visibleStudents = useMemo(() => {
    const normalize = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    const q = normalize(query.trim());
    return q ? students.filter((s) => normalize(s.name).includes(q) || s.code.includes(q)) : students;
  }, [students, query]);

  /** Actualiza un campo de una sesión. */
  const updateSession = (key: number, patch: Partial<ClassSession>) =>
    setSessions((list) => list.map((s) => (s.key === key ? { ...s, ...patch } : s)));

  /** Marca o desmarca un alumno. */
  const toggleStudent = (code: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });

  /** Completa el FormData con las sesiones (JSON) y los alumnos, y ejecuta la acción. */
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    // Solo se envían los campos de la sesión (sin la `key` interna de React).
    formData.set("sessions", JSON.stringify(sessions.map(({ day, start, end, room }) => ({ day, start, end, room }))));
    selected.forEach((code) => formData.append("studentCodes", code));
    startTransition(() => formAction(formData));
  };

  const errors = state.fieldErrors ?? {};

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {isEdit && <input type="hidden" name="classId" value={group.id} />}

      {/* ---------------------------------------------------------------- Datos del grupo */}
      {!isEdit && (
        <Card>
          <CardHeader>
            <CardTitle>Datos del grupo</CardTitle>
            <CardDescription>El NRC se asigna automáticamente al crear la clase.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-[1fr_10rem]">
            <div className="flex flex-col gap-2">
              <Label htmlFor="courseKey">Materia</Label>
              <NativeSelect id="courseKey" name="courseKey" className="w-full" defaultValue="" aria-invalid={!!errors.courseKey}>
                <NativeSelectOption value="" disabled>
                  Elige una materia de la malla
                </NativeSelectOption>
                {/* Materias agrupadas por semestre del plan */}
                {[...new Set(courses.map((c) => c.semester))].map((semester) => (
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
              <FieldError messages={errors.courseKey} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="section">Sección</Label>
              <Input id="section" name="section" placeholder="D01" maxLength={3} required aria-invalid={!!errors.section} />
              <FieldError messages={errors.section} />
            </div>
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
                  <input
                    type="radio"
                    name="color"
                    value={color}
                    defaultChecked={(group?.lms.color ?? "blue") === color}
                    className="peer sr-only"
                  />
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
        </CardContent>
      </Card>

      {/* ---------------------------------------------------------------- Horario */}
      <Card>
        <CardHeader>
          <CardTitle>Horario</CardTitle>
          <CardDescription>Entre 07:00 y 21:00. No puede chocar con tus otros grupos.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {/* Las columnas de hora miden 9rem para que quepa "07:00 a. m." más el ícono del reloj */}
          {sessions.map((s) => (
            <div key={s.key} className="grid grid-cols-2 items-end gap-2 rounded-lg border p-3 sm:grid-cols-[9rem_9rem_9rem_1fr_auto]">
              <div className="flex flex-col gap-1">
                <Label className="text-xs" htmlFor={`day-${s.key}`}>
                  Día
                </Label>
                <NativeSelect
                  id={`day-${s.key}`}
                  className="w-full"
                  value={s.day}
                  onChange={(e) => updateSession(s.key, { day: Number(e.target.value) as ClassSession["day"] })}
                >
                  {[1, 2, 3, 4, 5, 6].map((d) => (
                    <NativeSelectOption key={d} value={d}>
                      {WEEKDAY_NAMES[d]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              <div className="flex flex-col gap-1">
                <Label className="text-xs" htmlFor={`start-${s.key}`}>
                  Inicio
                </Label>
                <Input id={`start-${s.key}`} type="time" value={s.start} onChange={(e) => updateSession(s.key, { start: e.target.value })} />
              </div>
              <div className="flex flex-col gap-1">
                <Label className="text-xs" htmlFor={`end-${s.key}`}>
                  Término
                </Label>
                <Input id={`end-${s.key}`} type="time" value={s.end} onChange={(e) => updateSession(s.key, { end: e.target.value })} />
              </div>
              <div className="flex flex-col gap-1">
                <Label className="text-xs" htmlFor={`room-${s.key}`}>
                  Aula
                </Label>
                <Input
                  id={`room-${s.key}`}
                  value={s.room}
                  placeholder="Módulo X · Aula 12"
                  onChange={(e) => updateSession(s.key, { room: e.target.value })}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Quitar sesión"
                disabled={sessions.length === 1}
                onClick={() => setSessions((list) => list.filter((x) => x.key !== s.key))}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          <FieldError messages={errors.sessions} />
          <Button
            type="button"
            variant="outline"
            className="w-fit"
            disabled={sessions.length >= 4}
            onClick={() => {
              setSessions((list) => [...list, { ...NEW_SESSION, key: nextKey }]);
              setNextKey((k) => k + 1);
            }}
          >
            <Plus /> Agregar sesión
          </Button>
        </CardContent>
      </Card>

      {/* ---------------------------------------------------------------- Alumnos */}
      <Card>
        <CardHeader>
          <CardTitle>Alumnos inscritos ({selected.size})</CardTitle>
          <CardDescription>Los alumnos marcados verán la clase en su portal.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-48 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nombre o código"
                className="pl-8"
                aria-label="Buscar alumnos"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelected((prev) => new Set([...prev, ...visibleStudents.map((s) => s.code)]))}
            >
              Marcar visibles
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
              Quitar todos
            </Button>
          </div>

          <ul className="grid max-h-80 gap-1 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2">
            {visibleStudents.map((s) => (
              <li key={s.code}>
                <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted/60">
                  <input
                    type="checkbox"
                    checked={selected.has(s.code)}
                    onChange={() => toggleStudent(s.code)}
                    className="size-4 accent-primary"
                  />
                  <span className="min-w-0 flex-1 truncate">{s.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">{s.code}</span>
                </label>
              </li>
            ))}
            {visibleStudents.length === 0 && <li className="p-2 text-sm text-muted-foreground">Sin coincidencias.</li>}
          </ul>
          <FieldError messages={errors.studentCodes} />
        </CardContent>
      </Card>

      {state.error && !state.fieldErrors && <p className="text-sm text-destructive">{state.error}</p>}

      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? <Loader2 className="animate-spin" /> : isEdit ? <Save /> : <Plus />}
          {isEdit ? "Guardar cambios" : "Crear clase"}
        </Button>
      </div>
    </form>
  );
}

