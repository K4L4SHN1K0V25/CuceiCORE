"use server";

/**
 * Server Actions del portal administrativo: resolución de solicitudes de
 * trámites, casos de problemáticas escolares, oferta académica (grupos y
 * propuestas de horario) y periodos de registro con sus turnos.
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

import type { ActionState } from "@/lib/actions/student";
import { apiRequest, toActionState } from "@/lib/api/client";
import { requireRole } from "@/lib/auth/dal";
import { fromDateInput, fromDateTimeLocal } from "@/lib/format";
import { sessionsSchema } from "@/lib/validation/sessions";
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
  });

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

// ============================================================ Oferta académica

/** Un grupo del formulario de oferta. */
const GroupSchema = z.object({
  courseKey: z.string().min(1, "Elige una materia."),
  section: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^D\d{2}$/, "La sección tiene el formato D01, D02…"),
  capacity: z.coerce.number().int().min(1, "El cupo mínimo es 1.").max(200, "El cupo máximo es 200."),
  professorCode: z.string().min(1, "Elige un profesor."),
  sessions: sessionsSchema,
});

/** Los grupos viajan en JSON en el campo `groups` (el formulario agrega y quita filas). */
const GroupsJsonSchema = z
  .string()
  .transform((text, ctx) => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      ctx.addIssue({ code: "custom", message: "Captura inválida." });
      return z.NEVER;
    }
  })
  .pipe(z.array(GroupSchema).min(1, "Agrega al menos un grupo.").max(40, "Máximo 40 grupos por captura."));

/**
 * Errores de Zod de una captura de grupos con la clave de su fila
 * (`groups.2`), la misma que usa la API, para mostrarlos junto a cada grupo.
 */
function groupErrors(error: z.ZodError): ActionState {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    // Desde el JSON la ruta empieza con el número de fila: [i, campo…].
    const key = typeof issue.path[0] === "number" ? `groups.${issue.path[0]}` : "group";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return { error: "Revisa los campos marcados.", fieldErrors };
}

/**
 * Crea uno o varios grupos de la oferta (todo o nada) y redirige a la lista.
 * La API revisa secciones repetidas y que no choquen el profesor ni el aula,
 * asigna los NRC y avisa a cada profesor.
 *
 * @backend admin.createGroups
 */
