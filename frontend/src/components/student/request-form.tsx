"use client";

/**
 * Formulario de solicitud de trámite.
 *
 * Muestra campos distintos según `type`:
 *  - solicitudes varias y aclaraciones: opción del tipo y mensaje.
 *  - alta-materia: materia disponible, grupo (NRC) y motivo. Los grupos sin
 *    cupo o que chocan con el horario aparecen deshabilitados.
 *  - baja-materia: grupo inscrito y motivo.
 * Los documentos se piden en el carrito (`DocumentCart`) y la credencial en
 * su propio formulario (`CredentialForm`).
 *
 * Envía a la Server Action `createRequest`, que valida de nuevo todo en el
 * servidor y, si es correcto, redirige al detalle de la solicitud creada.
 *
 * Se usa `onSubmit` + `startTransition` en lugar de `<form action>`: con
 * `action`, React 19 reinicia los campos no controlados al terminar la
 * acción, y el alumno perdería lo capturado cuando hay errores de validación.
 */
import { useActionState, useState, useTransition } from "react";
import { Loader2, Send, TriangleAlert } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { INQUIRY_OPTIONS, isInquiryType } from "@/config/request-types";
import { createRequest, type ActionState } from "@/lib/actions/student";
import { WEEKDAY_NAMES } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ClassSession } from "@/types/academic";
import type { InquiryType } from "@/types/requests";

/** Grupo ofertado para alta (datos serializables enviados desde el servidor). */
export interface AltaGroupOptionData {
  id: string;
  section: string;
  professorName: string;
  sessions: ClassSession[];
  seats: number;
  conflict: boolean;
}

/** Materia disponible para alta con sus grupos. */
export interface AltaCourseOptionData {
  key: string;
  name: string;
  credits: number;
  groups: AltaGroupOptionData[];
}

/** Grupo inscrito disponible para baja. */
export interface BajaOptionData {
  groupId: string;
  courseKey: string;
  courseName: string;
  section: string;
}

interface RequestFormProps {
  type: InquiryType | "alta-materia" | "baja-materia";
  altaOptions: AltaCourseOptionData[];
  bajaOptions: BajaOptionData[];
}

const INITIAL: ActionState = {};

/** Texto compacto de las sesiones: "Lun/Mié 07:00–08:55". */
function sessionsLabel(sessions: ClassSession[]): string {
  const days = sessions.map((s) => WEEKDAY_NAMES[s.day].slice(0, 3)).join("/");
  return `${days} ${sessions[0]?.start}–${sessions[0]?.end}`;
}

