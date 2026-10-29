# CONTEXTO.md — Bitácora técnica de CuceiCORE

> **Qué es:** cómo funciona el proyecto por dentro (sobre todo el frontend) y dónde nos quedamos. Las reglas, el alcance y el roadmap están en `CLAUDE.md`; el contrato con el backend (endpoints, payloads, reglas de negocio, modelo SQL y fórmulas) está en `PropuestaBACKEND.md`. Este archivo no repite lo que ya está en esos dos documentos ni en los comentarios del código.

**Última actualización:** 2026-10-22 · Fase 8 (API FastAPI) construida y conectada; pendiente del visto bueno.

---

## 1. Estado actual

- **Roadmap completo:** las 6 fases y los ajustes posteriores están aprobados y marcados con `[x]` en `CLAUDE.md`.
- **Los tres portales están terminados** (alumno, profesor, administrativo) y **conectados a la API** (FastAPI + PostgreSQL): ya no hay datos simulados en el frontend (`src/mocks/` se borró).
- **API:** los 59 endpoints del contrato (`backend/app/api/`), reglas de negocio en `backend/app/services/`. Prueba de flujos 52/52 contra la API y 10 pruebas de pytest.
- **Git:** el último commit es `db843ca` (cierre de la Fase 4). Los cambios de las Fases 5 y 6 y de los ajustes están sin commit. Los renombrados (`Frontend/` → `frontend/`) y el borrado de `module-preview-grid.tsx` están preparados en el índice con `git mv`/`git rm`. **El commit lo hace el usuario.**
- **Siguiente:** visto bueno de la Fase 8 (§9).
- **Ajustes visuales del alumno (rama `ajustes-visuales`, aprobados):** colores de materia en el aula virtual (pestañas, sesiones y próximas entregas), color del estado en los datos clave de cada tarea, color de materia en "Materias inscritas" y colores por rango en el kardex. La versión previa quedó en la etiqueta `antes-ajustes-visuales`.
- **Armar horario (`/alumno/registro`, solo frontend):** armador estilo SIIAU sobre la oferta de `student.altaOptions`; el registro es simulado y se guarda en `localStorage` (no llega a Control Escolar).

**Pendientes y observaciones:**
- La página 404 dice "…un módulo que se desarrollará en una fase posterior". El usuario no ha decidido si se cambia.
- Las fechas del seed son relativas al día en que se siembra; con los días, las tareas sembradas se vuelven vencidas. `docker compose run --rm db-migrate python -m app.db.seed --reset` vuelve a sembrar con fechas actuales.
- Las entregas sembradas solo tienen metadatos: al descargarlas, `/api/archivos/[id]` responde 404. Solo tienen contenido los archivos subidos durante el uso.

### 1.1 Historial de fases

| Fase | Resultado | Verificación |
|---|---|---|
| 1 · Estructura base (`235a37a`) | Next.js 16 + TypeScript en `frontend/`; Tailwind v4, shadcn/ui (Base UI), Lucide, next-themes, sonner; Docker multi-etapa; `AppShell` con menú por rol; paleta azul institucional. | Build y prueba manual |
| 2 · Autenticación (`197f2df`) | Login con código de 9 dígitos, JWT en cookie, proxy + DAL, roles mixtos, 5 cuentas de prueba. | E2E por HTTP (reglas de acceso, errores, `next` malicioso, cookie alterada) |
| 3 · Portal del alumno (`c7842d7`, `f731039`) | Aula virtual, pendientes, calificaciones, horario, kardex, malla, trámites y documento imprimible. | 41 comprobaciones E2E |
| 4 · Portal del profesor (`64acfd3`, `3f91a09`) | Inicio, horario, clases (crear/configurar), actividades en línea y presenciales, calificación, libreta y CSV, alumnos, archivos subidos con control de acceso. | 78 comprobaciones E2E |
| 5 · Portal administrativo | Inicio, bandeja de solicitudes (tomar/aprobar/rechazar, altas y bajas aplicadas al grupo), problemáticas (casos con bitácora) y detección temprana. | 67 comprobaciones E2E |
| 6 · Preparación del backend | `@backend`, `lib/api/`, `PropuestaBACKEND.md`, prueba de flujos, revisión de comentarios de 150 archivos, `/api/health`, optimización de Docker (303 → 274 MB). | 52/52 flujos + 67/67 de regresión |
| Ajustes | Todos los datos de prueba en `src/mocks/`, persistencia en un volumen de Docker, `Frontend/` → `frontend/`, `BACKEND.md` → `PropuestaBACKEND.md`. | 52/52 flujos; datos conservados tras `restart`, `down`/`up` y `up --build` |
| 7 · Base de datos | PostgreSQL 18: 31 tablas en 4 esquemas, Alembic, seed desde los mocks (`PropuestaBASEDATOS.md`). | Migración y seed desde cero, idempotencia |
| 8 · API | FastAPI con los 59 endpoints, JWT HS256 + revocación, Argon2id, límite de intentos, PDF del documento oficial; frontend conectado y `src/mocks/` borrado. | 52/52 flujos contra la API, 10 pruebas pytest, recorrido de todas las páginas |
| Ajustes visuales | Colores de materia y de estado en aula virtual, detalle de tarea, horario y kardex (`tab` nuevo en `CLASS_COLORS`, `TASK_STATUS` exportado). | `tsc` + ESLint; revisión visual del usuario |
| Armar horario | `/alumno/registro`: oferta con buscador, un grupo por materia, bloqueo por cupo o traslape, vista previa en `ScheduleGrid` (`basePath={null}` = bloques sin enlace) y registro simulado en `localStorage`. | `tsc` + ESLint; página renderizada con sesión real |

