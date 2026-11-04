# PropuestaBACKEND.md — Contrato y contexto para el backend de CuceiCORE

> **Para quién es:** el equipo que construirá el backend en **FastAPI + PostgreSQL**.
> **Qué contiene:** cómo está hecho el frontend por dentro, el contrato completo de la API (89 endpoints con sus payloads y reglas de negocio), la referencia al modelo de datos (PostgreSQL, en `PropuestaBASEDATOS.md`) y los pasos para sustituir los datos simulados por peticiones reales sin tocar la interfaz.
>
> Documentos relacionados: `README.md` (alcance y módulos) y `frontend/src/lib/api/endpoints.ts` (catálogo de endpoints en código, **fuente de verdad** de métodos y rutas).

## Estado: implementado (Fase 8)

La API está construida en `backend/app` y el frontend ya la usa. Lo que sigue en este documento es el contrato vigente; la API lo cumple con estas precisiones:

| Tema | Cómo quedó |
|---|---|
| Código | `backend/app/api/` (rutas), `services/` (reglas y vistas), `core/` (JWT, dependencias, errores, fechas, archivos), `schemas/` (entradas). Comprobado: método y ruta de los 89 endpoints coinciden con `endpoints.ts`. |
| Token (§4.2) | HS256 con el `SESSION_SECRET` compartido. Claims `sub`, `roles` (principal primero), `iat`, `exp` (8 h) y `jti`, registrado en `core.auth_sessions`; el logout lo revoca. |
| Login | Argon2id, bitácora `core.login_attempts` y `429` tras 5 intentos fallidos del mismo código en 15 min. |
| Documento oficial | Al aprobar una constancia o un kardex se genera el PDF y se guarda en `lms.files` (kind `documento`). `StudentRequest` incluye además `documentFileId` (opcional) para descargarlo por `/api/archivos/[id]`. |
| `admin.request` | Incluye `enrollmentCheck`; el frontend ya no lo calcula por su cuenta. |
| `catalog.offering` | Implementado, pero el frontend lo usa solo a través de `student.altaOptions` (que ya trae la oferta). |
| Oferta y registro (Fase 10) | El administrativo crea los grupos (`/admin/groups`), el profesor acepta o propone horario (`/teaching/assignments`), el administrativo programa periodos y turnos (`/admin/registration`) y el alumno agenda en su turno (`/me/registration`). Cerrado el registro, el profesor crea el tablón y el alumno acepta la invitación (`/me/invitations`). Detalle en §6.7. |
| Artículos y colegiatura (Fase 11) | El alumno pide los artículos 33, 34 y 35 y paga su orden de colegiatura (`/me/standing`, `/me/tuition`); el administrativo resuelve, aplica bajas, concilia, prorroga y condona (`/admin/standing`, `/admin/tuition`). Detalle en §6.8. |
| Archivos | Disco local (volumen `backend-files`) detrás de `core/storage.py`; en serverless se sustituye por un almacenamiento de objetos. |
| Pruebas | `frontend/scripts/e2e/flujos.mjs` 112/112 contra la API y `backend/tests` (pytest 33/33). |

## Puntos a tomar en cuenta

Resumen de lo que dejó preparado la Fase 6 del frontend para conectar el backend.

**1. Dónde se conecta el backend en el código**
- Cada función que lee o escribe datos simulados lleva una etiqueta `@backend <endpoint>`. Son 70 etiquetas en servicios, Server Actions, Route Handlers y catálogos. Para encontrarlas: `grep -rn "@backend" frontend/src`.
- `frontend/src/lib/api/endpoints.ts` es el catálogo con los **89 endpoints**: método, ruta, roles, request y response. Es la referencia única del contrato.
- `frontend/src/lib/api/client.ts` es el cliente HTTP listo para usarse: token Bearer tomado de la cookie, JSON o archivos, y errores convertidos al formato de los formularios. Hoy ninguna página lo llama.
- `npm run backend:map` falla si alguna función de datos queda sin etiqueta o usa un endpoint que no existe. `npm run backend:map:md` genera la tabla de correspondencias (§7).

**2. Este documento (`PropuestaBACKEND.md`)**: la arquitectura, un ejemplo de cómo sustituir el mock, las convenciones y el formato de errores, y la autenticación. Incluye:
- La referencia al **modelo de datos en PostgreSQL** (§5 → `PropuestaBASEDATOS.md`).
- Todos los endpoints con ejemplos de payload y las **reglas de negocio** que el backend debe aplicar (§6).
- Las fórmulas de cálculo, para que los tres portales muestren las mismas cifras (§8), y el orden recomendado para conectar (§10).

**Una decisión queda para el backend** (§4.2): el proxy de Next verifica el token sin llamar a FastAPI. Por eso FastAPI debe firmar con el mismo secreto (HS256, compatible con el código actual) o con RS256, que requiere un ajuste pequeño en el frontend.

**3. Validación de flujos:** `frontend/scripts/e2e/flujos.mjs` inicia sesión con el formulario real y recorre los flujos entre los tres portales (§9):
- Trámite de documento: solicitar, tomar, aprobar y ver el documento; también rechazo y cancelación.
- Alta y baja, con su efecto en el horario del alumno y en la lista del profesor.
- Aula virtual: clase, actividad, entrega, calificación, alerta de riesgo y caso resuelto.

Como pasa por la interfaz, la misma prueba servirá cuando el backend esté conectado.

**4. Revisión final y Docker**
- Se revisaron los comentarios de 150 archivos: se agregaron los que faltaban y se corrigieron los desactualizados.
- Se quitó `sharp` del build: la app no usa `next/image` y eso ahorra unos 19 MB (imagen de 303 → 274 MB).
- Se quitaron npm, yarn y corepack de la imagen final. No reduce el tamaño (las capas se suman), pero deja menos herramientas dentro del contenedor.
- Se agregó `/api/health` con su `HEALTHCHECK`, la etapa y el servicio `e2e` (perfil `test`) y la variable `BACKEND_API_URL`.

**Datos de prueba:** viven en `backend/db/seed/mock-data.json` y los carga el seed en PostgreSQL (volumen `pg-data`).

---

## 1. Arquitectura objetivo

```
Navegador ──► Next.js (servidor)                    ──► FastAPI /api/v1        ──► PostgreSQL
              · Server Components (lecturas)             · Pydantic (validación)      · PropuestaBASEDATOS
              · Server Actions (escrituras)              · reglas de negocio (§6)
              · Cookie httpOnly con el token             · emisión y validación JWT
              · lib/api/client.ts (fetch + Bearer)       · almacenamiento de archivos ──► Blob storage
```

- **El navegador nunca llama a FastAPI directamente.** Todas las peticiones salen del servidor de Next.js (Server Components, Server Actions y Route Handlers) con `lib/api/client.ts`. Así el token vive solo en una cookie `httpOnly` y FastAPI no necesita CORS para el navegador.
- **El frontend no tiene lógica de persistencia.** Los datos viven en PostgreSQL y se piden a la API; cada función que los toca tiene la etiqueta `@backend <endpoint>`.
- **Despliegue:** FastAPI puede ir a Vercel como Serverless Functions. En ese caso los archivos **no** pueden guardarse en disco: usar un almacenamiento de objetos (Vercel Blob, Supabase Storage o S3) y guardar en PostgreSQL solo los metadatos (`lms.files`). Con PostgreSQL desde funciones serverless se usa SQLAlchemy + psycopg 3 **sin pool propio** (`DB_POOL=null` → `NullPool`) apuntando al *pooler* del proveedor (Neon: host `-pooler`; Supabase: puerto 6543, modo transacción); ver `backend/app/db/session.py`.

---

## 2. Cómo está preparado el frontend

### 2.1 Piezas del mapeo

