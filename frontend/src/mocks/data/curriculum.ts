/**
 * Plan de estudios (malla curricular) simulado de Ingeniería en Computación.
 *
 * Las materias y su secuencia se inspiran en el plan real de la carrera en
 * CUCEI, pero las claves, créditos y prerrequisitos son ilustrativos. La malla
 * tiene 8 semestres; los prerrequisitos siempre apuntan a semestres previos.
 *
 * No usa `server-only` porque no contiene datos sensibles; aun así, solo se
 * consume desde servicios del servidor.
 */
import type { Course, CurriculumArea } from "@/types/academic";

/**
 * Helper para declarar materias en una línea:
 * c(clave, nombre, créditos, semestre, área, prerrequisitos).
 */
function c(
  key: string,
  name: string,
  credits: number,
  semester: number,
  area: CurriculumArea,
  prerequisites: string[] = [],
): Course {
  return { key, name, credits, semester, area, prerequisites };
}

/** Malla curricular: 48 materias en 8 semestres, en orden de semestre. */
export const CURRICULUM: readonly Course[] = [
  // --- Semestre 1 ---
  c("MT100", "Precálculo", 8, 1, "basica-comun"),
  c("MT101", "Matemáticas Discretas", 8, 1, "basica-comun"),
  c("CC100", "Introducción a la Programación", 8, 1, "basica-particular"),
  c("CC101", "Seminario de Solución de Problemas de Programación", 5, 1, "basica-particular"),
  c("FI100", "Física I", 8, 1, "basica-comun"),
  c("HU100", "Comunicación Oral y Escrita", 4, 1, "basica-comun"),
  // --- Semestre 2 ---
  c("MT200", "Cálculo Diferencial e Integral", 8, 2, "basica-comun", ["MT100"]),
  c("MT201", "Álgebra Lineal", 8, 2, "basica-comun", ["MT100"]),
  c("CC200", "Estructuras de Datos I", 8, 2, "basica-particular", ["CC100"]),
  c("CC201", "Seminario de Solución de Problemas de Estructuras de Datos I", 5, 2, "basica-particular", ["CC101"]),
  c("FI200", "Electricidad y Magnetismo", 8, 2, "basica-comun", ["FI100"]),
  c("ET200", "Sistemas Digitales", 8, 2, "basica-particular", ["MT101"]),
  // --- Semestre 3 ---
  c("MT300", "Ecuaciones Diferenciales", 8, 3, "basica-comun", ["MT200"]),
  c("MT301", "Probabilidad y Estadística", 8, 3, "basica-comun", ["MT200"]),
  c("CC300", "Estructuras de Datos II", 8, 3, "basica-particular", ["CC200"]),
  c("CC301", "Seminario de Solución de Problemas de Estructuras de Datos II", 5, 3, "basica-particular", ["CC201"]),
  c("CC302", "Programación Orientada a Objetos", 8, 3, "basica-particular", ["CC200"]),
  c("ET300", "Arquitectura de Computadoras", 8, 3, "basica-particular", ["ET200"]),
  // --- Semestre 4 ---
  c("MT400", "Métodos Numéricos", 8, 4, "basica-comun", ["MT300"]),
  c("CC400", "Bases de Datos", 8, 4, "basica-particular", ["CC300"]),
  c("CC401", "Seminario de Solución de Problemas de Bases de Datos", 5, 4, "basica-particular", ["CC301"]),
  c("CC402", "Teoría de la Computación", 8, 4, "basica-particular", ["MT101"]),
  c("CC403", "Sistemas Operativos", 8, 4, "basica-particular", ["ET300", "CC300"]),
  c("CC404", "Seminario de Solución de Problemas de Sistemas Operativos", 5, 4, "basica-particular", ["CC301"]),
  // --- Semestre 5 ---
  c("CC500", "Redes de Computadoras", 8, 5, "especializante", ["CC403"]),
  c("CC501", "Seminario de Solución de Problemas de Redes", 5, 5, "especializante", ["CC404"]),
  c("CC502", "Ingeniería de Software I", 8, 5, "especializante", ["CC302"]),
  c("CC503", "Traductores de Lenguajes I", 8, 5, "especializante", ["CC402"]),
  c("CC504", "Tecnologías Web", 8, 5, "especializante", ["CC302"]),
  c("CC505", "Algoritmia", 8, 5, "especializante", ["CC300"]),
  // --- Semestre 6 ---
  c("CC600", "Ingeniería de Software II", 8, 6, "especializante", ["CC502"]),
  c("CC601", "Traductores de Lenguajes II", 8, 6, "especializante", ["CC503"]),
  c("CC602", "Sistemas Distribuidos", 8, 6, "especializante", ["CC500"]),
  c("CC603", "Inteligencia Artificial", 8, 6, "especializante", ["MT301", "CC505"]),
  c("CC604", "Seminario de Solución de Problemas de Inteligencia Artificial", 5, 6, "especializante", ["CC505"]),
  c("CC605", "Seguridad de la Información", 8, 6, "especializante", ["CC500"]),
  // --- Semestre 7 ---
  c("CC700", "Computación en la Nube", 8, 7, "especializante", ["CC602"]),
  c("CC701", "Aprendizaje Automático", 8, 7, "especializante", ["CC603"]),
  c("CC702", "Proyecto Modular", 10, 7, "especializante", ["CC600"]),
  c("CC703", "Optativa I", 8, 7, "optativa"),
  c("CC704", "Administración de Proyectos de TI", 6, 7, "especializante", ["CC502"]),
  c("HU700", "Ética Profesional", 4, 7, "basica-comun"),
  // --- Semestre 8 ---
  c("CC800", "Optativa II", 8, 8, "optativa"),
  c("CC801", "Minería de Datos", 8, 8, "especializante", ["CC701"]),
  c("CC802", "Sistemas Embebidos", 8, 8, "especializante", ["ET300"]),
  c("CC803", "Prácticas Profesionales", 10, 8, "especializante", ["CC702"]),
  c("CC804", "Emprendimiento Tecnológico", 6, 8, "especializante"),
  c("CC805", "Seminario de Titulación", 4, 8, "especializante", ["CC702"]),
];

/** Créditos totales requeridos para completar el plan (suma de todas las materias). */
export const TOTAL_REQUIRED_CREDITS = CURRICULUM.reduce((sum, course) => sum + course.credits, 0);