---

## 2. Estructura

```
CuceiCORE/
├── CLAUDE.md                # local, ignorado por git
├── docs/                    # README.md, CONTEXTO.md, PropuestaBACKEND.md, PropuestaBASEDATOS.md
├── docker-compose.yml       # servicios frontend, frontend-dev (perfil dev), e2e (perfil test), backend (API), db (PostgreSQL 18), db-migrate (Alembic + seed) y pgadmin; volúmenes pg-data, pgadmin-data y backend-files
├── .env.example             # SESSION_SECRET, BACKEND_API_URL, BACKEND_PORT, POSTGRES_*, PGADMIN_*
├── backend/                 # API: app/api (endpoints), app/services (reglas), app/core (seguridad, errores, fechas, archivos), app/schemas, tests/; base: app/db, app/models, migrations/, db/
└── frontend/                # proyecto Next.js (paquete npm: cuceicore-frontend)
    ├── Dockerfile           # etapas deps → dev → builder → e2e → runner
    ├── next.config.ts       # output "standalone", images.unoptimized, serverActions.bodySizeLimit "6mb"
    ├── AGENTS.md, CLAUDE.md # generados por Next 16; no borrar (se regeneran)
    ├── scripts/             # backend-map.mjs y e2e/flujos.mjs
    └── src/
        ├── proxy.ts         # protección de rutas (antes "middleware")
        ├── app/             # rutas (§3)
        ├── components/      # layout/, auth/, shared/, student/, teacher/, admin/, ui/ (shadcn)
        ├── config/          # site, navigation (menú por rol), class-colors, lms, request-types, cases
        ├── lib/             # auth/, actions/, api/, academic.ts, format.ts, routes.ts, utils.ts
        ├── services/        # lecturas server-only por portal (llaman a la API): student.ts, teacher.ts, admin.ts
        └── types/           # roles, user, academic, lms, requests, cases
```

**Capas:** página (Server Component) → `services/*` → `apiRequest` (`lib/api/client.ts`, con el token de la cookie) → API. Las mutaciones van por Server Action → `requireRole` → Zod (formato) → `apiRequest` (la API aplica las reglas y guarda) → `revalidatePath` de los portales. Los errores de la API (`{detail, fieldErrors}`) llegan al formulario con `toActionState`; un 404 se convierte en `null` (`orNull`) y la página llama a `notFound()`. Cada archivo y cada declaración exportada tiene un comentario en español que describe su funcionamiento.

---

## 3. Rutas

`(auth)` y `(dashboard)` son *route groups* (no aparecen en la URL). Cada portal tiene su `layout.tsx` con `requireRole(rol)` + `AppShell`, y un `loading.tsx` con `PageSkeleton`. Las páginas también llaman a `requireRole`.