| Pieza | Ubicación | Para qué sirve |
|---|---|---|
| Etiquetas `@backend <id>` | JSDoc de servicios, Server Actions, Route Handlers y constantes de catálogo | Marcan el lugar **exacto** donde se sustituye el mock por una petición. `@backend local` = cálculo sin endpoint. |
| Catálogo de endpoints | `frontend/src/lib/api/endpoints.ts` (`API_ENDPOINTS`, `buildPath`) | Método, ruta, roles, request y response de cada endpoint. |
| Cliente HTTP | `frontend/src/lib/api/client.ts` (`apiRequest`, `ApiError`, `toActionState`) | URL base (`BACKEND_API_URL`), token `Bearer` desde la cookie, JSON o multipart, errores → `ActionState` de los formularios. Hoy no lo llama ninguna página. |
| Validador del mapa | `frontend/scripts/backend-map.mjs` | `npm run backend:map` valida que ninguna función de datos quede sin etiqueta; `npm run backend:map:md` genera la tabla de §7. |
| Prueba de flujos | `frontend/scripts/e2e/flujos.mjs` | 112 comprobaciones de los flujos entre portales a través de la interfaz real (§9). |
| Estado del frontend | `GET /api/health` | Responde `dataSource: "api"` y la URL de la API en uso. |

Buscar todos los puntos de conexión:

```bash
grep -rn "@backend" frontend/src          # todos
grep -rn "@backend admin\." frontend/src  # solo los del portal administrativo
```

### 2.2 Capas del frontend

| Capa | Archivos | Qué hace hoy | Qué hará con backend |
|---|---|---|---|
| Servicios de lectura | `src/services/{student,teacher,admin}.ts` | Leen `getDb()` y semillas; arman "vistas" (promedios, estados, conteos). | Llaman a `apiRequest(<id>)` y devuelven el mismo tipo. |
| Server Actions | `src/lib/actions/{student,teacher,admin}.ts`, `src/lib/auth/actions.ts` | `requireRole` → Zod → reglas → escriben en `getDb()` → `revalidatePath`. | `requireRole` → Zod (validación rápida en la UI) → `apiRequest` → `revalidatePath`. **Las reglas de negocio pasan al backend.** |
| Route Handlers | `src/app/api/archivos/[id]`, `src/app/api/profesor/calificaciones/[classId]`, `src/app/api/health` | Sirven archivos y CSV desde memoria. | Hacen de proxy del binario de `files.download` y `teacher.gradebookCsv`. |
| Sesión | `src/lib/auth/{session-token,session,dal}.ts`, `src/proxy.ts` | El frontend firma su propio JWT con `SESSION_SECRET`. | Guarda el token que emite `auth.login` (ver §4). |

### 2.3 Ejemplo de sustitución

Lectura (servicio):

```ts
// Antes (mock)
/** @backend admin.cases */
export function getCases(): AdminCaseView[] {
  return [...getDb().cases].sort(/* … */).map(buildCaseView);
}

// Después (API) — misma firma lógica; ahora es async
/** @backend admin.cases */
export async function getCases(): Promise<AdminCaseView[]> {
  return apiRequest<AdminCaseView[]>("admin.cases");
}
```

Escritura (Server Action):

```ts
/** @backend admin.takeRequest */
export async function takeRequest(id: string): Promise<ActionState> {
  await requireRole("admin");
  try {
    await apiRequest("admin.takeRequest", { params: { requestId: id } });
  } catch (error) {
    return toActionState(error); // { error, fieldErrors } para el toast / formulario
  }
  revalidatePortals();
  return { ok: true, message: `Tomaste la solicitud ${id}.` };
}
```

> Los servicios hoy son **síncronos**. Al volverlos `async`, las páginas (Server Components `async`) solo necesitan `await`. TypeScript señala cada llamada que falta ajustar.

---

## 3. Convenciones de la API

| Tema | Convención |
|---|---|
| Prefijo | `/api/v1` |
| Formato | JSON en **camelCase** (en FastAPI: `alias_generator=to_camel`, `populate_by_name=True`). Los nombres coinciden con los tipos de `frontend/src/types`. |
| Fechas | ISO 8601 en **UTC** (`2026-09-25T05:59:00.000Z`). Las reglas de calendario (23:59 de un día, días hábiles, día de la semana) se calculan en **America/Mexico_City** (UTC−6 fijo desde 2022). |
| Identificadores | Código de usuario: 9 dígitos (`219345678`). NRC de grupo: 6 dígitos (`204511`). Solicitud: `TR-AAAA-NNNNN`. Caso: `CS-AAAA-NNNN`. Tareas, avisos y archivos: libres (el frontend los trata como texto). |
| Errores | `{ "detail": "Mensaje para el usuario", "fieldErrors": { "campo": ["mensaje"] } }`. `fieldErrors` usa **los mismos nombres de campo del formulario** (p. ej. `groupId`, `note`; al calificar, el código del alumno: `219345678`). |
| Códigos | `400` regla de negocio incumplida · `401` sin token o token inválido · `403` rol incorrecto · `404` no existe **o no le pertenece** (no revelar existencia) · `409` conflicto (duplicado, ya resuelta) · `422` validación de campos. |
| Alcance por usuario | `/me/*` y `/teaching/*` se resuelven con el `sub` del token. **Nunca** confiar en un código de alumno o profesor que venga en el cuerpo. |
| Mensajes | En español, listos para mostrarse (el frontend los pone en toasts y bajo los campos). |

Ejemplo de error de validación:

```json
{
  "detail": "Revisa los campos marcados.",
  "fieldErrors": { "groupId": ["El grupo se traslapa con tu horario actual."] }
}
```

---

## 4. Autenticación y autorización

### 4.1 Flujo

1. `POST /api/v1/auth/login` con `{ "code": "219345678", "password": "…" }`.
2. El backend valida (código `^\d{9}$`, contraseña con **hash** Argon2/bcrypt, límite de intentos) y responde:
   ```json
   {
     "accessToken": "eyJhbGciOi…",
     "expiresIn": 28800,
     "user": {
       "code": "219345678",
       "name": "Ana Sofía Ramírez Torres",
       "email": "cuceicore.ana.ramirez@gmail.com",
       "roles": ["alumno"],
       "department": "Ingeniería en Computación"
     }
   }
   ```
3. Next.js guarda `accessToken` en la cookie `cuceicore_session` (`httpOnly`, `SameSite=Lax`, `Secure` en producción, 8 h) y redirige al portal del **primer rol** de `roles`.
4. Cada petición a FastAPI lleva `Authorization: Bearer <token>`.
5. `POST /auth/logout` revoca el token (lista de `jti` revocados hasta su `exp`); Next.js borra la cookie.

Errores de login: `401 { "detail": "Código o contraseña incorrectos." }` (mensaje genérico, igual para código inexistente y contraseña errónea); `422` con `fieldErrors.code` si el formato es inválido.

### 4.2 Token

- Claims mínimos: `sub` (código), `roles` (arreglo no vacío de `"alumno" | "profesor" | "admin"`), `iat`, `exp` (8 h), `jti`.
- **El proxy de Next.js (`src/proxy.ts`) verifica el token en cada navegación** sin llamar al backend. Por eso el frontend debe poder verificar la firma:
  - **HS256 con secreto compartido:** FastAPI firma con el mismo valor que `SESSION_SECRET` del frontend. Es lo más simple y compatible con el código actual (`lib/auth/session-token.ts`).
  - **RS256:** FastAPI firma con clave privada y el frontend verifica con la pública (`jose.importSPKI`). Requiere un cambio pequeño en `session-token.ts`.
- `auth.me` reconstruye el `User` en cada petición (hoy `getCurrentUser` → `findUserByCode`), así un cambio de roles se refleja sin volver a iniciar sesión.

### 4.3 Roles

