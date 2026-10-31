"use client";

/**
 * Editor del horario semanal de un grupo: una fila por sesión (día, hora de
 * inicio y fin, aula), de 1 a 4 sesiones. Es controlado: el padre guarda las
 * sesiones en su estado y las envía (en JSON) con el formulario. Lo usan el
 * administrativo al crear o editar grupos y el profesor al proponer horario.
 */
import { useId } from "react";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { WEEKDAY_NAMES } from "@/lib/format";
import type { ClassSession } from "@/types/academic";

/** Sesión por defecto para una fila nueva. */
export const NEW_SESSION: ClassSession = { day: 1, start: "07:00", end: "08:55", room: "" };

interface SessionsEditorProps {
  sessions: ClassSession[];
  onChange: (sessions: ClassSession[]) => void;
}

export function SessionsEditor({ sessions, onChange }: SessionsEditorProps) {
  // Prefijo único: puede haber varios editores en la misma página (una captura de varios grupos).
  const id = useId();
  const update = (index: number, patch: Partial<ClassSession>) => onChange(sessions.map((s, i) => (i === index ? { ...s, ...patch } : s)));

  return (
    <div className="flex flex-col gap-2">
      {/* Las columnas de hora miden 9rem para que quepa "07:00 a. m." más el ícono del reloj */}
      {sessions.map((s, i) => (
        <div key={i} className="grid grid-cols-2 items-end gap-2 rounded-xl bg-foreground/[0.035] p-3 sm:grid-cols-[9rem_9rem_9rem_1fr_auto]">
          <div className="flex flex-col gap-1">
            <Label className="text-xs" htmlFor={`${id}-day-${i}`}>
              Día
            </Label>
            <NativeSelect id={`${id}-day-${i}`} className="w-full" value={s.day} onChange={(e) => update(i, { day: Number(e.target.value) as ClassSession["day"] })}>
              {[1, 2, 3, 4, 5, 6].map((d) => (
                <NativeSelectOption key={d} value={d}>
                  {WEEKDAY_NAMES[d]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs" htmlFor={`${id}-start-${i}`}>
              Inicio
            </Label>
            <Input id={`${id}-start-${i}`} type="time" value={s.start} onChange={(e) => update(i, { start: e.target.value })} />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs" htmlFor={`${id}-end-${i}`}>
              Término
            </Label>
            <Input id={`${id}-end-${i}`} type="time" value={s.end} onChange={(e) => update(i, { end: e.target.value })} />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs" htmlFor={`${id}-room-${i}`}>
              Aula
            </Label>
            <Input id={`${id}-room-${i}`} value={s.room} placeholder="Módulo X · Aula 12" onChange={(e) => update(i, { room: e.target.value })} />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Quitar la sesión ${i + 1}`}
            disabled={sessions.length === 1}
            onClick={() => onChange(sessions.filter((_, j) => j !== i))}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-fit"
        disabled={sessions.length >= 4}
        // La sesión nueva copia el horario y el aula de la última: lo común es repetirla otro día.
        onClick={() => onChange([...sessions, { ...(sessions.at(-1) ?? NEW_SESSION), day: (((sessions.at(-1)?.day ?? 0) % 6) + 1) as ClassSession["day"] }])}
      >
        <Plus /> Agregar sesión
      </Button>
    </div>
  );
}