| Portal | URL | Contenido |
|---|---|---|
| Público | `/` → `/login` | Login con código de 9 dígitos y contraseña |
| Alumno | `/alumno` | 4 indicadores, próximas entregas, clases de hoy, trámites recientes |
| | `/alumno/clases`, `/alumno/clases/[classId]` | Tarjetas de clases; aula con pestañas Tablón / Trabajo de clase / Calificaciones |
| | `/alumno/clases/[classId]/tareas/[taskId]` | Instrucciones, plantillas y material, panel de entrega (o calificación presencial) |
| | `/alumno/pendientes` · `/alumno/calificaciones` | Por entregar / Vencidas / En revisión / Calificadas · desempeño y promedio del semestre |
| | `/alumno/horario` · `/alumno/kardex` · `/alumno/malla` | Cuadrícula semanal · promedio, créditos e historial · malla con el estado de cada materia |
| | `/alumno/registro` | Armar horario: oferta del calendario, selección con créditos, vista previa y registro simulado |
| | `/alumno/tramites`, `/nuevo?tipo=`, `/[id]`, `/[id]/documento` | Catálogo + historial; formulario (constancia, kardex, alta, baja); detalle con línea de tiempo y cancelar; documento imprimible si está aprobada |
| Profesor | `/profesor` · `/profesor/horario` | Indicadores, entregas por revisar, clases de hoy, grupos, fechas de 7 días · horario y horas frente a grupo |
| | `/profesor/clases`, `/nueva`, `/[classId]` (`?tab=`), `/[classId]/configuracion` | Grupos; crear; aula con Tablón / Trabajo / Alumnos / Calificaciones; configurar |
| | `/profesor/clases/[classId]/tareas/[taskId]` y `/editar` | Actividad con indicadores y lista de evaluación; edición |
| | `/profesor/tareas` (`?grupo=`), `/profesor/tareas/nueva` | Pestañas Por calificar / Próximas / Cerradas / Todas; nueva actividad en uno o varios grupos |
| | `/profesor/calificaciones?grupo=` · `/profesor/alumnos` | Resumen + libreta + CSV · alumnos con buscador y filtro "Solo en riesgo" |
| Admin | `/admin` | Indicadores, bandeja prioritaria, actividad reciente, casos por atender, detección temprana, resumen por trámite |
| | `/admin/solicitudes` (`?tipo=&q=`), `/[id]` | Bandeja con pestañas Por atender / En revisión / Resueltas / Canceladas / Todas; detalle con validación de alta/baja, resolución y expediente |
| | `/admin/problematicas` (`?area=&mios=1&q=`), `/nuevo` (`?alumno=&area=&canal=`), `/[id]` | Casos con indicadores y pestañas por estado + detección temprana; alta de caso; detalle con bitácora, notas y gestión |
| API | `/api/archivos/[id]` | Descarga con control de acceso (§5.4) |
| | `/api/profesor/calificaciones/[classId]` | Libreta en CSV con BOM UTF-8 (solo el profesor del grupo) |
| | `/api/health` | `{ status, dataSource, persistence, seededAt, uptimeSeconds }` (público) |

Menús (`config/navigation.ts`): alumno 9 entradas (sección "Inscripción" con Armar horario), profesor 6 y administrativo 3.

---

## 4. Decisiones técnicas

### 4.1 Stack y dependencias

Next 16.3.6 (App Router, Turbopack) · React 19.2.8 · TypeScript 5.9 · Tailwind 4.3 (configuración en `globals.css`, sin `tailwind.config.js`) · shadcn 4.21 sobre `@base-ui/react` 1.8 · `cn` 0.4 (sustituye a clsx + tailwind-merge) · class-variance-authority · lucide-react · next-themes · sonner (toasts) · tw-animate-css · jose 6 (JWT) · zod 4 · server-only.

**Trampas conocidas:**
- Next 16 cambia APIs: consultar `frontend/node_modules/next/dist/docs/` antes de usarlas.
- Base UI usa `render={<Componente />}` en lugar de `asChild`.

### 4.2 Arquitectura