| Rol | Portal | Alcance |
|---|---|---|
| `alumno` | `/alumno` | Solo sus clases, entregas, kardex y solicitudes. |
| `profesor` | `/profesor` | Solo los grupos cuyo `professorCode` es su código. |
| `admin` | `/admin` | Todas las solicitudes y casos (sin filtro por área). |

Un usuario puede tener varios roles (Mtro. Navarro: `["profesor", "admin"]`). Cada endpoint exige el rol indicado en `API_ENDPOINTS[id].roles`.

---

## 5. Modelo de datos

El modelo de datos está en **`docs/PropuestaBASEDATOS.md`** (PostgreSQL): diagramas, relaciones, el DDL completo, las vistas de cálculo y las decisiones de diseño. Ese documento sustituye al esquema preliminar para SQL Server que hubo aquí; este archivo ya no duplica el DDL.

Implementación en el repositorio:

| Pieza | Ubicación |
|---|---|
| Modelos ORM (SQLAlchemy 2) | `backend/app/models/` (`import app.models` registra las 45 tablas) |
| Conexión y sesiones | `backend/app/db/session.py` (`DATABASE_URL`, `DB_POOL`) |
| Migraciones (Alembic) | `backend/migrations/` (tablas, funciones, triggers y vistas) |
| Seed de desarrollo | `backend/app/db/seed.py` + `backend/db/seed/mock-data.json` |
| Base local | `docker compose up -d --build db pgadmin` (migra y siembra) |

Diferencias con los payloads de la §6 que la API debe resolver: los ids de tareas y avisos son `INTEGER` (la API los devuelve como texto), los de archivos son `UUID` y los detalles de una solicitud van en tablas propias en lugar de JSON (`PropuestaBASEDATOS.md` §10).

---

## 6. Endpoints

Método, ruta y roles de cada endpoint están en `API_ENDPOINTS` (`frontend/src/lib/api/endpoints.ts`). Aquí se detallan los **payloads** y las **reglas de negocio** que hoy aplica el frontend y que el backend debe hacer cumplir. Los tipos citados están en `frontend/src/types/*.ts` o en los servicios (`frontend/src/services/*.ts`).

### 6.1 Autenticación

| Endpoint | Request | Response |
|---|---|---|
| `POST /auth/login` | `{ code, password }` | `{ accessToken, expiresIn, user: User }` (§4.1) |
| `GET /auth/me` | — | `User` |
| `POST /auth/logout` | — | `204` |

### 6.2 Catálogos y directorio

| Endpoint | Response | Notas |
|---|---|---|
| `GET /catalog/calendar/current` | `{ "calendar": "2026B" }` | Calendario UdeG: año + `A` (ene-jun) o `B` (ago-dic). |
| `GET /catalog/curriculum` | `{ courses: Course[], totalRequiredCredits: 351 }` | `Course = { key, name, credits, semester, area, prerequisites: string[] }`. |
| `GET /catalog/offering?courseKey=` | `OfferedGroup[]` | `{ id (NRC), courseKey, section, calendar, professorName, sessions: ClassSession[], seats }`; `seats` = lugares **restantes**. |
| `GET /catalog/templates` | `FileAttachment[]` | `{ id, name, size, mimeType }`. |
| `GET /catalog/staff` | `StaffMember[]` | `{ code, name, department }` de usuarios con rol `admin`. |
| `GET /students?q=` | `StudentSummary[]` | `{ code, name }` ordenado por nombre. Solo profesor y admin. |

### 6.3 Archivos

`GET /files/{fileId}` → binario con `Content-Type`, `Content-Disposition: attachment; filename*=UTF-8''<nombre>` y `Cache-Control: private, no-store`.

| Tipo de archivo | Quién puede descargarlo |
|---|---|
| `plantilla` | Cualquier usuario con sesión |
| `material` | Quien lo subió, el profesor del grupo y los alumnos inscritos |
| `entrega` | El alumno que la subió y el profesor del grupo |

Sin sesión → `401`. Sin permiso o inexistente → `404`. Límites de subida (entregas y material): **5 archivos y 5 MB en total** por operación (`config/lms.ts`). Validar el tipo real del archivo y analizarlo con antivirus (hoy se confía en el MIME del navegador).

### 6.4 Alumno (`/me/*`)

**Lecturas**

| Endpoint | Response |
|---|---|
| `GET /me/profile` | `StudentProfile = { code, career, careerKey, admissionCalendar, currentSemester, status, tutor }` |
| `GET /me/kardex` | `KardexEntry[] = { courseKey, calendar, grade, type: "ordinario" \| "extraordinario" }[]` |
| `GET /me/curriculum` | `{ semester, courses: { course, status, bestGrade? }[] }[]` — `status`: `aprobada \| cursando \| reprobada \| disponible \| bloqueada` (§8) |
| `GET /me/classes` | `StudentClassView[] = { group: ClassGroup, course, grades: ClassGradeSummary, actionableCount, nextTask? }` |
| `GET /me/classes/{classId}` | lo anterior + `tasks: StudentTaskView[]`, `announcements` (recientes primero), `studentCount`. `404` si no está inscrito. |
| `GET /me/tasks` | `StudentTaskView[] = { task, group, course, submission?, status }` ordenadas por `dueAt` |
| `GET /me/classes/{classId}/tasks/{taskId}` | `StudentTaskView` |
| `GET /me/schedule` | `ScheduleEntry[] = { session, group, course }` ordenadas por día y hora |
| `GET /me/requests` · `GET /me/requests/{id}` | `StudentRequest` (ver abajo) |
| `GET /me/enrollment-options/alta` | `{ course, groups: (OfferedGroup & { conflict: boolean })[] }[]` — materias `disponible` o `reprobada` |
| `GET /me/enrollment-options/baja` | `{ group: ClassGroup, course }[]` — grupos inscritos |
| `GET /me/requests/{id}/document` | PDF oficial. Solo si `status = aprobada` y el tipo es una constancia o el kardex certificado (las copias certificadas no tienen); si no, `404`. El frontend también muestra una página imprimible con un "sello" SHA-256 de folio + código. |
| `GET /me/requests/{id}/receipt` | Comprobante de trámite en PDF (cualquier tipo): folio, trámite, referencia de pago, costo, estado y respuesta. Se genera con el estado actual. |
| `GET /me/tutor` | `TutorView = { tutor: { code, name, email } \| null, topics: string[], messages: TutorMessage[] }` |

**Entregar tarea** — `POST /me/classes/{classId}/tasks/{taskId}/submission` (multipart: `files[]`, `comment?`)
- La tarea es de una clase del alumno (si no, `404`), es `online`, no está calificada y no tiene entrega previa (`409`: "Ya entregaste esta tarea. Anula la entrega para modificarla.").
- 1 a 5 archivos, 5 MB en total (`422` con `fieldErrors.files`).
- Guarda `submittedAt = ahora`; si pasó `dueAt`, el estado derivado será `entregada-tarde`.
- Response `201`: `Submission = { taskId, studentCode, files: FileAttachment[], comment?, submittedAt }`.

**Anular entrega** — `DELETE …/submission`: solo si existe y **no** tiene calificación. Borra los archivos.

**Crear solicitud** — `POST /me/requests`, cuerpo `RequestDetails` (unión discriminada por `type`):

```json
{ "type": "constancia-estudios", "purpose": "Trámite de beca", "copies": 1, "format": "digital" }
{ "type": "kardex-certificado", "purpose": "Solicitud de movilidad estudiantil", "copies": 1, "format": "impreso" }
{ "type": "aclaracion-estatus", "option": "articulo-34", "message": "SIIAU me marca en artículo 34, pero ya acredité la materia." }
{ "type": "alta-materia", "courseKey": "FI200", "groupId": "205023", "reason": "Recursar la materia reprobada." }
{ "type": "baja-materia", "groupId": "203441", "reason": "Baja por carga académica." }
```

