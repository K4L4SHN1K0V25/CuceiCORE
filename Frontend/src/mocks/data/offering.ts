/**
 * Oferta académica simulada: grupos abiertos de cada materia en el calendario
 * en curso. Se usa en la solicitud de "alta de materia" para elegir un NRC.
 *
 * Los grupos se generan de forma determinista a partir de la clave de la
 * materia: la misma materia siempre produce los mismos NRC y horarios.
 */
import { CURRENT_CALENDAR } from "@/mocks/data/students";
import type { ClassSession, Weekday } from "@/types/academic";

/** Grupo ofertado (sin datos de aula virtual ni lista de alumnos). */
export interface OfferedGroup {
  id: string;
  courseKey: string;
  section: string;
  calendar: string;
  professorName: string;
  sessions: ClassSession[];
  /** Lugares disponibles. */
  seats: number;
}

/** Bloques horarios estándar de CUCEI (inicio, fin). */
const TIME_BLOCKS: [string, string][] = [
  ["07:00", "08:55"], ["09:00", "10:55"], ["11:00", "12:55"],
  ["13:00", "14:55"], ["15:00", "16:55"], ["17:00", "18:55"],
];

const PROFESSORS = [
  "Dr. Arturo Villalobos Nava",
  "Mtra. Patricia Elizondo Ruiz",
  "Ing. Fernando Castañeda Lugo",
  "Dra. Beatriz Anaya Montes",
];

/** Suma los códigos de carácter de un texto: semilla simple y estable. */
function seed(text: string): number {
  return [...text].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
}

/**
 * Devuelve los 2 grupos ofertados de una materia: uno lunes/miércoles y otro
 * martes/jueves, en bloques horarios distintos.
 */
export function offeringFor(courseKey: string): OfferedGroup[] {
  const s = seed(courseKey);
  const patterns: Weekday[][] = [[1, 3], [2, 4]];

  return patterns.map((days, i) => {
    const [start, end] = TIME_BLOCKS[(s + i * 3) % TIME_BLOCKS.length];
    return {
      // NRC de 6 dígitos que empieza con 205 (distinto a los grupos ya inscritos).
      id: `205${String((s * 7 + i * 131) % 1000).padStart(3, "0")}`,
      courseKey,
      section: `D0${i + 1}`,
      calendar: CURRENT_CALENDAR,
      professorName: PROFESSORS[(s + i) % PROFESSORS.length],
      sessions: days.map((day) => ({ day, start, end, room: `Módulo ${i === 0 ? "X" : "V2"} · Aula ${(s % 20) + 1}` })),
      seats: (s + i * 5) % 12,
    };
  });
}
