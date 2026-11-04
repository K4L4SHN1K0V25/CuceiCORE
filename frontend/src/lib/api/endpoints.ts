/**
 * Catálogo de endpoints de la API del backend (FastAPI) que corresponde a
 * cada lectura y escritura del frontend.
 *
 * Cada función del frontend que lee o escribe datos lleva en su JSDoc la etiqueta
 * `@backend <id>` con el id de este catálogo. Así, para conectar el backend:
 *  1. Se busca la etiqueta (`grep -rn "@backend admin.cases" src`).
 *  2. Se reemplaza el cuerpo de la función por `apiRequest("admin.cases", …)`
 *     (`lib/api/client.ts`), conservando su firma y el tipo que devuelve.
 * El script `npm run backend:map` valida que todas las funciones de datos
 * tengan su etiqueta y genera la tabla de correspondencias de `docs/PropuestaBACKEND.md`.
 *
 * Convenciones del contrato (detalle en `docs/PropuestaBACKEND.md`):
 *  - Prefijo `/api/v1`, JSON en camelCase y fechas ISO 8601 en UTC.
 *  - Autenticación `Authorization: Bearer <token>`; `/me/*` y `/teaching/*`
 *    se resuelven con el usuario del token (nunca con un código enviado).
 *  - `request` y `response` nombran tipos de `src/types` o de los servicios.
 *
 * Este archivo no importa nada con alias (`@/`) para que el script de mapeo
 * pueda cargarlo directamente con Node.
 */
import type { Role } from "../../types/roles";

/** Método HTTP de un endpoint. */
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** Definición de un endpoint del contrato. */
export interface EndpointDef {
  method: HttpMethod;
  /** Ruta relativa a `/api/v1`, con parámetros entre llaves: `/me/requests/{id}`. */
  path: string;
  /** Roles que pueden llamarlo; `"publico"` = sin sesión. */
  roles: Role[] | "publico";
  /** Qué hace, en una línea. */
  summary: string;
  /** Cuerpo o parámetros de consulta que recibe (nombre de tipo o descripción). */
  request?: string;
  /** Lo que devuelve (nombre de tipo o descripción). */
  response: string;
}

const ALL_ROLES: Role[] = ["alumno", "profesor", "admin"];

