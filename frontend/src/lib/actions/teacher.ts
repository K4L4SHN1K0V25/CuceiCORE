"use server";

/**
 * Server Actions del portal del profesor: clases, avisos, actividades y
 * calificaciones.
 *
 * Igual que las del alumno, cada acción:
 *  1. Verifica la sesión y el rol con `requireRole("profesor")`.
 *  2. Valida el formato con Zod (respuesta inmediata en el formulario).
 *  3. Llama a la API, que comprueba que el grupo sea del profesor (nunca se
 *     confía en el NRC del formulario), aplica las reglas de negocio
 *     (traslapes, ponderaciones, calificación todo o nada) y guarda el cambio.
 *  4. Revalida los portales: lo que el profesor publica o califica lo ve el alumno.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";

import { MAX_SUBMISSION_BYTES, MAX_SUBMISSION_FILES } from "@/config/lms";
import { toMinutes } from "@/lib/academic";
import type { ActionState } from "@/lib/actions/student";
import { apiRequest, toActionState } from "@/lib/api/client";
import { requireRole } from "@/lib/auth/dal";
import { fromDateTimeLocal } from "@/lib/format";
import { getTaughtGroup } from "@/services/teacher";
import type { ClassColor, ClassGroup } from "@/types/academic";
import type { Task, TaskCategory } from "@/types/lms";

/** Refresca los portales del profesor, del alumno y del administrativo (detección temprana). */
function revalidatePortals() {
  revalidatePath("/profesor", "layout");
  revalidatePath("/alumno", "layout");
  revalidatePath("/admin", "layout");
}

/** Convierte un error de Zod en el estado que esperan los formularios. */
function zodErrorState(error: z.ZodError): ActionState {
  return { error: "Revisa los campos marcados.", fieldErrors: z.flattenError(error).fieldErrors };
}

// ============================================================ Clases

const CLASS_COLOR_VALUES = ["blue", "emerald", "violet", "amber", "rose", "cyan"] as const satisfies readonly ClassColor[];

/** Hora "HH:MM" de 24 h. */
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida.");

/** Una sesión semanal del grupo, tal como la envía el editor de horario. */
const sessionSchema = z
  .object({
    day: z.coerce.number().int().min(1).max(6),
    start: timeSchema,
    end: timeSchema,
    room: z.string().trim().min(3, "Indica el aula.").max(60),
  })
  .refine((s) => toMinutes(s.start) < toMinutes(s.end), { message: "La hora de inicio debe ser anterior a la de término." })
  .refine((s) => toMinutes(s.start) >= toMinutes("07:00") && toMinutes(s.end) <= toMinutes("21:00"), {
    message: "Las clases deben estar entre 07:00 y 21:00.",
  });

/** Campos comunes al crear y al configurar una clase. */
const classFields = {
  description: z.string().trim().max(500, "Máximo 500 caracteres."),
  color: z.enum(CLASS_COLOR_VALUES, { error: "Elige un color." }),
  // El editor de horario envía las sesiones serializadas en JSON.
  sessions: z
    .string()
    .transform((text, ctx) => {
      try {
        return JSON.parse(text) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Horario inválido." });
        return z.NEVER;
      }
    })
    .pipe(z.array(sessionSchema).min(1, "Agrega al menos una sesión.").max(4, "Máximo 4 sesiones por semana.")),
  studentCodes: z.array(z.string()).transform((codes) => [...new Set(codes)]),
};

const CreateClassSchema = z.object({
  courseKey: z.string().min(1, "Elige una materia."),
  section: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^D\d{2}$/, "La sección tiene el formato D01, D02…"),
  ...classFields,
});

const UpdateClassSchema = z.object({ classId: z.string().min(1), ...classFields });

/** Lee los campos de un formulario de clase; `studentCodes` puede repetirse. */
function classFormEntries(formData: FormData) {
  return { ...Object.fromEntries(formData), studentCodes: formData.getAll("studentCodes").map(String) };
}

/**
 * Crea una clase (grupo) nueva a nombre del profesor y redirige a su aula.
 * La API revisa sección repetida, traslapes, choques con otros grupos del
 * profesor y alumnos inexistentes, y asigna el NRC.
 *
 * @backend teacher.createClass
 */
