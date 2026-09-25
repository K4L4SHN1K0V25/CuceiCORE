"use server";

/**
 * Server Actions del portal administrativo: resolución de solicitudes de
 * trámites y gestión de casos de problemáticas escolares.
 *
 * Igual que las de los otros portales, cada acción:
 *  1. Verifica la sesión y el rol con `requireRole("admin")`.
 *  2. Valida los datos con Zod y las reglas de negocio.
 *  3. Modifica la base simulada (`getDb()`), la misma que leen el alumno y el
 *     profesor: al aprobar una constancia, el alumno ya puede ver su
 *     documento; al aprobar un alta o una baja, cambia la lista del grupo.
 *  4. Revalida los tres portales.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";

import { CASE_CATEGORIES, CASE_PRIORITY, CASE_STATUS } from "@/config/cases";
import type { ActionState } from "@/lib/actions/student";
import { requireRole } from "@/lib/auth/dal";
import { formatDate, fromDateInput } from "@/lib/format";
import { getDb, saveDb } from "@/mocks/db";
import { offeringFor } from "@/mocks/data/offering";
import { getEnrollmentCheck, getStaffName, getStaffOptions } from "@/services/admin";
import { getCourse } from "@/services/student";
import { getStudentDirectory } from "@/services/teacher";
import type { ClassColor, ClassGroup } from "@/types/academic";
import type { CaseEvent, SchoolCase } from "@/types/cases";
import type { StudentRequest } from "@/types/requests";

/**
 * Confirma un cambio: guarda la base simulada (persistencia en Docker) y
 * refresca los tres portales, porque el cambio de una solicitud o de un
 * grupo se ve en todos.
 */
function saveAndRevalidate() {
  saveDb();
  revalidatePath("/admin", "layout");
  revalidatePath("/alumno", "layout");
  revalidatePath("/profesor", "layout");
}

/** Convierte un error de Zod en el estado que esperan los formularios. */
function zodErrorState(error: z.ZodError): ActionState {
  return { error: "Revisa los campos marcados.", fieldErrors: z.flattenError(error).fieldErrors };
}

// ============================================================ Solicitudes de trámites

/** Busca una solicitud activa (enviada o en revisión) por folio. */
function findActiveRequest(id: string): StudentRequest | { error: string } {
  const request = getDb().requests.find((r) => r.id === id);
  if (!request) return { error: "La solicitud no existe." };
  if (request.status !== "enviada" && request.status !== "en-revision") {
    return { error: "La solicitud ya fue resuelta o cancelada." };
  }
  return request;
}

/**
 * Toma una solicitud: pasa de "enviada" a "en revisión". Desde ese momento el
 * alumno ya no puede cancelarla y ve en su seguimiento quién la atiende.
 *
 * @backend admin.takeRequest
 */
export async function takeRequest(id: string): Promise<ActionState> {
  const user = await requireRole("admin");
  const request = findActiveRequest(id);
  if ("error" in request) return request;
  if (request.status !== "enviada") return { error: "La solicitud ya está en revisión." };

  request.status = "en-revision";
  request.history.push({ status: "en-revision", at: new Date().toISOString(), by: user.name });
  saveAndRevalidate();
  return { ok: true, message: `Tomaste la solicitud ${id}.` };
}

/** Datos del formulario de resolución. El motivo es obligatorio al rechazar. */
const ResolveSchema = z
  .object({
    id: z.string().min(1),
    decision: z.enum(["aprobada", "rechazada"], { error: "Elige una resolución." }),
    note: z.string().trim().max(500, "Máximo 500 caracteres."),
  })
  .refine((d) => d.decision === "aprobada" || d.note.length >= 10, {
    path: ["note"],
    message: "Explica al alumno el motivo del rechazo (mínimo 10 caracteres).",
  });

/** Colores de portada para los grupos que se crean al aprobar un alta. */
const ALTA_COLORS: ClassColor[] = ["blue", "emerald", "violet", "amber", "rose", "cyan"];

/**
 * Aplica un alta aprobada: inscribe al alumno en el grupo ofertado. Si el
 * grupo aún no existe en la base (nadie se había dado de alta en él), se crea
 * a partir de la oferta; así aparece en el horario y en las clases del alumno.
 */
function applyAlta(studentCode: string, courseKey: string, groupId: string) {
  const db = getDb();
  const existing = db.classes.find((g) => g.id === groupId);
  if (existing) {
    if (!existing.studentCodes.includes(studentCode)) existing.studentCodes.push(studentCode);
    return;
  }
  const offered = offeringFor(courseKey).find((g) => g.id === groupId)!;
  const group: ClassGroup = {
    id: offered.id,
    courseKey,
    section: offered.section,
    calendar: offered.calendar,
    // Los profesores de la oferta no tienen cuenta en la plataforma.
    professorCode: null,
    professorName: offered.professorName,
    sessions: offered.sessions,
    studentCodes: [studentCode],
    lms: {
      color: ALTA_COLORS[Number(groupId) % ALTA_COLORS.length],
      description: `Grupo ${offered.section} de ${getCourse(courseKey).name}.`,
    },
  };
  db.classes.push(group);
}