/** Catálogo completo, agrupado por área. El id es `<área>.<acción>`. */
export const API_ENDPOINTS = {
  // ------------------------------------------------------------ Autenticación
  "auth.login": {
    method: "POST", path: "/auth/login", roles: "publico",
    summary: "Valida código de 9 dígitos y contraseña; emite el token de sesión.",
    request: "{ code: string, password: string }",
    response: "{ accessToken: string, expiresIn: number, user: User }",
  },
  "auth.me": {
    method: "GET", path: "/auth/me", roles: ALL_ROLES,
    summary: "Usuario del token (nombre, correo, roles, área).",
    response: "User",
  },
  "auth.logout": {
    method: "POST", path: "/auth/logout", roles: ALL_ROLES,
    summary: "Revoca el token actual.",
    response: "204 sin contenido",
  },
  "auth.contact": {
    method: "GET", path: "/auth/contact", roles: ALL_ROLES,
    summary: "Correo institucional (solo lectura), correo alterno y teléfonos.",
    response: "ContactInfo",
  },
  "auth.updateContact": {
    method: "PUT", path: "/auth/contact", roles: ALL_ROLES,
    summary: "Actualiza correo alterno y teléfonos (vacío = sin dato).",
    request: "{ altEmail: string, homePhone: string, mobilePhone: string }",
    response: "ContactInfo",
  },
  "auth.changePassword": {
    method: "POST", path: "/auth/password", roles: ALL_ROLES,
    summary: "Cambia la contraseña (exige la actual) y cierra las demás sesiones.",
    request: "{ currentPassword: string, newPassword: string }",
    response: "204 sin contenido",
  },

  "auth.notifications": {
    method: "GET", path: "/auth/notifications", roles: ALL_ROLES,
    summary: "Avisos recientes de la persona (grupo asignado, propuesta, turno, invitación) y cuántos faltan por leer.",
    response: "NotificationsView",
  },
  "auth.readNotifications": {
    method: "POST", path: "/auth/notifications/read", roles: ALL_ROLES,
    summary: "Marca como leídos todos los avisos.",
    response: "204 sin contenido",
  },

  // ------------------------------------------------------------ Correo interno
  "mail.list": {
    method: "GET", path: "/mail", roles: ALL_ROLES,
    summary: "Correos recibidos o enviados de la persona (100 más recientes).",
    request: "?folder=inbox|sent",
    response: "MailItem[]",
  },
  "mail.people": {
    method: "GET", path: "/mail/people", roles: ALL_ROLES,
    summary: "Personas a las que se puede escribir (cuentas activas, sin la propia).",
    response: "MailPerson[]",
  },
  "mail.send": {
    method: "POST", path: "/mail", roles: ALL_ROLES,
    summary: "Envía un correo de 1 a N personas.",
    request: "multipart: to (repetido), subject, body, files (0-5, 5 MB en total)",
    response: "{ recipients: number }",
  },
  "mail.detail": {
    method: "GET", path: "/mail/{mailId}", roles: ALL_ROLES,
    summary: "Correo completo (404 si no es de la persona).",
    response: "MailDetail",
  },
  "mail.read": {
    method: "POST", path: "/mail/{mailId}/read", roles: ALL_ROLES,
    summary: "Marca como leído un correo recibido.",
    response: "204 sin contenido",
  },
  "mail.file": {
    method: "GET", path: "/mail/{mailId}/files/{index}", roles: ALL_ROLES,
    summary: "Descarga un adjunto (solo remitente y destinatario; 404 en otro caso).",
    response: "Binario con Content-Disposition: attachment",
  },

  // ------------------------------------------------------------ Catálogos
  "catalog.calendar": {
    method: "GET", path: "/catalog/calendar/current", roles: ALL_ROLES,
    summary: "Calendario escolar en curso con sus fechas de inicio y fin.",
    response: "{ calendar: string, startsOn: string, endsOn: string }  // p. ej. \"2026B\", \"2026-08-17\"",
  },
  "catalog.curriculum": {
    method: "GET", path: "/catalog/curriculum", roles: ALL_ROLES,
    summary: "Malla curricular de Ingeniería en Computación.",
    response: "{ courses: Course[], totalRequiredCredits: number }",
  },
  "catalog.offering": {
    method: "GET", path: "/catalog/offering", roles: ALL_ROLES,
    summary: "Grupos ofertados de una materia con lugares restantes.",
    request: "?courseKey=CC504",
    response: "OfferedGroup[]  // seats = lugares restantes",
  },
  "catalog.templates": {
    method: "GET", path: "/catalog/templates", roles: ALL_ROLES,
    summary: "Plantillas institucionales de documentos.",
    response: "FileAttachment[]",
  },
  "catalog.staff": {
    method: "GET", path: "/catalog/staff", roles: ["admin"],
    summary: "Personal administrativo que puede atender casos.",
    response: "StaffMember[]",
  },
  "students.directory": {
    method: "GET", path: "/students", roles: ["profesor", "admin"],
    summary: "Directorio de alumnos (código y nombre).",
    request: "?q=texto (opcional)",
    response: "StudentSummary[]",
  },

  // ------------------------------------------------------------ Archivos
  "files.download": {
    method: "GET", path: "/files/{fileId}", roles: ALL_ROLES,
    summary: "Descarga de plantillas, material y entregas con control de acceso (404 si no hay permiso).",
    response: "Binario con Content-Disposition: attachment",
  },

  // ------------------------------------------------------------ Alumno (usuario del token)
  "student.profile": {
    method: "GET", path: "/me/profile", roles: ["alumno"],
    summary: "Perfil escolar: semestre, ingreso, situación y tutor.",
    response: "StudentProfile",
  },
  "student.kardex": {
    method: "GET", path: "/me/kardex", roles: ["alumno"],
    summary: "Historial académico (todas las calificaciones de calendarios concluidos).",
    response: "KardexEntry[]",
  },
  "student.curriculum": {
    method: "GET", path: "/me/curriculum", roles: ["alumno"],
    summary: "Estado de cada materia de la malla para el alumno.",
    response: "{ semester: number, courses: CurriculumCourseView[] }[]",
  },
  "student.classes": {
    method: "GET", path: "/me/classes", roles: ["alumno"],
    summary: "Clases inscritas con su resumen de calificación y tareas pendientes.",
    response: "StudentClassView[]",
  },
  "student.class": {
    method: "GET", path: "/me/classes/{classId}", roles: ["alumno"],
    summary: "Aula virtual: resumen, tareas, avisos y tamaño del grupo.",
    response: "StudentClassView & { tasks: StudentTaskView[], announcements: Announcement[], studentCount: number }",
  },
  "student.tasks": {
    method: "GET", path: "/me/tasks", roles: ["alumno"],
    summary: "Tareas de todas sus clases con su entrega y estado.",
    response: "StudentTaskView[]",
  },
  "student.task": {
    method: "GET", path: "/me/classes/{classId}/tasks/{taskId}", roles: ["alumno"],
    summary: "Una tarea con su entrega y estado.",
    response: "StudentTaskView",
  },
  "student.schedule": {
    method: "GET", path: "/me/schedule", roles: ["alumno"],
    summary: "Sesiones semanales de sus grupos.",
    response: "ScheduleEntry[]",
  },
  "student.submit": {
    method: "POST", path: "/me/classes/{classId}/tasks/{taskId}/submission", roles: ["alumno"],
    summary: "Entrega una tarea en línea (1 a 5 archivos, 5 MB en total).",
    request: "multipart/form-data: files[], comment?",
    response: "Submission (201)",
  },
  "student.unsubmit": {
    method: "DELETE", path: "/me/classes/{classId}/tasks/{taskId}/submission", roles: ["alumno"],
    summary: "Anula una entrega aún no calificada y libera sus archivos.",
    response: "204 sin contenido",
  },
  "student.requests": {
    method: "GET", path: "/me/requests", roles: ["alumno"],
    summary: "Solicitudes de trámites del alumno, más recientes primero.",
    response: "StudentRequest[]",
  },
  "student.request": {
    method: "GET", path: "/me/requests/{requestId}", roles: ["alumno"],
    summary: "Una solicitud con su historial.",
    response: "StudentRequest",
  },
  "student.createRequest": {
    method: "POST", path: "/me/requests", roles: ["alumno"],
    summary: "Crea una solicitud: un documento, una aclaración, un alta o una baja.",
    request: "RequestDetails (sin credencial)",
    response: "StudentRequest (201)",
  },
  "student.createDocuments": {
    method: "POST", path: "/me/requests/documents", roles: ["alumno"],
    summary: "Varios documentos a la vez (una solicitud por documento, como el carrito de SIATCE).",
    request: "{ items: { type: DocumentType, copies: number }[], purpose: string, format: DeliveryFormat }",
    response: "StudentRequest[] (201)",
  },
  "student.createCredential": {
    method: "POST", path: "/me/requests/credential", roles: ["alumno"],
    summary: "Solicitud de credencial con foto, firma e identificación.",
    request: "multipart/form-data: photo, signature, idCard (un archivo cada uno, 2 MB máx.)",
    response: "StudentRequest (201)",
  },
  "student.receipt": {
    method: "GET", path: "/me/requests/{requestId}/receipt", roles: ["alumno"],
    summary: "Comprobante de trámite (PDF): folio, referencia de pago, estado y respuesta.",
    response: "application/pdf",
  },
  "student.cancelRequest": {
    method: "POST", path: "/me/requests/{requestId}/cancel", roles: ["alumno"],
    summary: "Cancela una solicitud que sigue en estado \"enviada\".",
    response: "StudentRequest",
  },
  "student.document": {
    method: "GET", path: "/me/requests/{requestId}/document", roles: ["alumno"],
    summary: "Documento oficial de una constancia o kardex aprobado (PDF firmado). Las copias certificadas no tienen.",
    response: "application/pdf",
  },
  "student.altaOptions": {
    method: "GET", path: "/me/enrollment-options/alta", roles: ["alumno"],
    summary: "Materias disponibles para alta con sus grupos, cupo y traslapes.",
    response: "{ course: Course, groups: AltaGroupOption[] }[]",
  },
  "student.bajaOptions": {
    method: "GET", path: "/me/enrollment-options/baja", roles: ["alumno"],
    summary: "Grupos inscritos que se pueden dar de baja.",
    response: "{ group: ClassGroup, course: Course }[]",
  },
  "student.tutor": {
    method: "GET", path: "/me/tutor", roles: ["alumno"],
    summary: "Tutor asignado, temas de tutoría y mensajes enviados con sus respuestas.",
    response: "TutorView",
  },
  "student.sendTutorMessage": {
    method: "POST", path: "/me/tutor/messages", roles: ["alumno"],
    summary: "Mensaje al tutor: se registra como caso de tutorías (canal \"alumno\").",
    request: "{ topic: string, title: string, description: string }",
    response: "{ id: string } (201)",
  },

  "public.news": {
    method: "GET", path: "/public/news", roles: "publico",
    summary: "Noticias publicadas del carrusel del inicio de sesión.",
    response: "NewsItem[]",
  },
  "catalog.requestTypes": {
    method: "GET", path: "/catalog/request-types", roles: ALL_ROLES,
    summary: "Catálogo de trámites: título, descripción, costo, plazo, área y si está habilitado.",
    response: "RequestTypeInfo[]",
  },
  "catalog.caseTopics": {
    method: "GET", path: "/catalog/case-topics", roles: ["admin"],
    summary: "Temas habilitados de casos por área.",
    response: "Record<CaseCategory, string[]>",
  },
  "admin.news": {
    method: "GET", path: "/admin/news", roles: ["admin"],
    summary: "Todas las noticias, incluidas las ocultas.",
    response: "NewsItem[]",
  },
  "admin.createNews": {
    method: "POST", path: "/admin/news", roles: ["admin"],
    summary: "Publica una noticia.",
    request: "{ section, title, summary, href }",
    response: "NewsItem (201)",
  },
  "admin.publishNews": {
    method: "PATCH", path: "/admin/news/{newsId}", roles: ["admin"],
    summary: "Oculta una noticia o la vuelve a publicar.",
    request: "{ isPublished: boolean }",
    response: "NewsItem",
  },
  "admin.deleteNews": {
    method: "DELETE", path: "/admin/news/{newsId}", roles: ["admin"],
    summary: "Borra una noticia.",
    response: "204 sin contenido",
  },
  "student.standing": {
    method: "GET", path: "/me/standing", roles: ["alumno"],
    summary: "Situación escolar, materias adeudadas, qué artículo puede pedir e historial de cambios.",
    response: "AcademicStanding",
  },
  "student.tuition": {
    method: "GET", path: "/me/tuition", roles: ["alumno"],
    summary: "Orden de pago del calendario en curso y pagos anteriores.",
    response: "TuitionView",
  },
  "student.payTuition": {
    method: "POST", path: "/me/tuition/pay", roles: ["alumno"],
    summary: "Paga la orden en curso (simulado): tarjeta se acredita; transferencia y banco quedan por conciliar.",
    request: "{ method: \"tarjeta\" | \"transferencia\" | \"banco\" }",
    response: "TuitionOrder",
  },
  "student.tuitionReceipt": {
    method: "GET", path: "/me/tuition/{orderId}/receipt", roles: ["alumno"],
    summary: "Orden de pago o comprobante en PDF.",
    response: "PDF",
  },

  "student.registration": {
    method: "GET", path: "/me/registration", roles: ["alumno"],
    summary: "Registro de materias: periodo, turno (promedio o rifa), si puede agendar y la oferta con lugares y choques.",
    response: "RegistrationView",
  },
  "student.register": {
    method: "POST", path: "/me/registration", roles: ["alumno"],
    summary: "Agenda grupos en su turno (todo o nada): lugares liberados, un grupo por materia y sin choques.",
    request: "{ groupIds: string[] }",
    response: "RegistrationView",
  },
  "student.unregister": {
    method: "DELETE", path: "/me/registration/{groupId}", roles: ["alumno"],
    summary: "Suelta un grupo agendado mientras el periodo siga abierto.",
    response: "RegistrationView",
  },
  "student.invitations": {
    method: "GET", path: "/me/invitations", roles: ["alumno"],
    summary: "Aulas recién abiertas de sus grupos a las que aún no se une.",
    response: "ClassInvitation[]",
  },
  "student.acceptInvitation": {
    method: "POST", path: "/me/invitations/{groupId}/accept", roles: ["alumno"],
    summary: "Acepta la invitación: la clase aparece en Mis clases.",
    response: "204 sin contenido",
  },

  // ------------------------------------------------------------ Profesor (usuario del token)
  "teacher.classes": {
    method: "GET", path: "/teaching/classes", roles: ["profesor"],
    summary: "Grupos que imparte con sus indicadores.",
    response: "TeacherClassView[]",
  },
  "teacher.class": {
    method: "GET", path: "/teaching/classes/{classId}", roles: ["profesor"],
    summary: "Aula del grupo: indicadores, actividades, avisos y lista de alumnos.",
    response: "TeacherClassView & { tasks: TeacherTaskView[], announcements: Announcement[], roster: RosterRow[] }",
  },
  "teacher.updateClass": {
    method: "PUT", path: "/teaching/classes/{classId}", roles: ["profesor"],
    summary: "Cambia la portada del aula (color y descripción).",
    request: "{ color, description }",
    response: "ClassGroup",
  },
  "teacher.assignments": {
    method: "GET", path: "/teaching/assignments", roles: ["profesor"],
    summary: "Grupos que le asignó el administrativo con su estado y si ya puede crear el tablón.",
    response: "TeacherAssignmentsView",
  },
  "teacher.acceptAssignment": {
    method: "POST", path: "/teaching/assignments/{groupId}/accept", roles: ["profesor"],
    summary: "Acepta el grupo con su horario actual.",
    response: "204 sin contenido",
  },
  "teacher.propose": {
    method: "POST", path: "/teaching/assignments/{groupId}/proposal", roles: ["profesor"],
    summary: "Propone otro horario para el grupo; lo resuelve el administrativo.",
    request: "{ sessions: ClassSession[], note: string }",
    response: "GroupProposal (201)",
  },
  "teacher.openBoard": {
    method: "POST", path: "/teaching/assignments/{groupId}/board", roles: ["profesor"],
    summary: "Crea el tablón de un grupo aceptado (cerrado el registro) e invita a sus alumnos.",
    request: "{ color, description, welcome }",
    response: "ClassGroup (201)",
  },
  "teacher.postAnnouncement": {
    method: "POST", path: "/teaching/classes/{classId}/announcements", roles: ["profesor"],
    summary: "Publica un aviso en el tablón.",
    request: "{ body: string }",
    response: "Announcement (201)",
  },
  "teacher.deleteAnnouncement": {
    method: "DELETE", path: "/teaching/classes/{classId}/announcements/{announcementId}", roles: ["profesor"],
    summary: "Borra un aviso del tablón.",
    response: "204 sin contenido",
  },
  "teacher.tasks": {
    method: "GET", path: "/teaching/tasks", roles: ["profesor"],
    summary: "Actividades de todos sus grupos con conteos de entregas y calificaciones.",
    request: "?classId=NRC (opcional)",
    response: "TeacherTaskView[]",
  },
  "teacher.task": {
    method: "GET", path: "/teaching/classes/{classId}/tasks/{taskId}", roles: ["profesor"],
    summary: "Actividad con una fila de evaluación por alumno inscrito.",
    response: "{ task: Task, group: ClassGroup, course: Course, rows: GradingRow[] }",
  },
  "teacher.createTask": {
    method: "POST", path: "/teaching/tasks", roles: ["profesor"],
    summary: "Publica una actividad en uno o varios grupos (con material y aviso opcional).",
    request: "multipart/form-data: classIds[], title, description, mode, category, weight, dueAt, templateIds[], files[], announce",
    response: "Task[] (201, una por grupo)",
  },
  "teacher.updateTask": {
    method: "PUT", path: "/teaching/classes/{classId}/tasks/{taskId}", roles: ["profesor"],
    summary: "Edita una actividad (conserva o quita adjuntos y agrega nuevos).",
    request: "multipart/form-data: title, description, mode, category, weight, dueAt, templateIds[], keepAttachmentIds[], files[]",
    response: "Task",
  },
  "teacher.deleteTask": {
    method: "DELETE", path: "/teaching/classes/{classId}/tasks/{taskId}", roles: ["profesor"],
    summary: "Borra una actividad con sus entregas, calificaciones y archivos.",
    response: "204 sin contenido",
  },
  "teacher.grade": {
    method: "PUT", path: "/teaching/classes/{classId}/tasks/{taskId}/grades", roles: ["profesor"],
    summary: "Guarda las calificaciones del grupo en una sola operación (todo o nada).",
    request: "{ grades: { studentCode: string, grade: number | null, feedback: string }[] }",
    response: "{ updated: number }",
  },
  "teacher.reviewQueue": {
    method: "GET", path: "/teaching/review-queue", roles: ["profesor"],
    summary: "Entregas sin calificar de todos sus grupos, las más antiguas primero.",
    response: "ReviewItem[]",
  },
  "teacher.upcoming": {
    method: "GET", path: "/teaching/upcoming", roles: ["profesor"],
    summary: "Actividades que vencen en los próximos días.",
    request: "?days=7",
    response: "UpcomingTaskView[]",
  },
  "teacher.schedule": {
    method: "GET", path: "/teaching/schedule", roles: ["profesor"],
    summary: "Sesiones semanales de sus grupos.",
    response: "ScheduleEntry[]",
  },
  "teacher.gradebook": {
    method: "GET", path: "/teaching/classes/{classId}/gradebook", roles: ["profesor"],
    summary: "Libreta de calificaciones del grupo con promedios.",
    response: "Gradebook",
  },
  "teacher.gradebookCsv": {
    method: "GET", path: "/teaching/classes/{classId}/gradebook.csv", roles: ["profesor"],
    summary: "Libreta en CSV (UTF-8 con BOM).",
    response: "text/csv",
  },
  "teacher.students": {
    method: "GET", path: "/teaching/students", roles: ["profesor"],
    summary: "Alumnos de todos sus grupos con su desempeño (una fila por alumno y grupo).",
    response: "TeacherStudentRow[]",
  },
  "teacher.committedWeights": {
    method: "GET", path: "/teaching/committed-weights", roles: ["profesor"],
    summary: "Ponderación ya usada por grupo (para no pasar de 100 %).",
    request: "?excludeTaskId= (opcional)",
    response: "Record<classId, number>",
  },

  // ------------------------------------------------------------ Administrativo
  "admin.requests": {
    method: "GET", path: "/admin/requests", roles: ["admin"],
    summary: "Todas las solicitudes con datos de seguimiento (plazo en días hábiles).",
    request: "?status=&type=&category=&q=&studentCode= (todos opcionales)",
    response: "AdminRequestView[]",
  },
  "admin.request": {
    method: "GET", path: "/admin/requests/{requestId}", roles: ["admin"],
    summary: "Una solicitud con la validación de alta/baja contra la situación actual.",
    response: "AdminRequestView & { enrollmentCheck: EnrollmentCheck | null }",
  },
  "admin.requestStats": {
    method: "GET", path: "/admin/requests/stats", roles: ["admin"],
    summary: "Conteos por tipo de trámite y tiempo promedio de resolución.",
    response: "RequestTypeStats[]",
  },
  "admin.takeRequest": {
    method: "POST", path: "/admin/requests/{requestId}/take", roles: ["admin"],
    summary: "Pasa una solicitud de \"enviada\" a \"en revisión\".",
    response: "StudentRequest",
  },
  "admin.resolveRequest": {
    method: "POST", path: "/admin/requests/{requestId}/resolve", roles: ["admin"],
    summary: "Aprueba o rechaza; en altas y bajas aplica el movimiento al grupo.",
    request: "{ decision: \"aprobada\" | \"rechazada\", note: string }",
    response: "StudentRequest",
  },
  "admin.studentSnapshot": {
    method: "GET", path: "/admin/students/{studentCode}/snapshot", roles: ["admin"],
    summary: "Expediente resumido del alumno (promedios, créditos, reprobadas).",
    response: "StudentSnapshot",
  },
  "admin.riskAlerts": {
    method: "GET", path: "/admin/risk-alerts", roles: ["admin"],
    summary: "Alumnos con señales de riesgo académico.",
    response: "RiskAlert[]",
  },
  "admin.cases": {
    method: "GET", path: "/admin/cases", roles: ["admin"],
    summary: "Casos de problemáticas en orden de atención.",
    request: "?status=&category=&assigneeCode=&studentCode=&q= (todos opcionales)",
    response: "AdminCaseView[]",
  },
  "admin.case": {
    method: "GET", path: "/admin/cases/{caseId}", roles: ["admin"],
    summary: "Un caso con su bitácora.",
    response: "AdminCaseView",
  },
  "admin.createCase": {
    method: "POST", path: "/admin/cases", roles: ["admin"],
    summary: "Registra un caso nuevo.",
    request: "{ category, topic, title, description, studentCode | null, reportedBy, channel, priority, assigneeCode | null, dueAt | null }",
    response: "SchoolCase (201)",
  },
  "admin.updateCase": {
    method: "PATCH", path: "/admin/cases/{caseId}", roles: ["admin"],
    summary: "Cambia estado, prioridad, responsable o fecha compromiso (cada cambio va a la bitácora).",
    request: "{ status, priority, assigneeCode | null, dueAt | null, resolution }",
    response: "{ case: SchoolCase, changes: number }",
  },
  "admin.addCaseNote": {
    method: "POST", path: "/admin/cases/{caseId}/notes", roles: ["admin"],
    summary: "Agrega una nota de seguimiento a la bitácora.",
    request: "{ body: string }",
    response: "SchoolCase",
  },
  "admin.activity": {
    method: "GET", path: "/admin/activity", roles: ["admin"],
    summary: "Últimos movimientos de solicitudes y casos.",
    request: "?limit=8",
    response: "ActivityItem[]",
  },

  // ------------------------------------------------------------ Administrativo: oferta y registro
  "admin.groups": {
    method: "GET", path: "/admin/groups", roles: ["admin"],
    summary: "Oferta del calendario: grupos con profesor, cupo, lugares liberados, estado y propuestas.",
    response: "AdminGroupView[]",
  },
  "admin.professors": {
    method: "GET", path: "/admin/professors", roles: ["admin"],
    summary: "Profesores que se pueden asignar.",
    response: "ProfessorOption[]",
  },
  "admin.createGroups": {
    method: "POST", path: "/admin/groups", roles: ["admin"],
    summary: "Crea uno o varios grupos (todo o nada) sin choques de profesor ni de aula; avisa a cada profesor.",
    request: "{ groups: { courseKey, section, capacity, professorCode, sessions: ClassSession[] }[] }",
    response: "ClassGroup[] (201)",
  },
  "admin.updateGroup": {
    method: "PUT", path: "/admin/groups/{groupId}", roles: ["admin"],
    summary: "Edita sección, cupo, profesor u horario; si cambian profesor u horario, vuelve a pedir su aceptación.",
    request: "{ courseKey, section, capacity, professorCode, sessions: ClassSession[] }",
    response: "ClassGroup",
  },
  "admin.deleteGroup": {
    method: "DELETE", path: "/admin/groups/{groupId}", roles: ["admin"],
    summary: "Borra un grupo sin alumnos ni actividades.",
    response: "204 sin contenido",
  },
  "admin.resolveProposal": {
    method: "POST", path: "/admin/groups/{groupId}/proposal", roles: ["admin"],
    summary: "Acepta (el grupo toma el horario) o rechaza (con motivo) la propuesta del profesor.",
    request: "{ decision: \"aceptada\" | \"rechazada\", response: string }",
    response: "GroupProposal",
  },
  "admin.standing": {
    method: "GET", path: "/admin/standing", roles: ["admin"],
    summary: "Alumnos que adeudan materias o no están activos, con los cambios que admiten.",
    response: "StandingRow[]",
  },
  "admin.changeStanding": {
    method: "POST", path: "/admin/standing/{code}", roles: ["admin"],
    summary: "Cambia directamente la situación escolar de un alumno, con motivo.",
    request: "{ status: StudentStatus, note: string }",
    response: "{ code, status }",
  },
  "admin.tuition": {
    method: "GET", path: "/admin/tuition", roles: ["admin"],
    summary: "Importes, totales y órdenes del calendario. Filtros: status, q.",
    response: "AdminTuitionView",
  },
  "admin.saveTuitionPeriod": {
    method: "PUT", path: "/admin/tuition/period", roles: ["admin"],
    summary: "Guarda importes y fecha límite; las órdenes sin pagar los toman.",
    request: "{ tuitionAmount, hologramAmount, dueOn }",
    response: "204 sin contenido",
  },
  "admin.generateTuition": {
    method: "POST", path: "/admin/tuition/generate", roles: ["admin"],
    summary: "Emite la orden de cada alumno vigente que aún no la tiene.",
    response: "{ created: number }",
  },
  "admin.tuitionAction": {
    method: "POST", path: "/admin/tuition/orders/{orderId}/action", roles: ["admin"],
    summary: "Concilia o registra un pago, rechaza un pago reportado, da prórroga o condona.",
    request: "{ action: \"confirm\" | \"reject\" | \"extend\" | \"waive\", note?, dueOn? }",
    response: "TuitionOrder",
  },
  "admin.registration": {
    method: "GET", path: "/admin/registration", roles: ["admin"],
    summary: "Periodos de registro con sus lugares y la lista de turnos.",
    response: "AdminRegistrationView",
  },
  "admin.createWindow": {
    method: "POST", path: "/admin/registration/windows", roles: ["admin"],
    summary: "Programa un periodo de registro con los lugares que libera de cada grupo.",
    request: "{ label, opensAt, closesAt, releases: { groupId, seats }[] }",
    response: "RegistrationWindowView (201)",
  },
  "admin.updateWindow": {
    method: "PUT", path: "/admin/registration/windows/{windowId}", roles: ["admin"],
    summary: "Edita un periodo que aún no cierra.",
    request: "{ label, opensAt, closesAt, releases: { groupId, seats }[] }",
    response: "RegistrationWindowView",
  },
  "admin.deleteWindow": {
    method: "DELETE", path: "/admin/registration/windows/{windowId}", roles: ["admin"],
    summary: "Borra un periodo que aún no abre.",
    response: "204 sin contenido",
  },
  "admin.closeWindow": {
    method: "POST", path: "/admin/registration/windows/{windowId}/close", roles: ["admin"],
    summary: "Cierra ahora un periodo abierto.",
    response: "RegistrationWindowView",
  },
  "admin.generateTurns": {
    method: "POST", path: "/admin/registration/turns", roles: ["admin"],
    summary: "Genera los turnos: por promedio general y, sin promedio (primer semestre), por rifa.",
    request: "{ startsAt, batchSize, intervalMinutes, reshuffle }",
    response: "AdminRegistrationView",
  },
} as const satisfies Record<string, EndpointDef>;

/** Id de un endpoint del catálogo (p. ej. "admin.cases"). */
export type EndpointId = keyof typeof API_ENDPOINTS;

/** Versión y prefijo común de la API. */
export const API_PREFIX = "/api/v1";

/**
 * Construye la ruta de un endpoint sustituyendo sus parámetros:
 * `buildPath("student.request", { requestId: "TR-2026-00018" })` →
 * "/api/v1/me/requests/TR-2026-00018". Codifica cada valor para la URL.
 */
export function buildPath(id: EndpointId, params: Record<string, string> = {}): string {
  const path = API_ENDPOINTS[id].path.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = params[name];
    if (value === undefined) throw new Error(`Falta el parámetro "${name}" para ${id}`);
    return encodeURIComponent(value);
  });
  return `${API_PREFIX}${path}`;
}
