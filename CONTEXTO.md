# CONTEXTO.md — Bitácora técnica de CuceiCORE

> **Propósito:** registro técnico de lo construido hasta ahora. `CLAUDE.md` contiene las reglas, el alcance y el roadmap; este archivo explica **cómo funciona el código por dentro** y **dónde nos quedamos**. Debe actualizarse al cerrar cada fase.

**Última actualización:** 2026-09-24 (cierre de la Fase 4)

---

## 1. Estado actual

| Fase | Estado |
|---|---|
| Fase 1 — Inicialización y estructura base | ✅ Completada y aprobada |
| Fase 2 — Autenticación y ruteo por roles | ✅ Completada y aprobada |
| Fase 3 — Dashboard de alumnos | ✅ Completada y aprobada |
| Fase 4 — Dashboard de profesores | ✅ Completada y aprobada |
| Fase 5 — Dashboard de administrativos | ⏳ Siguiente, sin iniciar |
| Fase 6 — Documentación para el backend | ⏳ Sin iniciar |

**Dónde nos quedamos:**
- Fases 1, 2, 3 y 4 aprobadas y marcadas con `[x]` en `CLAUDE.md`.
- Commits en `main`:

  | Commit | Contenido |
  |---|---|
  | `bda83e2` | Inicio de estancias |
  | `235a37a` | Fase 1 |
  | `197f2df` | Fase 2 |
  | `c7842d7` | Fase 3: portal del alumno (LMS, información académica y trámites) |
  | `f731039` | Marcar Fase 3 como completada |
  | `f9ae467` | Contexto actualizado |
  | `64acfd3` | Fase 4 completada (inicio y horario del profesor) |
  | `3f91a09` | Fase 4.1 completada (clases, actividades, evaluación y almacenamiento de archivos) |

- Siguiente: **Fase 5 — Dashboard de administrativos** (ver §6). Resolverá las solicitudes que ya crean los alumnos en `mock-db.requests`.
- `/admin` sigue mostrando solo `ModulePreviewGrid`. Sus entradas de menú ya existen en `config/navigation.ts`, pero `/admin/solicitudes` y `/admin/problematicas` todavía dan 404.
- El portal del profesor está completo: todas las entradas de su menú tienen página.

**Pendientes / observaciones abiertas:**
- **Textos visibles con "fase":**
  - Siguen en la página 404 ("…un módulo que se desarrollará en una fase posterior") y en la insignia "Fase N" de `ModulePreviewGrid` (hoy solo `phase={5}` en `/admin`).
  - El usuario no ha decidido si se cambian. La insignia desaparecerá cuando se reemplace el inicio de `/admin`.
- **Datos que no persisten:** los datos simulados viven en memoria. Si se reinicia el contenedor, se pierden las clases, tareas, avisos, calificaciones, entregas, archivos subidos y solicitudes creadas.
- **Entregas sembradas sin contenido:** las entregas de las semillas solo tienen metadatos; al descargarlas, `/api/archivos/[id]` responde 404. Solo los archivos subidos durante el uso tienen contenido.

### 1.1 Bitácora por fase

**Fase 1 — Inicialización (aprobada)**
- Proyecto Next.js 16 (TypeScript, App Router, `src/`) en `Frontend/`. Se instalaron Tailwind v4, shadcn/ui (Base UI), Lucide, next-themes y sonner.
- Docker multi-etapa con `output: "standalone"` y `docker-compose.yml` con perfiles de producción y desarrollo.
- `AppShell` compartido: sidebar, menú móvil, encabezado, menú de usuario y tema. Menú por rol en `config/navigation.ts`.
- Rutas `/login`, `/alumno`, `/profesor`, `/admin` y la página 404, con la paleta en azul institucional.
- Todos los comentarios en español; los componentes de shadcn también se documentaron.

**Fase 2 — Autenticación y ruteo por roles (aprobada)**
- **Nuevas rutas y archivos:**
  - `src/proxy.ts` (protección de rutas).
  - `src/lib/auth/` (`session-token.ts`, `session.ts`, `dal.ts`, `actions.ts`).
  - `src/mocks/users.ts`.
  - `src/types/user.ts`.
  - `src/components/auth/` (`login-form.tsx`, `demo-accounts.tsx`).
  - `src/components/ui/alert.tsx`.
- **Rutas modificadas:**
  - `/login`: formulario real con Server Action; se quitaron los accesos directos de vista previa.
  - `(auth)/layout.tsx`: pasó a dos columnas.
  - Layouts de rol: ahora son `async` y usan `requireRole()`.
  - `AppShell` y `UserMenu`: reciben el `User` real, y el menú incluye "Cambiar de portal" y "Cerrar sesión".
- **Lógica:**
  - Login por código de 9 dígitos + contraseña, validado con Zod.
  - Sesión en JWT HS256 dentro de una cookie `httpOnly` (8 h).
  - Proxy + DAL como doble verificación.
  - `?next=` con protección contra redirecciones abiertas.
  - Soporte de roles mixtos.
- **Mocks:** 5 cuentas (2 alumnos, 1 profesor, 1 profesor+administrativo y 1 administrativo), cada una con su correo Gmail.
- **Dependencias nuevas:** `jose`, `zod` y `server-only`.
- **Docker/infra:** variables `SESSION_SECRET`, `SESSION_COOKIE_SECURE` y `SHOW_DEMO_ACCOUNTS`; archivos `.env.example` y `.gitignore` en la raíz.
- **Verificación:** prueba E2E por HTTP (reglas de acceso por rol, errores de formulario, `next` malicioso, cookie alterada) y prueba del usuario en navegador.

**Fase 3 — Dashboard de alumnos (aprobada; commits `c7842d7` y `f731039`)**
- **Nuevas rutas** (todas bajo `(dashboard)/alumno/`, protegidas por `requireRole("alumno")` en layout y página):

  | URL | Contenido |
  |---|---|
  | `/alumno` | Inicio: 4 indicadores, próximas entregas, clases de hoy y trámites recientes |
  | `/alumno/clases` | Tarjetas de las clases inscritas (estilo Classroom) |
  | `/alumno/clases/[classId]` | Aula virtual: portada y pestañas Tablón / Trabajo de clase / Calificaciones |
  | `/alumno/clases/[classId]/tareas/[taskId]` | Instrucciones, plantillas descargables y panel de entrega (o calificación presencial) |
  | `/alumno/pendientes` | Tareas de todas las clases en pestañas: Por entregar / Vencidas / En revisión / Calificadas |
  | `/alumno/calificaciones` | Desempeño por clase y promedio del semestre |
  | `/alumno/horario` | Cuadrícula semanal y tabla de materias inscritas |
  | `/alumno/kardex` | Promedio general, créditos e historial por calendario |
  | `/alumno/malla` | Malla curricular gráfica, con el estado de cada materia |
  | `/alumno/tramites` | Catálogo de trámites + historial de solicitudes |
  | `/alumno/tramites/nuevo?tipo=…` | Formulario dinámico (constancia, kardex certificado, alta, baja) |
  | `/alumno/tramites/[id]` | Detalle, línea de tiempo del estado y botón para cancelar |
  | `/alumno/tramites/[id]/documento` | Constancia o kardex imprimible (solo si la solicitud está aprobada) |
  | `/api/archivos/[id]` | Descarga de plantillas (requiere sesión) |

- **Nuevas capas:**
  - `src/lib/mock-db/`: base de datos en memoria.
  - `src/services/student.ts`: lecturas.
  - `src/lib/actions/student.ts`: Server Actions.
  - `src/lib/academic.ts`: cálculos puros.
  - `src/lib/format.ts`: formatos.
  - `src/mocks/data/`: semillas.
- **Componentes nuevos:**
  - `components/shared/`: `stat-card`, `empty-state`, `status-badges` y `print-button`.
  - `components/student/`: `class-card`, `task-list-item`, `submission-panel`, `schedule-grid`, `request-form` y `cancel-request-button`.
  - `app/(dashboard)/alumno/loading.tsx`: esqueletos de carga.