- Documentos (9 tipos, con costo y referencia de pago de 30 dígitos): `purpose` 3-120; `copies` 1-3; `format ∈ digital|impreso`; las copias certificadas (`copia-*`) solo `impreso` (`fieldErrors.format`).
- Aclaraciones (5 tipos, sin costo): `option` de la lista del tipo (`INQUIRY_OPTIONS`); `message` 10-1000; una sola activa por tipo (`409`).
- Altas y bajas: `reason` 10-500; `groupId` obligatorio.

**Varios documentos** — `POST /me/requests/documents` con `{ items: [{ type, copies }], purpose, format }` (el carrito de SIATCE): crea una solicitud por documento (`StudentRequest[]`, `201`); cada tipo una sola vez.

**Credencial** — `POST /me/requests/credential` (multipart: `photo`, `signature`, `idCard`; JPG o PNG, la identificación también PDF; 2 MB cada uno). Una sola activa (`409`). Los archivos (`kind = credencial`) los descargan el alumno y el administrativo.

**Mensaje al tutor** — `POST /me/tutor/messages` con `{ topic, title, description }`: crea un caso de tutorías con canal `alumno`; si el tutor también es administrativo, se le asigna. Response `{ id }`.

**Contacto y contraseña** (cualquier rol) — `GET`/`PUT /auth/contact` (`{ altEmail, homePhone, mobilePhone }`, teléfonos de 10 dígitos, vacío = sin dato) y `POST /auth/password` (`{ currentPassword, newPassword }`, 8+ caracteres con letras y números; revoca las demás sesiones, `204`).
- Alta: la materia está en las opciones de alta del alumno, el grupo existe, tiene lugares (`fieldErrors.groupId: "El grupo no tiene cupo."`) y no se traslapa con su horario (`"El grupo se traslapa con tu horario actual."`).
- Baja: el alumno está inscrito en el grupo (`"No estás inscrito en ese grupo."`); el backend completa `courseKey`.
- Sin duplicados activos (`enviada` o `en-revision`) del mismo tipo y grupo → `409 "Ya tienes una solicitud activa para ese grupo."`.
- Crea el folio `TR-<año>-<5 dígitos>`, `status = enviada` y el primer evento del historial. Response `201`:

```json
{
  "id": "TR-2026-00019",
  "studentCode": "220456789",
  "details": { "type": "alta-materia", "courseKey": "FI200", "groupId": "205023", "reason": "…" },
  "status": "enviada",
  "createdAt": "2026-09-25T17:02:11.000Z",
  "history": [
    { "status": "enviada", "at": "2026-09-25T17:02:11.000Z", "by": "Diego Hernández Castillo" }
  ]
}
```

**Cancelar** — `POST /me/requests/{id}/cancel`: solo en `enviada` (`400 "Solo puedes cancelar solicitudes que aún no están en revisión."`); agrega el evento `cancelada`.

### 6.5 Profesor (`/teaching/*`)

Todas las rutas filtran por `class_groups.professor_code = sub`. Un grupo ajeno responde `404`.

**Lecturas** (tipos en `frontend/src/services/teacher.ts`)

| Endpoint | Response |
|---|---|
| `GET /teaching/classes` | `TeacherClassView[] = { group, course, studentCount, taskCount, totalWeight, toReviewCount, presencialPendingCount, groupAverage }` |
| `GET /teaching/classes/{classId}` | lo anterior + `tasks: TeacherTaskView[]`, `announcements`, `roster: RosterRow[]` |
| `GET /teaching/tasks?classId=` | `TeacherTaskView[] = { task, group, course, studentCount, submittedCount, gradedCount, toReviewCount }` |
| `GET /teaching/classes/{classId}/tasks/{taskId}` | `{ task, group, course, rows: GradingRow[] }` — una fila por alumno inscrito con su entrega y estado |
| `GET /teaching/review-queue` | `ReviewItem[]` — entregas sin calificar, las más antiguas primero, con `late` |
| `GET /teaching/upcoming?days=7` | `UpcomingTaskView[]` — vencen entre ahora y `days` días |
| `GET /teaching/schedule` | `ScheduleEntry[]` |
| `GET /teaching/classes/{classId}/gradebook` | `Gradebook = { tasks, rows (celdas + resumen), taskAverages, groupAverage, passingCount, failingCount, ungradedCount }` |
| `GET /teaching/classes/{classId}/gradebook.csv` | CSV UTF-8 **con BOM**: código, nombre, una columna por actividad, puntos, promedio |
| `GET /teaching/students` | `TeacherStudentRow[]` (una fila por alumno y grupo) |
| `GET /teaching/committed-weights?excludeTaskId=` | `{ "204511": 100, "209001": 40 }` |

**Portada del aula** — `PUT /teaching/classes/{classId}` con `{ color, description }`: solo en grupos con tablón. El horario y la lista ya no los cambia el profesor (los grupos los crea el administrativo y los alumnos se registran solos, §6.7).

**Avisos** — `POST …/announcements { body }` (3-2000, autor = token) · `DELETE …/announcements/{id}`.

**Publicar actividad** — `POST /teaching/tasks` (multipart)

| Campo | Regla |
|---|---|
| `classIds[]` | 1 o más grupos del profesor |
| `title` | 3-120 |
| `description` | ≤ 4000 |
| `mode` | `online` \| `presencial` |
| `category` | `Tarea` \| `Práctica` \| `Examen` \| `Proyecto` \| `Participación` |
| `weight` | entero 0-100; **la suma por grupo no puede pasar de 100** (`fieldErrors.weight: "En el grupo D01 (NRC 204511) solo queda N % por asignar."`) |
| `dueAt` | fecha ISO |
| `templateIds[]` | plantillas del catálogo |
| `files[]` | material: 5 archivos / 5 MB |
| `announce` | si viene, publica el aviso "Nueva actividad publicada: «título»" |

Crea **una tarea por grupo**, cada una con su propia copia del material (el control de acceso de archivos depende del grupo). Response `201 Task[]`.

**Editar actividad** — `PUT …/tasks/{taskId}`: mismos campos sin `classIds` y con `keepAttachmentIds[]` (los no incluidos se borran). La suma de pesos excluye a la propia tarea. **No se puede cambiar `mode` si ya hay entregas.**

**Borrar actividad** — `DELETE …/tasks/{taskId}`: borra la tarea, sus entregas, calificaciones y los archivos de material y entregas.

**Calificar** — `PUT …/tasks/{taskId}/grades`

```json
{ "grades": [
  { "studentCode": "219345678", "grade": 35, "feedback": "Faltan secciones del reporte." },
  { "studentCode": "219110234", "grade": null, "feedback": "" }
] }
```

- Solo alumnos inscritos. `grade` entero 0-100 o `null`; `feedback` ≤ 500.
- **Todo o nada:** si una fila es inválida no se guarda ninguna (`422` con `fieldErrors["<código del alumno>"]`, que la tabla muestra en la fila de ese alumno).
- `gradedAt` solo cambia en las filas modificadas.
- `grade: null` retira la calificación: si hubo entrega, vuelve a "por revisar"; si no (presencial), se borra el registro.
- Presenciales: crea el `Submission` sin archivos ni `submittedAt`. Se permite con fecha pasada.
- Response `{ "updated": 1 }`.

### 6.6 Administrativo (`/admin/*`)

Ve **todo**, sin filtro por área. Tipos en `frontend/src/services/admin.ts`.

