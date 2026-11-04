"use client";

/**
 * Búsqueda rápida (paleta de comandos): Ctrl+K / ⌘K o el botón "Buscar" del
 * encabezado. Permite saltar a cualquier sección de los portales del usuario
 * (todos sus roles) y, para alumnos, iniciar un trámite directamente.
 *
 * Teclado: ↑/↓ mueven la selección, Enter navega y Esc cierra. Sigue el
 * patrón ARIA "combobox + listbox" para lectores de pantalla.
 * Backend: es solo navegación local; buscar clases o alumnos por nombre
 * requeriría un endpoint de búsqueda.
 */
import { useEffect, useId, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2, Search, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { NAVIGATION } from "@/config/navigation";
import { newRequestHref } from "@/config/request-types";
import type { RequestType } from "@/types/requests";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, type Role } from "@/types/roles";

/** Un resultado de la paleta. */
interface Command {
  title: string;
  /** Texto secundario (portal o tipo de acción). */
  group: string;
  href: string;
  icon: LucideIcon;
}

/** La plataforma no cambia durante la sesión: no hay nada a qué suscribirse. */
const noopSubscribe = () => () => {};

/** Minúsculas y sin acentos, para que "tramites" encuentre "Trámites". */
const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/**
 * `triggerClassName` permite a un portal dar otro aspecto al campo de búsqueda
 * de escritorio (p. ej. el campo relleno del portal del alumno).
 */
export function CommandPalette({ roles, requestTypes = [], triggerClassName }: { roles: Role[]; requestTypes?: { type: RequestType; title: string }[]; triggerClassName?: string }) {
  const router = useRouter();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);

  // Catálogo: secciones de cada portal del usuario + acciones de trámites (alumnos).
  const commands = useMemo<Command[]>(() => {
    const list = roles.flatMap((role) =>
      NAVIGATION[role].flatMap((section) =>
        section.items.map((item) => ({ title: item.title, group: `Portal ${ROLE_LABELS[role]}`, href: item.href, icon: item.icon })),
      ),
    );
    for (const { type, title } of requestTypes) {
      list.push({ title: `Solicitar ${title.toLowerCase()}`, group: "Trámites", href: newRequestHref(type), icon: FilePlus2 });
    }
    return list;
  }, [roles, requestTypes]);

  const results = useMemo(() => {
    const q = normalize(query.trim());
    return q ? commands.filter((c) => normalize(`${c.title} ${c.group}`).includes(q)) : commands;
  }, [commands, query]);

  // Atajo global Ctrl+K / ⌘K (alterna la paleta).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Abre/cierra y, al abrir, empieza con la búsqueda limpia. */
  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (next) {
      setQuery("");
      setSelected(0);
    }
  };

  const go = (command: Command | undefined) => {
    if (!command) return;
    setOpen(false);
    router.push(command.href);
  };

  /** Flechas para moverse entre resultados (circular) y Enter para navegar. */
  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setSelected((i) => (results.length ? (i + step + results.length) % results.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(results[selected]);
    }
  };

  // En Mac el atajo se muestra como ⌘K; en el resto, Ctrl K. En el servidor
  // (getServerSnapshot) vale false, y React lo corrige al hidratar sin error.
  const isMac = useSyncExternalStore(
    noopSubscribe,
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );

  return (
    <>
      {/* Escritorio: campo falso con el atajo; móvil: solo ícono */}
      <Button
        variant="outline"
        size="sm"
        onClick={() => changeOpen(true)}
        data-tour="buscar"
        className={cn("hidden w-56 justify-start gap-2 text-muted-foreground md:flex", triggerClassName)}
      >
        <Search />
        Buscar…
        <kbd className="ml-auto rounded border bg-muted px-1.5 font-sans text-xs">{isMac ? "⌘K" : "Ctrl K"}</kbd>
      </Button>
      <Button variant="ghost" size="icon" onClick={() => changeOpen(true)} className="md:hidden" aria-label="Buscar" data-tour="buscar">
        <Search />
      </Button>

      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent showCloseButton={false} className="top-[15%] translate-y-0 gap-0 p-0 sm:max-w-lg">
          <DialogTitle className="sr-only">Búsqueda rápida</DialogTitle>
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <input
              autoFocus
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={results[selected] ? `${listId}-${selected}` : undefined}
              aria-label="Buscar secciones y acciones"
              placeholder="¿A dónde quieres ir?"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelected(0);
              }}
              onKeyDown={onInputKey}
              className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <ul id={listId} role="listbox" aria-label="Resultados" className="max-h-80 overflow-y-auto p-2">
            {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Sin resultados</li>}
            {results.map((c, i) => (
              <li
                key={c.href}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === selected}
                onMouseMove={() => setSelected(i)}
                onClick={() => go(c)}
                className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm", i === selected && "bg-accent text-accent-foreground")}
              >
                <c.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="flex-1">{c.title}</span>
                <span className="text-xs text-muted-foreground">{c.group}</span>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
