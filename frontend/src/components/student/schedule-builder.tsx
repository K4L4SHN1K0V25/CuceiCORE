"use client";

/**
 * Armador de horario y registro de materias (estilo SIIAU).
 *
 * Columna izquierda: oferta del calendario (materias disponibles para el
 * alumno con sus grupos/NRC), con buscador por materia, clave, NRC o profesor.
 * Columna derecha: "Mi selección" con los créditos y la vista previa del
 * horario (materias actuales + grupos elegidos).
 *
 * Reglas al agregar un grupo:
 *  - Solo un grupo por materia: elegir otro NRC de la misma materia lo reemplaza.
 *  - No se puede agregar un grupo sin cupo ni uno que choque con el horario
 *    actual o con otro grupo ya elegido.
 *
 * Simulado: "Registrar materias" no llama a la API; guarda la selección en
 * localStorage como "registrada" para que la pantalla se vea igual al volver.
 * @backend pendiente: aquí se conectaría un `POST` de inscripción.
 */
import { useMemo, useState, useSyncExternalStore } from "react";
import { CalendarPlus, Check, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { ScheduleGrid } from "@/components/shared/schedule-grid";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CLASS_COLORS } from "@/config/class-colors";
import { sessionsOverlap } from "@/lib/academic";
import { WEEKDAY_NAMES } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AltaGroupOption } from "@/services/student";
import type { ClassColor, Course, ScheduleEntry } from "@/types/academic";

interface ScheduleBuilderProps {
  /** Materias disponibles con sus grupos ofertados (misma fuente que el trámite de alta). */
  offer: { course: Course; groups: AltaGroupOption[] }[];
  /** Sesiones de las materias que el alumno ya cursa. */
  current: ScheduleEntry[];
  calendar: string;
}

/** Colores que se van asignando a los grupos elegidos, en orden. */
const DRAFT_COLORS: ClassColor[] = ["violet", "amber", "cyan", "rose", "emerald", "blue"];
/** Clave de localStorage; incluye el calendario para no mezclar selecciones de otros ciclos. */
const storageKey = (calendar: string) => `armador-horario:${calendar}`;

/** Estado guardado: NRC elegidos y si ya se "registraron". */
interface SavedState {
  selected: string[];
  registered: boolean;
}