| Endpoint | Response / notas |
|---|---|
| `GET /admin/requests?status=&type=&q=&studentCode=` | `AdminRequestView[] = { request, studentName, typeTitle, summary, area, isActive, businessDays, processingDays, overdue, closedAt }`, recientes primero. `q` busca en folio, nombre y código **sin acentos**. |
| `GET /admin/requests/{id}` | lo anterior + `enrollmentCheck` (solo altas/bajas) |
| `GET /admin/requests/stats` | `RequestTypeStats[] = { type, title, active, approved, rejected, averageDays }` |
| `GET /admin/students/{code}/snapshot` | `StudentSnapshot = { code, name, email, profile, generalAverage, semesterAverage, approvedCredits, requiredCredits, enrolledCount, failedPending: string[] }` |
| `GET /admin/risk-alerts` | `RiskAlert[] = { studentCode, studentName, reasons: string[], openCaseId }` (reglas en §8) |
| `GET /admin/cases?status=&category=&assigneeCode=&studentCode=&q=` | `AdminCaseView[] = { case: SchoolCase, studentName, assigneeName, overdue }` en orden de atención: activos → prioridad → última actividad |
| `GET /admin/cases/{id}` | `AdminCaseView` |
| `GET /admin/activity?limit=8` | `ActivityItem[] = { at, by, text, href }` — eventos de solicitudes y casos, recientes primero |

`EnrollmentCheck`:

```json
{
  "kind": "alta",
  "course": { "key": "FI200", "name": "Electricidad y Magnetismo", "credits": 8, "semester": 2, "area": "basica-comun", "prerequisites": ["FI100"] },
  "section": "D01", "groupId": "205023", "professorName": "Mtra. Patricia Elizondo Ruiz",
  "sessions": [{ "day": 1, "start": "09:00", "end": "10:55", "room": "Módulo X · Aula 10" }],
  "seatsLeft": 1,
  "checks": [
    { "label": "El grupo sigue en la oferta del calendario", "ok": true },
    { "label": "La materia no está aprobada ni inscrita y cumple prerrequisitos", "ok": true },
    { "label": "El grupo tiene lugares disponibles", "ok": true },
    { "label": "No se traslapa con el horario actual del alumno", "ok": true }
  ],
  "canApply": true
}
```

**Tomar** — `POST /admin/requests/{id}/take`: solo en `enviada` → `en-revision` (`409` si ya está en revisión, resuelta o cancelada). Evento con `by` = nombre del administrativo.

**Resolver** — `POST /admin/requests/{id}/resolve`

```json
{ "decision": "rechazada", "note": "Falta el comprobante de pago del arancel." }
```

- Solo solicitudes activas (`409 "La solicitud ya fue resuelta o cancelada."`).
- `note` ≤ 500; **obligatoria con ≥ 10 caracteres al rechazar**, y también al aprobar una aclaración o una credencial (es la respuesta que ve el alumno) (`fieldErrors.note`).
- Si estaba `enviada`, registra primero el evento `en-revision` con la misma fecha (el alumno ve el ciclo completo).
- **Aprobar un alta o una baja aplica el movimiento en la misma transacción:**
  - Se revalida con la situación actual (`EnrollmentCheck`); si `canApply = false` → `400 "No se puede aplicar el movimiento: … Rechaza la solicitud."`.
  - Alta: inserta en `enrollments` (`source = 'alta'`). El grupo aparece en el horario y las clases del alumno.
  - Baja: borra la fila de `enrollments`. **Las entregas se conservan.**
- Aprobar una constancia o un kardex habilita `GET /me/requests/{id}/document` (las copias certificadas se entregan impresas y no generan PDF).
- La bandeja acepta `?category=documento|aclaracion|credencial|inscripcion` además de `?type=`; cada vista trae `category`. `GET /admin/requests/stats` solo lista los tipos con alguna solicitud.

**Crear caso** — `POST /admin/cases`

```json
{
  "category": "tutorias", "topic": "Riesgo académico",
  "title": "Promedio reprobatorio en el proyecto integrador",
  "description": "La detección temprana reporta un promedio de 35.",
  "studentCode": "219345678", "reportedBy": "Detección temprana de CuceiCORE",
  "channel": "deteccion", "priority": "alta", "assigneeCode": "205123456",
  "dueAt": "2030-02-01T05:59:00.000Z"
}
```

- `topic` debe pertenecer a los temas del área (`frontend/src/config/cases.ts`); `title` 5-120; `description` 10-2000; `reportedBy` 3-120; `studentCode` y `assigneeCode` existentes o `null`; `dueAt` = 23:59 del día elegido en Guadalajara, o `null`.
- Folio `CS-<año>-<4 dígitos>`, `status = abierto`; bitácora: "Caso registrado." (+ "Asignado a …" si hay responsable).

**Actualizar caso** — `PATCH /admin/cases/{id}` con `{ status, priority, assigneeCode, dueAt, resolution }`
- `resolution` obligatoria (≥ 10) si `status = resuelto`.
- **Un evento de bitácora por cada campo que cambió** (`prioridad`, `asignacion`, `compromiso`, `estado`). Si nada cambió, no escribe y responde `changes: 0`.
- Al resolver guarda `resolution`; al reabrir la limpia (queda en la bitácora).

**Nota** — `POST /admin/cases/{id}/notes { body }` (3-1000). No se permite en casos resueltos (`400 "El caso está resuelto. Reábrelo para agregar notas."`). Si el caso estaba `abierto`, pasa a `en-seguimiento` con su evento.

### 6.7 Oferta académica y registro de materias (Fase 10)

Todo trabaja sobre el calendario en curso. Servicio: `backend/app/services/offer.py`.

**Flujo**
1. El administrativo crea los grupos desde la malla: `POST /admin/groups` con `{ groups: { courseKey, section, capacity, professorCode, sessions }[] }` (1 a 40, **todo o nada**). Reglas: materia de la malla, profesor con rol, materia + sección sin repetir, sesiones sin traslapes, sin choque con otro grupo del mismo profesor ni con otro grupo en la misma aula a la misma hora (también dentro del lote). Los errores van por fila: `fieldErrors["groups.<i>"]`. Cada grupo queda `assignmentStatus = pendiente` (o `aceptada` si el profesor no tiene cuenta) y el profesor recibe un aviso.
2. El profesor responde en `/teaching/assignments`: `POST …/{nrc}/accept` o `POST …/{nrc}/proposal { sessions, note }` (una sola propuesta pendiente por grupo; el grupo pasa a `propuesta` y se avisa a los administrativos). El administrativo resuelve con `POST /admin/groups/{nrc}/proposal { decision, response }`: `aceptada` reemplaza las sesiones (si aún no chocan) y deja el grupo `aceptada`; `rechazada` (motivo ≥ 10) lo regresa a `pendiente`.
3. El administrativo programa periodos: `POST /admin/registration/windows { label, opensAt, closesAt, releases: { groupId, seats }[] }`. Los lugares de un grupo en un instante = suma de los periodos ya abiertos, con tope en el cupo; la suma de todos los periodos no puede pasar del cupo. `PUT` edita uno que no ha cerrado, `DELETE` borra uno que no ha abierto y `POST …/{id}/close` cierra ahora uno abierto.
4. Turnos: `POST /admin/registration/turns { startsAt, batchSize, intervalMinutes, reshuffle }`. Alumnos activos ordenados por promedio general (mayor primero; empate: más créditos, luego código) y al final, por **rifa**, los que no tienen promedio (primer semestre). El número de rifa usa `secrets` y se conserva al regenerar salvo `reshuffle`. Lote `k` abre en `startsAt + k × intervalMinutes`. Cada alumno recibe un aviso.
5. El alumno agenda: `GET /me/registration` → `RegistrationView { window, turn, canRegister, reason, offer, registeredIds }`; `POST /me/registration { groupIds }` (todo o nada, grupos bloqueados con `FOR UPDATE` en orden de NRC). Reglas: periodo abierto, turno iniciado, lugares liberados, un grupo por materia, materia no aprobada ni cursándose y sin choques con su horario. `DELETE /me/registration/{nrc}` suelta un grupo agendado mientras el periodo siga abierto.
6. Cuando ya no queda periodo abierto ni programado, el profesor crea el tablón: `POST /teaching/assignments/{nrc}/board { color, description, welcome }` (grupo `aceptada`, una sola vez). Se avisa a los inscritos; `GET /me/invitations` las lista y `POST /me/invitations/{nrc}/accept` hace que el grupo aparezca en `/me/classes`. Un alta aprobada en un grupo con tablón también genera invitación.

