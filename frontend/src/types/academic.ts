/**
 * Tipos del dominio académico: plan de estudios (malla), kardex, perfil del
 * alumno y grupos (clases) con su horario.
 */

/**
 * Área de formación a la que pertenece una materia dentro del plan de estudios.
 *  - basica-comun: ciencias básicas compartidas con otras ingenierías.
 *  - basica-particular: fundamentos propios de la carrera.
 *  - especializante: materias avanzadas de la carrera.
 *  - optativa: materias de libre elección dentro de la carrera.
 */
export type CurriculumArea = "basica-comun" | "basica-particular" | "especializante" | "optativa";

/** Materia del plan de estudios. */
export interface Course {
  /** Clave única de la materia (p. ej. "CC300"). */
  key: string;
  name: string;
  credits: number;
  /** Semestre en el que el plan recomienda cursarla (1 a 8). */
  semester: number;
  area: CurriculumArea;
  /** Claves de las materias que deben estar aprobadas antes de cursarla. */
  prerequisites: string[];
}

/** Tipo de evaluación con la que se obtuvo una calificación final. */
export type ExamType = "ordinario" | "extraordinario";

/** Registro de una materia cursada en el kardex. */
export interface KardexEntry {
  courseKey: string;
  /** Calendario escolar UdeG: año + "A" (ene-jun) o "B" (ago-dic). Ej. "2025B". */
  calendar: string;
  /** Calificación final en escala 0-100. Se aprueba con 60 o más. */
  grade: number;
  type: ExamType;
}

/** Datos escolares del alumno (complementan al `User` de la sesión). */
export interface StudentProfile {
  code: string;
  career: string;
  /** Clave abreviada de la carrera (INCO = Ingeniería en Computación). */
  careerKey: string;
  /** Calendario de ingreso, p. ej. "2024A". */
  admissionCalendar: string;
  /** Semestre que cursa actualmente. */
  currentSemester: number;
  status: "Activo" | "Baja temporal" | "Egresado" | "Artículo 33" | "Artículo 34" | "Baja artículo 33" | "Baja artículo 35" | "Baja administrativa";
  /** Nombre del tutor académico asignado. */
  tutor: string;
}

/** Día de la semana: 1 = lunes … 6 = sábado. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6;

/** Una sesión semanal de clase. */
export interface ClassSession {
  day: Weekday;
  /** Hora de inicio en formato 24 h "HH:MM". */
  start: string;
  /** Hora de término en formato 24 h "HH:MM". */
  end: string;
  /** Edificio y aula, p. ej. "Módulo X · Aula 12". */
  room: string;
}

/** Grupo (sección) de una materia en un calendario: es la "clase" del LMS. */
export interface ClassGroup {
  /** NRC: número de referencia del curso; identifica al grupo. */
  id: string;
  courseKey: string;
  /** Sección, p. ej. "D01". */
  section: string;
  calendar: string;
  /** Código del profesor si tiene cuenta en la plataforma; `null` si no. */
  professorCode: string | null;
  professorName: string;
  sessions: ClassSession[];
  /** Códigos de los alumnos inscritos. */
  studentCodes: string[];
  /** Personalización del aula virtual. */
  lms: {
    /** Descripción que el profesor muestra en la portada de la clase. */
    description: string;
    /** Color de la portada (clave de la paleta definida en `config/class-colors.ts`). */
    color: ClassColor;
  };
}

/** Una sesión del horario con los datos de su grupo y materia (alumno y profesor). */
export interface ScheduleEntry {
  session: ClassSession;
  group: ClassGroup;
  course: Course;
}

/** Colores disponibles para la portada de una clase. */
export type ClassColor = "blue" | "emerald" | "violet" | "amber" | "rose" | "cyan";

/** Alumno registrado en el sistema (se usa para listas de grupo). */
export interface StudentSummary {
  code: string;
  name: string;
}