export async function createGroups(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = GroupsJsonSchema.safeParse(formData.get("groups") ?? "");
  if (!parsed.success) return groupErrors(parsed.error);
  try {
    await apiRequest("admin.createGroups", { body: { groups: parsed.data } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  redirect(`/admin/oferta?creados=${parsed.data.length}`);
}

/**
 * Guarda los cambios de un grupo (sección, cupo, profesor, horario). Si
 * cambian el profesor o el horario, el profesor debe volver a aceptarlo.
 * Usa el mismo formulario que la captura, con una sola fila.
 *
 * @backend admin.updateGroup
 */
export async function updateGroup(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const groupId = String(formData.get("groupId") ?? "");
  const parsed = GroupsJsonSchema.safeParse(formData.get("groups") ?? "");
  if (!parsed.success) return groupErrors(parsed.error);
  try {
    await apiRequest("admin.updateGroup", { params: { groupId }, body: parsed.data[0] });
  } catch (error) {
    const state = toActionState(error);
    // La API marca los errores del grupo con la clave "group": se muestran en la única fila.
    const rowErrors = state.fieldErrors?.group ?? state.fieldErrors?.capacity ?? state.fieldErrors?.courseKey;
    return rowErrors ? { ...state, fieldErrors: { "groups.0": rowErrors } } : state;
  }
  revalidatePortals();
  return { ok: true, message: "Grupo actualizado." };
}

/**
 * Borra un grupo sin alumnos ni actividades y regresa a la oferta.
 *
 * @backend admin.deleteGroup
 */
export async function deleteGroup(groupId: string): Promise<ActionState> {
  await requireRole("admin");
  try {
    await apiRequest("admin.deleteGroup", { params: { groupId } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  redirect("/admin/oferta");
}

const ProposalDecisionSchema = z
  .object({
    groupId: z.string().min(1),
    decision: z.enum(["aceptada", "rechazada"]),
    response: z.string().trim().max(500, "Máximo 500 caracteres."),
  })
  .refine((d) => d.decision === "aceptada" || d.response.length >= 10, {
    path: ["response"],
    message: "Explica al profesor el motivo (mínimo 10 caracteres).",
  });

/**
 * Acepta (el grupo toma el horario propuesto) o rechaza la propuesta del profesor.
 *
 * @backend admin.resolveProposal
 */
export async function resolveProposal(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = ProposalDecisionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  const { groupId, ...body } = parsed.data;
  try {
    await apiRequest("admin.resolveProposal", { params: { groupId }, body });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: body.decision === "aceptada" ? "Propuesta aceptada: el grupo cambió de horario." : "Propuesta rechazada." };
}

// ============================================================ Periodos de registro y turnos

/** `<input type="datetime-local">` en hora de Guadalajara → ISO. */
const localDateTime = (label: string) =>
  z.string().transform((value, ctx) => {
    const iso = fromDateTimeLocal(value);
    if (!iso) {
      ctx.addIssue({ code: "custom", message: `Indica ${label}.` });
      return z.NEVER;
    }
    return iso;
  });

/** Lugares por grupo: JSON `{ groupId, seats }[]` (solo los grupos a los que se les liberan lugares). */
const ReleasesJsonSchema = z
  .string()
  .transform((text, ctx) => {
    try {
      return JSON.parse(text || "[]") as unknown;
    } catch {
      ctx.addIssue({ code: "custom", message: "Lugares inválidos." });
      return z.NEVER;
    }
  })
  .pipe(
    z
      .array(z.object({ groupId: z.string(), seats: z.coerce.number().int().min(1, "Mínimo 1 lugar.").max(200, "Máximo 200 lugares.") }))
      .min(1, "Libera lugares de al menos un grupo."),
  );

const WindowSchema = z
  .object({
    windowId: z.string().optional(),
    label: z.string().trim().min(3, "Ponle un nombre al periodo.").max(80, "Máximo 80 caracteres."),
    opensAt: localDateTime("la apertura"),
    closesAt: localDateTime("el cierre"),
    releases: ReleasesJsonSchema,
  })
  .refine((w) => w.opensAt < w.closesAt, { path: ["closesAt"], message: "El cierre debe ser posterior a la apertura." });

/**
 * Programa (o edita) un periodo de registro con los lugares que libera de
 * cada grupo. La API revisa que lo liberado no pase del cupo.
 *
 * @backend admin.createWindow
 * @backend admin.updateWindow
 */
export async function saveWindow(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = WindowSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  const { windowId, ...body } = parsed.data;
  try {
    if (windowId) await apiRequest("admin.updateWindow", { params: { windowId }, body });
    else await apiRequest("admin.createWindow", { body });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: windowId ? "Periodo actualizado." : "Periodo programado." };
}

/**
 * Borra un periodo que aún no abre.
 *
 * @backend admin.deleteWindow
 */
export async function deleteWindow(windowId: string): Promise<ActionState> {
  await requireRole("admin");
  try {
    await apiRequest("admin.deleteWindow", { params: { windowId } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: "Periodo borrado." };
}

/**
 * Cierra ahora un periodo abierto (después, los profesores ya pueden crear sus tableros).
 *
 * @backend admin.closeWindow
 */
export async function closeWindow(windowId: string): Promise<ActionState> {
  await requireRole("admin");
  try {
    await apiRequest("admin.closeWindow", { params: { windowId } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: "Periodo cerrado." };
}

const TurnsSchema = z.object({
  startsAt: localDateTime("el inicio del primer turno"),
  batchSize: z.coerce.number().int().min(1, "Mínimo 1 alumno por turno.").max(500, "Máximo 500 alumnos por turno."),
  intervalMinutes: z.coerce.number().int().min(0, "No puede ser negativo.").max(1440, "Máximo 1440 minutos."),
  // Casilla: solo llega "on" cuando está marcada.
  reshuffle: z.preprocess((v) => v === "on", z.boolean()),
});

/**
 * Genera los turnos de registro: por promedio general y, para quienes no
 * tienen promedio (primer semestre), por rifa. Cada alumno recibe un aviso.
 *
 * @backend admin.generateTurns
 */
export async function generateTurns(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = TurnsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  try {
    await apiRequest("admin.generateTurns", { body: parsed.data });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: "Turnos generados; cada alumno recibió un aviso." };
}

// ============================================================ Situación escolar y colegiatura

const STANDING_STATUSES = ["Activo", "Baja temporal", "Egresado", "Artículo 33", "Artículo 34", "Baja artículo 33", "Baja artículo 35", "Baja administrativa"] as const;

const StandingSchema = z.object({
  code: z.string().min(1),
  status: z.enum(STANDING_STATUSES, { error: "Elige una situación." }),
  note: z.string().trim().min(10, "Explica el motivo (mínimo 10 caracteres).").max(500, "Máximo 500 caracteres."),
});

/**
 * Cambia directamente la situación escolar de un alumno. La API revisa que el
 * cambio sea válido desde su situación actual y le avisa al alumno.
 *
 * @backend admin.changeStanding
 */
export async function changeStanding(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = StandingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  const { code, ...body } = parsed.data;
  try {
    await apiRequest("admin.changeStanding", { params: { code }, body });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: `Situación cambiada a ${body.status}.` };
}

/** Importe en pesos capturado en un campo numérico. */
const amountField = z.coerce.number({ error: "Escribe un importe." }).min(0, "No puede ser negativo.").max(99999, "Máximo 99,999.");

const TuitionPeriodSchema = z.object({
  tuitionAmount: amountField,
  hologramAmount: amountField,
  dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige la fecha límite."),
});

/**
 * Guarda importes y fecha límite de la colegiatura del calendario.
 *
 * @backend admin.saveTuitionPeriod
 */
export async function saveTuitionPeriod(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = TuitionPeriodSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  try {
    await apiRequest("admin.saveTuitionPeriod", { body: parsed.data });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: "Importes y fecha guardados." };
}

/**
 * Emite la orden de cada alumno vigente que aún no la tiene; cada uno recibe un aviso.
 *
 * @backend admin.generateTuition
 */
export async function generateTuitionOrders(): Promise<ActionState> {
  await requireRole("admin");
  let created: number;
  try {
    ({ created } = await apiRequest<{ created: number }>("admin.generateTuition"));
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: `Se emitieron ${created} órdenes.` };
}

const TuitionActionSchema = z
  .object({
    id: z.string().min(1),
    action: z.enum(["confirm", "reject", "extend", "waive"]),
    note: z.string().trim().max(500, "Máximo 500 caracteres.").default(""),
    dueOn: z.string().optional(),
  })
  .refine((d) => d.action === "confirm" || d.note.length >= 10, { path: ["note"], message: "Escribe el motivo (mínimo 10 caracteres)." })
  .refine((d) => d.action !== "extend" || /^\d{4}-\d{2}-\d{2}$/.test(d.dueOn ?? ""), { path: ["dueOn"], message: "Elige la nueva fecha límite." });

/**
 * Concilia o registra un pago, rechaza un pago reportado, da prórroga o condona.
 *
 * @backend admin.tuitionAction
 */
export async function tuitionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = TuitionActionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  const { id, ...body } = parsed.data;
  try {
    await apiRequest("admin.tuitionAction", { params: { orderId: id }, body });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: "Orden actualizada; el alumno recibió un aviso." };
}

// ============================================================ Noticias del inicio de sesión

const NewsSchema = z.object({
  section: z.string().trim().min(2, "Indica la sección.").max(40),
  title: z.string().trim().min(5, "Escribe un título.").max(120),
  summary: z.string().trim().min(10, "Escribe un resumen (mínimo 10 caracteres).").max(300),
  href: z.string().trim().regex(/^https?:\/\/\S+$/, "Escribe una dirección que empiece con https://.").max(300),
});

/**
 * Publica una noticia en el carrusel del inicio de sesión.
 *
 * @backend admin.createNews
 */
export async function createNews(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = NewsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  try {
    await apiRequest("admin.createNews", { body: parsed.data });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePath("/admin/noticias");
  return { ok: true, message: "Noticia publicada." };
}

/**
 * Oculta una noticia o la vuelve a publicar.
 *
 * @backend admin.publishNews
 */
export async function setNewsPublished(id: string, isPublished: boolean): Promise<ActionState> {
  await requireRole("admin");
  try {
    await apiRequest("admin.publishNews", { params: { newsId: id }, body: { isPublished } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePath("/admin/noticias");
  return { ok: true, message: isPublished ? "Noticia publicada." : "Noticia oculta." };
}

/**
 * Borra una noticia.
 *
 * @backend admin.deleteNews
 */
export async function deleteNews(id: string): Promise<ActionState> {
  await requireRole("admin");
  try {
    await apiRequest("admin.deleteNews", { params: { newsId: id } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePath("/admin/noticias");
  return { ok: true, message: "Noticia borrada." };
}