/** Aplica una baja aprobada: saca al alumno de la lista del grupo (sus entregas se conservan). */
function applyBaja(studentCode: string, groupId: string) {
  const group = getDb().classes.find((g) => g.id === groupId);
  if (group) group.studentCodes = group.studentCodes.filter((c) => c !== studentCode);
}

/**
 * Aprueba o rechaza una solicitud.
 *  - Si aún estaba "enviada", primero se registra la revisión, para que el
 *    historial del alumno muestre el ciclo completo.
 *  - Alta y baja: se valida de nuevo el movimiento (cupo, traslapes,
 *    inscripción) y, si procede, se aplica automáticamente al grupo.
 *  - Constancia y kardex: al aprobar, el alumno puede ver su documento.
 *
 * @backend admin.resolveRequest
 */
export async function resolveRequest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("admin");
  const parsed = ResolveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  const { id, decision, note } = parsed.data;

  const request = findActiveRequest(id);
  if ("error" in request) return request;

  if (decision === "aprobada") {
    const check = getEnrollmentCheck(request);
    if (check && !check.canApply) {
      const failed = check.checks.find((c) => !c.ok)!;
      return { error: `No se puede aplicar el movimiento: ${failed.label.toLowerCase()} no se cumple. Rechaza la solicitud.` };
    }
    if (request.details.type === "alta-materia") {
      applyAlta(request.studentCode, request.details.courseKey, request.details.groupId);
    } else if (request.details.type === "baja-materia") {
      applyBaja(request.studentCode, request.details.groupId);
    }
  }

  const now = new Date().toISOString();
  if (request.status === "enviada") request.history.push({ status: "en-revision", at: now, by: user.name });
  request.status = decision;
  request.history.push({ status: decision, at: now, by: user.name, note: note || undefined });

  saveAndRevalidate();
  return { ok: true, message: `Solicitud ${id} ${decision === "aprobada" ? "aprobada" : "rechazada"}.` };
}

// ============================================================ Casos de problemáticas

const CATEGORY_VALUES = ["control-escolar", "coordinacion", "tutorias"] as const;
const PRIORITY_VALUES = ["urgente", "alta", "media", "baja"] as const;
const STATUS_VALUES = ["abierto", "en-seguimiento", "resuelto"] as const;
const CHANNEL_VALUES = ["ventanilla", "correo", "profesor", "tutor", "deteccion"] as const;

/** Código de un administrativo o vacío (= sin asignar). */
const assigneeSchema = z
  .string()
  .refine((code) => code === "" || getStaffOptions().some((s) => s.code === code), "Responsable inválido.")
  .transform((code) => code || null);

/** Fecha compromiso de un `<input type="date">` o vacío (= sin fecha). */
const dueDateSchema = z
  .string()
  .refine((v) => v === "" || fromDateInput(v) !== null, "Fecha inválida.")
  .transform((v) => (v ? fromDateInput(v) : null));

/** Datos del formulario de nuevo caso. */
const CreateCaseSchema = z
  .object({
    category: z.enum(CATEGORY_VALUES, { error: "Elige un área." }),
    topic: z.string().min(1, "Elige un tema."),
    title: z.string().trim().min(5, "Escribe un título (mínimo 5 caracteres).").max(120),
    description: z.string().trim().min(10, "Describe la situación (mínimo 10 caracteres).").max(2000),
    studentCode: z
      .string()
      .refine((code) => code === "" || getStudentDirectory().some((s) => s.code === code), "Alumno inválido.")
      .transform((code) => code || null),
    reportedBy: z.string().trim().min(3, "Indica quién reporta.").max(120),
    channel: z.enum(CHANNEL_VALUES, { error: "Elige un canal." }),
    priority: z.enum(PRIORITY_VALUES, { error: "Elige una prioridad." }),
    assigneeCode: assigneeSchema,
    dueAt: dueDateSchema,
  })
  .refine((d) => CASE_CATEGORIES[d.category].topics.includes(d.topic), { path: ["topic"], message: "El tema no corresponde al área." });

/**
 * Registra un caso nuevo con folio consecutivo y redirige a su detalle.
 *
 * @backend admin.createCase
 */