// Pequeño almacén sobre localStorage para useSyncExternalStore. La copia en
// memoria hace que funcione aunque el navegador bloquee localStorage.
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener); // cambios desde otra pestaña
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readRaw(key: string): string | null {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parseSaved(raw: string | null): SavedState {
  try {
    const saved = JSON.parse(raw ?? "null") as SavedState | null;
    if (saved && Array.isArray(saved.selected)) return saved;
  } catch {}
  return { selected: [], registered: false };
}

function writeSaved(key: string, state: SavedState) {
  const raw = JSON.stringify(state);
  memory.set(key, raw);
  try {
    localStorage.setItem(key, raw);
  } catch {}
  listeners.forEach((l) => l());
}

export function ScheduleBuilder({ offer, current, calendar }: ScheduleBuilderProps) {
  const [query, setQuery] = useState("");
  const key = storageKey(calendar);
  // En el servidor no hay selección guardada (null); en el navegador se lee de localStorage.
  const raw = useSyncExternalStore(subscribe, () => readRaw(key), () => null);

  // Índice NRC → grupo y materia, para resolver la selección.
  const byId = useMemo(
    () => new Map(offer.flatMap(({ course, groups }) => groups.map((group) => [group.id, { course, group }] as const))),
    [offer],
  );

  const saved = parseSaved(raw);
  // Se ignoran NRC guardados que ya no estén en la oferta.
  const selected = saved.selected.filter((id) => byId.has(id));
  const registered = saved.registered;
  /** Cualquier cambio de la selección anula un registro previo. */
  const setSelected = (next: string[]) => writeSaved(key, { selected: next, registered: false });

  const picks = selected.flatMap((id) => {
    const item = byId.get(id);
    return item ? [item] : [];
  });
  const credits = picks.reduce((sum, p) => sum + p.course.credits, 0);

  // Entradas de la vista previa: horario actual + grupos elegidos (con un color de la paleta cada uno).
  const draftEntries: ScheduleEntry[] = picks.flatMap(({ course, group }, i) =>
    group.sessions.map((session) => ({
      session,
      course,
      group: {
        ...group,
        professorCode: null,
        studentCodes: [],
        lms: { description: "", color: DRAFT_COLORS[i % DRAFT_COLORS.length] },
      },
    })),
  );
  const colorOf = (id: string) => draftEntries.find((e) => e.group.id === id)?.group.lms.color ?? "blue";

  /** Motivo por el que no se puede agregar un grupo, o `null` si se puede. */
  function blockReason(group: AltaGroupOption): string | null {
    if (group.seats <= 0) return "Sin cupo";
    const clash = [
      ...current,
      // Los grupos de la misma materia no cuentan: se reemplazarían.
      ...draftEntries.filter((e) => e.course.key !== group.courseKey),
    ].find((e) => group.sessions.some((s) => sessionsOverlap(s, e.session)));
    return clash ? `Choca con ${clash.course.name}` : null;
  }

  function add(group: AltaGroupOption) {
    // Un solo grupo por materia: se quita cualquier otro NRC de la misma clave.
    setSelected([...selected.filter((id) => byId.get(id)?.course.key !== group.courseKey), group.id]);
  }

  function remove(id: string) {
    setSelected(selected.filter((x) => x !== id));
  }

  function register() {
    writeSaved(key, { selected, registered: true });
    toast.success("Materias registradas", {
      description: `${picks.length} materia(s), ${credits} créditos. Control Escolar validará tu registro.`,
    });
  }

  const q = query.trim().toLowerCase();
  const filtered = offer
    .map(({ course, groups }) => ({
      course,
      groups: groups.filter(
        (g) =>
          !q ||
          [course.name, course.key, g.id, g.professorName].some((field) => field.toLowerCase().includes(q)),
      ),
    }))
    .filter(({ groups }) => groups.length > 0);

  return (
    <div className="grid gap-6 xl:grid-cols-5">
      {/* ======================= Oferta ======================= */}
      <section className="flex flex-col gap-4 xl:col-span-3" aria-label="Oferta académica">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por materia, clave, NRC o profesor"
            aria-label="Buscar en la oferta"
            className="pl-9"
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon={Search} title="Sin resultados" description="No hay grupos que coincidan con la búsqueda." />
        ) : (
          filtered.map(({ course, groups }) => (
            <Card key={course.key}>
              <CardHeader>
                <CardTitle>{course.name}</CardTitle>
                <CardDescription>
                  <span className="font-mono">{course.key}</span> · {course.credits} créditos · Semestre {course.semester}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col divide-y px-0">
                {groups.map((group) => {
                  const isPicked = selected.includes(group.id);
                  const reason = isPicked ? null : blockReason(group);
                  return (
                    <div key={group.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">
                          <span className="font-mono">NRC {group.id}</span> · {group.section}
                        </p>
                        <p className="text-sm text-muted-foreground">{group.professorName}</p>
                        <ul className="mt-1 flex flex-wrap gap-1.5 text-xs">
                          {group.sessions.map((s) => (
                            <li key={s.day} className="rounded-md bg-muted px-2 py-0.5 tabular-nums">
                              <span className="font-medium">{WEEKDAY_NAMES[s.day]}</span> {s.start}–{s.end} · {s.room}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className={cn("text-xs tabular-nums", group.seats <= 0 ? "text-destructive" : "text-muted-foreground")}>
                          {group.seats} lugares
                        </span>
                        {isPicked ? (
                          <Button size="sm" variant="secondary" onClick={() => remove(group.id)}>
                            <Check /> Agregada
                          </Button>
                        ) : (
                          <Button size="sm" onClick={() => add(group)} disabled={reason !== null}>
                            <CalendarPlus /> Agregar
                          </Button>
                        )}
                        {reason && <span className="max-w-48 text-right text-xs text-destructive">{reason}</span>}
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ))
        )}
      </section>

      {/* ======================= Selección y vista previa ======================= */}
      <section className="flex flex-col gap-4 xl:col-span-2" aria-label="Mi selección">
        <Card className="xl:sticky xl:top-4">
          <CardHeader>
            <CardTitle>Mi selección</CardTitle>
            <CardDescription>
              {picks.length} materia(s) · {credits} créditos
            </CardDescription>
            {registered && (
              <CardAction>
                <Badge className="border-transparent bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">Registrada</Badge>
              </CardAction>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {picks.length === 0 ? (
              <p className="text-sm text-muted-foreground">Agrega grupos de la oferta para armar tu horario.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {picks.map(({ course, group }) => (
                  <li
                    key={group.id}
                    className={cn("flex items-center gap-2 rounded-md border-l-4 px-3 py-2 text-sm", CLASS_COLORS[colorOf(group.id)].tint, CLASS_COLORS[colorOf(group.id)].border)}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{course.name}</span>
                      <span className="text-xs text-muted-foreground">
                        NRC {group.id} · {group.section} · {course.credits} créditos
                      </span>
                    </span>
                    <Button size="icon-sm" variant="ghost" onClick={() => remove(group.id)} aria-label={`Quitar ${course.name}`}>
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <Button onClick={register} disabled={picks.length === 0 || registered} className="flex-1">
                <Check /> {registered ? "Registro enviado" : "Registrar materias"}
              </Button>
              {picks.length > 0 && (
                <Button
                  variant="outline"
                  onClick={() => setSelected([])}
                >
                  <Trash2 /> Limpiar
                </Button>
              )}
            </div>
            {registered && (
              <p className="text-xs text-muted-foreground">
                Registro simulado: Control Escolar lo validará antes de que aparezca en tu horario oficial.
              </p>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Vista previa a todo el ancho: la cuadrícula necesita espacio para los 5 días */}
      <section className="xl:col-span-5" aria-label="Vista previa del horario">
        <h2 className="mb-3 font-heading text-lg font-medium">Vista previa · Calendario {calendar}</h2>
        {current.length + draftEntries.length === 0 ? (
          <EmptyState icon={CalendarPlus} title="Horario vacío" description="Agrega grupos para ver cómo queda tu semana." />
        ) : (
          <ScheduleGrid entries={[...current, ...draftEntries]} today={-1} basePath={null} />
        )}
      </section>
    </div>
  );
}