- **UI:** se agregaron `tabs`, `table`, `progress`, `dialog`, `skeleton`, `textarea` y `native-select`, todos comentados. `select` y `radio-group` se eliminaron por no usarse.
- **Configuración:**
  - Archivos nuevos: `config/class-colors.ts`, `config/request-types.ts` y `config/lms.ts`.
  - El menú del alumno ahora tiene 8 entradas.
  - `next.config.ts`: `serverActions.bodySizeLimit = "6mb"`.
- **Docker:** se agregó `TZ=America/Mexico_City` a ambos servicios.
- **Verificación:** 41 comprobaciones E2E por HTTP contra el contenedor:
  - las 13 páginas;
  - aislamiento entre alumnos;
  - descarga de plantillas con y sin sesión;
  - entregar / doble entrega / anular;
  - crear, validar, duplicar y cancelar trámites;
  - alta bloqueada;
  - baja de un grupo ajeno;
  - rechazo de otro rol.

**Fase 4 — Dashboard de profesores (aprobada; commits `64acfd3` y `3f91a09`)**
- **Nuevas rutas** (todas bajo `(dashboard)/profesor/`, protegidas por `requireRole("profesor")` en el layout y en cada página):

  | URL | Contenido |
  |---|---|
  | `/profesor` | Inicio: 4 indicadores (grupos, alumnos, entregas por revisar, presenciales por calificar), entregas por revisar, clases de hoy, tabla de grupos y fechas límite de los próximos 7 días |
  | `/profesor/horario` | Cuadrícula semanal de sus grupos, horas frente a grupo y tabla de grupos (entrada nueva en el menú) |
  | `/profesor/clases` | Tarjetas de todos sus grupos + botón "Nueva clase" |
  | `/profesor/clases/nueva` | Formulario de creación de clase |
  | `/profesor/clases/[classId]` | Aula del grupo: portada y pestañas Tablón / Trabajo de clase / Alumnos / Calificaciones (`?tab=` elige la inicial) |
  | `/profesor/clases/[classId]/configuracion` | Mismo formulario en modo edición (portada, horario y alumnos) |
  | `/profesor/clases/[classId]/tareas/[taskId]` | Actividad: instrucciones, material, indicadores y lista de evaluación |
  | `/profesor/clases/[classId]/tareas/[taskId]/editar` | Edición de la actividad |
  | `/profesor/tareas` | Actividades de todos los grupos: filtro `?grupo=` y pestañas Por calificar / Próximas / Cerradas / Todas |
  | `/profesor/tareas/nueva?grupo=…` | Formulario de actividad (en uno o varios grupos) |
  | `/profesor/calificaciones?grupo=…` | Resumen de todos los grupos + libreta del grupo elegido + exportación CSV |
  | `/profesor/alumnos` | Alumnos de todos sus grupos con buscador y filtros |
  | `/api/profesor/calificaciones/[classId]` | Route Handler: libreta del grupo en CSV (solo el profesor del grupo) |

- **Nuevas capas:**
  - `src/services/teacher.ts`: lecturas del profesor (solo grupos con `professorCode` = código en sesión).
  - `src/lib/actions/teacher.ts`: Server Actions `createClass`, `updateClass`, `postAnnouncement`, `deleteAnnouncement`, `saveTask`, `deleteTask` y `gradeTask`.
- **Componentes nuevos:**
  - `components/teacher/`: `class-form`, `task-form`, `grading-form`, `announcement-composer`, `delete-task-button`, `students-table` (cliente); `teacher-class-card`, `teacher-task-row`, `gradebook-table` (servidor).
  - `components/shared/`: `page-skeleton` (esqueleto de carga común), `field-error` (error bajo un campo) y `schedule-grid` (movido desde `student/`, ahora con prop `basePath`).
  - `app/(dashboard)/profesor/loading.tsx`.
- **Cambios en capas existentes:**
  - `lib/mock-db`: colección `files` (contenido de archivos subidos), consecutivos `nextClassNumber` y `nextId`, y funciones `nextId`, `storeUploadedFiles` y `deleteStoredFiles`.
  - `/api/archivos/[id]`: además de las plantillas, sirve los archivos subidos con control de acceso.
  - `submitTask` / `unsubmitTask` del alumno: guardan y liberan el contenido de los archivos; `SubmissionPanel` enlaza los archivos entregados para descargarlos.
  - Las acciones del alumno revalidan también `/profesor`.
  - `lib/format.ts`: `toDateTimeLocal` y `fromDateTimeLocal` para `<input type="datetime-local">`.
  - `types/academic.ts`: `ScheduleEntry` se movió aquí desde `services/student.ts` (lo usan ambos portales).
  - `ActionState` ganó el campo opcional `message` (texto de éxito para los toasts).
  - `ModulePreviewGrid` ya no se usa en `/profesor`.
- **Verificación:** 78 comprobaciones E2E por HTTP contra el contenedor, invocando las Server Actions igual que el cliente de React (ver §5). El usuario la probó en el navegador y la aprobó.

---

## 2. Estructura del proyecto

```
CuceiCORE/
├── CLAUDE.md               # Reglas, alcance y roadmap (NO es bitácora)
├── CONTEXTO.md             # Este archivo
├── docker-compose.yml      # Orquestación local (servicios frontend y frontend-dev)
├── .env.example            # Plantilla de variables de entorno para docker compose
├── .gitignore              # Ignora .env (secretos) en la raíz
├── backend/                # Vacía. El backend (FastAPI) está fuera del alcance actual
└── Frontend/               # Proyecto Next.js (todo el trabajo está aquí)
    ├── Dockerfile          # Build multi-etapa: deps → dev → builder → runner
    ├── .dockerignore
    ├── next.config.ts      # output: "standalone" (imagen Docker ligera)
    ├── components.json     # Configuración del CLI de shadcn/ui
    ├── eslint.config.mjs / postcss.config.mjs / tsconfig.json
    ├── AGENTS.md, CLAUDE.md  # Generados por Next 16 (avisos para agentes de IA). No borrar: se regeneran
    ├── README.md           # Resumen: comandos, cuentas de prueba, estructura
    ├── public/             # Estáticos (solo .gitkeep por ahora)
    └── src/
        ├── proxy.ts        # Protección de rutas antes de renderizar (ex-"middleware")
        ├── app/            # Rutas (App Router)
        ├── components/     # Componentes React
        ├── config/         # Configuración del sitio y menús por rol
        ├── lib/            # Lógica: rutas, utilidades, autenticación
        ├── mocks/          # Datos simulados (users.ts + data/ con semillas)
        ├── services/       # Lecturas server-only que arman "vistas" para las páginas
        └── types/          # Tipos de dominio
```

> **¿Por qué la carpeta se llama `Frontend/` con mayúscula?** Ya existía en el repo. Como npm no permite mayúsculas en el nombre del paquete, el paquete se llama `cuceicore-frontend` y el proyecto se generó en otra carpeta antes de moverlo.

### 2.1 Rutas (`src/app/`)

Los paréntesis `(auth)` y `(dashboard)` son **route groups**: organizan carpetas y permiten layouts distintos **sin aparecer en la URL**.