**Qué ve cada vista**
- `/me/schedule` y los choques usan todos los grupos inscritos; `/me/classes`, `/me/tasks` y el aula solo los grupos con tablón e invitación aceptada.
- `/teaching/schedule` usa los grupos aceptados; `/teaching/classes` y el resto del aula, solo los que tienen tablón.

**Avisos** — `GET /auth/notifications` → `{ unread, items: { id, kind, title, body, href, createdAt, read }[] }` (30 más recientes; `kind`: `asignacion | propuesta | turno | invitacion`) · `POST /auth/notifications/read` marca todos como leídos.

**Correo interno** — `GET /mail?folder=inbox|sent` · `GET /mail/people` · `POST /mail` (multipart: `to` repetido, `subject`, `body`, `files`) · `GET /mail/{id}` · `POST /mail/{id}/read` · `GET /mail/{id}/files/{index}`. Es una simulación: nada sale a internet. `notify()` deja además una copia de cada aviso como correo del sistema (remitente vacío); `GET /auth/notifications` agrega `mailUnread`.

**Lecturas del administrativo** — `GET /admin/groups` (`AdminGroupView[]`: grupo, materia, profesor, cupo, inscritos, lugares liberados, estado, tablón y última propuesta) · `GET /admin/professors` · `GET /admin/registration` (periodos con sus lugares y turnos). Tipos en `frontend/src/types/offer.ts`.

---

### 6.8 Artículos 33, 34 y 35 y colegiatura (Fase 11)

Servicios: `backend/app/services/standing.py` y `tuition.py`. Tipos en `frontend/src/types/tuition.ts`. El texto de los artículos viene del Reglamento General de Evaluación y Promoción de Alumnos; los importes, del tabulador de aranceles 2026 de la UdeG. **El procedimiento es una simulación:** el proceso real es interno de la Universidad.

**Situación escolar** — `Activo → Artículo 33 → Baja artículo 33 → Artículo 34 → Baja artículo 35`.
| Trámite | Se pide con | Lo resuelve | Al aprobar |
|---|---|---|---|
| `articulo-33` | `Activo` y materias reprobadas sin acreditar | Coordinación | `Artículo 33` |
| `articulo-34` | `Baja artículo 33` | Comisión de Educación | `Artículo 34` + número de dictamen |
| `articulo-35` | `Baja artículo 35` | Consejo de Centro, por excepción | `Artículo 34` + número de dictamen |

- `GET /me/standing` → `AcademicStanding`. Se pide con `POST /me/requests { type, message }` (escrito ≥ 30); la API copia las materias adeudadas. La aprobación pasa por `POST /admin/requests/{id}/resolve` (respuesta obligatoria) y revalida la situación.
- `GET /admin/standing` y `POST /admin/standing/{code} { status, note }`: cambio directo solo por las transiciones de `STATUS_TRANSITIONS` (`academic.py`). Cada cambio queda en `adm.student_status_events` y genera un aviso.
- Solo `ACTIVE_STATUSES` reciben turno y pueden agendar.

**Colegiatura** — orden única por alumno y calendario (`OP-AAAA-NNNNN`): `pendiente → por-conciliar → pagada | condonada`; "vencida" se deriva de la fecha y solo aplica mientras falte cubrir la colegiatura.
- **Importe dinámico:** la orden cobra la colegiatura más los trámites con costo del calendario (`extras`, costo × copias), sin rechazados ni cancelados. Se calculan al leer. `total` es lo cobrado, `paidAmount` lo acreditado y `balance` lo que falta; `credit` es el saldo a favor. Pedir un trámite con la orden pagada la reabre por la diferencia (`extrasOnly`), sin vencerla ni bloquear el registro. Condonar cubre todo el saldo de ese momento.
- `GET /me/tuition`, `POST /me/tuition/pay { method }` (`tarjeta` se acredita al momento, sin datos de tarjeta; `transferencia` y `banco` quedan por conciliar) y `GET /me/tuition/{id}/receipt` (PDF).
- `GET /admin/tuition?status&q`, `PUT /admin/tuition/period { tuitionAmount, hologramAmount, dueOn }`, `POST /admin/tuition/generate` y `POST /admin/tuition/orders/{id}/action { action, note, dueOn }` (`confirm`, `reject`, `extend`, `waive`; todas menos `confirm` exigen motivo).
- Condonación: trámite `condonacion` ($10); al aprobarlo, la orden queda `condonada`.
- Una orden `pendiente` vencida impide agendar. Pagar o condonar regresa a `Activo` a quien estaba en `Baja administrativa`.

### 6.9 Catálogos y noticias desde la base

- `GET /catalog/request-types`: título, descripción, costo, plazo, área e `isEnabled` de cada trámite. El frontend solo conserva la categoría y el ícono de cada tipo. Un tipo con `is_enabled = false` no se ofrece y la API lo rechaza.
- `GET /catalog/case-topics`: temas habilitados por área (solo admin).
- `GET /public/news`, sin sesión: noticias publicadas del carrusel del login. Se administran con `GET|POST /admin/news`, `PATCH /admin/news/{id} { isPublished }` y `DELETE /admin/news/{id}`; `href` solo acepta `http(s)`.

---

## 7. Correspondencia endpoint → funciones del frontend

Generada con `npm run backend:map:md` (regenerarla si cambia el código).

