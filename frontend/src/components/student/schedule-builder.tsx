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
 *  - No se puede agregar un grupo sin lugares ni uno que choque con el horario
 *    actual o con otro grupo ya elegido.
 *
 * La selección se puede armar en cualquier momento (se guarda en este
 * navegador); "Agendar materias" solo se habilita en el turno del alumno y
 * llama a `registerGroups` (la API revalida lugares y choques, todo o nada).
 * Lo que ya agendó en el periodo se puede soltar mientras siga abierto.
 */
import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { CalendarPlus, Check, Loader2, Plus, Search, Trash2, Undo2, X } from "lucide-react";
import { toast } from "sonner";

import { EmptyNote } from "@/components/portal/ui/primitives";
import { WeekView } from "@/components/portal/week-view";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CLASS_COLORS } from "@/config/class-colors";
import { sessionsOverlap } from "@/lib/academic";
import { registerGroups, unregisterGroup } from "@/lib/actions/student";
import { safeAction } from "@/lib/safe-action";
import { WEEKDAY_NAMES } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ClassColor, Course, ScheduleEntry } from "@/types/academic";
import type { RegistrationGroupOption } from "@/types/offer";

interface ScheduleBuilderProps {
  /** Materias que puede agendar con sus grupos, lugares liberados que quedan y choques. */
  offer: { course: Course; groups: RegistrationGroupOption[] }[];
  /** Sesiones de las materias que el alumno ya cursa (incluye lo que agendó). */
  current: ScheduleEntry[];
  calendar: string;
  /** Está en su turno y el periodo está abierto. */
  canRegister: boolean;
  /** NRC que agendó en el registro (se pueden soltar mientras siga abierto). */
  registeredIds: string[];
}

/** Colores que se van asignando a los grupos elegidos, en orden. */
const DRAFT_COLORS: ClassColor[] = ["violet", "amber", "cyan", "rose", "emerald", "blue"];
/** Clave de localStorage; incluye el calendario para no mezclar selecciones de otros ciclos. */
const storageKey = (calendar: string) => `armador-horario:${calendar}`;

/** Borrador guardado en este navegador: NRC elegidos que aún no se agendan. */
interface SavedState {
  selected: string[];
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
  return { selected: [] };
}

function writeSaved(key: string, state: SavedState) {
  const raw = JSON.stringify(state);
  memory.set(key, raw);
  try {
    localStorage.setItem(key, raw);
  } catch {}
  listeners.forEach((l) => l());
}