export async function createCase(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("admin");
  const parsed = CreateCaseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  const data = parsed.data;

  const db = getDb();
  const now = new Date().toISOString();
  // Folio con año y consecutivo de 4 dígitos: CS-2026-0036.
  const id = `CS-${new Date().getFullYear()}-${String(db.nextCaseNumber++).padStart(4, "0")}`;
  const log: CaseEvent[] = [{ kind: "creacion", at: now, by: user.name, text: "Caso registrado." }];
  if (data.assigneeCode) {
    log.push({ kind: "asignacion", at: now, by: user.name, text: `Asignado a ${getStaffName(data.assigneeCode)}.` });
  }

  const created: SchoolCase = { ...data, id, status: "abierto", createdAt: now, updatedAt: now, resolution: null, log };
  db.cases.push(created);

  saveAndRevalidate();
  redirect(`/admin/problematicas/${id}`);
}

/** Datos del panel de gestión de un caso. La solución es obligatoria al resolver. */
const UpdateCaseSchema = z
  .object({
    id: z.string().min(1),
    status: z.enum(STATUS_VALUES, { error: "Elige un estado." }),
    priority: z.enum(PRIORITY_VALUES, { error: "Elige una prioridad." }),
    assigneeCode: assigneeSchema,
    dueAt: dueDateSchema,
    resolution: z.string().trim().max(1000, "Máximo 1000 caracteres."),
  })
  .refine((d) => d.status !== "resuelto" || d.resolution.length >= 10, {
    path: ["resolution"],
    message: "Describe cómo se resolvió el caso (mínimo 10 caracteres).",
  });

/**
 * Actualiza estado, prioridad, responsable y fecha compromiso de un caso.
 * Cada cambio queda en la bitácora como un registro propio. Al resolver se
 * guarda la solución; al reabrir, se conserva en la bitácora pero se limpia
 * del caso.
 *
 * @backend admin.updateCase
 */
export async function updateCase(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("admin");
  const parsed = UpdateCaseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  const data = parsed.data;

  const target = getDb().cases.find((c) => c.id === data.id);
  if (!target) return { error: "El caso no existe." };

  const now = new Date().toISOString();
  const events: CaseEvent[] = [];
  const add = (kind: CaseEvent["kind"], text: string) => events.push({ kind, at: now, by: user.name, text });

  if (data.priority !== target.priority) {
    add("prioridad", `${CASE_PRIORITY[target.priority].label} → ${CASE_PRIORITY[data.priority].label}.`);
    target.priority = data.priority;
  }
  if (data.assigneeCode !== target.assigneeCode) {
    add("asignacion", data.assigneeCode ? `Asignado a ${getStaffName(data.assigneeCode)}.` : "Se quitó el responsable.");
    target.assigneeCode = data.assigneeCode;
  }
  if (data.dueAt !== target.dueAt) {
    add("compromiso", data.dueAt ? `Fecha compromiso: ${formatDate(data.dueAt)}.` : "Se quitó la fecha compromiso.");
    target.dueAt = data.dueAt;
  }
  if (data.status !== target.status) {
    const change = `${CASE_STATUS[target.status].label} → ${CASE_STATUS[data.status].label}`;
    add("estado", data.status === "resuelto" ? `${change}. Solución: ${data.resolution}` : `${change}.`);
    target.status = data.status;
    target.resolution = data.status === "resuelto" ? data.resolution : null;
  } else if (data.status === "resuelto" && data.resolution !== target.resolution) {
    // Caso ya resuelto al que solo se le corrige la descripción de la solución.
    add("nota", `Solución actualizada: ${data.resolution}`);
    target.resolution = data.resolution;
  }

  if (events.length === 0) return { ok: true, message: "No hubo cambios que guardar." };
  target.log.push(...events);
  target.updatedAt = now;
  saveAndRevalidate();
  return { ok: true, message: `Caso actualizado (${events.length} ${events.length === 1 ? "cambio" : "cambios"}).` };
}

/** Nota de seguimiento para la bitácora. */
const NoteSchema = z.object({
  id: z.string().min(1),
  body: z.string().trim().min(3, "Escribe la nota (mínimo 3 caracteres).").max(1000, "Máximo 1000 caracteres."),
});

/**
 * Agrega una nota de seguimiento a la bitácora. Si el caso estaba "abierto",
 * pasa automáticamente a "en seguimiento": alguien ya está trabajando en él.
 *
 * @backend admin.addCaseNote
 */
export async function addCaseNote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("admin");
  const parsed = NoteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);

  const target = getDb().cases.find((c) => c.id === parsed.data.id);
  if (!target) return { error: "El caso no existe." };
  if (target.status === "resuelto") return { error: "El caso está resuelto. Reábrelo para agregar notas." };

  const now = new Date().toISOString();
  target.log.push({ kind: "nota", at: now, by: user.name, text: parsed.data.body });
  if (target.status === "abierto") {
    target.status = "en-seguimiento";
    target.log.push({ kind: "estado", at: now, by: user.name, text: "Abierto → En seguimiento." });
  }
  target.updatedAt = now;
  saveAndRevalidate();
  return { ok: true, message: "Nota agregada a la bitácora." };
}