| Archivo | URL | Descripción |
|---|---|---|
| `app/layout.tsx` | todas | Layout raíz: `lang="es"`, fuentes Geist (`--font-sans`) y Geist Mono, metadatos con plantilla `"%s \| CuceiCORE"` y `<Providers>`. |
| `app/page.tsx` | `/` | Respaldo: `redirect("/login")`. En la práctica, el proxy intercepta `/` antes de llegar aquí. |
| `app/not-found.tsx` | cualquier ruta inexistente | Página 404 con enlace a `/login`. |
| `app/globals.css` | — | Tailwind v4, tokens de color (claro/oscuro) y azul institucional. |
| `app/(auth)/layout.tsx` | `/login` | Dos columnas: panel institucional azul (solo `lg+`) y columna del formulario. |
| `app/(auth)/login/page.tsx` | `/login` | Server Component: lee `?next=`, arma la lista de cuentas de prueba y renderiza `<LoginForm>`. |
| `app/(dashboard)/{alumno,profesor,admin}/layout.tsx` | `/alumno/*`, `/profesor/*`, `/admin/*` | `async`: llama a `requireRole(rol)` y envuelve con `<AppShell role user>`. |
| `app/(dashboard)/alumno/**` | `/alumno/*` | Portal del alumno completo. Ver la tabla de rutas de la Fase 3 en §1.1. |
| `app/(dashboard)/profesor/**` | `/profesor/*` | Portal del profesor completo. Ver la tabla de rutas de la Fase 4 en §1.1. |
| `app/(dashboard)/admin/page.tsx` | `/admin` | Página de inicio provisional: `PageHeader` + `ModulePreviewGrid`. |
| `app/api/archivos/[id]/route.ts` | `/api/archivos/[id]` | Route Handler: descarga de plantillas y de archivos subidos (material y entregas); exige sesión y aplica reglas de acceso (§4.7). |
| `app/api/profesor/calificaciones/[classId]/route.ts` | `/api/profesor/calificaciones/[classId]` | Route Handler: exporta la libreta del grupo en CSV; solo el profesor del grupo. |

### 2.2 Componentes (`src/components/`)

| Archivo | Tipo | Función |
|---|---|---|
| `providers.tsx` | Cliente | `ThemeProvider` (next-themes, `attribute="class"`, claro por defecto), `TooltipProvider` y `<Toaster>` (sonner, arriba a la derecha). |
| `layout/app-shell.tsx` | Servidor | Estructura de los dashboards: sidebar fijo (`lg+`), encabezado fijo (menú móvil, insignia "Portal X", cambio de tema, menú de usuario) y `<main>` con `max-w-6xl`. Props: `role`, `user`, `children`. |
| `layout/sidebar-nav.tsx` | Cliente | Pinta `NAVIGATION[role]`. Usa `usePathname()` para resaltar el enlace activo: la raíz del rol solo con coincidencia exacta, los módulos también con subrutas. Recibe `role` (no los ítems) porque los íconos son funciones y no pueden pasar de un Server Component a uno de cliente. |
| `layout/mobile-nav.tsx` | Cliente | Botón hamburguesa (`< lg`) que abre un `Sheet` lateral con `SidebarNav`. El estado `open` se cierra con `onNavigate`. |
| `layout/user-menu.tsx` | Cliente | Avatar con iniciales. El menú muestra nombre, código, correo y área; "Cambiar de portal" (solo si hay más de un rol) y "Cerrar sesión" (llama a la Server Action `logout` dentro de `useTransition`). |
| `layout/theme-toggle.tsx` | Cliente | Alterna claro/oscuro con `resolvedTheme`. Ambos íconos existen en el DOM y el CSS (`dark:`) decide cuál se ve, para evitar parpadeo al hidratar. |
| `layout/brand-logo.tsx` | Servidor | Ícono `Cpu` + "CuceiCORE". Con `showSubtitle` muestra "Ingeniería en Computación". |
| `layout/page-header.tsx` | Servidor | `<h1>`, descripción y acciones opcionales a la derecha. |
| `layout/module-preview-grid.tsx` | Servidor | Tarjetas enlazadas con los módulos del rol: aplana `NAVIGATION[role]` y descarta "Inicio" (ruta de un solo segmento). La prop `phase` pinta la insignia "Fase N". Contenido temporal: hoy solo lo usa `/admin`. |
| `auth/login-form.tsx` | Cliente | Formulario de acceso con `useActionState(login)`. Ver §4.3. |
| `auth/demo-accounts.tsx` | Cliente | `<details>` plegable con las cuentas de prueba; al pulsar una se llama `onSelect` y se rellena el formulario. |
| `shared/*` | Servidor/Cliente | Piezas reutilizables entre portales: `stat-card`, `empty-state`, `status-badges` (estados de tarea y de solicitud), `print-button` (cliente), `page-skeleton`, `field-error` y `schedule-grid` (horario semanal; `basePath` define a qué aula enlaza cada bloque). |
| `student/*` | Mixto | Componentes del portal del alumno (ver §1.1, Fase 3). `submission-panel` y `cancel-request-button` confirman con toasts de sonner. |
| `teacher/*` | Mixto | Componentes del portal del profesor (ver §2.5). Los formularios confirman con toasts de sonner. |
| `ui/*` | Mixto | Componentes de shadcn/ui: `alert`, `avatar`, `badge`, `button`, `card`, `dialog`, `dropdown-menu`, `input`, `label`, `native-select`, `progress`, `separator`, `sheet`, `skeleton`, `sonner`, `table`, `tabs`, `textarea`, `tooltip`. Comentados en español. |

### 2.3 Configuración, lógica, mocks y tipos

| Archivo | Contenido |
|---|---|
| `config/site.ts` | `siteConfig`: nombre, descripción, institución y carrera piloto. |
| `config/navigation.ts` | `NAVIGATION: Record<Role, NavSection[]>`: menú lateral de cada rol (título, `href`, ícono Lucide). Fuente única del menú y de las tarjetas de inicio. El profesor tiene 6 entradas: Inicio, Mis clases, Tareas, Horario, Calificaciones y Alumnos. |
| `lib/routes.ts` | `ROUTES`, `dashboardPathFor(role)`, `requiredRoleForPath(pathname)` y `resolvePostLoginPath(next, roles)`. Sin dependencias de servidor ni de cliente: lo usan el proxy y los componentes. |
| `lib/utils.ts` | `cn()` (reexporta el paquete `cn`) y `getInitials(name)`. |
| `lib/auth/session-token.ts` | Firma y verificación del JWT con `jose`. Constantes `SESSION_COOKIE` y `SESSION_DURATION_SECONDS`. No importa `next/headers` para que el proxy pueda usarlo. |
| `lib/auth/session.ts` | `server-only`. `createSession`, `readSession` y `deleteSession` sobre la cookie mediante `cookies()`. |
| `lib/auth/dal.ts` | `server-only`. `getCurrentUser()` (memorizado con `cache`) y `requireRole(role)`. |
| `lib/auth/actions.ts` | `"use server"`. Server Actions `login` y `logout`. |
| `mocks/users.ts` | `server-only`. `MOCK_USERS`, `findUserByCredentials` y `findUserByCode`. |
| `types/roles.ts` | `Role = "alumno" \| "profesor" \| "admin"`, `ROLES` y `ROLE_LABELS`. El valor del rol coincide con el primer segmento de su URL. |
| `types/user.ts` | `User` (DTO público, sin contraseña): `code`, `name`, `email`, `roles`, `department`. |

### 2.4 Archivos agregados en la Fase 3 (portal del alumno)

