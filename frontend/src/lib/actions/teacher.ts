"use server";

/**
 * Server Actions del portal del profesor: clases, avisos, actividades y
 * calificaciones.
 *
 * Igual que las del alumno, cada acción:
 *  1. Verifica la sesión y el rol con `requireRole("profesor")`.
 *  2. Comprueba que el grupo sea del profesor (nunca se confía en el NRC que
 *     llega del formulario).
 *  3. Valida los datos con Zod y las reglas de negocio.
 *  4. Modifica la base simulada (`getDb()`), que es la misma que lee el
 *     portal del alumno: lo que el profesor publica o califica lo ve el alumno.
 *  5. Revalida ambos portales.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";

import { MAX_SUBMISSION_BYTES, MAX_SUBMISSION_FILES } from "@/config/lms";
import { sessionsOverlap, toMinutes } from "@/lib/academic";
import type { ActionState } from "@/lib/actions/student";
import { requireRole } from "@/lib/auth/dal";
import { fromDateTimeLocal } from "@/lib/format";
import { deleteStoredFiles, getDb, nextId, saveDb, storeUploadedFiles } from "@/mocks/db";
import { CURRICULUM } from "@/mocks/data/curriculum";
import { CURRENT_CALENDAR } from "@/mocks/data/students";
import { templateAttachment, TEMPLATE_FILES } from "@/mocks/data/templates";
import { getStudentDirectory, getTaughtGroup } from "@/services/teacher";
import type { ClassColor, ClassGroup, ClassSession, Weekday } from "@/types/academic";
import type { FileAttachment, Task, TaskCategory } from "@/types/lms";

/**
 * Confirma un cambio: guarda la base simulada (persistencia en Docker) y
 * refresca los portales del profesor y del alumno.
 */
function saveAndRevalidate() {
  saveDb();
  revalidatePath("/profesor", "layout");
  revalidatePath("/alumno", "layout");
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
  studentCodes: z.array(z.string()),
};

