/**
 * Casos de problemáticas escolares iniciales.
 *
 * Cubren las tres áreas (control escolar, coordinación y tutorías), todas las
 * prioridades y los tres estados, para que el módulo del administrativo tenga
 * contenido desde el arranque. Algunos casos se relacionan con datos del
 * resto de la demo:
 *  - CS-2026-0028: el adeudo en biblioteca por el que se rechazó la
 *    solicitud TR-2026-00011 de Ana Sofía.
 *  - CS-2026-0032: la materia reprobada (FI200) de Diego.
 *
 * Responsables: Lic. Laura Gómez (Control Escolar, 201987654) y
 * Mtro. Jorge Navarro (Coordinación, 205123456). Las fechas son relativas al
 * arranque del servidor, igual que las demás semillas.
 */
import type { CaseEvent, SchoolCase } from "@/types/cases";

const DAY_MS = 24 * 60 * 60 * 1000;
const LAURA = { code: "201987654", name: "Lic. Laura Patricia Gómez Silva" };
const NAVARRO = { code: "205123456", name: "Mtro. Jorge Luis Navarro Pérez" };

/** Construye los casos iniciales con fechas relativas a `now`. */
export function buildCasesSeed(now: Date): SchoolCase[] {
  /** Fecha ISO a `days` días de `now` (negativos = pasado), a la hora indicada. */
  const at = (days: number, hour: number) => {
    const d = new Date(now.getTime() + days * DAY_MS);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  /** Fecha ISO de hace `hours` horas (para casos del mismo día, sin caer en el futuro). */
  const ago = (hours: number) => new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString();
  /** Fecha compromiso: el día indicado a las 23:59. */
  const due = (days: number) => {
    const d = new Date(now.getTime() + days * DAY_MS);
    d.setHours(23, 59, 0, 0);
    return d.toISOString();
  };
  /** Registro de bitácora en una línea. */
  const ev = (kind: CaseEvent["kind"], when: string, by: string, text: string): CaseEvent => ({ kind, at: when, by, text });

  /** Completa `updatedAt` con la fecha del último registro de la bitácora. */
  const withUpdatedAt = (c: Omit<SchoolCase, "updatedAt">): SchoolCase => ({ ...c, updatedAt: c.log.at(-1)!.at });

  return [
    withUpdatedAt({
      id: "CS-2026-0028",
      title: "Adeudo en biblioteca bloquea la emisión de constancias",
      category: "control-escolar",
      topic: "Adeudo o bloqueo",
      priority: "media",
      status: "resuelto",
      studentCode: "219345678",
      reportedBy: "Ana Sofía Ramírez Torres",
      channel: "ventanilla",
      description:
        "La alumna indica que ya devolvió el libro pendiente, pero el sistema de biblioteca mantiene el adeudo y su constancia de calificaciones fue rechazada.",
      assigneeCode: LAURA.code,
      createdAt: at(-8, 10),
      dueAt: due(-5),
      resolution: "Biblioteca confirmó la devolución del ejemplar y liberó el adeudo. La alumna ya puede solicitar la constancia de nuevo.",
      log: [
        ev("creacion", at(-8, 10), LAURA.name, "Caso registrado en ventanilla."),
        ev("nota", at(-7, 12), LAURA.name, "Se envió oficio a la Biblioteca Central para validar la devolución."),
        ev("estado", at(-5, 9), LAURA.name, "Resuelto: Biblioteca confirmó la devolución y liberó el adeudo."),
      ],
    }),
    withUpdatedAt({
      id: "CS-2026-0029",
      title: "Corrección de CURP en el expediente",
      category: "control-escolar",
      topic: "Actualización de datos personales",
      priority: "baja",
      status: "resuelto",
      studentCode: "220554107",
      reportedBy: "Regina Itzel Cárdenas Solís",
      channel: "correo",
      description: "La CURP registrada tiene un error en la homoclave. La alumna adjuntó su CURP certificada.",
      assigneeCode: LAURA.code,
      createdAt: at(-12, 9),
      dueAt: null,
      resolution: "Se actualizó la CURP en el expediente con base en el documento certificado.",
      log: [
        ev("creacion", at(-12, 9), LAURA.name, "Caso registrado a partir de un correo de la alumna."),
        ev("estado", at(-6, 11), LAURA.name, "Resuelto: se actualizó la CURP en el expediente."),
      ],
    }),
    withUpdatedAt({
      id: "CS-2026-0030",
      title: "Reposición de clases por ausencias del profesor",
      category: "coordinacion",
      topic: "Queja sobre un curso",
      priority: "media",
      status: "en-seguimiento",
      studentCode: null,
      reportedBy: "Representantes del grupo D01 de Sistemas Distribuidos",
      channel: "correo",
      description:
        "El grupo reporta tres sesiones sin clase en las últimas dos semanas y solicita un plan de reposición antes del primer examen parcial.",
      assigneeCode: NAVARRO.code,
      createdAt: at(-6, 13),
      dueAt: due(-1),
      resolution: null,
      log: [
        ev("creacion", at(-6, 13), NAVARRO.name, "Caso registrado a partir del correo de los representantes del grupo."),
        ev("asignacion", at(-6, 13), NAVARRO.name, `Asignado a ${NAVARRO.name}.`),
        ev("estado", at(-5, 10), NAVARRO.name, "Abierto → En seguimiento."),
        ev("nota", at(-4, 17), NAVARRO.name, "Se citó al profesor para acordar un calendario de reposición."),
      ],
    }),
    withUpdatedAt({
      id: "CS-2026-0031",
      title: "Calificación de Métodos Numéricos capturada incorrectamente",
      category: "control-escolar",
      topic: "Corrección de calificación",
      priority: "alta",
      status: "en-seguimiento",
      studentCode: "219110234",
      reportedBy: "Dr. Ricardo Salcedo Ibarra",
      channel: "profesor",
      description:
        "El profesor reporta que la calificación final del alumno se capturó como 58 en lugar de 85 (dígitos invertidos). El error aparece como materia reprobada en el kardex.",
      assigneeCode: LAURA.code,
      createdAt: at(-3, 11),
      dueAt: due(2),
      resolution: null,
      log: [
        ev("creacion", at(-3, 11), LAURA.name, "Caso registrado por reporte del profesor."),
        ev("asignacion", at(-3, 11), LAURA.name, `Asignado a ${LAURA.name}.`),
        ev("estado", at(-2, 9), LAURA.name, "Abierto → En seguimiento."),
        ev("nota", at(-2, 9), LAURA.name, "Se solicitó al profesor el acta de calificaciones firmada para respaldar la corrección."),
      ],
    }),
    withUpdatedAt({
      id: "CS-2026-0032",
      title: "Seguimiento por materia reprobada (Electricidad y Magnetismo)",
      category: "tutorias",
      topic: "Riesgo académico",
      priority: "media",
      status: "abierto",
      studentCode: "220456789",
      reportedBy: "Dra. María Elena Vázquez Ruiz",
      channel: "tutor",
      description:
        "El alumno reprobó FI200 con 41 en el calendario anterior y aún no la recursa. Su tutora solicita una reunión con coordinación para planear el alta de la materia.",
      assigneeCode: NAVARRO.code,
      createdAt: at(-2, 16),
      dueAt: due(5),
      resolution: null,
      log: [
        ev("creacion", at(-2, 16), NAVARRO.name, "Caso registrado por reporte de la tutora."),
        ev("asignacion", at(-2, 16), NAVARRO.name, `Asignado a ${NAVARRO.name}.`),
      ],
    }),
    withUpdatedAt({
      id: "CS-2026-0033",
      title: "Traslape de horario tras cambio de aula",
      category: "coordinacion",
      topic: "Choque de horario",
      priority: "alta",
      status: "abierto",
      studentCode: "220332541",
      reportedBy: "Ximena Paola Delgado Núñez",
      channel: "correo",
      description:
        "Tras el cambio de aula de uno de sus grupos, dos de sus materias quedaron a la misma hora los jueves. Solicita cambio de grupo en una de ellas.",
      assigneeCode: null,
      createdAt: at(-1, 12),
      dueAt: null,
      resolution: null,
      log: [ev("creacion", at(-1, 12), LAURA.name, "Caso registrado a partir de un correo de la alumna.")],
    }),
    withUpdatedAt({
      id: "CS-2026-0034",
      title: "Solicitud de carga académica de 8 materias",
      category: "coordinacion",
      topic: "Carga académica excepcional",
      priority: "baja",
      status: "en-seguimiento",
      studentCode: "219614527",
      reportedBy: "Daniela Alejandra Pulido Vega",
      channel: "ventanilla",
      description: "La alumna desea cursar 8 materias este calendario para regularizar su avance. Requiere visto bueno de la coordinación.",
      assigneeCode: NAVARRO.code,
      createdAt: at(-4, 10),
      dueAt: due(3),
      resolution: null,
      log: [
        ev("creacion", at(-4, 10), NAVARRO.name, "Caso registrado en ventanilla."),
        ev("asignacion", at(-4, 10), NAVARRO.name, `Asignado a ${NAVARRO.name}.`),
        ev("estado", at(-3, 13), NAVARRO.name, "Abierto → En seguimiento."),
        ev("nota", at(-3, 13), NAVARRO.name, "Se revisó el kardex: promedio de 91 y sin reprobadas. Pendiente validar traslapes."),
      ],
    }),
    withUpdatedAt({
      id: "CS-2026-0035",
      title: "Inasistencias por incapacidad médica",
      category: "tutorias",
      topic: "Situación personal o de salud",
      priority: "urgente",
      status: "abierto",
      studentCode: "219725640",
      reportedBy: "Emiliano Rafael Zúñiga León",
      channel: "ventanilla",
      description:
        "El alumno presentó una incapacidad médica de tres semanas. Necesita que se notifique a sus profesores y un plan para ponerse al corriente con las actividades.",
      assigneeCode: null,
      createdAt: ago(3),
      dueAt: due(1),
      resolution: null,
      log: [ev("creacion", ago(3), LAURA.name, "Caso registrado en ventanilla con la incapacidad médica adjunta al expediente.")],
    }),
  ];
}

/** Número consecutivo del siguiente folio de caso (el último sembrado es el 35). */
export const NEXT_CASE_NUMBER = 36;