- **Un layout por rol**, no `[role]` dinámico. Menú declarativo en `config/navigation.ts`. `SidebarNav` recibe `role` y no los ítems, porque los íconos no pueden pasar de un componente de servidor a uno de cliente.
- **Doble verificación de acceso:** el proxy (rápido, solo valida el JWT) y `requireRole()` en layouts y páginas. Además, cada Server Action verifica rol y pertenencia. Un recurso ajeno responde `notFound()`; las acciones devuelven error.
- **Datos en PostgreSQL a través de la API:** el navegador nunca habla con la API; las peticiones salen del servidor de Next.js. Los servicios usan `cache()` de React para no repetir una petición dentro del mismo renderizado.
- **Mismos cálculos en los tres portales:** los hace la API (`backend/app/services/academic.py`, copia fiel de `lib/academic.ts`). Las fórmulas están en `PropuestaBACKEND.md` §8.
- **El profesor solo ve sus grupos** (`professorCode` = código en sesión); nunca se confía en el NRC del formulario. **El administrativo ve todo**; el área de cada trámite es informativa.
- **Formularios:** `onSubmit` + `startTransition(() => formAction(fd))`, porque `<form action>` en React 19 reinicia los campos no controlados. Selectores `<select>` nativos. Las listas dinámicas viven en estado y se agregan al `FormData`. El estado derivado de props se sincroniza comparando con el valor previo, sin efectos. Los resultados se confirman con toasts.
- **Filtros por URL** (`?grupo=`, `?tipo=`, `?q=`, `?tab=`…) y búsqueda con formulario GET: funcionan sin JavaScript y la búsqueda ignora acentos.
- **Documentos:** página imprimible (`window.print()`, `print:hidden` en el shell) con un "sello" SHA-256 de folio + código, sin validez oficial. Además, al aprobar, la API guarda el PDF oficial (`lms.files`, kind `documento`), que se descarga desde esa misma página. El CSV de calificaciones lo genera la API; `/api/profesor/calificaciones/[classId]` es su proxy.

### 4.3 Fechas y zona horaria

- Todo se formatea en `America/Mexico_City` de forma explícita (servidor y cliente coinciden). El contenedor usa `TZ=America/Mexico_City`.
- `datetime-local` y `date` se interpretan con desfase fijo `-06:00` (sin horario de verano desde 2022). Una fecha compromiso de tipo `date` significa las 23:59 de ese día. Las fechas sugeridas se calculan en el servidor para evitar errores de hidratación.
- Días hábiles: de lunes a viernes, sin festivos (`businessDaysBetween`).

### 4.4 Datos y persistencia

- **PostgreSQL** (volumen `pg-data`): la tarea `db-migrate` aplica Alembic y siembra los datos de prueba si la base está vacía (`backend/app/db/seed.py` desde `backend/db/seed/mock-data.json`, exportado de los antiguos mocks del frontend). Reiniciar: `docker compose run --rm db-migrate python -m app.db.seed --reset`.
- **Archivos** (volumen `backend-files`, `FILES_DIR`): material, entregas y documentos emitidos; la base solo guarda sus metadatos. Las plantillas vienen de `backend/db/seed/plantillas/`.
- **Semillas:** fechas relativas al día de siembra (siempre hay tareas vencidas, próximas y futuras). Datos de compañeros deterministas con hash FNV-1a, más casos forzados (`FORCED_MISSING`, `FORCED_LATE`). Las entregas en línea se califican 3 días después de la fecha límite y las tardías tienen −10.
- **IDs:** NRC nuevos desde 209001 (secuencia `acad.nrc_seq`). Tareas y avisos son enteros (la API los envía como texto) y los archivos UUID. Folios `TR-AAAA-NNNNN` (el siguiente sembrado es el 19) y `CS-AAAA-NNNN` (el 36), con `core.next_folio`.
- **Archivos subidos:** el material publicado en varios grupos se copia una vez por grupo. Se libera al anular una entrega, quitar un adjunto o borrar una tarea. Límite: 5 archivos y 5 MB por operación (`config/lms.ts`).

### 4.5 Reglas de negocio (las aplica la API)