| Archivo | Contenido |
|---|---|
| `types/academic.ts` | `Course`, `KardexEntry`, `StudentProfile`, `ClassSession`, `ClassGroup` (grupo = clase del LMS; su `id` es el NRC), `ClassColor` y `StudentSummary`. |
| `types/lms.ts` | `Task` (`mode`: online/presencial, `weight` %, `dueAt`, `attachments`), `Submission`, `Announcement`, `FileAttachment` y `StudentTaskStatus`. |
| `types/requests.ts` | `RequestType`, `RequestStatus`, `RequestDetails` (unión discriminada por `type`), `RequestEvent` y `StudentRequest`. |
| `mocks/data/curriculum.ts` | Malla de 48 materias en 8 semestres (claves, créditos y prerrequisitos ilustrativos). `TOTAL_REQUIRED_CREDITS` = 351. |
| `mocks/data/students.ts` | `CURRENT_CALENDAR = "2026B"`, perfiles, `KARDEX` por alumno y `CLASSMATES` (14 alumnos ficticios sin cuenta). |
| `mocks/data/classes.ts` | 12 grupos: 6 de Ana (6.º semestre) y 6 de Diego (3.er semestre), con horario, aula y alumnos. |
| `mocks/data/lms.ts` | `buildLmsSeed(now)`: tareas, avisos y entregas con fechas **relativas al arranque**. |
| `mocks/data/templates.ts` | 4 plantillas Markdown descargables (reporte de práctica, propuesta de proyecto, rúbrica y portada). |
| `mocks/data/requests.ts` | `buildRequestsSeed(now)`: 4 solicitudes iniciales. El siguiente folio es el 19. |
| `mocks/data/offering.ts` | `offeringFor(courseKey)`: 2 grupos ofertados deterministas por materia (para el alta). |
| `lib/mock-db/index.ts` | `getDb()`: base en memoria (`classes`, `tasks`, `submissions`, `announcements`, `requests`, `nextRequestNumber`), guardada en `globalThis`. |
| `lib/academic.ts` | Reglas puras: `isPassing`, `average`, `approvedCredits`, `curriculumStatuses`, `studentTaskStatus`, `classGradeSummary` y `sessionsOverlap`. |
| `lib/format.ts` | `formatDate`, `formatDateTime`, `formatRelative`, `formatGrade`, `formatCurrency`, `formatFileSize` y `weekdayInTimeZone`, todas en la zona `America/Mexico_City`. |
| `services/student.ts` | `server-only`. `getStudentClasses/Class/Task/Tasks`, `getKardexView`, `getCurriculumView`, `getSchedule`, `getStudentRequests/Request`, `getAltaOptions` y `getBajaOptions`. |
| `lib/actions/student.ts` | `"use server"`. `submitTask`, `unsubmitTask`, `createRequest` y `cancelRequest`. |
| `config/request-types.ts` | Catálogo de trámites (título, costo, días de respuesta, ícono), etiquetas de estado y propósitos. |
| `config/class-colors.ts` | Clases de Tailwind de la portada y el acento de cada color de clase. |
| `config/lms.ts` | `MAX_SUBMISSION_FILES = 5` y `MAX_SUBMISSION_BYTES = 5 MB`. También limitan el material que sube el profesor a una actividad. |

### 2.5 Archivos agregados en la Fase 4 (portal del profesor)

| Archivo | Contenido |
|---|---|
| `services/teacher.ts` | `server-only`. Lecturas del profesor (detalle en §4.7): `getTeacherClasses`, `getTeacherClass`, `getTeacherTask`, `getAllTeacherTasks`, `getReviewQueue`, `getUpcomingTasks`, `getTeacherSchedule`, `getGradebook`, `getTeacherStudents`, `getCommittedWeights`, `getTemplateOptions`, `getStudentDirectory`, `getCourseOptions`, `getTaughtGroup`, `getTaughtGroupOptions`, `getStudentName` y `countDistinctStudents`. |
| `lib/actions/teacher.ts` | `"use server"`. `createClass`, `updateClass`, `postAnnouncement`, `deleteAnnouncement`, `saveTask`, `deleteTask` y `gradeTask`. Validación con Zod; revalidan `/profesor` y `/alumno`. |
| `components/teacher/class-form.tsx` | Cliente. Crear/configurar clase: materia (agrupada por semestre) y sección solo al crear; color de portada (radios con muestras), descripción, editor de sesiones (1 a 4) y lista de alumnos con buscador ("Marcar visibles" / "Quitar todos"). Las sesiones viajan como JSON y los alumnos como varios `studentCodes`. |
| `components/teacher/task-form.tsx` | Cliente. Crear/editar actividad: grupos (varios al crear, fijo al editar), modalidad (tarjetas "En línea" / "Presencial"), título, categoría, instrucciones, ponderación con "% disponible" en vivo, fecha datetime-local, plantillas institucionales, adjuntos existentes (desmarcar = quitar), subida de material y "Anunciar en el tablón". |
| `components/teacher/grading-form.tsx` | Cliente. Tabla editable con una fila por alumno: estado, archivos descargables, fecha y comentario de la entrega, calificación y retroalimentación. "Llenar vacíos" asigna el mismo valor a quienes no tienen calificación; las filas modificadas se resaltan y se guardan todas con un botón. |
| `components/teacher/announcement-composer.tsx` | Cliente. `AnnouncementComposer` (publicar aviso; limpia la caja al publicar) y `DeleteAnnouncementButton`. |
| `components/teacher/delete-task-button.tsx` | Cliente. Diálogo de confirmación que indica cuántas entregas o calificaciones se perderán; al borrar regresa a `?tab=trabajo`. |
| `components/teacher/students-table.tsx` | Cliente. Tabla de alumnos con búsqueda (sin acentos), filtro por grupo y "Solo en riesgo" (promedio < 60 o faltantes). Recibe filas planas y serializables. |
| `components/teacher/teacher-class-card.tsx` | Servidor. Tarjeta de grupo: portada, días y hora, promedio del grupo, alumnos, actividades y % ponderado, y calificaciones pendientes. |
| `components/teacher/teacher-task-row.tsx` | Servidor. Fila de actividad: modalidad, categoría, peso, "vence/venció", entregas x/y, calificadas x/y e insignia "N por revisar". |
| `components/teacher/gradebook-table.tsx` | Servidor. Libreta alumnos × actividades con primera columna fija, marcas E/F/P/·, puntos, promedio, "Aprobando / En riesgo" y promedio por actividad en el pie. |
| `components/shared/page-skeleton.tsx` | Esqueleto de carga común; lo usan `alumno/loading.tsx` y `profesor/loading.tsx`. |
| `components/shared/field-error.tsx` | Primer mensaje de `fieldErrors[campo]` en rojo. |
| `app/api/profesor/calificaciones/[classId]/route.ts` | CSV con BOM UTF-8 (para que Excel lea los acentos): código, nombre, una columna por actividad, puntos y promedio. |

---

## 3. Decisiones técnicas

### 3.1 Dependencias

| Paquete | Versión | Por qué |
|---|---|---|
| `next` | 16.3.6 | Stack definido en `CLAUDE.md`. Se usa App Router + Turbopack. **Next 16 tiene cambios importantes** frente a versiones anteriores; consultar `Frontend/node_modules/next/dist/docs/` antes de usar APIs. |
| `react` / `react-dom` | 19.2.8 | Requerido por Next 16. Se usan `useActionState` y `useTransition`. |
| `typescript` | 5.9.3 | Tipado estricto. |
| `tailwindcss` + `@tailwindcss/postcss` | 4.3.3 | Estilos. En v4 la configuración vive en `globals.css` (`@theme`); no hay `tailwind.config.js`. |
| `shadcn` (CLI + CSS base) | 4.21.0 | Componentes copiados al repo (`src/components/ui`), editables. Estilo `base-nova` y color base `neutral`. |
| `@base-ui/react` | 1.8.0 | Primitivas accesibles que usa esta versión de shadcn (en lugar de Radix). **Importante:** se usa la prop `render={<Componente />}` en lugar de `asChild`. |
| `cn` | 0.4.0 | Paquete oficial de shadcn: reemplazo de `clsx` + `tailwind-merge`. Se verificó su origen (`github.com/shadcn-ui/cn`). |
| `class-variance-authority` | 0.7.1 | Variantes de componentes (`buttonVariants`, `badgeVariants`, `alertVariants`). |
| `lucide-react` | 1.48.0 | Íconos. |
| `next-themes` | 0.4.6 | Tema claro/oscuro con clase `.dark` en `<html>`, persistido en localStorage. |
| `sonner` | 2.0.8 | Notificaciones (toasts). Confirma acciones simuladas: entregar/anular tarea y cancelar solicitud. |
| `tw-animate-css` | 1.4.0 | Animaciones de entrada/salida de menús y paneles. |
| `jose` | 6.2.12 | Firma y verificación de JWT (HS256) con Web Crypto; funciona en el proxy y en el servidor. |
| `zod` | 4.6.5 | Validación en el servidor del formulario de login (`z.flattenError` para errores por campo). |
| `server-only` | 0.0.1 | Hace fallar el build si un Client Component importa módulos con secretos (mock de usuarios, sesión, DAL). |