const CreateClassSchema = z.object({
  courseKey: z.string().refine((k) => CURRICULUM.some((c) => c.key === k), "Elige una materia."),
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
 * Reglas de negocio del horario y la lista de un grupo:
 *  - Las sesiones del grupo no se traslapan entre sí.
 *  - No chocan con otros grupos del mismo profesor.
 *  - Todos los alumnos existen en el directorio.
 * Devuelve el mensaje de error o `null` si todo es válido.
 */
function validateGroupRules(
  professorCode: string,
  sessions: ClassSession[],
  studentCodes: string[],
  excludeClassId?: string,
): ActionState | null {
  for (let i = 0; i < sessions.length; i++) {
    for (let j = i + 1; j < sessions.length; j++) {
      if (sessionsOverlap(sessions[i], sessions[j])) {
        return { fieldErrors: { sessions: ["Dos sesiones del grupo se traslapan."] } };
      }
    }
  }
  const others = getDb().classes.filter((g) => g.professorCode === professorCode && g.id !== excludeClassId);
  for (const s of sessions) {
    const clash = others.find((g) => g.sessions.some((o) => sessionsOverlap(s, o)));
    if (clash) {
      return { fieldErrors: { sessions: [`Una sesión choca con tu grupo ${clash.section} (NRC ${clash.id}).`] } };
    }
  }
  const known = new Set(getStudentDirectory().map((s) => s.code));
  if (studentCodes.some((c) => !known.has(c))) return { fieldErrors: { studentCodes: ["Hay alumnos que no existen."] } };
  return null;
}

/**
 * Crea una clase (grupo) nueva a nombre del profesor y redirige a su aula.
 * El NRC se genera con un consecutivo, como lo haría control escolar.
 *
 * @backend teacher.createClass
 */
export async function createClass(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("profesor");
  const parsed = CreateClassSchema.safeParse(classFormEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  const data = parsed.data;
  const sessions = data.sessions.map((s) => ({ ...s, day: s.day as Weekday }));
  const studentCodes = [...new Set(data.studentCodes)];

  const db = getDb();
  // Una materia no puede tener dos grupos con la misma sección en el calendario
  // (se revisa primero: es el error más directo de corregir).
  if (db.classes.some((g) => g.courseKey === data.courseKey && g.section === data.section && g.calendar === CURRENT_CALENDAR)) {
    return { fieldErrors: { section: ["Ya existe un grupo de esta materia con esa sección."] } };
  }

  const ruleError = validateGroupRules(user.code, sessions, studentCodes);
  if (ruleError) return ruleError;

  const group: ClassGroup = {
    id: String(db.nextClassNumber++),
    courseKey: data.courseKey,
    section: data.section,
    calendar: CURRENT_CALENDAR,
    professorCode: user.code,
    professorName: user.name,
    sessions,
    studentCodes,
    lms: { description: data.description, color: data.color },
  };
  db.classes.push(group);

  saveAndRevalidate();
  redirect(`/profesor/clases/${group.id}`);
}

/**
 * Guarda la configuración de una clase existente: descripción, color de la
 * portada, horario y lista de alumnos. La materia y la sección no cambian
 * (identifican al grupo junto con el NRC).
 *
 * @backend teacher.updateClass
 */
export async function updateClass(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("profesor");
  const parsed = UpdateClassSchema.safeParse(classFormEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  const data = parsed.data;

  const group = getTaughtGroup(user.code, data.classId);
  if (!group) return { error: "La clase no existe o no es tuya." };

  const sessions = data.sessions.map((s) => ({ ...s, day: s.day as Weekday }));
  const studentCodes = [...new Set(data.studentCodes)];
  const ruleError = validateGroupRules(user.code, sessions, studentCodes, group.id);
  if (ruleError) return ruleError;

  // `getTaughtGroup` devuelve el objeto de la base, así que se modifica en sitio.
  group.lms = { description: data.description, color: data.color };
  group.sessions = sessions;
  group.studentCodes = studentCodes;

  saveAndRevalidate();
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
  const user = await requireRole("profesor");
  const parsed = AnnouncementSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return zodErrorState(parsed.error);
  if (!getTaughtGroup(user.code, parsed.data.classId)) return { error: "La clase no existe o no es tuya." };

  getDb().announcements.push({
    id: nextId("aviso"),
    classId: parsed.data.classId,
    authorName: user.name,
    body: parsed.data.body,
    createdAt: new Date().toISOString(),
  });
  saveAndRevalidate();
  return { ok: true, message: "Aviso publicado." };
}

/**
 * Elimina un aviso de una clase del profesor.
 *
 * @backend teacher.deleteAnnouncement
 */
export async function deleteAnnouncement(classId: string, announcementId: string): Promise<ActionState> {
  const user = await requireRole("profesor");
  if (!getTaughtGroup(user.code, classId)) return { error: "La clase no existe o no es tuya." };
  const db = getDb();
  const before = db.announcements.length;
  db.announcements = db.announcements.filter((a) => !(a.id === announcementId && a.classId === classId));
  if (db.announcements.length === before) return { error: "El aviso no existe." };
  saveAndRevalidate();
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
  templateIds: z.array(z.string().refine((id) => id in TEMPLATE_FILES, "Plantilla desconocida.")),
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
 * Reglas:
 *  - La suma de ponderaciones de cada grupo no puede pasar de 100 %.
 *  - No se puede cambiar la modalidad de una actividad que ya tiene entregas.
 *  - El material subido se guarda por grupo, para que el control de acceso
 *    de `/api/archivos` lo asocie con la clase correcta.
 *
 * @backend teacher.createTask
 * @backend teacher.updateTask
 */
export async function saveTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("profesor");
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
  const db = getDb();

  // Material nuevo: se descartan entradas vacías (sin archivo elegido).
  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > MAX_SUBMISSION_FILES) {
    return { fieldErrors: { files: [`Puedes adjuntar como máximo ${MAX_SUBMISSION_FILES} archivos.`] } };
  }
  if (files.reduce((sum, f) => sum + f.size, 0) > MAX_SUBMISSION_BYTES) {
    return { fieldErrors: { files: ["El tamaño total de los archivos no puede superar 5 MB."] } };
  }

  // Todos los grupos deben ser del profesor.
  const groups = data.classIds.map((id) => getTaughtGroup(user.code, id));
  if (groups.some((g) => !g)) return { error: "Alguno de los grupos no existe o no es tuyo." };

  // Al editar: la tarea debe existir en el (único) grupo indicado.
  const existing = data.taskId ? db.tasks.find((t) => t.id === data.taskId && t.classId === data.classIds[0]) : undefined;
  if (data.taskId && (!existing || data.classIds.length !== 1)) return { error: "La actividad no existe." };

  // Regla de ponderaciones por grupo (sin contar la propia tarea al editar).
  for (const group of groups as ClassGroup[]) {
    const committed = db.tasks
      .filter((t) => t.classId === group.id && t.id !== data.taskId)
      .reduce((sum, t) => sum + t.weight, 0);
    if (committed + data.weight > 100) {
      return {
        fieldErrors: {
          weight: [`En el grupo ${group.section} (NRC ${group.id}) solo queda ${100 - committed} % por asignar.`],
        },
      };
    }
  }

  const templates = data.templateIds.map(templateAttachment);

  // ---------------------------------------------------------------- Edición
  if (existing) {
    const hasSubmissions = db.submissions.some((s) => s.taskId === existing.id && s.submittedAt !== undefined);
    if (existing.mode !== data.mode && hasSubmissions) {
      return { fieldErrors: { mode: ["No puedes cambiar la modalidad: ya hay entregas de alumnos."] } };
    }
    // Adjuntos subidos que el profesor quitó: se libera su contenido.
    const uploaded = existing.attachments.filter((a) => !(a.id in TEMPLATE_FILES));
    const kept = uploaded.filter((a) => data.keepAttachmentIds.includes(a.id));
    deleteStoredFiles(uploaded.filter((a) => !kept.includes(a)));
    const newFiles = await storeUploadedFiles(files, { ownerCode: user.code, classId: existing.classId, kind: "material" });

    Object.assign(existing, {
      title: data.title,
      description: data.description,
      mode: data.mode,
      category: data.category,
      weight: data.weight,
      dueAt: data.dueAt,
      attachments: [...templates, ...kept, ...newFiles],
    } satisfies Partial<Task>);

    saveAndRevalidate();
    redirect(`/profesor/clases/${existing.classId}/tareas/${existing.id}`);
  }

  // ---------------------------------------------------------------- Creación (uno o varios grupos)
  const now = new Date().toISOString();
  const created: Task[] = [];
  for (const group of groups as ClassGroup[]) {
    const uploaded: FileAttachment[] = await storeUploadedFiles(files, { ownerCode: user.code, classId: group.id, kind: "material" });
    const task: Task = {
      id: nextId(`${group.id}-t`),
      classId: group.id,
      title: data.title,
      description: data.description,
      mode: data.mode,
      category: data.category,
      weight: data.weight,
      dueAt: data.dueAt,
      createdAt: now,
      attachments: [...templates, ...uploaded],
    };
    db.tasks.push(task);
    created.push(task);

    // Aviso automático en el tablón, como hace Classroom al publicar trabajo.
    if (data.announce) {
      db.announcements.push({
        id: nextId("aviso"),
        classId: group.id,
        authorName: user.name,
        body: `Nueva actividad publicada: «${task.title}» (${task.category}, ${task.weight} %). Revisa los detalles en Trabajo de clase.`,
        createdAt: now,
      });
    }
  }

  saveAndRevalidate();
  // Con un solo grupo se abre la actividad; con varios, el listado general.
  redirect(created.length === 1 ? `/profesor/clases/${created[0].classId}/tareas/${created[0].id}` : "/profesor/tareas");
}

/**
 * Elimina una actividad junto con sus entregas, calificaciones y archivos.
 *
 * @backend teacher.deleteTask
 */
export async function deleteTask(classId: string, taskId: string): Promise<ActionState> {
  const user = await requireRole("profesor");
  if (!getTaughtGroup(user.code, classId)) return { error: "La clase no existe o no es tuya." };
  const db = getDb();
  const task = db.tasks.find((t) => t.id === taskId && t.classId === classId);
  if (!task) return { error: "La actividad no existe." };

  // Se libera el material subido y los archivos de las entregas.
  deleteStoredFiles(task.attachments.filter((a) => !(a.id in TEMPLATE_FILES)));
  const subs = db.submissions.filter((s) => s.taskId === taskId);
  subs.forEach((s) => deleteStoredFiles(s.files));

  db.tasks = db.tasks.filter((t) => t.id !== taskId);
  db.submissions = db.submissions.filter((s) => s.taskId !== taskId);
  saveAndRevalidate();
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
 * Por cada alumno inscrito lee `grade-<código>` y `feedback-<código>`:
 *  - Calificación con valor: se crea o actualiza el registro (las tareas
 *    presenciales no tienen entrega, así que el registro se crea aquí).
 *  - Calificación vacía: si antes tenía calificación, se retira (la entrega
 *    vuelve a "en revisión"); si no hubo entrega, se borra el registro.
 * Solo se toca `gradedAt` en los alumnos cuya calificación o comentario cambió.
 *
 * @backend teacher.grade
 */
export async function gradeTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("profesor");
  const classId = String(formData.get("classId") ?? "");
  const taskId = String(formData.get("taskId") ?? "");
  const group = getTaughtGroup(user.code, classId);
  const db = getDb();
  if (!group || !db.tasks.some((t) => t.id === taskId && t.classId === classId)) {
    return { error: "La actividad no existe." };
  }

  // Primero se valida todo; si hay un error no se guarda nada.
  const fieldErrors: Record<string, string[]> = {};
  const entries = group.studentCodes.map((code) => {
    const grade = gradeSchema.safeParse(String(formData.get(`grade-${code}`) ?? ""));
    const feedback = String(formData.get(`feedback-${code}`) ?? "").trim().slice(0, 500);
    if (!grade.success) fieldErrors[code] = [grade.error.issues[0].message];
    return { code, grade: grade.success && grade.data !== "" ? Number(grade.data) : undefined, feedback };
  });
  if (Object.keys(fieldErrors).length > 0) return { error: "Hay calificaciones inválidas.", fieldErrors };

  const now = new Date().toISOString();
  let changed = 0;
  for (const { code, grade, feedback } of entries) {
    const sub = db.submissions.find((s) => s.taskId === taskId && s.studentCode === code);
    if (grade === undefined) {
      if (sub?.grade === undefined) continue; // Nada que retirar.
      changed++;
      if (sub.submittedAt) {
        delete sub.grade;
        delete sub.feedback;
        delete sub.gradedAt;
      } else {
        db.submissions = db.submissions.filter((s) => s !== sub);
      }
      continue;
    }
    if (sub && sub.grade === grade && (sub.feedback ?? "") === feedback) continue; // Sin cambios.
    changed++;
    if (sub) {
      Object.assign(sub, { grade, feedback: feedback || undefined, gradedAt: now });
    } else {
      db.submissions.push({ taskId, studentCode: code, files: [], grade, feedback: feedback || undefined, gradedAt: now });
    }
  }

  saveAndRevalidate();
  return {
    ok: true,
    message: changed === 0 ? "No había cambios que guardar." : `${changed} ${changed === 1 ? "calificación actualizada" : "calificaciones actualizadas"}.`,
  };
}