El frontend solo valida el formato con Zod para responder rápido; la API vuelve a validar y aplica las reglas. El detalle completo (validaciones, mensajes, códigos de error) está en `PropuestaBACKEND.md` §6. En resumen:
- **Entregas:** solo en línea, sin calificar y sin entrega previa. Pasada la fecha límite queda "entregada tarde". Solo se puede anular si no está calificada.
- **Trámites:** unión discriminada por tipo. El alta exige materia disponible o reprobada, cupo y que no haya traslape; la baja, que el alumno esté inscrito. No se permiten duplicados activos del mismo grupo. Solo se cancela en estado "enviada".
- **Clases:** sección `D` + 2 dígitos, sin repetir materia + sección, de 1 a 4 sesiones entre 07:00 y 21:00, sin traslapes propios ni con otros grupos del profesor. Quitar un alumno conserva sus entregas.
- **Actividades:** una por grupo; la suma de ponderaciones es ≤ 100 % por grupo (los grupos sembrados ya suman 100 %). No se puede cambiar la modalidad si ya hay entregas. Opcionalmente publican un aviso automático.
- **Calificar:** todo o nada para el grupo. `gradedAt` solo cambia en las filas modificadas. Vaciar una calificación la retira. Las presenciales crean el registro sin archivos.
- **Solicitudes (admin):** Tomar pasa de enviada a en revisión. Al resolver directo desde "enviada", se registra primero la revisión. El motivo es obligatorio al rechazar. **Aprobar un alta o una baja la aplica al grupo** en la misma transacción, tras revalidar con el grupo bloqueado: el alta inscribe en el grupo de la oferta; la baja marca la inscripción como `baja` y conserva las entregas. Cupo restante = capacidad − inscritos.
- **Casos:** la bitácora registra cada cambio de campo; si nada cambió, no se escribe. Una nota sobre un caso abierto lo pasa a "en seguimiento". Un caso resuelto exige solución y no admite notas hasta reabrirlo.
- **Detección temprana** (calculada, no almacenada): promedio < 60 en una clase, ≥ 2 actividades faltantes o materias reprobadas sin acreditar.

### 4.6 Conexión con la API

- **Etiqueta `@backend <id>`** en cada función que llama a la API (67 con endpoint y 3 `local`); `npm run backend:map` falla si falta alguna o si un id no existe.
- **`lib/api/endpoints.ts`** es la fuente de verdad (59 endpoints, `buildPath`). **`lib/api/client.ts`**: `apiRequest`, `ApiError`, `orNull`, `toActionState`; la URL sale de `BACKEND_API_URL` (por defecto `http://localhost:8000`; en Docker, `http://backend:8000`).
- **Next.js es el único cliente de FastAPI:** el token queda en la cookie `httpOnly`. Los Route Handlers de `/api/archivos/[id]` y del CSV son proxies del binario de la API.
- **API (`backend/app`):** `api/` (rutas delgadas), `services/` (vistas y reglas; `data.py` arma el JSON con la forma exacta de los tipos del frontend y omite los campos opcionales vacíos), `core/` (configuración, JWT, dependencias, errores, fechas en hora de Guadalajara, almacenamiento) y `schemas/` (cuerpos de entrada). Una transacción por petición, confirmada antes de responder.
- **Prueba de flujos a través de la interfaz:** usa el login real y lee los ids de las Server Actions de los chunks servidos por HTTP.

### 4.7 Docker

- **`runner`:** standalone (274 MB), usuario `nextjs` (uid 1001), `HEALTHCHECK` sobre `/api/health`. Arranca cuando la API está sana.
- **`backend`:** Python 3.13 slim, usuario `api` (uid 10001), `HEALTHCHECK` sobre `/api/v1/health` (consulta la base), volumen `backend-files` en `/data/files`.
- `sharp` y `@img` se borran en `builder`: borrarlos en la etapa final no reduce el tamaño, porque las capas se suman.
- npm, yarn y corepack se quitan de la imagen final: reduce herramientas disponibles, no el tamaño.

---

## 5. Datos de prueba y seguridad

### 5.1 Cuentas (seed de la base; contraseñas en Argon2id)

El primer rol es el principal (a su portal se entra al iniciar sesión).

| Código | Contraseña | Nombre | Roles | Área |
|---|---|---|---|---|
| 219345678 | Alumno2024 | Ana Sofía Ramírez Torres | alumno | Ing. en Computación |
| 220456789 | Alumno2024 | Diego Hernández Castillo | alumno | Ing. en Computación |
| 208765432 | Profesor2024 | Dra. María Elena Vázquez Ruiz | profesor | Depto. de Ciencias Computacionales |
| 205123456 | Mixto2024 | Mtro. Jorge Luis Navarro Pérez | profesor, admin | Coordinación de Ing. en Computación |
| 201987654 | Admin2024 | Lic. Laura Patricia Gómez Silva | admin | Control Escolar |

Los correos son `cuceicore.<nombre>.<apellido>@gmail.com`. Navarro entra a `/admin` desde "Cambiar de portal".