### 3.2 Decisiones de arquitectura

- **Route groups por contexto** (`(auth)` y `(dashboard)`): cada grupo tiene su propio layout sin afectar las URLs.
- **Un layout por rol** en lugar de un `[role]` dinámico. Cada portal es independiente, verifica su propio rol y en fases futuras tendrá páginas distintas.
- **Navegación declarativa** en `config/navigation.ts`: agregar un módulo = agregar una entrada.
- **Sesión sin estado (JWT en cookie):** no hay backend ni base de datos, así que el token lleva lo mínimo (`sub` = código, `roles`). Los datos del usuario se reconstruyen desde el mock con `findUserByCode`.
- **Doble verificación de acceso** (recomendación oficial de Next.js): el proxy es rápido y optimista; `requireRole()` en cada layout es la verificación definitiva.
- **Server Actions para login/logout** en lugar de Route Handlers. Funcionan incluso sin JavaScript (progressive enhancement) y Next.js verifica el origen de la petición.
- **Latencia simulada** (`SIMULATED_LATENCY_MS = 600`) en `login` para imitar un servidor real y mostrar el estado de carga.
- **Paleta:** base neutral de shadcn con `--primary` azul institucional (`oklch(0.45 0.16 258)` en claro, `oklch(0.68 0.15 258)` en oscuro).
- **Docker con `output: "standalone"`:** la imagen final solo contiene `server.js` + dependencias trazadas (~300 MB) y corre con usuario sin privilegios (`nextjs`, uid 1001).

### 3.3 Decisiones de la Fase 3

- **Base de datos simulada en memoria del servidor** (y no `localStorage`):
  - Es compartida por todos los navegadores, así que en las Fases 4 y 5 el profesor verá las entregas del alumno y el administrativo verá sus solicitudes.
  - Imita una API real: las lecturas pasan por servicios y las escrituras por Server Actions.
  - Se guarda en `globalThis` para sobrevivir las recargas de módulos en desarrollo.
  - Se reinicia al reiniciar el proceso.
- **Fechas relativas en las semillas:** las tareas se generan respecto al momento de arranque, así la demo siempre tiene tareas vencidas, próximas y futuras.
- **Datos deterministas:** las calificaciones y entregas de los compañeros salen de un hash FNV-1a (mismo resultado en cada arranque). Algunos casos se fuerzan (`FORCED_MISSING`, `FORCED_LATE`) para mostrar todos los estados.
- **Separación de capas:**
  - Páginas (Server Components) → `services` (lectura, filtrada por el código del alumno) → `mock-db`.
  - Mutaciones: Server Actions → `requireRole` → validación → `mock-db` → `revalidatePath("/alumno", "layout")`.
- **Autorización en cada Server Action**, además del proxy. Los servicios devuelven `null` cuando el recurso no es del alumno, y las páginas llaman a `notFound()`.
  - Con `loading.tsx`, la respuesta ya empezó a transmitirse (HTTP 200) antes de `notFound()`, pero el contenido que se pinta es la página 404, sin datos.
- **Formularios:**
  - La entrega de tareas y los trámites usan `onSubmit` + `startTransition(() => formAction(fd))`, porque `<form action>` en React 19 reinicia los campos no controlados tras la acción.
  - Los selectores son `<select>` nativos (`native-select`), que se envían en `FormData` sin configuración extra.
- **Archivos entregados:** el límite es de 5 MB en total, validado en el cliente y en el servidor; `bodySizeLimit` es de 6 MB. *(Desde la Fase 4 también se guarda su contenido; ver §3.4.)*
- **Zona horaria:** los formatos usan `America/Mexico_City` de forma explícita, para que el servidor y el cliente coincidan. El contenedor usa `TZ=America/Mexico_City` para que las semillas caigan a las 23:59 hora local.
- **Documentos:** la constancia o el kardex se generan como página imprimible (`window.print()` → PDF). El AppShell usa `print:hidden`, y el "sello digital" es el SHA-256 de folio + código, sin validez oficial.

### 3.4 Decisiones de la Fase 4

- **Una sola base para los dos portales:** el profesor escribe en las mismas colecciones que lee el alumno (`classes`, `tasks`, `submissions`, `announcements`). Todas las acciones, del alumno y del profesor, revalidan `/profesor` y `/alumno`, así que cada uno ve de inmediato lo que hizo el otro.
- **Mismos cálculos en ambos portales:** los promedios del profesor usan `classGradeSummary` y `studentTaskStatus` de `lib/academic.ts`. El promedio que ve el profesor de un alumno es exactamente el que ve el alumno.
- **Autorización por pertenencia del grupo:** cada servicio y acción filtra por `professorCode === código en sesión` (`taughtGroups` / `getTaughtGroup`). Nunca se confía en el NRC del formulario. Si un grupo o tarea no es del profesor, las páginas llaman a `notFound()` y las acciones devuelven error.
- **Contenido de archivos en memoria (`mockDb.files`):**
  - Material del profesor y entregas de alumnos guardan sus bytes (`Uint8Array`) con `ownerCode`, `classId` y `kind` (`material` | `entrega`). Tareas y entregas solo guardan los metadatos (`FileAttachment`).
  - El material subido a varios grupos se guarda una vez por grupo, para que el control de acceso quede ligado a la clase correcta.
  - Al anular una entrega, quitar un adjunto o borrar una tarea, se libera el contenido (`deleteStoredFiles`).
  - Si no hay permiso, `/api/archivos/[id]` responde 404 (no 403) para no revelar que el archivo existe.
- **IDs generados:** los NRC nuevos salen de `nextClassNumber` (desde 209001, sin chocar con los sembrados 2034xx/2045xx). Tareas, avisos y archivos usan `nextId(prefijo)` → `209001-t-3`, `aviso-4`, `file-7`.
- **Fechas de los formularios:** `<input type="datetime-local">` no lleva zona. `fromDateTimeLocal` lo interpreta siempre como hora de Guadalajara con desfase fijo `-06:00` (México eliminó el horario de verano en 2022), sin depender de la zona del servidor. `toDateTimeLocal` hace lo inverso con `Intl`. La fecha sugerida de una actividad nueva (7 días, 23:59) se calcula en el servidor para evitar diferencias de hidratación.
- **Ponderaciones:** la suma de pesos de un grupo no puede pasar de 100 %. El formulario lo muestra en vivo y `saveTask` lo valida por cada grupo elegido (sin contar la propia tarea al editar). Los grupos sembrados ya suman 100 %, así que para publicar en ellos primero hay que editar o borrar una actividad.
- **Calificar = guardar todo el grupo:** `gradeTask` valida todas las filas antes de guardar (si una es inválida no se guarda ninguna) y solo actualiza `gradedAt` en las filas que cambiaron. Una calificación vacía retira la anterior: si hubo entrega, esta vuelve a "por revisar"; si no hubo (presencial), se borra el registro.
- **Actividades presenciales:** no tienen entrega; `gradeTask` crea el registro `Submission` con `files: []` y la calificación. Se pueden registrar con fecha pasada, para asentar algo que ya ocurrió en el aula.
- **Formularios:** mismo patrón que la Fase 3 (`onSubmit` + `startTransition(() => formAction(fd))`). Las listas dinámicas (sesiones, alumnos, grupos, archivos) viven en estado de React y se agregan al `FormData` al enviar. `GradingForm` vuelve a sincronizar sus campos cuando cambian las filas del servidor, con el patrón "estado derivado de props" (comparando con `prevRows`), sin efectos.
- **Pestaña inicial por URL:** el aula del profesor acepta `?tab=` para volver a la pestaña correcta (p. ej. tras borrar una actividad).
- **Exportación CSV** con un Route Handler en lugar de generarlo en el cliente: así el archivo sale con los mismos permisos y cálculos del servidor.