export async function createClass(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("profesor");
  const parsed = CreateClassSchema.safeParse(classFormEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);

  let group: ClassGroup;
  try {
    group = await apiRequest<ClassGroup>("teacher.createClass", { body: parsed.data });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  redirect(`/profesor/clases/${group.id}`);
}

/**
 * Guarda la configuración de una clase existente: descripción, color de la
 * portada, horario y lista de alumnos. La materia y la sección no cambian.
 *
 * @backend teacher.updateClass
 */
export async function updateClass(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("profesor");
  const parsed = UpdateClassSchema.safeParse(classFormEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  const { classId, ...body } = parsed.data;
  try {
    await apiRequest("teacher.updateClass", { params: { classId }, body });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: "Cambios guardados." };
}

// ============================================================ Avisos del tablón

const AnnouncementSchema = z.object({
  classId: z.string().min(1),
  body: z.string().trim().min(3, "Escribe el aviso.").max(2000, "Máximo 2000 caracteres."),
});

/**
 * Publica un aviso en el tablón de una clase.
 *
 * @backend teacher.postAnnouncement
 */
export async function postAnnouncement(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("profesor");
  const parsed = AnnouncementSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  try {
    await apiRequest("teacher.postAnnouncement", { params: { classId: parsed.data.classId }, body: { body: parsed.data.body } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: "Aviso publicado." };
}

/**
 * Elimina un aviso de una clase del profesor.
 *
 * @backend teacher.deleteAnnouncement
 */
export async function deleteAnnouncement(classId: string, announcementId: string): Promise<ActionState> {
  await requireRole("profesor");
  try {
    await apiRequest("teacher.deleteAnnouncement", { params: { classId, announcementId } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true };
}

// ============================================================ Actividades (tareas)

const TASK_CATEGORIES = ["Tarea", "Práctica", "Examen", "Proyecto", "Participación"] as const satisfies readonly TaskCategory[];

const TaskSchema = z.object({
  /** Presente solo al editar. */
  taskId: z.string().optional(),
  /** Grupos donde se publica (al crear puede ser más de uno). */
  classIds: z.array(z.string()).min(1, "Elige al menos un grupo."),
  title: z.string().trim().min(3, "Escribe un título.").max(120, "Máximo 120 caracteres."),
  description: z.string().trim().max(4000, "Máximo 4000 caracteres."),
  mode: z.enum(["online", "presencial"], { error: "Elige la modalidad." }),
  category: z.enum(TASK_CATEGORIES, { error: "Elige una categoría." }),
  weight: z.coerce
    .number({ error: "Indica la ponderación." })
    .int("Usa un número entero.")
    .min(0, "Mínimo 0 %.")
    .max(100, "Máximo 100 %."),
  dueAt: z.string().transform((v, ctx) => {
    const iso = fromDateTimeLocal(v);
    if (!iso) {
      ctx.addIssue({ code: "custom", message: "Indica la fecha y hora límite." });
      return z.NEVER;
    }
    return iso;
  }),
  templateIds: z.array(z.string()),
  keepAttachmentIds: z.array(z.string()),
  announce: z.boolean(),
});

/**
 * Crea o edita una actividad.
 *
 * Campos del formulario: `taskId` (al editar), `classIds` (uno o varios),
 * `title`, `description`, `mode`, `category`, `weight`, `dueAt`
 * (datetime-local, hora de Guadalajara), `templateIds` (plantillas
 * institucionales), `keepAttachmentIds` (adjuntos que se conservan al
 * editar), `files` (material nuevo) y `announce` (publicar aviso en el tablón).
 *
 * La API aplica las reglas: la suma de ponderaciones de cada grupo no pasa
 * de 100 %, no se cambia la modalidad si ya hay entregas y el material se
 * guarda por grupo (el acceso a los archivos depende de la clase).
 *
 * @backend teacher.createTask
 * @backend teacher.updateTask
 */
export async function saveTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("profesor");
  const parsed = TaskSchema.safeParse({
    ...Object.fromEntries(formData),
    taskId: formData.get("taskId") ? String(formData.get("taskId")) : undefined,
    classIds: formData.getAll("classIds").map(String),
    templateIds: formData.getAll("templateIds").map(String),
    keepAttachmentIds: formData.getAll("keepAttachmentIds").map(String),
    announce: formData.get("announce") === "on",
  });
  if (!parsed.success) return zodErrorState(parsed.error);
  const data = parsed.data;

  // Material nuevo: se descartan entradas vacías (sin archivo elegido).
  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > MAX_SUBMISSION_FILES) {
    return { fieldErrors: { files: [`Puedes adjuntar como máximo ${MAX_SUBMISSION_FILES} archivos.`] } };
  }
  if (files.reduce((sum, f) => sum + f.size, 0) > MAX_SUBMISSION_BYTES) {
    return { fieldErrors: { files: ["El tamaño total de los archivos no puede superar 5 MB."] } };
  }

  // Cuerpo multipart para la API; los arreglos van como campos repetidos.
  const body = new FormData();
  for (const [key, value] of Object.entries({
    title: data.title, description: data.description, mode: data.mode, category: data.category,
    weight: String(data.weight), dueAt: data.dueAt, announce: String(data.announce),
  })) {
    body.set(key, value);
  }
  data.templateIds.forEach((id) => body.append("templateIds", id));
  data.keepAttachmentIds.forEach((id) => body.append("keepAttachmentIds", id));
  files.forEach((file) => body.append("files", file, file.name));

  // ---------------------------------------------------------------- Edición
  if (data.taskId) {
    const classId = data.classIds[0];
    try {
      await apiRequest("teacher.updateTask", { params: { classId, taskId: data.taskId }, formData: body });
    } catch (error) {
      return toActionState(error);
    }
    revalidatePortals();
    redirect(`/profesor/clases/${classId}/tareas/${data.taskId}`);
  }

  // ---------------------------------------------------------------- Creación (uno o varios grupos)
  data.classIds.forEach((id) => body.append("classIds", id));
  let created: Task[];
  try {
    created = await apiRequest<Task[]>("teacher.createTask", { formData: body });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  // Con un solo grupo se abre la actividad; con varios, el listado general.
  redirect(created.length === 1 ? `/profesor/clases/${created[0].classId}/tareas/${created[0].id}` : "/profesor/tareas");
}

/**
 * Elimina una actividad junto con sus entregas, calificaciones y archivos.
 *
 * @backend teacher.deleteTask
 */
export async function deleteTask(classId: string, taskId: string): Promise<ActionState> {
  await requireRole("profesor");
  try {
    await apiRequest("teacher.deleteTask", { params: { classId, taskId } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true };
}

// ============================================================ Calificaciones

/** Calificación de 0 a 100 (entera) o vacío (= sin calificar). */
const gradeSchema = z
  .string()
  .trim()
  .refine((v) => v === "" || (/^\d{1,3}$/.test(v) && Number(v) <= 100), "Entero de 0 a 100.");

/**
 * Guarda las calificaciones de una actividad para todo el grupo.
 *
 * Por cada alumno inscrito lee `grade-<código>` y `feedback-<código>` y los
 * envía a la API en una sola operación (todo o nada): una calificación
 * vacía retira la que hubiera. Si alguna es inválida no se guarda ninguna.
 *
 * @backend teacher.grade
 */
export async function gradeTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("profesor");
  const classId = String(formData.get("classId") ?? "");
  const taskId = String(formData.get("taskId") ?? "");
  const group = await getTaughtGroup(classId);
  if (!group) return { error: "La actividad no existe." };

  // Primero se valida todo; los errores van en la fila de cada alumno.
  const fieldErrors: Record<string, string[]> = {};
  const grades = group.studentCodes.map((code) => {
    const grade = gradeSchema.safeParse(String(formData.get(`grade-${code}`) ?? ""));
    if (!grade.success) fieldErrors[code] = [grade.error.issues[0].message];
    return {
      studentCode: code,
      grade: grade.success && grade.data !== "" ? Number(grade.data) : null,
      feedback: String(formData.get(`feedback-${code}`) ?? "").trim().slice(0, 500),
    };
  });
  if (Object.keys(fieldErrors).length > 0) return { error: "Hay calificaciones inválidas.", fieldErrors };

  let updated: number;
  try {
    ({ updated } = await apiRequest<{ updated: number }>("teacher.grade", { params: { classId, taskId }, body: { grades } }));
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return {
    ok: true,
    message: updated === 0 ? "No había cambios que guardar." : `${updated} ${updated === 1 ? "calificación actualizada" : "calificaciones actualizadas"}.`,
  };
}
