"use server";

/**
 * Server Actions del portal administrativo: resolución de solicitudes de
 * trámites y gestión de casos de problemáticas escolares.
 *
 * Igual que las de los otros portales, cada acción:
 *  1. Verifica la sesión y el rol con `requireRole("admin")`.
 *  2. Valida el formato con Zod (respuesta inmediata en el formulario).
 *  3. Llama a la API, que aplica las reglas: al aprobar una constancia emite
 *     el documento; al aprobar un alta o una baja cambia la lista del grupo
 *     en la misma transacción; cada cambio de un caso va a su bitácora.
 *  4. Revalida los tres portales.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";

import { CASE_CATEGORIES } from "@/config/cases";
import type { ActionState } from "@/lib/actions/student";
import { apiRequest, toActionState } from "@/lib/api/client";
import { requireRole } from "@/lib/auth/dal";
import { fromDateInput } from "@/lib/format";
import type { SchoolCase } from "@/types/cases";

/** Refresca los tres portales: el cambio de una solicitud o de un grupo se ve en todos. */
function revalidatePortals() {
  revalidatePath("/admin", "layout");
  revalidatePath("/alumno", "layout");
  revalidatePath("/profesor", "layout");
}

/** Convierte un error de Zod en el estado que esperan los formularios. */
function zodErrorState(error: z.ZodError): ActionState {
  return { error: "Revisa los campos marcados.", fieldErrors: z.flattenError(error).fieldErrors };
}

// ============================================================ Solicitudes de trámites

/**
 * Toma una solicitud: pasa de "enviada" a "en revisión". Desde ese momento el
 * alumno ya no puede cancelarla y ve en su seguimiento quién la atiende.
 *
 * @backend admin.takeRequest
 */
export async function takeRequest(id: string): Promise<ActionState> {
  await requireRole("admin");
  try {
    await apiRequest("admin.takeRequest", { params: { requestId: id } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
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

/**
 * Aprueba o rechaza una solicitud. La API registra la revisión si aún
 * estaba "enviada", revalida y aplica las altas y bajas, y emite el
 * documento de las constancias y kardex aprobados.
 *
 * @backend admin.resolveRequest
 */
export async function resolveRequest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = ResolveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  const { id, decision, note } = parsed.data;
  try {
    await apiRequest("admin.resolveRequest", { params: { requestId: id }, body: { decision, note } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: `Solicitud ${id} ${decision === "aprobada" ? "aprobada" : "rechazada"}.` };
}

// ============================================================ Casos de problemáticas

const CATEGORY_VALUES = ["control-escolar", "coordinacion", "tutorias"] as const;
const PRIORITY_VALUES = ["urgente", "alta", "media", "baja"] as const;
const STATUS_VALUES = ["abierto", "en-seguimiento", "resuelto"] as const;
const CHANNEL_VALUES = ["ventanilla", "correo", "profesor", "tutor", "deteccion"] as const;

/** Código o vacío (= sin alumno / sin responsable); la API comprueba que exista. */
const optionalCode = z.string().transform((code) => code || null);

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
    studentCode: optionalCode,
    reportedBy: z.string().trim().min(3, "Indica quién reporta.").max(120),
    channel: z.enum(CHANNEL_VALUES, { error: "Elige un canal." }),
    priority: z.enum(PRIORITY_VALUES, { error: "Elige una prioridad." }),
    assigneeCode: optionalCode,
    dueAt: dueDateSchema,
  })
  .refine((d) => CASE_CATEGORIES[d.category].topics.includes(d.topic), { path: ["topic"], message: "El tema no corresponde al área." });

/**
 * Registra un caso nuevo (la API asigna el folio) y redirige a su detalle.
 *
 * @backend admin.createCase
 */
export async function createCase(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = CreateCaseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  let created: SchoolCase;
  try {
    created = await apiRequest<SchoolCase>("admin.createCase", { body: parsed.data });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  redirect(`/admin/problematicas/${created.id}`);
}

/** Datos del panel de gestión de un caso. La solución es obligatoria al resolver. */
const UpdateCaseSchema = z
  .object({
    id: z.string().min(1),
    status: z.enum(STATUS_VALUES, { error: "Elige un estado." }),
    priority: z.enum(PRIORITY_VALUES, { error: "Elige una prioridad." }),
    assigneeCode: optionalCode,
    dueAt: dueDateSchema,
    resolution: z.string().trim().max(1000, "Máximo 1000 caracteres."),
  })
  .refine((d) => d.status !== "resuelto" || d.resolution.length >= 10, {
    path: ["resolution"],
    message: "Describe cómo se resolvió el caso (mínimo 10 caracteres).",
  });

/**
 * Actualiza estado, prioridad, responsable y fecha compromiso de un caso.
 * La API registra cada cambio en la bitácora; si nada cambió, no escribe.
 *
 * @backend admin.updateCase
 */
export async function updateCase(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = UpdateCaseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  const { id, ...body } = parsed.data;
  let changes: number;
  try {
    ({ changes } = await apiRequest<{ changes: number }>("admin.updateCase", { params: { caseId: id }, body }));
  } catch (error) {
    return toActionState(error);
  }
  if (changes === 0) return { ok: true, message: "No hubo cambios que guardar." };
  revalidatePortals();
  return { ok: true, message: `Caso actualizado (${changes} ${changes === 1 ? "cambio" : "cambios"}).` };
}

/** Nota de seguimiento para la bitácora. */
const NoteSchema = z.object({
  id: z.string().min(1),
  body: z.string().trim().min(3, "Escribe la nota (mínimo 3 caracteres).").max(1000, "Máximo 1000 caracteres."),
});

/**
 * Agrega una nota de seguimiento a la bitácora. Si el caso estaba "abierto",
 * la API lo pasa a "en seguimiento": alguien ya está trabajando en él.
 *
 * @backend admin.addCaseNote
 */
export async function addCaseNote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = NoteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  try {
    await apiRequest("admin.addCaseNote", { params: { caseId: parsed.data.id }, body: { body: parsed.data.body } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: "Nota agregada a la bitácora." };
}
