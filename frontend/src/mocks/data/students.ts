/**
 * Datos escolares simulados de los alumnos: perfil, kardex (historial) y
 * compañeros de grupo sin cuenta en la plataforma.
 *
 * Los alumnos con cuenta (ver `mocks/users.ts`) son:
 *  - 219345678 Ana Sofía: 6.º semestre. Reprobó una materia en ordinario y la
 *    acreditó en extraordinario; no ha cursado "Tecnologías Web" (CC504).
 *  - 220456789 Diego: 3.er semestre. Tiene "Electricidad y Magnetismo"
 *    (FI200) reprobada y pendiente de recursar.
 */
import type { ExamType, KardexEntry, StudentProfile, StudentSummary } from "@/types/academic";

/**
 * Calendario escolar en curso (agosto-diciembre 2026). Lo importan
 * directamente los encabezados de varias páginas.
 *
 * @backend catalog.calendar
 */
export const CURRENT_CALENDAR = "2026B";

/** Perfil escolar de los alumnos con cuenta, indexado por código. */
export const STUDENT_PROFILES: Record<string, StudentProfile> = {
  "219345678": {
    code: "219345678",
    career: "Ingeniería en Computación",
    careerKey: "INCO",
    admissionCalendar: "2024A",
    currentSemester: 6,
    status: "Activo",
    tutor: "Mtro. Jorge Luis Navarro Pérez",
  },
  "220456789": {
    code: "220456789",
    career: "Ingeniería en Computación",
    careerKey: "INCO",
    admissionCalendar: "2025B",
    currentSemester: 3,
    status: "Activo",
    tutor: "Dra. María Elena Vázquez Ruiz",
  },
};

/**
 * Helper para declarar un registro del kardex en una línea:
 * k(clave, calendario, calificación, tipo).
 */
function k(courseKey: string, calendar: string, grade: number, type: ExamType = "ordinario"): KardexEntry {
  return { courseKey, calendar, grade, type };
}

/** Historial académico por código de alumno (calendarios ya concluidos). */
export const KARDEX: Record<string, KardexEntry[]> = {
  "219345678": [
    // 2024A — 1.er semestre
    k("MT100", "2024A", 88), k("MT101", "2024A", 92), k("CC100", "2024A", 97),
    k("CC101", "2024A", 100), k("FI100", "2024A", 81), k("HU100", "2024A", 95),
    // 2024B — 2.º semestre
    k("MT200", "2024B", 76), k("MT201", "2024B", 85), k("CC200", "2024B", 94),
    k("CC201", "2024B", 98), k("FI200", "2024B", 72), k("ET200", "2024B", 89),
    // 2025A — 3.er semestre (Ecuaciones Diferenciales: reprobada en ordinario, acreditada en extraordinario)
    k("MT300", "2025A", 48), k("MT300", "2025A", 70, "extraordinario"),
    k("MT301", "2025A", 83), k("CC300", "2025A", 91), k("CC301", "2025A", 96),
    k("CC302", "2025A", 95), k("ET300", "2025A", 86),
    // 2025B — 4.º semestre
    k("MT400", "2025B", 79), k("CC400", "2025B", 93), k("CC401", "2025B", 97),
    k("CC402", "2025B", 84), k("CC403", "2025B", 88), k("CC404", "2025B", 92),
    // 2026A — 5.º semestre (sin "Tecnologías Web", CC504)
    k("CC500", "2026A", 87), k("CC501", "2026A", 94), k("CC502", "2026A", 90),
    k("CC503", "2026A", 82), k("CC505", "2026A", 91),
  ],
  "220456789": [
    // 2025B — 1.er semestre
    k("MT100", "2025B", 74), k("MT101", "2025B", 80), k("CC100", "2025B", 86),
    k("CC101", "2025B", 90), k("FI100", "2025B", 68), k("HU100", "2025B", 88),
    // 2026A — 2.º semestre (Electricidad y Magnetismo reprobada)
    k("MT200", "2026A", 71), k("MT201", "2026A", 77), k("CC200", "2026A", 84),
    k("CC201", "2026A", 89), k("FI200", "2026A", 41), k("ET200", "2026A", 79),
  ],
};

/**
 * Alumnos ficticios sin cuenta. Completan las listas de los grupos para que
 * las clases tengan compañeros realistas.
 */
export const CLASSMATES: readonly StudentSummary[] = [
  // Compañeros de 6.º semestre (grupos de Ana)
  { code: "219110234", name: "Carlos Eduardo Mejía Ríos" },
  { code: "219220871", name: "Fernanda Guadalupe Ochoa Lara" },
  { code: "219301456", name: "Luis Ángel Barragán Soto" },
  { code: "219412093", name: "Valeria Montserrat Íñiguez Paz" },
  { code: "219503318", name: "José Manuel Cortés Aguilar" },
  { code: "219614527", name: "Daniela Alejandra Pulido Vega" },
  { code: "219725640", name: "Emiliano Rafael Zúñiga León" },
  // Compañeros de 3.er semestre (grupos de Diego)
  { code: "220110987", name: "Sofía Renata Villaseñor Cruz" },
  { code: "220221765", name: "Miguel Ángel Tapia Rosales" },
  { code: "220332541", name: "Ximena Paola Delgado Núñez" },
  { code: "220443329", name: "Iván Alejandro Robles Macías" },
  { code: "220554107", name: "Regina Itzel Cárdenas Solís" },
  { code: "220665983", name: "Andrés Sebastián Lomelí Haro" },
  { code: "220776452", name: "Camila Fernanda Estrada Gil" },
];