### 5.2 Semillas (`backend/db/seed/mock-data.json`)

- **Catálogos:** calendario `2026B`; malla de 48 materias en 8 semestres (351 créditos); 14 compañeros ficticios sin cuenta; 4 plantillas Markdown; oferta determinista de 2 grupos por materia (`offering.ts`).
- **Alumnos:**

  | | Ana Sofía | Diego |
  |---|---|---|
  | Semestre / ingreso | 6.º / 2024A | 3.º / 2025B |
  | Kardex | 1.º a 5.º; Ecuaciones Diferenciales con 48 en ordinario y 70 en extraordinario; no ha cursado CC504 | 1.º y 2.º; FI200 reprobada con 41 |
  | Grupos | 204511, 204523, 204537, 204542, 204548, 204555 | 203410, 203422, 203435, 203441, 203456, 203468 |
  | Casos forzados | 204555-t1 faltante; 204537-t2 tarde | 203456-t2 tarde |
  | Solicitudes | TR-2026-00007 aprobada (con documento), 00011 rechazada, 00015 en revisión | TR-2026-00018 enviada |

- **Profesores:** Vázquez imparte 204511, 204542 y 203435; al arrancar tiene 8 presenciales por calificar en 203435. Navarro imparte 204523, 204548, 203441 y 203456; tiene 7 entregas por revisar en 204523 (1 tarde) y 8 presenciales. Los demás profesores no tienen cuenta.
- **Casos** (CS-2026-0028 a 0035): cubren las 3 áreas, las 4 prioridades y los 3 estados.
  - Laura tiene asignados el 0028, 0029 y 0031; Navarro, el 0030, 0032 y 0034; el 0033 y el 0035 están sin asignar.
  - El 0028 se relaciona con el rechazo de TR-00011 y el 0032 con la FI200 de Diego.
  - El 0030 tiene el compromiso vencido y el 0035 es urgente.
- **Para probar el admin:** TR-00018 (al aprobarla genera la constancia) y el alta de FI200 de Diego en el grupo 205023 (1 lugar).

### 5.3 Sesión

- **Cookie `cuceicore_session`:** `httpOnly`, `SameSite=Lax`, 8 h. `Secure` solo en producción y si `SESSION_COOKIE_SECURE ≠ "false"`.
- **JWT HS256** emitido por la API con `sub`, `roles`, `iat`, `exp` y `jti` (registrado en `core.auth_sessions`). El frontend solo lo verifica (`verifySessionToken`: firma, expiración y forma) con el mismo `SESSION_SECRET`. Sin la variable, desarrollo usa la misma clave de respaldo en ambos lados y producción falla.
- **Revocación:** el logout marca el `jti` como revocado; `requireRole` consulta `GET /auth/me` y, si la API rechaza el token, envía a `/login?expirada=1`, donde el proxy borra la cookie (evita un ciclo de redirecciones).
- **Login:** Zod (`^\d{9}$`), mensaje genérico ante credenciales incorrectas. La API verifica Argon2id, registra cada intento (`core.login_attempts`) y bloquea un código tras 5 fallos en 15 min. `?next=` solo se acepta si empieza con una sola `/`, pertenece a un portal y el usuario tiene ese rol (evita redirecciones abiertas).
- **Proxy:** `/` y `/login` redirigen al portal si hay sesión. Un portal sin sesión va a `/login?next=`; un portal de un rol que el usuario no tiene va a su propio portal. El portal se detecta por prefijo exacto (`/admin` o `/admin/…`).

### 5.4 Acceso a archivos y nivel de seguridad

| Archivo | Quién lo descarga |
|---|---|
| Plantilla | Cualquier usuario con sesión |
| Material | Quien lo subió, el profesor del grupo y los alumnos inscritos |
| Entrega | El alumno que la subió y el profesor del grupo |
| Documento emitido | El alumno dueño y el personal administrativo |

Sin sesión: 401. Sin permiso o inexistente: 404 (no revela si existe).

**Cubierto:** doble verificación de rutas, token firmado y revocable, contraseñas con Argon2id, límite de intentos, validación en la API, mensajes genéricos, protección de `next`, cookie `httpOnly`/`Lax`, verificación de pertenencia en cada endpoint, descargas y CSV, auditoría de calificaciones (`app.user_code`).

