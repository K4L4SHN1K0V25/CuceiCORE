/**
 * Grupos (clases) del calendario en curso.
 *
 * Cada grupo une una materia de la malla con un profesor, un horario y una
 * lista de alumnos. Los profesores con cuenta imparten varios grupos:
 *  - Dra. María Elena Vázquez (208765432): CC600, CC603 y CC300.
 *  - Mtro. Jorge Luis Navarro (205123456): CC601, CC604, CC301 y CC302.
 * El resto de profesores no tiene cuenta (`professorCode: null`).
 *
 * Los horarios de cada alumno y de cada profesor no se traslapan.
 */
import { CLASSMATES, CURRENT_CALENDAR } from "@/mocks/data/students";
import type { ClassGroup, ClassSession, Weekday } from "@/types/academic";

const ANA = "219345678";
const DIEGO = "220456789";

// Compañeros de cada semestre (los 7 primeros y los 7 últimos de CLASSMATES).
const SIXTH_SEMESTER = CLASSMATES.slice(0, 7).map((s) => s.code);
const THIRD_SEMESTER = CLASSMATES.slice(7).map((s) => s.code);

/** Crea las sesiones de un grupo que se reúne en varios días a la misma hora. */
function sessions(days: Weekday[], start: string, end: string, room: string): ClassSession[] {
  return days.map((day) => ({ day, start, end, room }));
}

const VAZQUEZ = { professorCode: "208765432", professorName: "Dra. María Elena Vázquez Ruiz" };
const NAVARRO = { professorCode: "205123456", professorName: "Mtro. Jorge Luis Navarro Pérez" };

/** Grupos sembrados del calendario en curso (6 de 6.º semestre y 6 de 3.er semestre). */
export const CLASS_GROUPS: readonly ClassGroup[] = [
  // ======================= 6.º semestre (Ana) =======================
  {
    id: "204511", courseKey: "CC600", section: "D01", calendar: CURRENT_CALENDAR, ...VAZQUEZ,
    sessions: sessions([1, 3], "07:00", "08:55", "Módulo X · Aula 12"),
    studentCodes: [ANA, ...SIXTH_SEMESTER],
    lms: { color: "blue", description: "Procesos de desarrollo, pruebas de software y gestión de la calidad. Trabajaremos en equipos sobre un proyecto semestral." },
  },
  {
    id: "204523", courseKey: "CC601", section: "D02", calendar: CURRENT_CALENDAR, ...NAVARRO,
    sessions: sessions([1, 3], "09:00", "10:55", "Módulo V2 · Aula 8"),
    studentCodes: [ANA, ...SIXTH_SEMESTER],
    lms: { color: "violet", description: "Análisis semántico, generación de código intermedio y optimización. Construiremos un compilador completo por fases." },
  },
  {
    id: "204537", courseKey: "CC602", section: "D01", calendar: CURRENT_CALENDAR,
    professorCode: null, professorName: "Dr. Ricardo Salcedo Ibarra",
    sessions: sessions([2, 4], "07:00", "08:55", "Módulo X · Laboratorio 3"),
    studentCodes: [ANA, ...SIXTH_SEMESTER],
    lms: { color: "cyan", description: "Comunicación entre procesos, consenso, replicación y tolerancia a fallas." },
  },
  {
    id: "204542", courseKey: "CC603", section: "D03", calendar: CURRENT_CALENDAR, ...VAZQUEZ,
    sessions: sessions([2, 4], "11:00", "12:55", "Módulo X · Aula 15"),
    studentCodes: [ANA, ...SIXTH_SEMESTER],
    lms: { color: "emerald", description: "Búsqueda, representación del conocimiento, razonamiento probabilístico e introducción al aprendizaje automático." },
  },
  {
    id: "204548", courseKey: "CC604", section: "D03", calendar: CURRENT_CALENDAR, ...NAVARRO,
    sessions: sessions([5], "09:00", "10:55", "Módulo X · Laboratorio 1"),
    studentCodes: [ANA, ...SIXTH_SEMESTER],
    lms: { color: "amber", description: "Seminario práctico: implementaremos los algoritmos vistos en Inteligencia Artificial." },
  },
  {
    id: "204555", courseKey: "CC605", section: "D01", calendar: CURRENT_CALENDAR,
    professorCode: null, professorName: "Mtra. Gabriela Ortiz Mendoza",
    sessions: sessions([1, 3], "13:00", "14:55", "Módulo V2 · Aula 3"),
    studentCodes: [ANA, ...SIXTH_SEMESTER],
    lms: { color: "rose", description: "Criptografía, control de acceso, análisis de vulnerabilidades y hacking ético." },
  },

  // ======================= 3.er semestre (Diego) =======================
  {
    id: "203410", courseKey: "MT300", section: "D05", calendar: CURRENT_CALENDAR,
    professorCode: null, professorName: "Dr. Alejandro Ruvalcaba Flores",
    sessions: sessions([1, 3], "11:00", "12:55", "Módulo S · Aula 21"),
    studentCodes: [DIEGO, ...THIRD_SEMESTER],
    lms: { color: "amber", description: "Ecuaciones diferenciales ordinarias, transformada de Laplace y sistemas de ecuaciones." },
  },
  {
    id: "203422", courseKey: "MT301", section: "D02", calendar: CURRENT_CALENDAR,
    professorCode: null, professorName: "Mtra. Sandra Lizbeth Chávez Ramos",
    sessions: sessions([2, 4], "09:00", "10:55", "Módulo S · Aula 14"),
    studentCodes: [DIEGO, ...THIRD_SEMESTER],
    lms: { color: "cyan", description: "Probabilidad, variables aleatorias, distribuciones e inferencia estadística." },
  },
  {
    id: "203435", courseKey: "CC300", section: "D04", calendar: CURRENT_CALENDAR, ...VAZQUEZ,
    sessions: sessions([2, 4], "13:00", "14:55", "Módulo X · Laboratorio 2"),
    studentCodes: [DIEGO, ...THIRD_SEMESTER],
    lms: { color: "blue", description: "Árboles, grafos, tablas hash y análisis de complejidad." },
  },
  {
    id: "203441", courseKey: "CC301", section: "D04", calendar: CURRENT_CALENDAR, ...NAVARRO,
    sessions: sessions([5], "11:00", "12:55", "Módulo X · Laboratorio 1"),
    studentCodes: [DIEGO, ...THIRD_SEMESTER],
    lms: { color: "violet", description: "Seminario práctico de Estructuras de Datos II." },
  },
  {
    id: "203456", courseKey: "CC302", section: "D01", calendar: CURRENT_CALENDAR, ...NAVARRO,
    sessions: sessions([1, 3], "15:00", "16:55", "Módulo V2 · Laboratorio 4"),
    studentCodes: [DIEGO, ...THIRD_SEMESTER],
    lms: { color: "emerald", description: "Clases, herencia, polimorfismo, patrones de diseño y pruebas unitarias." },
  },
  {
    id: "203468", courseKey: "ET300", section: "D02", calendar: CURRENT_CALENDAR,
    professorCode: null, professorName: "Ing. Héctor Manuel Padilla Soto",
    sessions: sessions([2, 4], "15:00", "16:55", "Módulo O · Laboratorio de Electrónica"),
    studentCodes: [DIEGO, ...THIRD_SEMESTER],
    lms: { color: "rose", description: "Organización del procesador, memoria, entrada/salida y lenguaje ensamblador." },
  },
];