export function ScheduleBuilder({ offer, current, calendar, canRegister, registeredIds }: ScheduleBuilderProps) {
  const [query, setQuery] = useState("");
  const [isPending, startTransition] = useTransition();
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
  const setSelected = (next: string[]) => writeSaved(key, { selected: next });
  // Grupos agendados en este registro (para "Soltar"), con su materia.
  const registered = registeredIds.flatMap((id) => {
    const entry = current.find((e) => e.group.id === id);
    return entry ? [{ id, course: entry.course, section: entry.group.section }] : [];
  });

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
  function blockReason(group: RegistrationGroupOption): string | null {
    if (group.seats <= 0) return "Sin lugares";
    const clash = [
      ...current,
      // Los grupos de la misma materia no cuentan: se reemplazarían.
      ...draftEntries.filter((e) => e.course.key !== group.courseKey),
    ].find((e) => group.sessions.some((s) => sessionsOverlap(s, e.session)));
    return clash ? `Choca con ${clash.course.name}` : null;
  }

  function add(group: RegistrationGroupOption) {
    // Un solo grupo por materia: se quita cualquier otro NRC de la misma clave.
    setSelected([...selected.filter((id) => byId.get(id)?.course.key !== group.courseKey), group.id]);
  }

  function remove(id: string) {
    setSelected(selected.filter((x) => x !== id));
  }

  /** Agenda la selección; si todo entra, se vacía y los grupos pasan a tu horario. */
  function register() {
    startTransition(async () => {
      const result = await safeAction(() => registerGroups(selected));
      if (result.ok) {
        toast.success(result.message ?? "Materias agendadas", { description: `${credits} créditos. Ya aparecen en tu horario.` });
        setSelected([]);
      } else if (result.error) toast.error(result.error);
    });
  }

  /** Suelta un grupo agendado (libera su lugar). */
  function release(id: string) {
    startTransition(async () => {
      const result = await safeAction(() => unregisterGroup(id));
      if (result.ok) toast.success(result.message ?? "Grupo soltado.");
      else if (result.error) toast.error(result.error);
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
          <div className="st-surface"><EmptyNote icon={Search} title="Sin resultados" description="No hay grupos que coincidan con la búsqueda." /></div>
        ) : (
          filtered.map(({ course, groups }) => (
            // Materia como lista agrupada: encabezado y un renglón por grupo
            <div key={course.key} className="st-surface flex flex-col overflow-hidden">
              <div className="px-4 pt-4 pb-3 sm:px-5">
                <h3 className="text-[17px] font-semibold tracking-[-0.01em]">{course.name}</h3>
                <p className="text-[0.8125rem] text-muted-foreground">
                  <span className="font-mono">{course.key}</span> · {course.credits} créditos · Semestre {course.semester}
                </p>
              </div>
              <ul className="divide-y divide-border border-t border-border">
                {groups.map((group) => {
                  const isPicked = selected.includes(group.id);
                  const reason = isPicked ? null : blockReason(group);
                  return (
                    <li key={group.id} className={cn("flex items-center gap-3 px-4 py-3 sm:px-5", isPicked && "bg-primary/5")}>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">
                          <span className="tabular-nums">NRC {group.id}</span> · {group.section}
                          <span className={cn("ml-2 text-xs font-normal tabular-nums", group.seats <= 0 ? "text-destructive" : "text-muted-foreground")}>
                            {group.seats} lugares
                          </span>
                        </p>
                        <p className="truncate text-[0.8125rem] text-muted-foreground">{group.professorName}</p>
                        <ul className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                          {group.sessions.map((s) => (
                            <li key={s.day}>
                              <span className="font-medium text-foreground">{WEEKDAY_NAMES[s.day]}</span> {s.start}–{s.end} · {s.room}
                            </li>
                          ))}
                        </ul>
                        {reason && <p className="mt-1 text-xs text-destructive">{reason}</p>}
                      </div>
                      {/* Botón redondo +/✓ (como el carrito de documentos) */}
                      {isPicked ? (
                        <Button size="icon" onClick={() => remove(group.id)} className="shrink-0 rounded-full" aria-label={`Quitar NRC ${group.id} de mi selección`}>
                          <Check />
                        </Button>
                      ) : (
                        <Button
                          size="icon"
                          variant="secondary"
                          onClick={() => add(group)}
                          disabled={reason !== null}
                          className="shrink-0 rounded-full bg-primary/10 text-primary hover:bg-primary/15"
                          aria-label={`Agregar NRC ${group.id} de ${course.name}`}
                        >
                          <Plus />
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </section>

      {/* ======================= Selección (como carrito) ======================= */}
      <section className="flex flex-col gap-4 xl:col-span-2" aria-label="Mi selección">
        <div className="st-surface flex flex-col gap-4 px-5 py-5 xl:sticky xl:top-20">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Mi selección</h2>
              <p className="text-[0.8125rem] text-muted-foreground">{picks.length} materia(s)</p>
            </div>
            <p className="text-right">
              <span className="text-[30px] leading-none font-bold tracking-[-0.025em] tabular-nums">{credits}</span>
              <span className="block text-[0.6875rem] text-muted-foreground">créditos</span>
            </p>
          </div>
          {picks.length === 0 ? (
            <p className="text-sm text-muted-foreground">Agrega grupos de la oferta para armar tu horario.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border border-y border-border">
              {picks.map(({ course, group }) => (
                <li key={group.id} className="flex items-center gap-2.5 py-2.5 text-sm">
                  {/* Punto con el color que tendrá en la vista previa */}
                  <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", CLASS_COLORS[colorOf(group.id)].cover)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{course.name}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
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
            <Button onClick={register} disabled={picks.length === 0 || !canRegister || isPending} size="lg" className="h-11 flex-1 rounded-xl">
              {isPending ? <Loader2 className="animate-spin" /> : <Check />} Agendar materias
            </Button>
            {picks.length > 0 && (
              <Button variant="ghost" size="lg" className="h-11 rounded-xl text-muted-foreground" onClick={() => setSelected([])}>
                <Trash2 /> Limpiar
              </Button>
            )}
          </div>
          {!canRegister && picks.length > 0 && (
            <p className="text-xs text-muted-foreground">Puedes armar tu selección ahora; el botón se activa cuando empiece tu turno.</p>
          )}

          {/* Lo que ya agendó en este registro */}
          {registered.length > 0 && (
            <div className="flex flex-col gap-1.5 border-t border-border pt-3">
              <h3 className="text-[13px] font-semibold">Agendadas en este registro</h3>
              <ul className="flex flex-col gap-1">
                {registered.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 text-sm">
                    <Check className="size-4 shrink-0 text-[#1e7b4f]" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">
                      {r.course.name} <span className="text-xs text-muted-foreground tabular-nums">· {r.section} · NRC {r.id}</span>
                    </span>
                    {canRegister && (
                      <Button size="sm" variant="ghost" disabled={isPending} onClick={() => release(r.id)} aria-label={`Soltar ${r.course.name}`}>
                        <Undo2 /> Soltar
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* Vista previa a todo el ancho: la cuadrícula necesita espacio para los 5 días */}
      <section className="xl:col-span-5" aria-label="Vista previa del horario">
        <h2 className="mb-3 text-[19px] font-semibold tracking-[-0.012em]">Vista previa · Calendario {calendar}</h2>
        {current.length + draftEntries.length === 0 ? (
          <div className="st-surface"><EmptyNote icon={CalendarPlus} title="Horario vacío" description="Agrega grupos para ver cómo queda tu semana." /></div>
        ) : (
          <WeekView entries={[...current, ...draftEntries]} today={-1} linkBase={null} />
        )}
      </section>
    </div>
  );
}