| Endpoint | Método y ruta | Funciones del frontend |
|---|---|---|
| `auth.login` | `POST /api/v1/auth/login` | `login` (lib/auth/actions.ts) |
| `auth.me` | `GET /api/v1/auth/me` | `getCurrentUser` (lib/auth/dal.ts) |
| `auth.logout` | `POST /api/v1/auth/logout` | `logout` (lib/auth/actions.ts) |
| `auth.contact` | `GET /api/v1/auth/contact` | `getContactInfo` (services/student.ts) |
| `auth.updateContact` | `PUT /api/v1/auth/contact` | `updateContact` (lib/actions/student.ts) |
| `auth.changePassword` | `POST /api/v1/auth/password` | `changePassword` (lib/actions/student.ts) |
| `auth.notifications` | `GET /api/v1/auth/notifications` | `getNotifications` (services/notifications.ts) |
| `auth.readNotifications` | `POST /api/v1/auth/notifications/read` | `markNotificationsRead` (lib/actions/notifications.ts) |
| `catalog.calendar` | `GET /api/v1/catalog/calendar/current` | `getCurrentCalendar` (services/student.ts)<br>`getCalendarInfo` (services/student.ts) |
| `catalog.curriculum` | `GET /api/v1/catalog/curriculum` | `getCourseOptions` (services/admin.ts)<br>`getCurriculum` (services/student.ts)<br>`getCourse` (services/student.ts) |
| `catalog.offering` | `GET /api/v1/catalog/offering` | — |
| `catalog.templates` | `GET /api/v1/catalog/templates` | `getTemplateOptions` (services/teacher.ts) |
| `catalog.staff` | `GET /api/v1/catalog/staff` | `getStaffOptions` (services/admin.ts)<br>`getStaffName` (services/admin.ts) |
| `students.directory` | `GET /api/v1/students` | `getStudentDirectory` (services/teacher.ts) |
| `files.download` | `GET /api/v1/files/{fileId}` | `GET` (app/api/archivos/[id]/route.ts) |
| `student.profile` | `GET /api/v1/me/profile` | `getStudentProfile` (services/student.ts) |
| `student.kardex` | `GET /api/v1/me/kardex` | `getKardexView` (services/student.ts) |
| `student.curriculum` | `GET /api/v1/me/curriculum` | `getCurriculumView` (services/student.ts) |
| `student.classes` | `GET /api/v1/me/classes` | `getStudentClasses` (services/student.ts) |
| `student.class` | `GET /api/v1/me/classes/{classId}` | `getStudentClass` (services/student.ts) |
| `student.tasks` | `GET /api/v1/me/tasks` | `getStudentTasks` (services/student.ts) |
| `student.task` | `GET /api/v1/me/classes/{classId}/tasks/{taskId}` | `getStudentTask` (services/student.ts) |
| `student.schedule` | `GET /api/v1/me/schedule` | `getSchedule` (services/student.ts) |
| `student.submit` | `POST /api/v1/me/classes/{classId}/tasks/{taskId}/submission` | `submitTask` (lib/actions/student.ts) |
| `student.unsubmit` | `DELETE /api/v1/me/classes/{classId}/tasks/{taskId}/submission` | `unsubmitTask` (lib/actions/student.ts) |
| `student.requests` | `GET /api/v1/me/requests` | `getStudentRequests` (services/student.ts) |
| `student.request` | `GET /api/v1/me/requests/{requestId}` | `getStudentRequest` (services/student.ts) |
| `student.createRequest` | `POST /api/v1/me/requests` | `createRequest` (lib/actions/student.ts) |
| `student.createDocuments` | `POST /api/v1/me/requests/documents` | `createDocuments` (lib/actions/student.ts) |
| `student.createCredential` | `POST /api/v1/me/requests/credential` | `createCredential` (lib/actions/student.ts) |
| `student.receipt` | `GET /api/v1/me/requests/{requestId}/receipt` | `GET` (app/api/tramites/[id]/comprobante/route.ts) |
| `student.cancelRequest` | `POST /api/v1/me/requests/{requestId}/cancel` | `cancelRequest` (lib/actions/student.ts) |
| `student.document` | `GET /api/v1/me/requests/{requestId}/document` | `RequestDocumentPage` (app/(dashboard)/alumno/tramites/[id]/documento/page.tsx) |
| `student.altaOptions` | `GET /api/v1/me/enrollment-options/alta` | `getAltaOptions` (services/student.ts) |
| `student.bajaOptions` | `GET /api/v1/me/enrollment-options/baja` | `getBajaOptions` (services/student.ts) |
| `student.tutor` | `GET /api/v1/me/tutor` | `getTutorView` (services/student.ts) |
| `student.sendTutorMessage` | `POST /api/v1/me/tutor/messages` | `sendTutorMessage` (lib/actions/student.ts) |
| `student.registration` | `GET /api/v1/me/registration` | `getRegistration` (services/student.ts) |
| `student.register` | `POST /api/v1/me/registration` | `registerGroups` (lib/actions/student.ts) |
| `student.unregister` | `DELETE /api/v1/me/registration/{groupId}` | `unregisterGroup` (lib/actions/student.ts) |
| `student.invitations` | `GET /api/v1/me/invitations` | `getInvitations` (services/student.ts) |
| `student.acceptInvitation` | `POST /api/v1/me/invitations/{groupId}/accept` | `acceptInvitation` (lib/actions/student.ts) |
| `teacher.classes` | `GET /api/v1/teaching/classes` | `getTeacherClasses` (services/teacher.ts)<br>`getTaughtGroupOptions` (services/teacher.ts) |
| `teacher.class` | `GET /api/v1/teaching/classes/{classId}` | `getTeacherClass` (services/teacher.ts)<br>`getTaughtGroup` (services/teacher.ts) |
| `teacher.updateClass` | `PUT /api/v1/teaching/classes/{classId}` | `updateClass` (lib/actions/teacher.ts) |
| `teacher.assignments` | `GET /api/v1/teaching/assignments` | `getAssignments` (services/teacher.ts) |
| `teacher.acceptAssignment` | `POST /api/v1/teaching/assignments/{groupId}/accept` | `acceptAssignment` (lib/actions/teacher.ts) |
| `teacher.propose` | `POST /api/v1/teaching/assignments/{groupId}/proposal` | `proposeSchedule` (lib/actions/teacher.ts) |
| `teacher.openBoard` | `POST /api/v1/teaching/assignments/{groupId}/board` | `openBoard` (lib/actions/teacher.ts) |
| `teacher.postAnnouncement` | `POST /api/v1/teaching/classes/{classId}/announcements` | `postAnnouncement` (lib/actions/teacher.ts) |
| `teacher.deleteAnnouncement` | `DELETE /api/v1/teaching/classes/{classId}/announcements/{announcementId}` | `deleteAnnouncement` (lib/actions/teacher.ts) |
| `teacher.tasks` | `GET /api/v1/teaching/tasks` | `getAllTeacherTasks` (services/teacher.ts) |
| `teacher.task` | `GET /api/v1/teaching/classes/{classId}/tasks/{taskId}` | `getTeacherTask` (services/teacher.ts) |
| `teacher.createTask` | `POST /api/v1/teaching/tasks` | `saveTask` (lib/actions/teacher.ts) |
| `teacher.updateTask` | `PUT /api/v1/teaching/classes/{classId}/tasks/{taskId}` | `saveTask` (lib/actions/teacher.ts) |
| `teacher.deleteTask` | `DELETE /api/v1/teaching/classes/{classId}/tasks/{taskId}` | `deleteTask` (lib/actions/teacher.ts) |
| `teacher.grade` | `PUT /api/v1/teaching/classes/{classId}/tasks/{taskId}/grades` | `gradeTask` (lib/actions/teacher.ts) |
| `teacher.reviewQueue` | `GET /api/v1/teaching/review-queue` | `getReviewQueue` (services/teacher.ts) |
| `teacher.upcoming` | `GET /api/v1/teaching/upcoming` | `getUpcomingTasks` (services/teacher.ts) |
| `teacher.schedule` | `GET /api/v1/teaching/schedule` | `getTeacherSchedule` (services/teacher.ts) |
| `teacher.gradebook` | `GET /api/v1/teaching/classes/{classId}/gradebook` | `getGradebook` (services/teacher.ts) |
| `teacher.gradebookCsv` | `GET /api/v1/teaching/classes/{classId}/gradebook.csv` | `GET` (app/api/profesor/calificaciones/[classId]/route.ts) |
| `teacher.students` | `GET /api/v1/teaching/students` | `getTeacherStudents` (services/teacher.ts) |
| `teacher.committedWeights` | `GET /api/v1/teaching/committed-weights` | `getCommittedWeights` (services/teacher.ts) |
| `admin.requests` | `GET /api/v1/admin/requests` | `getAdminRequests` (services/admin.ts)<br>`getRequestQueue` (services/admin.ts)<br>`getRequestsOfStudent` (services/admin.ts) |
| `admin.request` | `GET /api/v1/admin/requests/{requestId}` | `getAdminRequest` (services/admin.ts)<br>`getEnrollmentCheck` (services/admin.ts) |
| `admin.requestStats` | `GET /api/v1/admin/requests/stats` | `getRequestTypeStats` (services/admin.ts) |
| `admin.takeRequest` | `POST /api/v1/admin/requests/{requestId}/take` | `takeRequest` (lib/actions/admin.ts) |
| `admin.resolveRequest` | `POST /api/v1/admin/requests/{requestId}/resolve` | `resolveRequest` (lib/actions/admin.ts) |
| `admin.studentSnapshot` | `GET /api/v1/admin/students/{studentCode}/snapshot` | `getStudentSnapshot` (services/admin.ts) |
| `admin.riskAlerts` | `GET /api/v1/admin/risk-alerts` | `getRiskAlerts` (services/admin.ts) |
| `admin.cases` | `GET /api/v1/admin/cases` | `getCases` (services/admin.ts)<br>`getCasesOfStudent` (services/admin.ts) |
| `admin.case` | `GET /api/v1/admin/cases/{caseId}` | `getCase` (services/admin.ts) |
| `admin.createCase` | `POST /api/v1/admin/cases` | `createCase` (lib/actions/admin.ts) |
| `admin.updateCase` | `PATCH /api/v1/admin/cases/{caseId}` | `updateCase` (lib/actions/admin.ts) |
| `admin.addCaseNote` | `POST /api/v1/admin/cases/{caseId}/notes` | `addCaseNote` (lib/actions/admin.ts) |
| `admin.activity` | `GET /api/v1/admin/activity` | `getRecentActivity` (services/admin.ts) |
| `admin.groups` | `GET /api/v1/admin/groups` | `getAdminGroups` (services/admin.ts)<br>`getAdminGroup` (services/admin.ts) |
| `admin.professors` | `GET /api/v1/admin/professors` | `getProfessorOptions` (services/admin.ts) |
| `admin.createGroups` | `POST /api/v1/admin/groups` | `createGroups` (lib/actions/admin.ts) |
| `admin.updateGroup` | `PUT /api/v1/admin/groups/{groupId}` | `updateGroup` (lib/actions/admin.ts) |
| `admin.deleteGroup` | `DELETE /api/v1/admin/groups/{groupId}` | `deleteGroup` (lib/actions/admin.ts) |
| `admin.resolveProposal` | `POST /api/v1/admin/groups/{groupId}/proposal` | `resolveProposal` (lib/actions/admin.ts) |
| `admin.registration` | `GET /api/v1/admin/registration` | `getAdminRegistration` (services/admin.ts) |
| `admin.createWindow` | `POST /api/v1/admin/registration/windows` | `saveWindow` (lib/actions/admin.ts) |
| `admin.updateWindow` | `PUT /api/v1/admin/registration/windows/{windowId}` | `saveWindow` (lib/actions/admin.ts) |
| `admin.deleteWindow` | `DELETE /api/v1/admin/registration/windows/{windowId}` | `deleteWindow` (lib/actions/admin.ts) |
| `admin.closeWindow` | `POST /api/v1/admin/registration/windows/{windowId}/close` | `closeWindow` (lib/actions/admin.ts) |
| `admin.generateTurns` | `POST /api/v1/admin/registration/turns` | `generateTurns` (lib/actions/admin.ts) |