**Pendiente para producción:** HTTPS y `Secure`, secreto real, validar el tipo real de los archivos y analizarlos con antivirus, almacenamiento de objetos si se despliega en serverless.

---

## 6. Comandos y variables

Desde la raíz del repositorio; la app queda en http://localhost:3000.

```bash
docker compose up --build -d                            # base + API + frontend
docker compose logs -f frontend backend
docker compose down                                     # detener (conserva los datos)
docker compose run --rm db-migrate python -m app.db.seed --reset   # reiniciar los datos de prueba
docker compose --profile dev up --build frontend-dev    # desarrollo (detener producción antes: mismo puerto)
docker compose --profile test run --rm --build e2e      # prueba de flujos (52; con datos recién sembrados)
docker rmi cuceicore-frontend:e2e                       # la imagen de prueba no se conserva
```

Desde `frontend/` (Node ≥ 20.9; `backend:map` requiere ≥ 22.18):

```bash
npm install && npm run dev
npm run build · npm run lint · npx tsc --noEmit
npm run backend:map · npm run backend:map:md · npm run test:flujos
npx shadcn@latest add <componente>        # comentar después
```

| Variable | Uso | Valor en Docker |
|---|---|---|
| `SESSION_SECRET` | Clave del JWT (la API firma, el frontend verifica) | `${SESSION_SECRET:-cuceicore-docker-local-secret-cambiar}` |
| `SESSION_COOKIE_SECURE` | `false` para servir por http://localhost | `false` (producción) |
| `BACKEND_API_URL` | URL de FastAPI | `${BACKEND_API_URL:-http://backend:8000}` |
| `TZ` | Zona horaria del proceso | `America/Mexico_City` |

Se sobrescriben con un `.env` en la raíz (plantilla: `.env.example`). Se leen en tiempo de ejecución, sin recompilar.

---

## 7. Pruebas

- **Prueba de flujos del repositorio** (`frontend/scripts/e2e/flujos.mjs`, 52 comprobaciones):
  - salud del servicio y login de las 5 cuentas;
  - trámite completo (tomar, aprobar, documento, rechazo, cancelación);
  - alta y baja con su efecto en horario y listas;
  - clase → actividad con material → entrega → calificación → detección temprana → caso resuelto;
  - aislamiento entre usuarios y logout.
- **Pruebas de la API** (`backend/tests`, pytest): formato de errores y flujos completos contra PostgreSQL real; cada prueba corre en una transacción que se revierte (necesitan datos recién sembrados).
- **Pruebas por fase** (scripts temporales, fuera del repo): 41 (alumno), 78 (profesor) y 67 (administrativo).
  - **Técnica:** firman sesiones con `jose` y la clave de Docker, e invocan las Server Actions con `POST` + encabezado `Next-Action` y el cuerpo de `encodeReply`, igual que el cliente de React.
- **Trampas al probar por HTTP:**
  - Con `loading.tsx`, `notFound()` responde 200 y el 404 viaja en el payload (`NEXT_HTTP_ERROR_FALLBACK;404`).
  - Las pestañas inactivas no vienen en el HTML inicial.
  - React separa el texto con `<!-- -->`, así que se busca en el texto sin etiquetas.
  - La cabecera `x-action-redirect` puede terminar en `;push`.

---

## 8. Convenciones

- Todo el código se comenta en español: encabezado de archivo, JSDoc en lo exportado y la lógica no evidente.
- Los comentarios describen el funcionamiento **actual**, sin planes futuros ni fases (petición del usuario).
- Imports con alias `@/` (→ `src/`), primero los externos. Componentes de servidor por defecto; `"use client"` solo con estado, eventos o hooks del navegador.
- Toda función nueva que llame a la API lleva su etiqueta `@backend` (lo valida `backend:map`).

---

## 9. Próximos pasos

1. Visto bueno de la Fase 8 y marcar B1-B7 en `CLAUDE.md`.
2. Producción: HTTPS, secreto real, almacenamiento de objetos para los archivos (serverless) y antivirus.
3. Pendiente del usuario: el texto "fase posterior" de la página 404.
4. Armar horario: conectar "Registrar materias" a un endpoint de inscripción (hoy solo guarda en `localStorage`) y mostrar esos registros a Control Escolar.
5. Revisión visual pendiente de los portales de profesor y administrativo.