/** Formulario dinámico por tipo de trámite. */
export function RequestForm({ type, altaOptions, bajaOptions }: RequestFormProps) {
  const [state, formAction, isPending] = useActionState(createRequest, INITIAL);
  const [, startTransition] = useTransition();
  // Materia elegida en el alta: determina qué grupos se muestran.
  const [courseKey, setCourseKey] = useState("");
  const selectedCourse = altaOptions.find((c) => c.key === courseKey);
  const inquiryOptions = isInquiryType(type) ? INQUIRY_OPTIONS[type] : undefined;

  /** Toma los datos del formulario y ejecuta la acción dentro de una transición. */
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  };

  /** Primer error del campo indicado, si existe. */
  const err = (field: string) => state.fieldErrors?.[field]?.[0];

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <input type="hidden" name="type" value={type} />

      {state.error && (
        <Alert variant="destructive">
          <TriangleAlert />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      {/* ---------------- Solicitudes varias: opción (la segunda lista de SIATCE) y mensaje ---------------- */}
      {inquiryOptions && (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Elige una opción</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.entries(inquiryOptions).map(([value, label]) => (
                // Radio nativo dentro de una etiqueta con estilo de tarjeta; `has-checked` resalta la elegida.
                <label
                  key={value}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm has-checked:border-primary has-checked:bg-primary/5"
                >
                  <input type="radio" name="option" value={value} className="accent-primary" />
                  {label}
                </label>
              ))}
            </div>
            {err("option") && <p className="text-xs text-destructive">{err("option")}</p>}
          </fieldset>
          <div className="flex flex-col gap-2">
            <Label htmlFor="message">Explica tu caso</Label>
            <Textarea
              id="message"
              name="message"
              rows={5}
              maxLength={1000}
              placeholder="Describe tu situación con los datos que ayuden a Control Escolar a resolverla."
              aria-invalid={!!err("message")}
            />
            {err("message") && <p className="text-xs text-destructive">{err("message")}</p>}
          </div>
        </>
      )}

      {/* ---------------- Alta de materia ---------------- */}
      {type === "alta-materia" && (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor="courseKey">Materia</Label>
            <NativeSelect
              id="courseKey"
              name="courseKey"
              className="w-full"
              value={courseKey}
              onChange={(e) => setCourseKey(e.target.value)}
              aria-invalid={!!err("courseKey")}
            >
              <NativeSelectOption value="" disabled>
                {altaOptions.length ? "Selecciona una materia disponible" : "No tienes materias disponibles"}
              </NativeSelectOption>
              {altaOptions.map((c) => (
                <NativeSelectOption key={c.key} value={c.key}>
                  {c.key} · {c.name} ({c.credits} cr)
                </NativeSelectOption>
              ))}
            </NativeSelect>
            {err("courseKey") && <p className="text-xs text-destructive">{err("courseKey")}</p>}
          </div>

          {selectedCourse && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">Grupo</legend>
              {selectedCourse.groups.map((g) => {
                const disabled = g.conflict || g.seats === 0;
                return (
                  <label
                    key={g.id}
                    className={cn(
                      "flex items-start gap-3 rounded-lg border p-3 text-sm has-checked:border-primary has-checked:bg-primary/5",
                      disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
                    )}
                  >
                    <input type="radio" name="groupId" value={g.id} disabled={disabled} className="mt-1 accent-primary" />
                    <span className="flex-1">
                      <span className="font-medium">
                        NRC {g.id} · {g.section}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {g.professorName} · {sessionsLabel(g.sessions)} · {g.sessions[0]?.room}
                      </span>
                    </span>
                    {/* Motivo por el que no se puede elegir, o cupo disponible */}
                    <span className={cn("text-xs", disabled ? "text-destructive" : "text-muted-foreground")}>
                      {g.conflict ? "Choca con tu horario" : g.seats === 0 ? "Sin cupo" : `${g.seats} lugares`}
                    </span>
                  </label>
                );
              })}
              {err("groupId") && <p className="text-xs text-destructive">{err("groupId")}</p>}
            </fieldset>
          )}
        </>
      )}

      {/* ---------------- Baja de materia ---------------- */}
      {type === "baja-materia" && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="groupId">Materia a dar de baja</Label>
          <NativeSelect id="groupId" name="groupId" className="w-full" defaultValue="" aria-invalid={!!err("groupId")}>
            <NativeSelectOption value="" disabled>
              Selecciona una materia inscrita
            </NativeSelectOption>
            {bajaOptions.map((o) => (
              <NativeSelectOption key={o.groupId} value={o.groupId}>
                {o.courseKey} · {o.courseName} (NRC {o.groupId})
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {err("groupId") && <p className="text-xs text-destructive">{err("groupId")}</p>}
        </div>
      )}

      {/* ---------------- Motivo (alta y baja) ---------------- */}
      {(type === "alta-materia" || type === "baja-materia") && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="reason">Motivo</Label>
          <Textarea
            id="reason"
            name="reason"
            rows={4}
            maxLength={500}
            placeholder="Explica brevemente por qué solicitas este movimiento."
            aria-invalid={!!err("reason")}
          />
          {err("reason") && <p className="text-xs text-destructive">{err("reason")}</p>}
        </div>
      )}

      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        {isPending ? <Loader2 className="animate-spin" /> : <Send />}
        Enviar solicitud
      </Button>
    </form>
  );
}