### 3.5 Convenciones de código

- **Todo el código está comentado en español** (regla de `CLAUDE.md`): encabezado de archivo, JSDoc en funciones/componentes exportados y comentarios en la lógica no evidente.
- **Los comentarios describen el funcionamiento actual**, no planes futuros ni fases (petición explícita del usuario).
- **Imports con alias `@/`** (→ `src/`), agrupados: externos primero, luego internos.
- **Componentes de servidor por defecto**; `"use client"` solo cuando hay estado, eventos o hooks del navegador.

---

## 4. Lógica implementada

### 4.1 Mock de usuarios (`src/mocks/users.ts`)

`MockUserRecord` = `User` + `password` (texto plano; es un mock). El primer rol del arreglo `roles` es el **rol principal**: a su dashboard se envía al usuario al iniciar sesión.

| Código | Contraseña | Nombre | Roles | Correo | Área |
|---|---|---|---|---|---|
| 219345678 | Alumno2024 | Ana Sofía Ramírez Torres | alumno | cuceicore.ana.ramirez@gmail.com | Ingeniería en Computación |
| 220456789 | Alumno2024 | Diego Hernández Castillo | alumno | cuceicore.diego.hernandez@gmail.com | Ingeniería en Computación |
| 208765432 | Profesor2024 | Dra. María Elena Vázquez Ruiz | profesor | cuceicore.maria.vazquez@gmail.com | Depto. de Ciencias Computacionales |
| 205123456 | Mixto2024 | Mtro. Jorge Luis Navarro Pérez | **profesor, admin** | cuceicore.jorge.navarro@gmail.com | Coordinación de Ing. en Computación |
| 201987654 | Admin2024 | Lic. Laura Patricia Gómez Silva | admin | cuceicore.laura.gomez@gmail.com | Control Escolar |

- `findUserByCredentials(code, password)` → `User | null`.
- `findUserByCode(code)` → `User | null`.
- `toPublicUser` copia los campos **uno por uno** para que un campo sensible nuevo no se exponga por accidente.

### 4.2 Sesión (JWT en cookie)

- **Cookie:** `cuceicore_session`, con `httpOnly`, `sameSite: "lax"`, `path: "/"` y `maxAge` de 8 h.
  - `secure` solo se activa en producción y si `SESSION_COOKIE_SECURE !== "false"`. Docker lo pone en `false` porque se sirve por http://localhost.
- **Token:** HS256 con claims `sub` (código), `roles`, `iat` y `exp` (8 h).
- **Clave:** `SESSION_SECRET`. Si falta:
  - En desarrollo se usa una clave de respaldo.
  - En producción se lanza un error.
  - Se lee de forma diferida, así que `next build` no la necesita.
- **Verificación:** `verifySessionToken` valida firma y expiración, y además la forma del contenido (`sub` presente y `roles` como arreglo no vacío de roles conocidos). Nunca lanza excepciones: devuelve `null`.

### 4.3 Flujo de inicio de sesión

1. `/login` (Server Component) lee `?next=`. Si `SHOW_DEMO_ACCOUNTS !== "false"`, pasa a `LoginForm` las cuentas de prueba (código, contraseña, nombre y roles).
2. `LoginForm` (cliente):
   - Los campos son controlados.
   - El código solo acepta dígitos (máximo 9) y muestra un contador "n/9 dígitos".
   - La contraseña tiene un botón para mostrar/ocultar.
   - `next` viaja en un `<input type="hidden">`.
   - Mientras `isPending` es verdadero, el botón se deshabilita y muestra "Verificando…".
3. Server Action `login(prevState, formData)`:
   1. Valida con Zod: `code` debe cumplir `^\d{9}$` y `password` no puede estar vacía. Si falla → devuelve `{ fieldErrors, code }`.
   2. Espera 600 ms y ejecuta `findUserByCredentials`. Si no hay coincidencia → devuelve `{ error: "Código o contraseña incorrectos.", code }` (mensaje genérico).
   3. Ejecuta `createSession({ code, roles })` y luego `redirect(resolvePostLoginPath(next, roles))`.