Funciones `@backend local` (cálculo sin endpoint): `semesterAverage` y `countDistinctStudents`. Además `/api/health` es un endpoint propio del frontend.

---

## 8. Reglas de cálculo

El backend debe devolver las vistas con **los mismos resultados** que hoy calcula `frontend/src/lib/academic.ts` (los tres portales muestran la misma cifra).

| Concepto | Regla |
|---|---|
| Aprobación | calificación ≥ 60 |
| Promedio general | media de **todas** las calificaciones del kardex (incluye reprobadas y extraordinarios) |
| Créditos aprobados | suma de créditos de cada materia aprobada, contando cada materia una vez. Total requerido: 351 |
| Estado en la malla | en orden: `aprobada` → `cursando` (inscrita) → `reprobada` → `disponible` (prerrequisitos aprobados) → `bloqueada` |
| Calificación de una clase | puntos = Σ(calificación × peso / 100) de lo calificado; ponderación evaluada = Σ pesos calificados; **promedio actual** = puntos / ponderación evaluada × 100 (`null` sin calificaciones) |
| Promedio del semestre | media de los promedios actuales de las clases con alguna calificación |
| Estado de una tarea (alumno) | en orden: `calificada` (tiene grade) → `presencial` → `entregada` / `entregada-tarde` (según `submittedAt` vs `dueAt`) → `faltante` (vencida sin entrega) → `pendiente` |
| Situación en la libreta | "Aprobando" si promedio actual ≥ 60, "En riesgo" si < 60, "Sin evaluar" sin calificaciones |
| Presenciales por calificar | pares alumno–actividad presencial con `dueAt` pasado y sin calificación |
| Días hábiles | lunes a viernes por fecha de calendario en Guadalajara, sin festivos (`businessDaysBetween` en `lib/format.ts`). Una solicitud cerrada se mide hasta su último evento |
| Solicitud fuera de plazo | activa y días hábiles transcurridos > `processingDays` del trámite |
| Caso con compromiso vencido | no resuelto y `dueAt` < ahora |
| Riesgo académico | promedio actual < 60 en alguna clase, **o** ≥ 2 actividades `faltante` en el calendario, **o** materias reprobadas sin acreditar. Orden: primero sin caso activo, luego por número de motivos |
| Lugares de un grupo ofertado | `capacity − inscritos` |

---

## 9. Validación de los flujos

`frontend/scripts/e2e/flujos.mjs` recorre los flujos completos **a través de la interfaz** (login real + Server Actions), así que la misma prueba valida el frontend con mock hoy y con el backend conectado mañana:

1. Salud del servicio y login de las 5 cuentas (formato de código, contraseña incorrecta, rol mixto, rutas protegidas).
2. Trámite: el alumno solicita una constancia → el administrativo la toma y la aprueba → el alumno ve su documento; rechazo con motivo y ciclo completo; cancelación.
3. Alta aprobada → aparece en el horario del alumno; baja aprobada → el alumno pierde el aula y el profesor deja de verlo.
4. Clase nueva → actividad con material → descarga del alumno → entrega → descarga del profesor → calificación → el alumno la ve → la detección temprana lo marca → caso asignado, nota y resolución.
5. Aislamiento de archivos y portales; logout.

```bash
docker compose run --rm db-migrate python -m app.db.seed --reset   # datos iniciales (borra el sistema vivo)
docker compose --profile test run --rm --build e2e   # 112 comprobaciones
```

La prueba necesita las cuentas de §4 y los datos iniciales del seed (grupos 203435 y 205023, materia FI200 reprobada por Diego, etc.): `backend/db/seed/mock-data.json`.

---

## 10. Plan de conexión recomendado

1. **Autenticación:** `auth.login`, `auth.me`, `auth.logout` y el esquema de firma del token (§4.2). Sustituir `findUserByCredentials` / `findUserByCode`.
2. **Catálogos:** calendario, malla, oferta, plantillas, personal y directorio.
3. **Alumno:** lecturas y luego acciones (entregas, solicitudes).
4. **Profesor:** grupos, actividades (multipart), calificaciones, CSV.
5. **Administrativo:** solicitudes (con la transacción de altas/bajas), casos, alertas y actividad.
6. **Archivos:** `files.download` y la subida en entregas y material.
7. **Limpieza (hecha en la Fase 8):** con todas las etiquetas apuntando a `apiRequest`, borrar la carpeta `src/mocks` (contiene **todos** los datos de prueba, incluida la base simulada) y el panel de cuentas de prueba del login (`app/(auth)/login/page.tsx` y `components/auth/demo-accounts.tsx`); quitar `MOCK_DB_FILE` y el volumen `mock-data` de `docker-compose.yml`; poner `SHOW_DEMO_ACCOUNTS=false`, `SESSION_COOKIE_SECURE` sin sobrescribir (HTTPS) y un secreto real.

En cada paso: `npm run backend:map` (etiquetas válidas), `npx tsc --noEmit`, `npm run lint` y la prueba de flujos.

---

## 11. Variables de entorno del frontend

| Variable | Uso |
|---|---|
| `BACKEND_API_URL` | URL base de FastAPI sin `/api/v1` (p. ej. `http://backend:8000`). Vacía = datos simulados. |
| `SESSION_SECRET` | Secreto HS256 del token (compartido con FastAPI si se elige HS256). |
| `SESSION_COOKIE_SECURE` | `false` solo para probar por http://localhost. |
| `TZ` | `America/Mexico_City` en el contenedor. |
