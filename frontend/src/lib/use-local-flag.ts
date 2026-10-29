"use client";

/**
 * Bandera sí/no guardada en localStorage (p. ej. "ya ocultó esta ayuda",
 * "ya vio el recorrido"). Preferencia de cada navegador; no viaja a la API.
 *
 * Usa useSyncExternalStore: en el servidor vale `false` y en el navegador se
 * lee de localStorage, sin parpadeos ni setState dentro de efectos. Una copia
 * en memoria hace que funcione aunque el navegador bloquee localStorage.
 */
import { useSyncExternalStore } from "react";

const memory = new Map<string, boolean>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener); // cambios desde otra pestaña
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function read(key: string): boolean {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

/** Devuelve el valor de la bandera y una función para cambiarlo. */
export function useLocalFlag(key: string): [boolean, (value: boolean) => void] {
  const value = useSyncExternalStore(subscribe, () => read(key), () => false);
  const set = (next: boolean) => {
    memory.set(key, next);
    try {
      if (next) localStorage.setItem(key, "1");
      else localStorage.removeItem(key);
    } catch {}
    listeners.forEach((l) => l());
  };
  return [value, set];
}