4. `resolvePostLoginPath` acepta `next` solo si:
   - empieza con una sola `/` (se rechazan `//` y `/\`);
   - pertenece a un portal;
   - el usuario tiene el rol de ese portal.

   Si no cumple, envía al dashboard del rol principal. Así se evitan redirecciones abiertas.
5. **Logout:** `UserMenu` → `startTransition(() => logout())` → `deleteSession()` → `redirect("/login")`.

### 4.4 Protección de rutas

**Capa 1 — `src/proxy.ts`** (se ejecuta antes de renderizar; el `matcher` excluye `_next/static`, `_next/image` y archivos con extensión):

| Ruta | Sin sesión | Con sesión |
|---|---|---|
| `/` | → `/login` | → dashboard del rol principal |
| `/login` | continúa | → dashboard del rol principal |
| Portal de un rol que el usuario **tiene** | → `/login?next=<ruta>` | continúa |
| Portal de un rol que el usuario **no tiene** | → `/login?next=<ruta>` | → dashboard del rol principal |
| Otra ruta | continúa (termina en 404 si no existe) | continúa |

`requiredRoleForPath` identifica el portal por prefijo exacto: `"/admin"` o `"/admin/…"` (no `"/administracion"`).

**Capa 2 — `requireRole(role)`** en cada `(dashboard)/<rol>/layout.tsx`:
- Sin sesión → `/login`.
- Sin el rol → dashboard propio.
- Si pasa, devuelve el `User` que usa `AppShell`.
- `getCurrentUser` está envuelto en `cache()` de React, así que la cookie se verifica una sola vez por renderizado.

**Roles mixtos:** el profesor-administrativo inicia en `/profesor` (rol principal) y puede ir a `/admin` desde "Cambiar de portal" en el menú de usuario. Ambas capas lo permiten porque su token incluye los dos roles.

### 4.5 Variables de entorno

| Variable | Dónde se usa | Valor en Docker |
|---|---|---|
| `SESSION_SECRET` | `session-token.ts` | `${SESSION_SECRET:-cuceicore-docker-local-secret-cambiar}` |
| `SESSION_COOKIE_SECURE` | `session.ts` | `false` (solo en el servicio de producción) |
| `SHOW_DEMO_ACCOUNTS` | `login/page.tsx` | `${SHOW_DEMO_ACCOUNTS:-true}` |

Se pueden sobrescribir con un `.env` en la raíz del repo (plantilla: `.env.example`; `.env` está en `.gitignore`). Todas se leen en tiempo de ejecución, así que no requieren recompilar la imagen.

### 4.6 Portal del alumno (Fase 3)

**Datos de los alumnos de prueba:**

| | Ana Sofía (219345678) | Diego (220456789) |
|---|---|---|
| Semestre / ingreso | 6.º / 2024A | 3.º / 2025B |
| Kardex | 1.º a 5.º semestre; Ecuaciones Diferenciales: 48 en ordinario y 70 en extraordinario; no cursó CC504 | 1.º y 2.º; FI200 reprobada (41) |
| Grupos 2026B | 204511, 204523, 204537, 204542, 204548, 204555 | 203410, 203422, 203435, 203441, 203456, 203468 |
| Casos forzados | 204555-t1 faltante; 204537-t2 entregada tarde | 203456-t2 entregada tarde |
| Solicitudes | TR-2026-00007 aprobada (tiene documento), 00011 rechazada, 00015 en revisión | TR-2026-00018 enviada |

- **Profesores con cuenta:**
  - Dra. Vázquez: 204511, 204542 y 203435.
  - Mtro. Navarro: 204523, 204548, 203441 y 203456.
  - Los demás profesores no tienen cuenta.

**Cálculos (`lib/academic.ts`):**
- **Aprobación:** calificación ≥ 60.
- **Promedio general:** media de *todas* las calificaciones del kardex (incluye reprobadas y extraordinarios).
- **Créditos aprobados:** suma de los créditos de cada materia aprobada, contando cada materia una sola vez.
- **Calificación de una clase:**
  - puntos = Σ(calificación × ponderación / 100) de las actividades calificadas;
  - promedio actual = puntos / ponderación evaluada × 100.
- **Promedio del semestre:** media de los promedios actuales de las clases que tienen alguna calificación.
- **Estado de una tarea** (`studentTaskStatus`), en orden de prioridad:
  - `calificada` si tiene calificación;
  - `presencial` si es presencial y aún no tiene calificación;
  - `entregada` o `entregada-tarde`, según la fecha de entrega;
  - `faltante` si ya venció sin entrega;
  - `pendiente` en cualquier otro caso.
- **Semillas:** las entregas en línea se califican 3 días después de la fecha límite, y las tardías se penalizan con −10.
- **Estado de una materia en la malla**, en orden de prioridad: aprobada → cursando → reprobada → disponible (prerrequisitos cumplidos) → bloqueada.

**Flujos simulados:**
- **Entregar tarea (`submitTask`):**
  - Requisitos: la tarea es del alumno, es en línea, no está calificada, no hay una entrega previa y se envían de 1 a 5 archivos (≤ 5 MB en total).
  - Guarda los metadatos y la fecha de entrega. Si ya venció, queda "entregada tarde".
- **Anular entrega (`unsubmitTask`):** solo si la tarea no está calificada.
- **Crear trámite (`createRequest`):**
  - Zod valida con una unión discriminada por tipo.
  - Reglas de negocio:
    - Alta: la materia está disponible o reprobada, y el grupo tiene cupo y no choca con el horario.
    - Baja: el grupo es uno en el que el alumno está inscrito.
    - No se permiten duplicados activos del mismo grupo.
  - Crea el folio `TR-AAAA-NNNNN` con estado "enviada" y redirige al detalle.
- **Cancelar (`cancelRequest`):** solo mientras la solicitud está en "enviada". Agrega un evento al historial.
- **Ciclo de una solicitud:** enviada → en revisión → aprobada/rechazada. Por ahora solo las semillas llegan a esos estados; en la Fase 5, el administrativo los cambiará.
- **Revalidación:** todas las acciones del alumno llaman a `revalidateStudentPortal()` en `lib/actions/student.ts`, que revalida `/alumno` y (desde la Fase 4) `/profesor`.
- **Archivos de la entrega:** desde la Fase 4, `submitTask` guarda el contenido con `storeUploadedFiles(kind: "entrega")` y `unsubmitTask` lo libera. El alumno puede descargar lo que entregó.

### 4.7 Portal del profesor (Fase 4)

**Cuentas y datos para probar:**

| | Dra. Vázquez (208765432 / Profesor2024) | Mtro. Navarro (205123456 / Mixto2024) |
|---|---|---|
| Grupos sembrados | 204511 (CC600), 204542 (CC603), 203435 (CC300) | 204523 (CC601), 204548 (CC604), 203441 (CC301), 203456 (CC302) |
| Estado al arrancar (semillas relativas a la fecha) | Sin entregas por revisar; 8 presenciales por calificar (203435) | 7 entregas por revisar (204523, 1 tarde) y 8 presenciales por calificar |
| Rol | profesor | profesor + admin |

**Lecturas (`services/teacher.ts`):**
- `getStudentName(code)`: directorio código → nombre formado por los usuarios con rol alumno (`MOCK_USERS`) y los `CLASSMATES`.
- `getTeacherClasses(code)` → `TeacherClassView[]` por grupo:
  - `studentCount`, `taskCount` y `totalWeight` (suma de ponderaciones);
  - `toReviewCount`: entregas con `submittedAt` y sin `grade`;
  - `presencialPendingCount`: pares alumno-actividad presencial ya vencida sin calificación;
  - `groupAverage`: media de los promedios actuales de los alumnos que tienen alguna calificación.
- `getTeacherClass(code, classId)`: lo anterior + `tasks` (`TeacherTaskView`: entregas, calificadas y por revisar; solo cuentan los alumnos inscritos), `announcements` y `roster` (promedio, faltantes y entregas tardías por alumno, ordenado por nombre).
- `getTeacherTask(code, classId, taskId)`: la actividad + `rows` (`GradingRow`: alumno, entrega y estado calculado con `studentTaskStatus`).
- `getReviewQueue(code)`: entregas sin calificar de todos sus grupos, de la más antigua a la más reciente, con marca `late`.
- `getUpcomingTasks(code, days)`: actividades que vencen entre ahora y `days` días, con entregas recibidas.
- `getGradebook(code, classId)`: libreta → `tasks` (columnas), `rows` (celdas con estado y calificación + resumen), `taskAverages`, `groupAverage`, `passingCount` / `failingCount` / `ungradedCount`.
- `getCommittedWeights(code, excludeTaskId?)`: ponderación ya usada por grupo, para el formulario de actividades.

**Cálculos del profesor:**
- **Puntos acumulados** = `earnedPoints` de `classGradeSummary` = Σ(calificación × ponderación / 100). Es la calificación final sobre 100 cuando el curso llega al 100 % evaluado.
- **Promedio actual** del alumno = puntos ÷ ponderación evaluada × 100 (idéntico al del alumno).
- **Situación:** "Aprobando" si el promedio actual es ≥ 60 y "En riesgo" si es menor; "Sin evaluar" si no hay calificaciones.
- **Marcas de la libreta:** E = entregada sin calificar (a tiempo o tarde), F = faltante, P = presencial por calificar, · = aún no vence.
- **Pestaña "Por calificar"** de `/profesor/tareas`: actividades con entregas por revisar, o presenciales vencidas con alumnos sin calificación. "Cerradas" = vencidas y sin pendientes.

**Flujos simulados (Server Actions en `lib/actions/teacher.ts`):**
- **Crear clase (`createClass`):**
  - Zod: materia existente en la malla; sección `D` + 2 dígitos (se pasa a mayúsculas); color de la paleta; descripción ≤ 500; sesiones en JSON (1 a 4; día 1-6; `HH:MM`; inicio < fin; entre 07:00 y 21:00; aula ≥ 3 caracteres).
  - Reglas, en este orden: no repetir materia + sección en el calendario; sesiones del grupo sin traslapes; sin choque con otros grupos del profesor; alumnos existentes en el directorio.
  - Crea el grupo con NRC consecutivo, `calendar = CURRENT_CALENDAR` y el nombre del profesor; redirige al aula.
- **Configurar (`updateClass`):** mismas reglas (excluyendo al propio grupo); cambia descripción, color, sesiones y alumnos. Materia y sección no cambian. Quitar a un alumno no borra sus entregas; solo deja de contarse.
- **Avisos:** `postAnnouncement` (3 a 2000 caracteres, autor = profesor en sesión) y `deleteAnnouncement`.
- **Actividad (`saveTask`):**
  - Campos: `classIds` (varios al crear), `title` (3-120), `description` (≤ 4000), `mode`, `category`, `weight` (entero 0-100), `dueAt`, `templateIds`, `keepAttachmentIds`, `files` y `announce`.
  - Límites de material: 5 archivos y 5 MB en total.
  - Reglas: todos los grupos son del profesor; ponderación ≤ 100 % por grupo; al editar no se puede cambiar la modalidad si ya hay entregas.
  - Crear: una tarea por grupo (con su copia del material) y, si `announce`, un aviso "Nueva actividad publicada: «…»". Redirige a la actividad (un grupo) o a `/profesor/tareas` (varios).
  - Editar: actualiza los campos, conserva los adjuntos marcados, libera los quitados y agrega los nuevos; redirige a la actividad.
- **Eliminar (`deleteTask`):** borra la tarea, sus entregas y calificaciones, y el contenido de su material y de las entregas.
- **Calificar (`gradeTask`):** lee `grade-<código>` (entero 0-100 o vacío) y `feedback-<código>` (≤ 500) de cada alumno inscrito. Si alguna calificación es inválida, no guarda nada y devuelve el error en esa fila. Devuelve "N calificaciones actualizadas". Al quedar calificada, el alumno ya no puede anular la entrega.

**Acceso a archivos (`/api/archivos/[id]`):**

| Archivo | Quién puede descargarlo |
|---|---|
| Plantilla institucional (`TEMPLATE_FILES`) | Cualquier usuario con sesión |
| Material (`kind: "material"`) | Quien lo subió, el profesor del grupo y los alumnos inscritos |
| Entrega (`kind: "entrega"`) | El alumno que la subió y el profesor del grupo |
| Sin sesión | 401 · Sin permiso o inexistente: 404 |

### 4.8 Nivel de seguridad (alcance: frontend mock)

**Cubierto:**
- Rutas protegidas por rol, con doble verificación.
- Token firmado; uno alterado se rechaza.
- Validación en el servidor.
- Mensaje de error genérico.
- Protección contra redirecciones abiertas.
- Contraseñas fuera del bundle del cliente (`server-only`).
- Cookie `httpOnly` y `SameSite=lax`.
- Cada acción del profesor verifica que el grupo le pertenezca; las descargas de archivos y del CSV verifican la relación con la clase.

**No cubierto (tarea del backend y de producción):**
- Hash de contraseñas.
- Límite de intentos de login.
- Revocación de tokens: un token copiado sigue siendo válido hasta 8 h después del logout.
- HTTPS y cookie `Secure`.
- Secreto real.
- Apagar el panel de cuentas de prueba.
- Validar el tipo real de los archivos subidos y analizarlos con antivirus; hoy se aceptan con el tipo MIME que envía el navegador.

---

## 5. Comandos clave

Todos los comandos de Docker se ejecutan **desde la raíz del repositorio**. La app queda en **http://localhost:3000**.

> Los datos simulados (entregas, solicitudes) viven en memoria: `docker compose restart frontend` los devuelve a su estado inicial.

```bash
# Producción (imagen standalone) — modo por defecto
docker compose up --build -d
docker compose logs -f frontend
docker compose down

# Desarrollo con hot reload (monta ./Frontend como volumen; usa polling por Windows)
# Detener primero producción: ambos usan el puerto 3000
docker compose down
docker compose --profile dev up --build frontend-dev
```

Sin Docker (desde `Frontend/`, requiere Node ≥ 20.9):

```bash
npm install
npm run dev           # desarrollo en http://localhost:3000
npm run build         # build de producción (también genera .next/standalone)
npm run lint          # ESLint
npx tsc --noEmit      # verificación de tipos
npx shadcn@latest add <componente>   # agregar componentes de shadcn/ui (comentarlos después)
```

**Servicios de `docker-compose.yml`:**

| Servicio | Etapa del Dockerfile | Imagen | Uso |
|---|---|---|---|
| `frontend` | `runner` | `cuceicore-frontend:latest` | Producción, `node server.js` como usuario `nextjs`. `restart: unless-stopped`. |
| `frontend-dev` | `dev` (perfil `dev`) | `cuceicore-frontend:dev` | `next dev`. Volúmenes anónimos para `node_modules` y `.next`. `WATCHPACK_POLLING=true`. |

**Verificación realizada al cerrar la Fase 2:**
- Lint, tipos y build sin errores.
- Prueba E2E por HTTP contra el contenedor, enviando el formulario sin JavaScript:
  - las 5 reglas de acceso con las 4 cuentas representativas;
  - error de credenciales;
  - error de formato del código;
  - `next` válido, de otro rol y externo;
  - cookie alterada.

**Verificación realizada al cerrar la Fase 3:** lint, tipos y build sin errores, y 41 comprobaciones E2E por HTTP contra el contenedor (detalle en §1.1). El usuario la aprobó.

**Verificación realizada al cerrar la Fase 4:** lint, tipos y build sin errores, y 78 comprobaciones E2E por HTTP contra el contenedor.
- **Técnica:** el script firma sesiones de prueba con `jose` y la clave de Docker. Lee los IDs de las Server Actions de `.next/static/chunks` dentro del contenedor (`createServerReference("<id>", …, "<nombre>")`). Luego las invoca con `POST` + encabezado `Next-Action` y un cuerpo creado con `encodeReply` (`next/dist/compiled/react-server-dom-webpack/client.node`), igual que el cliente de React.
- **Cubre:**
  - las 8 páginas del profesor con ambas cuentas;
  - 404 en un grupo ajeno y redirección de un alumno fuera de `/profesor`;
  - crear clase (choque de horario, formato de sección, sección duplicada) y que Ana la vea (y Diego no), también en su horario;
  - configurar la clase (y rechazo de otro profesor);
  - publicar y borrar avisos;
  - actividad en 2 grupos con material (rechazo por pasar de 100 %, aviso automático);
  - descargas de material y entregas con y sin permiso, y sin sesión;
  - entrega de Ana → Navarro la ve y la descarga;
  - calificación inválida sin cambios, calificación válida visible para Ana y bloqueo de "anular entrega";
  - calificar en grupo ajeno;
  - presencial con calificaciones asentadas;
  - editar (bloqueo de cambio de modalidad; quitar material libera el archivo);
  - CSV (200 / 404 / 401);
  - borrar actividad (404 al alumno y archivos liberados);
  - regresión de las páginas del alumno.
- **Nota para pruebas por HTTP:** con `loading.tsx`, una página que llama a `notFound()` responde 200 y el 404 llega en el payload RSC (buscar `NEXT_HTTP_ERROR_FALLBACK;404`). El contenido de pestañas inactivas no viene en el HTML inicial.

---

## 6. Próximos pasos (según `CLAUDE.md`)

1. **Fase 5 — Dashboard de administrativos** (el usuario da el visto bueno al terminar **toda** la fase):
   1. Panel principal: reemplazar el `ModulePreviewGrid` de `/admin` por un inicio real.
   2. Bandeja de solicitudes en `/admin/solicitudes`: tomar (enviada → en revisión), aprobar o rechazar constancias, kardex certificado y altas/bajas de `mock-db.requests`, agregando eventos a `history`.
   3. Seguimiento de problemáticas de coordinación, control escolar y tutorías en `/admin/problematicas`.

   **Notas para implementarla:**
   - Seguir el patrón del profesor: `services/admin.ts` (`server-only`) + `lib/actions/admin.ts` (`"use server"`, `requireRole("admin")`) que revalide `/admin` y `/alumno`.
   - Al aprobar una solicitud, el alumno ya puede ver su documento imprimible en `/alumno/tramites/[id]/documento` (solo depende de `status === "aprobada"`).
   - Aprobar un alta o baja podría modificar `studentCodes` del grupo (y el profesor lo vería en su lista). Hay que decidir si se aplica automáticamente.
   - Solicitudes para probar: TR-2026-00015 (Ana, en revisión) y TR-2026-00018 (Diego, enviada); cualquier alumno puede crear más.
   - Cuentas: Lic. Laura Gómez (`201987654` / `Admin2024`, solo admin) y Mtro. Navarro (`205123456`, rol mixto; entra por "Cambiar de portal").
2. **Fase 6 — Documentación para el backend.**
3. Al cerrar cada fase: reconstruir Docker, dar comandos de prueba y **actualizar este archivo**.
