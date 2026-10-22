# PropuestaBASEDATOS.md — Diseño de la base de datos de CuceiCORE

Propuesta del modelo relacional en **SQL Server** para el backend de CuceiCORE (FastAPI). El diseño parte de lo que el frontend ya usa: los tipos de `frontend/src/types/`, los datos de `frontend/src/mocks/` y las reglas de negocio de `PropuestaBACKEND.md` §6 y §8.

> **Relación con `PropuestaBACKEND.md` §5.** Aquel apartado tiene un esquema preliminar. Este documento lo **sustituye y lo amplía**: normaliza lo que allá quedaba como texto o JSON, agrega seguridad (sesiones e intentos de acceso) y deja lista la base para sumar otras carreras. Las diferencias están en la §9.

---

## Índice

1. [Principios de diseño](#1-principios-de-diseño)
2. [Vista general](#2-vista-general)
3. [Diagramas entidad-relación por módulo](#3-diagramas-entidad-relación-por-módulo)
4. [Relaciones y cardinalidades](#4-relaciones-y-cardinalidades)
5. [Ciclos de vida (estados)](#5-ciclos-de-vida-estados)
6. [Script DDL completo](#6-script-ddl-completo)
7. [Vistas de cálculo](#7-vistas-de-cálculo)
8. [Reglas que no se expresan con restricciones](#8-reglas-que-no-se-expresan-con-restricciones)
9. [Cambios respecto a `PropuestaBACKEND.md` §5](#9-cambios-respecto-a-propuestabackendmd-5)
10. [Correspondencia con el frontend](#10-correspondencia-con-el-frontend)
11. [Datos iniciales (seed)](#11-datos-iniciales-seed)
12. [Decisiones abiertas](#12-decisiones-abiertas)

---

## 1. Principios de diseño

| Principio | Cómo se aplica |
|---|---|
| **Claves institucionales como llave primaria** | Lo que la universidad ya identifica con un código conserva ese código como PK: el código de 9 dígitos de cada persona, el NRC del grupo, la clave de la materia, el calendario (`2026B`) y los folios (`TR-2026-00019`, `CS-2026-0036`). Así las URL y los payloads del frontend no cambian. |
| **Claves internas para lo que crea el sistema** | Tareas, avisos y registros de bitácora usan `INT IDENTITY`. Los archivos usan `UNIQUEIDENTIFIER` para que su id no se pueda adivinar (la descarga va por `/api/archivos/[id]`). |
| **Una sola tabla de personas** | Alumnos, profesores y administrativos son filas de `core.users`. Quien no tiene acceso a la plataforma (profesores o compañeros sin cuenta) tiene `password_hash = NULL`. Eso elimina el `professor_name` duplicado del esquema preliminar. |
| **Lo calculado no se guarda** | Promedios, créditos, estado de una tarea, cupo restante y riesgo académico se calculan con vistas (§7) o en el servicio. Así los tres portales muestran siempre la misma cifra (`PropuestaBACKEND.md` §8). |
| **Historial en lugar de sobrescribir** | Las solicitudes y los casos guardan una bitácora (`request_events`, `case_events`). Las bajas de materia marcan la inscripción como `baja` en lugar de borrarla, y las entregas se conservan. |
| **Catálogos en tabla cuando tienen datos propios** | Si un valor tiene etiqueta, costo, plazo o área (tipos de trámite, temas de caso, carreras), va en una tabla. Si es una lista corta y fija (estados, modalidad, prioridad), va como `CHECK`. |
| **Esquemas por módulo** | `core` (personas, acceso y folios), `acad` (plan de estudios, grupos, kardex), `lms` (aula virtual y archivos), `adm` (trámites y problemáticas). Permiten dar permisos por módulo al usuario de la base. |
| **Tipos** | `NVARCHAR` para texto en español, `DATETIME2(3)` en **UTC**, `TIME(0)` para las horas de clase (hora local de Guadalajara), `TINYINT` para calificaciones enteras de 0 a 100 (la UI solo acepta enteros), `DECIMAL(8,2)` para importes. |
| **Valores iguales a los del frontend** | Los valores de los `CHECK` son las mismas cadenas que usan los tipos de TypeScript (`'en-revision'`, `'Baja temporal'`, `'Práctica'`…), así la API no traduce nada. |

**Tamaño:** 4 esquemas, 27 tablas y 4 vistas.

---

## 2. Vista general

Cómo se conectan los módulos. Cada flecha es una o más llaves foráneas.

```mermaid
flowchart LR
    subgraph core["core · personas y acceso"]
        users["users"]
        roles["user_roles"]
        sess["auth_sessions / login_attempts"]
        areas["areas"]
    end
    subgraph acad["acad · académico"]
        careers["careers / curriculum / courses"]
        cal["calendars"]
        groups["class_groups + class_sessions"]
        enr["enrollments"]
        kdx["kardex_entries"]
        prof["student_profiles"]
    end
    subgraph lms["lms · aula virtual"]
        tasks["tasks"]
        subs["submissions"]
        ann["announcements"]
        files["files"]
    end
    subgraph adm["adm · gestión administrativa"]
        req["requests + detalles + events"]
        cases["cases + case_events"]
    end

    users --> roles
    users --> sess
    areas --> users
    users --> prof
    careers --> prof
    careers --> groups
    cal --> groups
    users -- "profesor" --> groups
    groups --> enr
    users -- "alumno" --> enr
    users --> kdx
    groups --> tasks
    tasks --> subs
    users -- "alumno" --> subs
    groups --> ann
    files --> tasks
    files --> subs
    users -- "alumno" --> req
    groups -- "altas y bajas" --> req
    req -. "origen del alta/baja" .-> enr
    users -- "alumno / responsable" --> cases
    areas --> req
```

**Flujo central:** una **materia** (`courses`) se abre cada **calendario** como uno o varios **grupos** (`class_groups`, identificados por NRC). El grupo es a la vez la oferta (tiene cupo) y la clase del aula virtual (tiene tareas y avisos). Los alumnos entran al grupo por **inscripción** (`enrollments`); cuando el calendario cierra, la calificación final pasa al **kardex**.

---

## 3. Diagramas entidad-relación por módulo

Notación: `PK` llave primaria, `FK` llave foránea, `UK` única. Los tipos se abrevian (el tamaño exacto está en la §6).

### 3.1 `core` — personas, roles y acceso

```mermaid
erDiagram
    areas ||--o{ users : "adscribe"
    users ||--|{ user_roles : "tiene"
    users ||--o{ auth_sessions : "abre"

    areas {
        smallint id PK
        varchar code UK "control-escolar, coordinacion-inco..."
        nvarchar name
        varchar kind "departamento | coordinacion | servicio"
    }
    users {
        char code PK "9 digitos"
        nvarchar name
        nvarchar email UK "obligatorio si tiene acceso"
        varchar password_hash "NULL = sin acceso"
        smallint area_id FK
        bit is_active
        datetime2 created_at
        datetime2 updated_at
    }
    user_roles {
        char user_code PK, FK
        varchar role PK "alumno | profesor | admin"
        bit is_primary "un solo rol principal"
    }
    auth_sessions {
        uniqueidentifier jti PK "claim jti del JWT"
        char user_code FK
        datetime2 issued_at
        datetime2 expires_at
        datetime2 revoked_at "logout o revocacion"
        varchar ip
        nvarchar user_agent
    }
    login_attempts {
        bigint id PK
        char user_code "lo que se tecleo, sin FK"
        datetime2 attempted_at
        varchar ip
        bit succeeded
    }
    folio_counters {
        varchar prefix PK "TR | CS"
        smallint year PK
        int next_value
    }
```

`login_attempts` y `folio_counters` no tienen relaciones: el primero guarda códigos que pueden no existir (intentos fallidos) y el segundo es un contador.

### 3.2 `acad` — plan de estudios, grupos y kardex

```mermaid
erDiagram
    careers ||--|{ curriculum : "define"
    courses ||--o{ curriculum : "aparece en"
    courses ||--o{ course_prerequisites : "requiere"
    courses ||--o{ course_prerequisites : "es requisito de"
    careers ||--o{ student_profiles : "cursa"
    users ||--o| student_profiles : "es alumno"
    users ||--o{ student_profiles : "es tutor de"
    calendars ||--o{ student_profiles : "ingreso"
    courses ||--o{ class_groups : "se abre como"
    calendars ||--o{ class_groups : "en"
    users ||--o{ class_groups : "imparte"
    class_groups ||--|{ class_sessions : "se reune en"
    class_groups ||--o{ enrollments : "tiene"
    users ||--o{ enrollments : "se inscribe"
    users ||--o{ kardex_entries : "acumula"
    courses ||--o{ kardex_entries : "de"
    calendars ||--o{ kardex_entries : "en"
    class_groups |o--o{ kardex_entries : "origen"

    careers {
        varchar key PK "INCO"
        nvarchar name
        smallint total_credits "351"
        smallint coordination_area_id FK
    }
    courses {
        varchar key PK "CC300"
        nvarchar name
        tinyint credits
    }
    curriculum {
        varchar career_key PK, FK
        varchar course_key PK, FK
        tinyint semester "1 a 10"
        varchar area "basica-comun | basica-particular | especializante | optativa"
    }
    course_prerequisites {
        varchar course_key PK, FK
        varchar prerequisite_key PK, FK
    }
    calendars {
        char code PK "2026B"
        date starts_on
        date ends_on
        bit is_current "solo uno"
    }
    student_profiles {
        char code PK, FK
        varchar career_key FK
        char admission_calendar FK
        tinyint current_semester
        nvarchar status "Activo | Baja temporal | Egresado"
        char tutor_code FK
    }
    class_groups {
        char nrc PK "6 digitos"
        varchar course_key FK
        varchar section "D01"
        char calendar FK
        varchar career_key FK
        char professor_code FK "NULL = por asignar"
        smallint capacity
        varchar origin "oferta | profesor"
        varchar lms_color
        nvarchar lms_description
        datetime2 created_at
    }
    class_sessions {
        int id PK
        char nrc FK
        tinyint weekday "1 lunes a 6 sabado"
        time start_time
        time end_time
        nvarchar room
    }
    enrollments {
        char nrc PK, FK
        char student_code PK, FK
        varchar status "inscrito | baja"
        varchar source "inscripcion | profesor | alta"
        datetime2 enrolled_at
        datetime2 dropped_at
        varchar request_id FK "solicitud que la origino"
    }
    kardex_entries {
        int id PK
        char student_code FK
        varchar course_key FK
        char calendar FK
        tinyint grade "0 a 100"
        varchar exam_type "ordinario | extraordinario"
        char nrc FK "grupo donde se curso"
    }
```

### 3.3 `lms` — aula virtual y archivos

```mermaid
erDiagram
    class_groups ||--o{ tasks : "publica"
    users ||--o{ tasks : "crea"
    tasks ||--o{ task_attachments : "adjunta"
    files ||--o{ task_attachments : "es material de"
    tasks ||--o{ submissions : "recibe"
    users ||--o{ submissions : "entrega"
    submissions ||--o{ submission_files : "incluye"
    files ||--o| submission_files : "es entrega de"
    class_groups ||--o{ announcements : "tablon"
    users ||--o{ announcements : "escribe"
    tasks |o--o{ announcements : "aviso automatico"
    users ||--o{ files : "sube"
    class_groups |o--o{ files : "pertenece a"

    files {
        uniqueidentifier id PK
        nvarchar name
        int size_bytes
        varchar mime_type
        varchar storage_key "ruta en blob storage"
        binary sha256
        varchar kind "plantilla | material | entrega"
        char owner_code FK
        char nrc FK "define quien descarga"
        datetime2 created_at
    }
    tasks {
        int id PK
        char nrc FK
        nvarchar title
        nvarchar description
        varchar mode "online | presencial"
        nvarchar category "Tarea | Practica | Examen | Proyecto | Participacion"
        tinyint weight "0 a 100"
        datetime2 due_at
        char created_by FK
        datetime2 created_at
        datetime2 updated_at
    }
    task_attachments {
        int task_id PK, FK
        uniqueidentifier file_id PK, FK
    }
    submissions {
        int task_id PK, FK
        char student_code PK, FK
        nvarchar comment
        datetime2 submitted_at "NULL en presenciales"
        tinyint grade "NULL = sin calificar"
        nvarchar feedback
        datetime2 graded_at
        char graded_by FK
    }
    submission_files {
        int task_id PK, FK
        char student_code PK, FK
        uniqueidentifier file_id PK, FK
    }
    announcements {
        int id PK
        char nrc FK
        char author_code FK
        nvarchar body
        int task_id FK "si lo genero una actividad"
        datetime2 created_at
    }
```

### 3.4 `adm` — trámites y problemáticas

```mermaid
erDiagram
    areas ||--o{ request_types : "resuelve"
    request_types ||--o{ requests : "clasifica"
    users ||--o{ requests : "solicita"
    requests ||--o| request_document_details : "constancia o kardex"
    requests ||--o| request_enrollment_details : "alta o baja"
    class_groups ||--o{ request_enrollment_details : "grupo"
    courses ||--o{ request_enrollment_details : "materia"
    requests ||--|{ request_events : "historial"
    users |o--o{ request_events : "registra"
    requests |o--o{ enrollments : "aplica"
    case_topics ||--o{ cases : "clasifica"
    users |o--o{ cases : "alumno afectado"
    users |o--o{ cases : "responsable"
    cases ||--|{ case_events : "bitacora"
    users ||--o{ case_events : "registra"

    request_types {
        varchar type PK "constancia | kardex-certificado | alta-materia | baja-materia"
        nvarchar title
        nvarchar description
        decimal cost "MXN"
        tinyint processing_days "dias habiles"
        smallint area_id FK
        bit is_enabled
    }
    requests {
        varchar id PK "TR-2026-00019"
        char student_code FK
        varchar type FK
        varchar status "enviada | en-revision | aprobada | rechazada | cancelada"
        datetime2 created_at
        datetime2 updated_at
    }
    request_document_details {
        varchar request_id PK, FK
        varchar constancia_kind "estudios | calificaciones | horario"
        nvarchar purpose
        tinyint copies "1 a 3"
        varchar format "digital | impreso"
    }
    request_enrollment_details {
        varchar request_id PK, FK
        varchar course_key FK
        char nrc FK
        nvarchar reason
    }
    request_events {
        int id PK
        varchar request_id FK
        varchar status
        datetime2 at
        char by_code FK
        nvarchar by_label "lo que ve el alumno"
        nvarchar note "motivo de rechazo"
    }
    case_topics {
        smallint id PK
        varchar category "control-escolar | coordinacion | tutorias"
        nvarchar name
        bit is_enabled
    }
    cases {
        varchar id PK "CS-2026-0036"
        nvarchar title
        smallint topic_id FK
        varchar priority "urgente | alta | media | baja"
        varchar status "abierto | en-seguimiento | resuelto"
        char student_code FK
        nvarchar reported_by
        varchar channel "ventanilla | correo | profesor | tutor | deteccion"
        nvarchar description
        char assignee_code FK
        char created_by FK
        datetime2 created_at
        datetime2 updated_at
        datetime2 due_at
        nvarchar resolution
    }
    case_events {
        int id PK
        varchar case_id FK
        varchar kind "creacion | nota | estado | prioridad | asignacion | compromiso"
        datetime2 at
        char by_code FK
        nvarchar text
    }
```

---

## 4. Relaciones y cardinalidades

Todas las llaves foráneas del esquema. **Al borrar el padre** indica qué hace SQL Server: `NO ACTION` (el borrado se rechaza mientras haya hijos), `CASCADE` (se borran los hijos) o `SET NULL`.

| # | Padre | Hijo (columna) | Cardinalidad | Al borrar el padre | Significado |
|---|---|---|---|---|---|
| 1 | `core.areas` | `core.users.area_id` | 1 : N (opcional) | NO ACTION | Área o departamento de adscripción. |
| 2 | `core.users` | `core.user_roles.user_code` | 1 : 1..3 | CASCADE | Roles de la persona; el principal define su dashboard. |
| 3 | `core.users` | `core.auth_sessions.user_code` | 1 : N | CASCADE | Sesiones (tokens) emitidas. |
| 4 | `core.areas` | `acad.careers.coordination_area_id` | 1 : N | NO ACTION | Coordinación que atiende la carrera. |
| 5 | `acad.careers` | `acad.curriculum.career_key` | 1 : N | NO ACTION | Materias del plan de cada carrera. |
| 6 | `acad.courses` | `acad.curriculum.course_key` | 1 : N | NO ACTION | Una materia puede estar en varios planes. |
| 7 | `acad.courses` | `acad.course_prerequisites.course_key` | 1 : N | NO ACTION | Materias que la materia requiere (N : M consigo misma). |
| 8 | `acad.courses` | `acad.course_prerequisites.prerequisite_key` | 1 : N | NO ACTION | Lado inverso de la relación anterior. |
| 9 | `core.users` | `acad.student_profiles.code` | 1 : 0..1 | NO ACTION | Datos escolares de quien tiene rol alumno. |
| 10 | `acad.careers` | `acad.student_profiles.career_key` | 1 : N | NO ACTION | Carrera que cursa el alumno. |
| 11 | `acad.calendars` | `acad.student_profiles.admission_calendar` | 1 : N | NO ACTION | Calendario de ingreso. |
| 12 | `core.users` | `acad.student_profiles.tutor_code` | 1 : N (opcional) | NO ACTION | Tutor académico asignado. |
| 13 | `acad.courses` | `acad.class_groups.course_key` | 1 : N | NO ACTION | Materia que se imparte en el grupo. |
| 14 | `acad.calendars` | `acad.class_groups.calendar` | 1 : N | NO ACTION | Calendario del grupo. |
| 15 | `acad.careers` | `acad.class_groups.career_key` | 1 : N | NO ACTION | Carrera que oferta el grupo. |
| 16 | `core.users` | `acad.class_groups.professor_code` | 1 : N (opcional) | NO ACTION | Profesor que imparte el grupo; `NULL` = por asignar. |
| 17 | `acad.class_groups` | `acad.class_sessions.nrc` | 1 : 1..4 | CASCADE | Sesiones semanales del grupo. |
| 18 | `acad.class_groups` | `acad.enrollments.nrc` | 1 : N | NO ACTION | Lista del grupo (N : M entre grupos y alumnos). |
| 19 | `core.users` | `acad.enrollments.student_code` | 1 : N | NO ACTION | Grupos en que está el alumno. |
| 20 | `adm.requests` | `acad.enrollments.request_id` | 1 : 0..1 (opcional) | NO ACTION | Solicitud de alta o baja que produjo el cambio. |
| 21 | `core.users` | `acad.kardex_entries.student_code` | 1 : N | NO ACTION | Historial del alumno. |
| 22 | `acad.courses` | `acad.kardex_entries.course_key` | 1 : N | NO ACTION | Materia del registro. |
| 23 | `acad.calendars` | `acad.kardex_entries.calendar` | 1 : N | NO ACTION | Calendario en que se cursó. |
| 24 | `acad.class_groups` | `acad.kardex_entries.nrc` | 1 : N (opcional) | NO ACTION | Grupo de origen (`NULL` en historial importado). |
| 25 | `core.users` | `lms.files.owner_code` | 1 : N (opcional) | NO ACTION | Quien subió el archivo; `NULL` en plantillas institucionales. |
| 26 | `acad.class_groups` | `lms.files.nrc` | 1 : N (opcional) | NO ACTION | Grupo al que pertenece; controla la descarga. |
| 27 | `acad.class_groups` | `lms.tasks.nrc` | 1 : N | NO ACTION | Actividades del grupo. |
| 28 | `core.users` | `lms.tasks.created_by` | 1 : N | NO ACTION | Profesor que la publicó. |
| 29 | `lms.tasks` | `lms.task_attachments.task_id` | 1 : N | CASCADE | Material adjunto de la actividad. |
| 30 | `lms.files` | `lms.task_attachments.file_id` | 1 : N | NO ACTION | Archivo usado como material (N : M tareas–archivos). |
| 31 | `lms.tasks` | `lms.submissions.task_id` | 1 : N | CASCADE | Entregas o calificaciones de la actividad. |
| 32 | `core.users` | `lms.submissions.student_code` | 1 : N | NO ACTION | Alumno que entrega. |
| 33 | `core.users` | `lms.submissions.graded_by` | 1 : N (opcional) | NO ACTION | Profesor que calificó. |
| 34 | `lms.submissions` | `lms.submission_files.(task_id, student_code)` | 1 : N | CASCADE | Archivos de una entrega. |
| 35 | `lms.files` | `lms.submission_files.file_id` | 1 : 0..1 | NO ACTION | Cada archivo entregado pertenece a una sola entrega. |
| 36 | `acad.class_groups` | `lms.announcements.nrc` | 1 : N | NO ACTION | Tablón del grupo. |
| 37 | `core.users` | `lms.announcements.author_code` | 1 : N | NO ACTION | Autor del aviso. |
| 38 | `lms.tasks` | `lms.announcements.task_id` | 1 : N (opcional) | SET NULL | Aviso generado al publicar una actividad; se conserva si la actividad se borra. |
| 39 | `core.areas` | `adm.request_types.area_id` | 1 : N | NO ACTION | Área que resuelve el trámite. |
| 40 | `core.users` | `adm.requests.student_code` | 1 : N | NO ACTION | Alumno que solicita. |
| 41 | `adm.request_types` | `adm.requests.type` | 1 : N | NO ACTION | Tipo de trámite. |
| 42 | `adm.requests` | `adm.request_document_details.request_id` | 1 : 0..1 | CASCADE | Datos de constancia o kardex certificado. |
| 43 | `adm.requests` | `adm.request_enrollment_details.request_id` | 1 : 0..1 | CASCADE | Datos de alta o baja. |
| 44 | `acad.courses` | `adm.request_enrollment_details.course_key` | 1 : N | NO ACTION | Materia del alta o baja. |
| 45 | `acad.class_groups` | `adm.request_enrollment_details.nrc` | 1 : N | NO ACTION | Grupo solicitado. |
| 46 | `adm.requests` | `adm.request_events.request_id` | 1 : 1..N | CASCADE | Línea de tiempo de la solicitud. |
| 47 | `core.users` | `adm.request_events.by_code` | 1 : N (opcional) | NO ACTION | Quién hizo el cambio de estado. |
| 48 | `adm.case_topics` | `adm.cases.topic_id` | 1 : N | NO ACTION | Tema (y por él, el área) del caso. |
| 49 | `core.users` | `adm.cases.student_code` | 1 : N (opcional) | NO ACTION | Alumno relacionado; `NULL` si es de un grupo o general. |
| 50 | `core.users` | `adm.cases.assignee_code` | 1 : N (opcional) | NO ACTION | Administrativo responsable. |
| 51 | `core.users` | `adm.cases.created_by` | 1 : N | NO ACTION | Quién registró el caso. |
| 52 | `adm.cases` | `adm.case_events.case_id` | 1 : 1..N | CASCADE | Bitácora del caso. |
| 53 | `core.users` | `adm.case_events.by_code` | 1 : N | NO ACTION | Quién hizo el registro. |

**Relaciones muchos a muchos** resueltas con tabla intermedia:

| Relación | Tabla intermedia | Datos propios de la relación |
|---|---|---|
| Alumnos ↔ grupos | `acad.enrollments` | estado, origen, fechas de alta y baja, solicitud de origen |
| Alumnos ↔ actividades | `lms.submissions` | comentario, fecha de entrega, calificación, retroalimentación |
| Materias ↔ materias (prerrequisitos) | `acad.course_prerequisites` | — |
| Carreras ↔ materias | `acad.curriculum` | semestre recomendado y área de formación |
| Actividades ↔ archivos | `lms.task_attachments` | — |
| Personas ↔ roles | `core.user_roles` | rol principal |

**Por qué casi todo es `NO ACTION`:** en una institución no se borran personas, grupos ni materias; se desactivan (`is_active`, `is_enabled`) o se cambian de estado. `CASCADE` solo se usa en tablas que son parte del padre (sesiones de un grupo, detalles y eventos de una solicitud, archivos de una entrega). Además, SQL Server rechaza dos rutas de `CASCADE` hacia la misma tabla, y este reparto lo evita.

---

## 5. Ciclos de vida (estados)

### 5.1 Solicitud de trámite (`adm.requests.status`)

```mermaid
stateDiagram-v2
    [*] --> enviada: el alumno envía
    enviada --> en_revision: un administrativo la toma
    enviada --> cancelada: el alumno cancela
    enviada --> aprobada: se resuelve directo<br/>(se registra antes la revisión)
    enviada --> rechazada: se resuelve directo<br/>(se registra antes la revisión)
    en_revision --> aprobada: aprobar
    en_revision --> rechazada: rechazar (motivo obligatorio)
    aprobada --> [*]
    rechazada --> [*]
    cancelada --> [*]
    note right of aprobada
        Alta o baja aprobada:
        se aplica a acad.enrollments
        en la misma transacción
    end note
```

En la base el estado se escribe `en-revision`; el diagrama usa `en_revision` solo porque Mermaid no admite guiones en los nombres de estado. Cada transición agrega una fila en `adm.request_events`.

### 5.2 Caso de problemática (`adm.cases.status`)

```mermaid
stateDiagram-v2
    [*] --> abierto: se registra el caso
    abierto --> en_seguimiento: primera nota o cambio de estado
    en_seguimiento --> resuelto: se captura la solución
    abierto --> resuelto: se captura la solución
    resuelto --> en_seguimiento: reabrir
    note right of resuelto
        resolution obligatoria.
        No admite notas hasta reabrirlo.
    end note
```

### 5.3 Inscripción a un grupo (`acad.enrollments.status`)

```mermaid
stateDiagram-v2
    [*] --> inscrito: inscripción, alta aprobada<br/>o el profesor lo agrega
    inscrito --> baja: baja aprobada o el profesor lo quita<br/>(se conservan sus entregas)
    baja --> inscrito: nueva alta
```

### 5.4 Actividad para un alumno (derivado, no se guarda)

El estado que ve el alumno se calcula a partir de `lms.tasks` y `lms.submissions`, en este orden (`PropuestaBACKEND.md` §8):

```mermaid
flowchart TD
    A{"¿submission.grade<br/>no es NULL?"} -- sí --> CAL["calificada"]
    A -- no --> B{"¿task.mode =<br/>presencial?"}
    B -- sí --> PRE["presencial"]
    B -- no --> C{"¿submitted_at<br/>no es NULL?"}
    C -- sí --> D{"¿submitted_at > due_at?"}
    D -- sí --> TAR["entregada-tarde"]
    D -- no --> ENT["entregada"]
    C -- no --> E{"¿ahora > due_at?"}
    E -- sí --> FAL["faltante"]
    E -- no --> PEN["pendiente"]
```

---

## 6. Script DDL completo

Script para SQL Server 2019 o posterior (probado en SQL Server 2022). Crea los esquemas, las tablas en orden de dependencia, los índices y las restricciones. Las vistas están en la §7.

```sql
/* =============================================================================
   CuceiCORE — Esquema de base de datos (SQL Server)
   -----------------------------------------------------------------------------
   Convenciones:
     · Fechas y horas en UTC (DATETIME2(3)). Las horas de clase (TIME) son
       hora local de Guadalajara porque describen un horario semanal.
     · Los valores de los CHECK son las mismas cadenas que usan los tipos del
       frontend (frontend/src/types), para que la API no tenga que traducir.
     · Nombres de restricciones: pk_, fk_, uq_, ck_, ix_ + tabla + columna.
   ============================================================================= */

-- -----------------------------------------------------------------------------
-- Esquemas: uno por módulo, para poder dar permisos por área.
-- -----------------------------------------------------------------------------
CREATE SCHEMA core;   -- personas, roles, acceso y folios
GO
CREATE SCHEMA acad;   -- plan de estudios, calendarios, grupos y kardex
GO
CREATE SCHEMA lms;    -- aula virtual: actividades, entregas, avisos y archivos
GO
CREATE SCHEMA adm;    -- gestión administrativa: trámites y problemáticas
GO

/* =============================================================================
   CORE
   ============================================================================= */

-- Unidades de la institución: departamentos académicos, coordinaciones y
-- áreas de servicio (Control Escolar, Tutorías). Las usan las personas, las
-- carreras y los trámites.
CREATE TABLE core.areas (
  id    SMALLINT IDENTITY CONSTRAINT pk_areas PRIMARY KEY,
  code  VARCHAR(30)   NOT NULL CONSTRAINT uq_areas_code UNIQUE,   -- 'control-escolar'
  name  NVARCHAR(120) NOT NULL,                                    -- 'Control Escolar'
  kind  VARCHAR(15)   NOT NULL
        CONSTRAINT ck_areas_kind CHECK (kind IN ('departamento','coordinacion','servicio'))
);

-- Todas las personas del sistema. Quien no inicia sesión (profesores sin
-- cuenta, compañeros de grupo sin acceso) tiene password_hash = NULL.
CREATE TABLE core.users (
  code          CHAR(9)       NOT NULL CONSTRAINT pk_users PRIMARY KEY,
  name          NVARCHAR(120) NOT NULL,
  email         NVARCHAR(254) NULL,                  -- correo administrativo (Gmail en pruebas)
  password_hash VARCHAR(255)  NULL,                  -- Argon2id; NULL = sin acceso
  area_id       SMALLINT      NULL CONSTRAINT fk_users_area REFERENCES core.areas(id),
  is_active     BIT           NOT NULL CONSTRAINT df_users_active DEFAULT 1,
  created_at    DATETIME2(3)  NOT NULL CONSTRAINT df_users_created DEFAULT SYSUTCDATETIME(),
  updated_at    DATETIME2(3)  NOT NULL CONSTRAINT df_users_updated DEFAULT SYSUTCDATETIME(),
  -- El código es de exactamente 9 dígitos (el login lo exige).
  CONSTRAINT ck_users_code  CHECK (code NOT LIKE '%[^0-9]%' AND LEN(code) = 9),
  -- Una cuenta con acceso necesita un correo asociado.
  CONSTRAINT ck_users_email CHECK (password_hash IS NULL OR email IS NOT NULL)
);
-- Correo único solo entre quienes lo tienen (UNIQUE normal admite un solo NULL).
CREATE UNIQUE INDEX uq_users_email ON core.users(email) WHERE email IS NOT NULL;

-- Roles de cada persona. Un profesor puede tener también 'admin' (rol mixto).
CREATE TABLE core.user_roles (
  user_code  CHAR(9)     NOT NULL
             CONSTRAINT fk_user_roles_user REFERENCES core.users(code) ON DELETE CASCADE,
  role       VARCHAR(10) NOT NULL
             CONSTRAINT ck_user_roles_role CHECK (role IN ('alumno','profesor','admin')),
  is_primary BIT         NOT NULL CONSTRAINT df_user_roles_primary DEFAULT 0,
  CONSTRAINT pk_user_roles PRIMARY KEY (user_code, role)
);
-- Exactamente un rol principal por persona: es el dashboard al iniciar sesión.
CREATE UNIQUE INDEX uq_user_roles_primary ON core.user_roles(user_code) WHERE is_primary = 1;

-- Tokens emitidos. Permite revocar un token antes de que expire (logout,
-- cambio de contraseña) comparando el claim jti.
CREATE TABLE core.auth_sessions (
  jti        UNIQUEIDENTIFIER NOT NULL CONSTRAINT pk_auth_sessions PRIMARY KEY,
  user_code  CHAR(9)          NOT NULL
             CONSTRAINT fk_auth_sessions_user REFERENCES core.users(code) ON DELETE CASCADE,
  issued_at  DATETIME2(3)     NOT NULL,
  expires_at DATETIME2(3)     NOT NULL,
  revoked_at DATETIME2(3)     NULL,
  ip         VARCHAR(45)      NULL,                  -- cabe IPv6
  user_agent NVARCHAR(300)    NULL,
  CONSTRAINT ck_auth_sessions_dates CHECK (issued_at < expires_at)
);
CREATE INDEX ix_auth_sessions_user ON core.auth_sessions(user_code, expires_at);

-- Bitácora de intentos de inicio de sesión, para limitar intentos por código
-- e IP. user_code no lleva FK porque se guarda lo que se tecleó.
CREATE TABLE core.login_attempts (
  id           BIGINT IDENTITY CONSTRAINT pk_login_attempts PRIMARY KEY,
  user_code    VARCHAR(20)  NOT NULL,
  attempted_at DATETIME2(3) NOT NULL CONSTRAINT df_login_attempts_at DEFAULT SYSUTCDATETIME(),
  ip           VARCHAR(45)  NULL,
  succeeded    BIT          NOT NULL
);
CREATE INDEX ix_login_attempts_code ON core.login_attempts(user_code, attempted_at);
CREATE INDEX ix_login_attempts_ip   ON core.login_attempts(ip, attempted_at);

-- Consecutivos de folios por prefijo y año: TR-2026-00019, CS-2026-0036.
-- Se incrementa con UPDATE ... OUTPUT dentro de la transacción que crea el
-- registro, así dos solicitudes simultáneas nunca reciben el mismo folio.
CREATE TABLE core.folio_counters (
  prefix     VARCHAR(4) NOT NULL,                    -- 'TR' trámites | 'CS' casos
  year       SMALLINT   NOT NULL,
  next_value INT        NOT NULL CONSTRAINT df_folio_next DEFAULT 1,
  CONSTRAINT pk_folio_counters PRIMARY KEY (prefix, year)
);

/* =============================================================================
   ACAD
   ============================================================================= */

-- Carreras. El piloto solo tiene INCO, pero la tabla permite sumar otras.
CREATE TABLE acad.careers (
  [key]                VARCHAR(10)   NOT NULL CONSTRAINT pk_careers PRIMARY KEY,  -- 'INCO'
  name                 NVARCHAR(120) NOT NULL,
  total_credits        SMALLINT      NOT NULL,                                     -- 351
  coordination_area_id SMALLINT      NOT NULL
                       CONSTRAINT fk_careers_area REFERENCES core.areas(id)
);

-- Materias. Los datos que dependen del plan (semestre, área) están en curriculum.
CREATE TABLE acad.courses (
  [key]   VARCHAR(10)   NOT NULL CONSTRAINT pk_courses PRIMARY KEY,               -- 'CC300'
  name    NVARCHAR(120) NOT NULL,
  credits TINYINT       NOT NULL CONSTRAINT ck_courses_credits CHECK (credits BETWEEN 1 AND 30)
);

-- Plan de estudios (malla): qué materias tiene cada carrera, en qué semestre
-- se recomiendan y a qué área de formación pertenecen.
CREATE TABLE acad.curriculum (
  career_key VARCHAR(10) NOT NULL CONSTRAINT fk_curriculum_career REFERENCES acad.careers([key]),
  course_key VARCHAR(10) NOT NULL CONSTRAINT fk_curriculum_course REFERENCES acad.courses([key]),
  semester   TINYINT     NOT NULL CONSTRAINT ck_curriculum_semester CHECK (semester BETWEEN 1 AND 10),
  area       VARCHAR(20) NOT NULL
             CONSTRAINT ck_curriculum_area
             CHECK (area IN ('basica-comun','basica-particular','especializante','optativa')),
  CONSTRAINT pk_curriculum PRIMARY KEY (career_key, course_key)
);

-- Prerrequisitos: course_key requiere tener aprobada prerequisite_key.
CREATE TABLE acad.course_prerequisites (
  course_key       VARCHAR(10) NOT NULL CONSTRAINT fk_prereq_course REFERENCES acad.courses([key]),
  prerequisite_key VARCHAR(10) NOT NULL CONSTRAINT fk_prereq_required REFERENCES acad.courses([key]),
  CONSTRAINT pk_course_prerequisites PRIMARY KEY (course_key, prerequisite_key),
  CONSTRAINT ck_prereq_self CHECK (course_key <> prerequisite_key)
);

-- Calendarios escolares UdeG: año + A (ene-jun) o B (ago-dic).
CREATE TABLE acad.calendars (
  code       CHAR(5) NOT NULL CONSTRAINT pk_calendars PRIMARY KEY,                 -- '2026B'
  starts_on  DATE    NOT NULL,
  ends_on    DATE    NOT NULL,
  is_current BIT     NOT NULL CONSTRAINT df_calendars_current DEFAULT 0,
  CONSTRAINT ck_calendars_code  CHECK (code LIKE '[12][0-9][0-9][0-9][AB]'),
  CONSTRAINT ck_calendars_dates CHECK (starts_on < ends_on)
);
-- Solo un calendario en curso a la vez.
CREATE UNIQUE INDEX uq_calendars_current ON acad.calendars(is_current) WHERE is_current = 1;

-- Datos escolares de quien tiene rol alumno.
CREATE TABLE acad.student_profiles (
  code               CHAR(9)      NOT NULL CONSTRAINT pk_student_profiles PRIMARY KEY
                     CONSTRAINT fk_student_profiles_user REFERENCES core.users(code),
  career_key         VARCHAR(10)  NOT NULL CONSTRAINT fk_student_profiles_career REFERENCES acad.careers([key]),
  admission_calendar CHAR(5)      NOT NULL CONSTRAINT fk_student_profiles_calendar REFERENCES acad.calendars(code),
  current_semester   TINYINT      NOT NULL CONSTRAINT ck_student_profiles_semester CHECK (current_semester BETWEEN 1 AND 14),
  status             NVARCHAR(20) NOT NULL CONSTRAINT df_student_profiles_status DEFAULT N'Activo'
                     CONSTRAINT ck_student_profiles_status CHECK (status IN (N'Activo', N'Baja temporal', N'Egresado')),
  tutor_code         CHAR(9)      NULL CONSTRAINT fk_student_profiles_tutor REFERENCES core.users(code)
);
CREATE INDEX ix_student_profiles_tutor ON acad.student_profiles(tutor_code);

-- Grupo (sección) de una materia en un calendario. Es a la vez la oferta
-- (capacity) y la clase del aula virtual (lms_*).
CREATE TABLE acad.class_groups (
  nrc             CHAR(6)       NOT NULL CONSTRAINT pk_class_groups PRIMARY KEY,
  course_key      VARCHAR(10)   NOT NULL CONSTRAINT fk_class_groups_course REFERENCES acad.courses([key]),
  section         VARCHAR(4)    NOT NULL,                                          -- 'D01'
  calendar        CHAR(5)       NOT NULL CONSTRAINT fk_class_groups_calendar REFERENCES acad.calendars(code),
  career_key      VARCHAR(10)   NOT NULL CONSTRAINT fk_class_groups_career REFERENCES acad.careers([key]),
  professor_code  CHAR(9)       NULL CONSTRAINT fk_class_groups_professor REFERENCES core.users(code),
  capacity        SMALLINT      NOT NULL CONSTRAINT ck_class_groups_capacity CHECK (capacity BETWEEN 1 AND 200),
  origin          VARCHAR(10)   NOT NULL CONSTRAINT df_class_groups_origin DEFAULT 'oferta'
                  CONSTRAINT ck_class_groups_origin CHECK (origin IN ('oferta','profesor')),
  lms_color       VARCHAR(10)   NOT NULL CONSTRAINT df_class_groups_color DEFAULT 'blue'
                  CONSTRAINT ck_class_groups_color CHECK (lms_color IN ('blue','emerald','violet','amber','rose','cyan')),
  lms_description NVARCHAR(500) NOT NULL CONSTRAINT df_class_groups_desc DEFAULT N'',
  created_at      DATETIME2(3)  NOT NULL CONSTRAINT df_class_groups_created DEFAULT SYSUTCDATETIME(),
  CONSTRAINT ck_class_groups_nrc     CHECK (nrc NOT LIKE '%[^0-9]%' AND LEN(nrc) = 6),
  CONSTRAINT ck_class_groups_section CHECK (section LIKE 'D[0-9][0-9]'),
  -- No se repite materia + sección dentro del mismo calendario.
  CONSTRAINT uq_class_groups_section UNIQUE (course_key, section, calendar)
);
CREATE INDEX ix_class_groups_professor ON acad.class_groups(professor_code, calendar);
CREATE INDEX ix_class_groups_calendar  ON acad.class_groups(calendar, course_key);

-- Sesiones semanales de un grupo (de 1 a 4, entre 07:00 y 21:00).
CREATE TABLE acad.class_sessions (
  id         INT IDENTITY CONSTRAINT pk_class_sessions PRIMARY KEY,
  nrc        CHAR(6)      NOT NULL
             CONSTRAINT fk_class_sessions_group REFERENCES acad.class_groups(nrc) ON DELETE CASCADE,
  weekday    TINYINT      NOT NULL CONSTRAINT ck_class_sessions_day CHECK (weekday BETWEEN 1 AND 6),  -- 1 = lunes
  start_time TIME(0)      NOT NULL,
  end_time   TIME(0)      NOT NULL,
  room       NVARCHAR(60) NOT NULL,                                                -- 'Módulo X · Aula 12'
  CONSTRAINT ck_class_sessions_time
    CHECK (start_time < end_time AND start_time >= '07:00' AND end_time <= '21:00'),
  CONSTRAINT uq_class_sessions_slot UNIQUE (nrc, weekday, start_time)
);

-- Lista de cada grupo. Una baja no borra la fila: cambia status a 'baja'
-- para conservar el historial (y las entregas del alumno siguen ligadas).
CREATE TABLE acad.enrollments (
  nrc          CHAR(6)      NOT NULL CONSTRAINT fk_enrollments_group REFERENCES acad.class_groups(nrc),
  student_code CHAR(9)      NOT NULL CONSTRAINT fk_enrollments_student REFERENCES core.users(code),
  status       VARCHAR(8)   NOT NULL CONSTRAINT df_enrollments_status DEFAULT 'inscrito'
               CONSTRAINT ck_enrollments_status CHECK (status IN ('inscrito','baja')),
  source       VARCHAR(12)  NOT NULL
               CONSTRAINT ck_enrollments_source CHECK (source IN ('inscripcion','profesor','alta')),
  enrolled_at  DATETIME2(3) NOT NULL CONSTRAINT df_enrollments_at DEFAULT SYSUTCDATETIME(),
  dropped_at   DATETIME2(3) NULL,
  request_id   VARCHAR(13)  NULL,          -- FK a adm.requests (se agrega al final del script)
  CONSTRAINT pk_enrollments PRIMARY KEY (nrc, student_code),
  -- La fecha de baja existe si y solo si el estado es 'baja'.
  CONSTRAINT ck_enrollments_drop CHECK (
    (status = 'inscrito' AND dropped_at IS NULL) OR (status = 'baja' AND dropped_at IS NOT NULL))
);
-- Horario y clases del alumno: busca por alumno.
CREATE INDEX ix_enrollments_student ON acad.enrollments(student_code, status) INCLUDE (nrc);

-- Kardex: calificación final de cada materia cursada.
CREATE TABLE acad.kardex_entries (
  id           INT IDENTITY CONSTRAINT pk_kardex_entries PRIMARY KEY,
  student_code CHAR(9)     NOT NULL CONSTRAINT fk_kardex_student REFERENCES core.users(code),
  course_key   VARCHAR(10) NOT NULL CONSTRAINT fk_kardex_course REFERENCES acad.courses([key]),
  calendar     CHAR(5)     NOT NULL CONSTRAINT fk_kardex_calendar REFERENCES acad.calendars(code),
  grade        TINYINT     NOT NULL CONSTRAINT ck_kardex_grade CHECK (grade BETWEEN 0 AND 100),
  exam_type    VARCHAR(15) NOT NULL
               CONSTRAINT ck_kardex_exam CHECK (exam_type IN ('ordinario','extraordinario')),
  nrc          CHAR(6)     NULL CONSTRAINT fk_kardex_group REFERENCES acad.class_groups(nrc),
  -- Un solo ordinario y un solo extraordinario por materia y calendario.
  CONSTRAINT uq_kardex_entry UNIQUE (student_code, course_key, calendar, exam_type)
);

/* =============================================================================
   LMS
   ============================================================================= */

-- Metadatos de los archivos. El contenido vive en un almacenamiento de
-- objetos (Vercel Blob / Azure Blob / S3) bajo storage_key.
--   plantilla: institucional, la descarga cualquiera con sesión.
--   material:  adjunto de una actividad; profesor y alumnos del grupo.
--   entrega:   archivo de un alumno; el alumno y el profesor del grupo.
CREATE TABLE lms.files (
  id          UNIQUEIDENTIFIER NOT NULL CONSTRAINT pk_files PRIMARY KEY
              CONSTRAINT df_files_id DEFAULT NEWID(),
  name        NVARCHAR(255) NOT NULL,
  size_bytes  INT           NOT NULL CONSTRAINT ck_files_size CHECK (size_bytes BETWEEN 0 AND 5242880),  -- 5 MB
  mime_type   VARCHAR(100)  NOT NULL,
  storage_key VARCHAR(400)  NOT NULL CONSTRAINT uq_files_storage UNIQUE,
  sha256      BINARY(32)    NULL,                    -- integridad y detección de duplicados
  kind        VARCHAR(10)   NOT NULL CONSTRAINT ck_files_kind CHECK (kind IN ('plantilla','material','entrega')),
  owner_code  CHAR(9)       NULL CONSTRAINT fk_files_owner REFERENCES core.users(code),
  nrc         CHAR(6)       NULL CONSTRAINT fk_files_group REFERENCES acad.class_groups(nrc),
  created_at  DATETIME2(3)  NOT NULL CONSTRAINT df_files_created DEFAULT SYSUTCDATETIME(),
  -- Material y entregas siempre pertenecen a un grupo y a quien los subió.
  CONSTRAINT ck_files_scope CHECK (kind = 'plantilla' OR (nrc IS NOT NULL AND owner_code IS NOT NULL))
);
CREATE INDEX ix_files_group ON lms.files(nrc, kind);

-- Actividades evaluables. Publicar en varios grupos crea una fila por grupo.
CREATE TABLE lms.tasks (
  id          INT IDENTITY   CONSTRAINT pk_tasks PRIMARY KEY,
  nrc         CHAR(6)        NOT NULL CONSTRAINT fk_tasks_group REFERENCES acad.class_groups(nrc),
  title       NVARCHAR(120)  NOT NULL,
  description NVARCHAR(4000) NOT NULL,
  mode        VARCHAR(10)    NOT NULL CONSTRAINT ck_tasks_mode CHECK (mode IN ('online','presencial')),
  category    NVARCHAR(15)   NOT NULL
              CONSTRAINT ck_tasks_category
              CHECK (category IN (N'Tarea', N'Práctica', N'Examen', N'Proyecto', N'Participación')),
  weight      TINYINT        NOT NULL CONSTRAINT ck_tasks_weight CHECK (weight BETWEEN 0 AND 100),
  due_at      DATETIME2(3)   NOT NULL,
  created_by  CHAR(9)        NOT NULL CONSTRAINT fk_tasks_creator REFERENCES core.users(code),
  created_at  DATETIME2(3)   NOT NULL CONSTRAINT df_tasks_created DEFAULT SYSUTCDATETIME(),
  updated_at  DATETIME2(3)   NOT NULL CONSTRAINT df_tasks_updated DEFAULT SYSUTCDATETIME()
);
CREATE INDEX ix_tasks_group ON lms.tasks(nrc, due_at);

-- Material de apoyo o plantillas adjuntas a una actividad.
CREATE TABLE lms.task_attachments (
  task_id INT              NOT NULL CONSTRAINT fk_task_attachments_task REFERENCES lms.tasks(id) ON DELETE CASCADE,
  file_id UNIQUEIDENTIFIER NOT NULL CONSTRAINT fk_task_attachments_file REFERENCES lms.files(id),
  CONSTRAINT pk_task_attachments PRIMARY KEY (task_id, file_id)
);

-- Entrega o calificación de un alumno en una actividad. Solo existe si hubo
-- interacción (entregó o el profesor calificó). En presenciales la crea el
-- profesor al calificar y no tiene submitted_at ni archivos.
CREATE TABLE lms.submissions (
  task_id      INT           NOT NULL CONSTRAINT fk_submissions_task REFERENCES lms.tasks(id) ON DELETE CASCADE,
  student_code CHAR(9)       NOT NULL CONSTRAINT fk_submissions_student REFERENCES core.users(code),
  comment      NVARCHAR(500) NULL,                   -- comentario privado del alumno
  submitted_at DATETIME2(3)  NULL,
  grade        TINYINT       NULL CONSTRAINT ck_submissions_grade CHECK (grade BETWEEN 0 AND 100),
  feedback     NVARCHAR(500) NULL,
  graded_at    DATETIME2(3)  NULL,
  graded_by    CHAR(9)       NULL CONSTRAINT fk_submissions_grader REFERENCES core.users(code),
  CONSTRAINT pk_submissions PRIMARY KEY (task_id, student_code),
  -- Calificación, fecha y autor de la calificación van juntos.
  CONSTRAINT ck_submissions_graded CHECK (
    (grade IS NULL AND graded_at IS NULL AND graded_by IS NULL) OR
    (grade IS NOT NULL AND graded_at IS NOT NULL AND graded_by IS NOT NULL)),
  -- Una fila sin entrega solo tiene sentido si ya está calificada.
  CONSTRAINT ck_submissions_content CHECK (submitted_at IS NOT NULL OR grade IS NOT NULL)
);
-- Pendientes y calificaciones del alumno: busca por alumno.
CREATE INDEX ix_submissions_student ON lms.submissions(student_code) INCLUDE (grade, submitted_at);

-- Archivos de una entrega. Cada archivo pertenece a una sola entrega.
CREATE TABLE lms.submission_files (
  task_id      INT              NOT NULL,
  student_code CHAR(9)          NOT NULL,
  file_id      UNIQUEIDENTIFIER NOT NULL
               CONSTRAINT fk_submission_files_file REFERENCES lms.files(id)
               CONSTRAINT uq_submission_files_file UNIQUE,
  CONSTRAINT pk_submission_files PRIMARY KEY (task_id, student_code, file_id),
  CONSTRAINT fk_submission_files_submission FOREIGN KEY (task_id, student_code)
    REFERENCES lms.submissions(task_id, student_code) ON DELETE CASCADE
);

-- Tablón de avisos de un grupo. task_id indica que el aviso se publicó
-- automáticamente al crear una actividad.
CREATE TABLE lms.announcements (
  id          INT IDENTITY   CONSTRAINT pk_announcements PRIMARY KEY,
  nrc         CHAR(6)        NOT NULL CONSTRAINT fk_announcements_group REFERENCES acad.class_groups(nrc),
  author_code CHAR(9)        NOT NULL CONSTRAINT fk_announcements_author REFERENCES core.users(code),
  body        NVARCHAR(2000) NOT NULL,
  task_id     INT            NULL CONSTRAINT fk_announcements_task REFERENCES lms.tasks(id) ON DELETE SET NULL,
  created_at  DATETIME2(3)   NOT NULL CONSTRAINT df_announcements_created DEFAULT SYSUTCDATETIME()
);
CREATE INDEX ix_announcements_group ON lms.announcements(nrc, created_at DESC);

/* =============================================================================
   ADM
   ============================================================================= */

-- Catálogo de trámites (hoy en frontend/src/config/request-types.ts).
CREATE TABLE adm.request_types (
  type            VARCHAR(20)   NOT NULL CONSTRAINT pk_request_types PRIMARY KEY,
  title           NVARCHAR(60)  NOT NULL,
  description     NVARCHAR(300) NOT NULL,
  cost            DECIMAL(8,2)  NOT NULL CONSTRAINT ck_request_types_cost CHECK (cost >= 0),  -- MXN
  processing_days TINYINT       NOT NULL,                                                  -- días hábiles
  area_id         SMALLINT      NOT NULL CONSTRAINT fk_request_types_area REFERENCES core.areas(id),
  is_enabled      BIT           NOT NULL CONSTRAINT df_request_types_enabled DEFAULT 1,
  CONSTRAINT ck_request_types_type
    CHECK (type IN ('constancia','kardex-certificado','alta-materia','baja-materia'))
);

-- Solicitud de trámite (datos comunes). Los datos de cada tipo van en una
-- tabla de detalle 1 : 1.
CREATE TABLE adm.requests (
  id           VARCHAR(13)  NOT NULL CONSTRAINT pk_requests PRIMARY KEY,           -- 'TR-2026-00019'
  student_code CHAR(9)      NOT NULL CONSTRAINT fk_requests_student REFERENCES core.users(code),
  type         VARCHAR(20)  NOT NULL CONSTRAINT fk_requests_type REFERENCES adm.request_types(type),
  status       VARCHAR(12)  NOT NULL CONSTRAINT df_requests_status DEFAULT 'enviada'
               CONSTRAINT ck_requests_status
               CHECK (status IN ('enviada','en-revision','aprobada','rechazada','cancelada')),
  created_at   DATETIME2(3) NOT NULL CONSTRAINT df_requests_created DEFAULT SYSUTCDATETIME(),
  updated_at   DATETIME2(3) NOT NULL CONSTRAINT df_requests_updated DEFAULT SYSUTCDATETIME(),
  CONSTRAINT ck_requests_id CHECK (id LIKE 'TR-[0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9][0-9]')
);
CREATE INDEX ix_requests_student ON adm.requests(student_code, created_at DESC);
-- Bandeja del administrativo: filtra por estado y tipo.
CREATE INDEX ix_requests_inbox   ON adm.requests(status, type, created_at);

-- Detalle de constancia y kardex certificado.
CREATE TABLE adm.request_document_details (
  request_id      VARCHAR(13)   NOT NULL CONSTRAINT pk_request_document_details PRIMARY KEY
                  CONSTRAINT fk_request_document_request REFERENCES adm.requests(id) ON DELETE CASCADE,
  constancia_kind VARCHAR(15)   NULL                 -- solo en constancias
                  CONSTRAINT ck_request_document_kind CHECK (constancia_kind IN ('estudios','calificaciones','horario')),
  purpose         NVARCHAR(120) NOT NULL,
  copies          TINYINT       NOT NULL CONSTRAINT ck_request_document_copies CHECK (copies BETWEEN 1 AND 3),
  format          VARCHAR(8)    NOT NULL CONSTRAINT ck_request_document_format CHECK (format IN ('digital','impreso'))
);

-- Detalle de alta o baja de materia.
CREATE TABLE adm.request_enrollment_details (
  request_id VARCHAR(13)   NOT NULL CONSTRAINT pk_request_enrollment_details PRIMARY KEY
             CONSTRAINT fk_request_enrollment_request REFERENCES adm.requests(id) ON DELETE CASCADE,
  course_key VARCHAR(10)   NOT NULL CONSTRAINT fk_request_enrollment_course REFERENCES acad.courses([key]),
  nrc        CHAR(6)       NOT NULL CONSTRAINT fk_request_enrollment_group REFERENCES acad.class_groups(nrc),
  reason     NVARCHAR(500) NOT NULL
);
CREATE INDEX ix_request_enrollment_group ON adm.request_enrollment_details(nrc);

-- Línea de tiempo de una solicitud: una fila por cambio de estado.
CREATE TABLE adm.request_events (
  id         INT IDENTITY  CONSTRAINT pk_request_events PRIMARY KEY,
  request_id VARCHAR(13)   NOT NULL CONSTRAINT fk_request_events_request REFERENCES adm.requests(id) ON DELETE CASCADE,
  status     VARCHAR(12)   NOT NULL
             CONSTRAINT ck_request_events_status
             CHECK (status IN ('enviada','en-revision','aprobada','rechazada','cancelada')),
  at         DATETIME2(3)  NOT NULL CONSTRAINT df_request_events_at DEFAULT SYSUTCDATETIME(),
  by_code    CHAR(9)       NULL CONSTRAINT fk_request_events_user REFERENCES core.users(code),
  by_label   NVARCHAR(120) NOT NULL,               -- 'Control Escolar' o el nombre del alumno
  note       NVARCHAR(500) NULL
);
CREATE INDEX ix_request_events_request ON adm.request_events(request_id, at);

-- Temas de problemáticas por área (hoy en frontend/src/config/cases.ts).
CREATE TABLE adm.case_topics (
  id         SMALLINT IDENTITY CONSTRAINT pk_case_topics PRIMARY KEY,
  category   VARCHAR(20)  NOT NULL
             CONSTRAINT ck_case_topics_category CHECK (category IN ('control-escolar','coordinacion','tutorias')),
  name       NVARCHAR(80) NOT NULL,
  is_enabled BIT          NOT NULL CONSTRAINT df_case_topics_enabled DEFAULT 1,
  CONSTRAINT uq_case_topics UNIQUE (category, name)
);

-- Casos de problemáticas escolares que atiende el personal administrativo.
CREATE TABLE adm.cases (
  id            VARCHAR(12)    NOT NULL CONSTRAINT pk_cases PRIMARY KEY,           -- 'CS-2026-0036'
  title         NVARCHAR(120)  NOT NULL,
  topic_id      SMALLINT       NOT NULL CONSTRAINT fk_cases_topic REFERENCES adm.case_topics(id),
  priority      VARCHAR(8)     NOT NULL
                CONSTRAINT ck_cases_priority CHECK (priority IN ('urgente','alta','media','baja')),
  status        VARCHAR(15)    NOT NULL CONSTRAINT df_cases_status DEFAULT 'abierto'
                CONSTRAINT ck_cases_status CHECK (status IN ('abierto','en-seguimiento','resuelto')),
  student_code  CHAR(9)        NULL CONSTRAINT fk_cases_student REFERENCES core.users(code),
  reported_by   NVARCHAR(120)  NOT NULL,
  channel       VARCHAR(12)    NOT NULL
                CONSTRAINT ck_cases_channel CHECK (channel IN ('ventanilla','correo','profesor','tutor','deteccion')),
  description   NVARCHAR(2000) NOT NULL,
  assignee_code CHAR(9)        NULL CONSTRAINT fk_cases_assignee REFERENCES core.users(code),
  created_by    CHAR(9)        NOT NULL CONSTRAINT fk_cases_creator REFERENCES core.users(code),
  created_at    DATETIME2(3)   NOT NULL CONSTRAINT df_cases_created DEFAULT SYSUTCDATETIME(),
  updated_at    DATETIME2(3)   NOT NULL CONSTRAINT df_cases_updated DEFAULT SYSUTCDATETIME(),
  due_at        DATETIME2(3)   NULL,               -- fecha compromiso
  resolution    NVARCHAR(1000) NULL,
  CONSTRAINT ck_cases_id CHECK (id LIKE 'CS-[0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9]'),
  -- Un caso resuelto siempre tiene la descripción de la solución.
  CONSTRAINT ck_cases_resolution CHECK (status <> 'resuelto' OR resolution IS NOT NULL)
);
CREATE INDEX ix_cases_queue    ON adm.cases(status, priority, due_at);
CREATE INDEX ix_cases_student  ON adm.cases(student_code) WHERE student_code IS NOT NULL;
CREATE INDEX ix_cases_assignee ON adm.cases(assignee_code, status);

-- Bitácora de un caso: cada nota y cada cambio de campo.
CREATE TABLE adm.case_events (
  id      INT IDENTITY   CONSTRAINT pk_case_events PRIMARY KEY,
  case_id VARCHAR(12)    NOT NULL CONSTRAINT fk_case_events_case REFERENCES adm.cases(id) ON DELETE CASCADE,
  kind    VARCHAR(12)    NOT NULL
          CONSTRAINT ck_case_events_kind
          CHECK (kind IN ('creacion','nota','estado','prioridad','asignacion','compromiso')),
  at      DATETIME2(3)   NOT NULL CONSTRAINT df_case_events_at DEFAULT SYSUTCDATETIME(),
  by_code CHAR(9)        NOT NULL CONSTRAINT fk_case_events_user REFERENCES core.users(code),
  text    NVARCHAR(1000) NOT NULL
);
CREATE INDEX ix_case_events_case ON adm.case_events(case_id, at);

-- -----------------------------------------------------------------------------
-- FK diferida: enrollments se creó antes que requests.
-- -----------------------------------------------------------------------------
ALTER TABLE acad.enrollments
  ADD CONSTRAINT fk_enrollments_request FOREIGN KEY (request_id) REFERENCES adm.requests(id);
GO
```

### 6.1 Generar un folio sin duplicados

```sql
-- Reserva el siguiente folio de trámite del año en curso. Se ejecuta dentro
-- de la misma transacción que inserta la solicitud.
DECLARE @year SMALLINT = YEAR(SYSUTCDATETIME()), @n INT;

-- Crea el contador del año si es el primer folio (MERGE con HOLDLOCK evita
-- que dos transacciones lo creen a la vez).
MERGE core.folio_counters WITH (HOLDLOCK) AS t
USING (SELECT 'TR' AS prefix, @year AS year) AS s
   ON t.prefix = s.prefix AND t.year = s.year
WHEN NOT MATCHED THEN INSERT (prefix, year, next_value) VALUES (s.prefix, s.year, 1);

-- Toma el valor actual e incrementa en una sola sentencia atómica.
UPDATE core.folio_counters
   SET @n = next_value, next_value = next_value + 1
 WHERE prefix = 'TR' AND year = @year;

SELECT CONCAT('TR-', @year, '-', RIGHT('00000' + CAST(@n AS VARCHAR(5)), 5)) AS folio;  -- TR-2026-00019
```

---

## 7. Vistas de cálculo

Implementan las reglas de `PropuestaBACKEND.md` §8 para que la API no repita la lógica en cada endpoint.

```sql
-- -----------------------------------------------------------------------------
-- Cupo de cada grupo: lugares restantes = capacidad − inscritos activos.
-- La usan la oferta del alta de materia y la validación al aprobarla.
-- -----------------------------------------------------------------------------
CREATE VIEW acad.vw_group_seats AS
SELECT g.nrc,
       g.capacity,
       COUNT(e.student_code)               AS enrolled,
       g.capacity - COUNT(e.student_code)  AS seats_left
  FROM acad.class_groups g
  LEFT JOIN acad.enrollments e ON e.nrc = g.nrc AND e.status = 'inscrito'
 GROUP BY g.nrc, g.capacity;
GO

-- -----------------------------------------------------------------------------
-- Calificación actual de cada alumno en cada grupo:
--   puntos              = Σ(calificación × peso / 100) de lo calificado
--   ponderación evaluada = Σ pesos de lo calificado
--   promedio actual      = puntos / ponderación evaluada × 100 (NULL sin calificaciones)
-- -----------------------------------------------------------------------------
CREATE VIEW lms.vw_class_grades AS
SELECT e.nrc,
       e.student_code,
       CAST(SUM(CASE WHEN s.grade IS NOT NULL THEN s.grade * t.weight / 100.0 END) AS DECIMAL(6,2)) AS points,
       SUM(CASE WHEN s.grade IS NOT NULL THEN t.weight ELSE 0 END)                                  AS evaluated_weight,
       CAST(SUM(CASE WHEN s.grade IS NOT NULL THEN s.grade * t.weight / 100.0 END) * 100.0
            / NULLIF(SUM(CASE WHEN s.grade IS NOT NULL THEN t.weight ELSE 0 END), 0) AS DECIMAL(5,2)) AS current_average
  FROM acad.enrollments e
  LEFT JOIN lms.tasks t       ON t.nrc = e.nrc
  LEFT JOIN lms.submissions s ON s.task_id = t.id AND s.student_code = e.student_code
 WHERE e.status = 'inscrito'
 GROUP BY e.nrc, e.student_code;
GO

-- -----------------------------------------------------------------------------
-- Avance del alumno según su kardex:
--   promedio general  = media de TODAS las calificaciones (incluye reprobadas
--                       y extraordinarios)
--   créditos aprobados = créditos de cada materia aprobada (≥ 60), una vez
-- -----------------------------------------------------------------------------
CREATE VIEW acad.vw_student_progress AS
SELECT p.code AS student_code,
       p.career_key,
       c.total_credits,
       (SELECT CAST(AVG(CAST(k.grade AS DECIMAL(5,2))) AS DECIMAL(5,2))
          FROM acad.kardex_entries k WHERE k.student_code = p.code)             AS general_average,
       (SELECT COALESCE(SUM(co.credits), 0)
          FROM acad.courses co
         WHERE co.[key] IN (SELECT k.course_key FROM acad.kardex_entries k
                             WHERE k.student_code = p.code AND k.grade >= 60))  AS approved_credits
  FROM acad.student_profiles p
  JOIN acad.careers c ON c.[key] = p.career_key;
GO

-- -----------------------------------------------------------------------------
-- Estado de cada materia de la malla para cada alumno, en el orden de §8:
-- aprobada → cursando → reprobada → disponible → bloqueada.
-- -----------------------------------------------------------------------------
CREATE VIEW acad.vw_curriculum_status AS
SELECT p.code AS student_code,
       cu.course_key,
       cu.semester,
       cu.area,
       CASE
         WHEN EXISTS (SELECT 1 FROM acad.kardex_entries k
                       WHERE k.student_code = p.code AND k.course_key = cu.course_key AND k.grade >= 60)
           THEN 'aprobada'
         WHEN EXISTS (SELECT 1 FROM acad.enrollments e
                        JOIN acad.class_groups g ON g.nrc = e.nrc
                        JOIN acad.calendars ca   ON ca.code = g.calendar AND ca.is_current = 1
                       WHERE e.student_code = p.code AND e.status = 'inscrito' AND g.course_key = cu.course_key)
           THEN 'cursando'
         WHEN EXISTS (SELECT 1 FROM acad.kardex_entries k
                       WHERE k.student_code = p.code AND k.course_key = cu.course_key)
           THEN 'reprobada'
         WHEN NOT EXISTS (SELECT 1 FROM acad.course_prerequisites pr
                           WHERE pr.course_key = cu.course_key
                             AND NOT EXISTS (SELECT 1 FROM acad.kardex_entries k
                                              WHERE k.student_code = p.code
                                                AND k.course_key = pr.prerequisite_key
                                                AND k.grade >= 60))
           THEN 'disponible'
         ELSE 'bloqueada'
       END AS status
  FROM acad.student_profiles p
  JOIN acad.curriculum cu ON cu.career_key = p.career_key;
GO
```

Lo que **no** conviene poner en vistas, porque depende de "ahora" o se ordena de forma compleja, queda en el servicio de FastAPI: estado de una actividad para el alumno (§5.4), días hábiles y solicitudes fuera de plazo, casos con compromiso vencido y la detección de riesgo académico.

---

## 8. Reglas que no se expresan con restricciones

SQL Server no puede validar estas reglas con un `CHECK` porque abarcan varias filas o tablas. Las aplica el backend **dentro de una transacción**. Están listadas en `PropuestaBACKEND.md` §6.

| Regla | Tablas | Cómo aplicarla |
|---|---|---|
| La suma de ponderaciones de un grupo es ≤ 100 % | `lms.tasks` | `SELECT SUM(weight) ... WITH (UPDLOCK, HOLDLOCK)` antes de insertar o editar. |
| No hay traslape de horario (propio, con otros grupos del profesor o en el alta del alumno) | `acad.class_sessions`, `acad.enrollments` | Consulta de intersección `a.start_time < b.end_time AND b.start_time < a.end_time` en el mismo `weekday`. |
| Alta: materia disponible o reprobada, con cupo y sin traslape | `acad.vw_curriculum_status`, `acad.vw_group_seats` | Se revalida al aprobar, no solo al enviar. |
| Sin solicitudes activas duplicadas del mismo grupo | `adm.requests` + `adm.request_enrollment_details` | `EXISTS` con `status IN ('enviada','en-revision')` y el mismo `nrc` y alumno, con bloqueo `UPDLOCK`. |
| El detalle corresponde al tipo de solicitud | `adm.requests` + detalles | Constancia y kardex → `request_document_details` (`constancia_kind` solo en constancia); alta y baja → `request_enrollment_details`. Opcional: trigger de verificación. |
| Aprobar un alta o baja la aplica al grupo | `adm.requests`, `acad.enrollments` | En una misma transacción: evento `aprobada` + `INSERT`/`UPDATE` de `enrollments` con `request_id`. |
| Solo se entrega en actividades en línea, sin calificar y sin entrega previa | `lms.tasks`, `lms.submissions` | Validación en el servicio; la PK evita la doble entrega. |
| No se cambia la modalidad si ya hay entregas | `lms.tasks`, `lms.submissions` | `EXISTS` sobre `submissions` antes de actualizar `mode`. |
| Al anular una entrega o quitar material, se libera el archivo | `lms.files`, blob storage | Borrar la fila de `files` y el objeto del almacenamiento. |
| El kardex se llena al cerrar el calendario | `lms.vw_class_grades` → `acad.kardex_entries` | Proceso de cierre: el promedio final de cada inscripción activa se inserta como `ordinario` con su `nrc`. |
| Los casos actualizan `updated_at` y la bitácora solo si algo cambió | `adm.cases`, `adm.case_events` | Comparar valores antes de escribir. |

---

## 9. Cambios respecto a `PropuestaBACKEND.md` §5

| Tema | Esquema preliminar (§5) | Esta propuesta | Motivo |
|---|---|---|---|
| Profesores sin cuenta | `class_groups.professor_name` (texto) | Todos son filas de `core.users` con `password_hash = NULL` | Un solo lugar para el nombre; permite darles cuenta después sin migrar datos. |
| Departamento | `users.department` (texto) | `core.areas` + `users.area_id` | El mismo catálogo sirve para personas, carreras y trámites. |
| Rol principal | `user_roles.sort_order` | `user_roles.is_primary` con índice único filtrado | La base garantiza que haya un solo rol principal. |
| Carreras | `student_profiles.career_key` sin tabla | `acad.careers` + `acad.curriculum` | Prepara la extensión a otras carreras (README, próximos pasos). |
| Semestre y área de la materia | En `courses` | En `curriculum` (por carrera) | Una materia puede estar en otro semestre en otra carrera. |
| Detalle de la solicitud | `requests.details` JSON + `group_nrc` copiado | `request_document_details` y `request_enrollment_details` | Llaves foráneas reales al grupo y a la materia; sin datos duplicados. |
| Bajas de materia | Se borraba la fila de `enrollments` | `enrollments.status = 'baja'` + `dropped_at` + `request_id` | Se conserva el historial y se sabe qué solicitud lo causó. |
| Ids de tareas, avisos, archivos | `VARCHAR(40)` | `INT IDENTITY` (tareas, avisos) y `UNIQUEIDENTIFIER` (archivos) | Claves compactas; los archivos con id no adivinable. |
| Temas de casos | `cases.topic` texto | `adm.case_topics` + `topic_id` | El catálogo se administra sin desplegar el frontend. |
| Folios | `SEQUENCE` sin reinicio por año | `core.folio_counters` por prefijo y año | El folio incluye el año y reinicia cada año. |
| Seguridad | — | `core.auth_sessions` y `core.login_attempts` | Revocación de tokens y límite de intentos (pendientes en `CONTEXTO.md` §5.4). |
| Avisos | Sin relación con la actividad | `announcements.task_id` | Identifica el aviso automático de una actividad. |
| Calificación | Sin autor | `submissions.graded_by` | Auditoría de quién calificó. |
| Vistas | Solo descritas en §8 | 4 vistas SQL (§7) | Las cifras salen de un solo lugar. |

---

## 10. Correspondencia con el frontend

| Tipo o dato del frontend | Archivo | Tablas |
|---|---|---|
| `User` (+ `password` del mock) | `types/user.ts`, `mocks/users.ts` | `core.users` + `core.user_roles` (+ `core.areas.name` como `department`) |
| `StudentProfile` | `types/academic.ts`, `mocks/data/students.ts` | `acad.student_profiles` (+ `careers.name` como `career` y `users.name` del tutor como `tutor`) |
| `StudentSummary` / `CLASSMATES` | `mocks/data/students.ts` | `core.users` sin contraseña + rol `alumno` |
| `Course` | `mocks/data/curriculum.ts` | `acad.courses` + `acad.curriculum` + `acad.course_prerequisites` |
| `KardexEntry` | `mocks/data/students.ts` | `acad.kardex_entries` |
| `CURRENT_CALENDAR` | `mocks/data/students.ts` | `acad.calendars` con `is_current = 1` |
| `ClassGroup` | `mocks/data/classes.ts` | `acad.class_groups` + `acad.class_sessions` + `acad.enrollments` (`studentCodes` = inscritos activos) |
| `OfferedGroup` (oferta) | `mocks/data/offering.ts` | `acad.class_groups` con `origin = 'oferta'` + `acad.vw_group_seats.seats_left` como `seats` |
| `Task` | `types/lms.ts`, `mocks/data/lms.ts` | `lms.tasks` + `lms.task_attachments` → `lms.files` |
| `Submission` | `types/lms.ts` | `lms.submissions` + `lms.submission_files` → `lms.files` |
| `Announcement` | `types/lms.ts` | `lms.announcements` (+ `users.name` como `authorName`) |
| `StoredFile` / `TEMPLATE_FILES` | `mocks/db/index.ts`, `mocks/data/templates.ts` | `lms.files` (`kind = 'plantilla'` para las plantillas) + blob storage |
| `StudentRequest` + `RequestDetails` | `types/requests.ts`, `mocks/data/requests.ts` | `adm.requests` + la tabla de detalle según el tipo |
| `RequestEvent` | `types/requests.ts` | `adm.request_events` (`by_label` como `by`) |
| `REQUEST_TYPES` | `config/request-types.ts` | `adm.request_types` (`icon` sigue en el frontend) |
| `SchoolCase` + `CaseEvent` | `types/cases.ts`, `mocks/data/cases.ts` | `adm.cases` + `adm.case_events` (`by` = `users.name` de `by_code`) |
| `CASE_CATEGORIES[].topics` | `config/cases.ts` | `adm.case_topics` |
| `nextRequestNumber` / `nextCaseNumber` | `mocks/db/index.ts` | `core.folio_counters` |
| `nextClassNumber` (NRC nuevos desde 209001) | `mocks/db/index.ts` | Lo asigna el backend; opcional `CREATE SEQUENCE acad.nrc_seq START WITH 209001` |
| Estados, promedios y créditos calculados | `lib/academic.ts` | Vistas de la §7 y servicios de FastAPI |

**Ids como texto en la API.** Las tareas y avisos tienen `INT` en la base, pero la API los devuelve como texto (`"42"`), igual que hoy. Los tipos del frontend (`id: string`) no cambian.

---

## 11. Datos iniciales (seed)

Las semillas de `frontend/src/mocks/` se pueden convertir en un script de datos de desarrollo, en este orden (respeta las llaves foráneas):

1. `core.areas`: Departamento de Ciencias Computacionales, Coordinación de Ingeniería en Computación, Control Escolar y Tutorías.
2. `core.users` + `core.user_roles`: las 5 cuentas de prueba (con hash de su contraseña), los compañeros de grupo y los profesores sin cuenta (sin contraseña).
3. `acad.careers` (INCO, 351 créditos), `acad.courses`, `acad.curriculum` y `acad.course_prerequisites` desde `curriculum.ts`.
4. `acad.calendars`: los calendarios del kardex, desde `2024A` hasta `2026B` (en curso).
5. `acad.student_profiles` y `acad.kardex_entries` desde `students.ts`.
6. `acad.class_groups`, `acad.class_sessions` y `acad.enrollments` desde `classes.ts` y `offering.ts`.
7. `lms.files` (plantillas), `lms.tasks`, `lms.task_attachments`, `lms.submissions` y `lms.announcements` desde `lms.ts` y `templates.ts`. Las fechas son relativas a "hoy", igual que en el mock.
8. `adm.request_types` y `adm.case_topics` desde `config/`; `adm.requests` con su detalle y eventos, y `adm.cases` con su bitácora, desde `requests.ts` y `cases.ts`.
9. `core.folio_counters`: `('TR', 2026, 19)` y `('CS', 2026, 36)`, los siguientes folios del mock.

Para el entorno local, `docker-compose.yml` puede sumar un servicio `db` con la imagen `mcr.microsoft.com/mssql/server:2022-latest` que ejecute el DDL y el seed al arrancar.

---

## 12. Decisiones abiertas

| # | Decisión | Opciones | Recomendación |
|---|---|---|---|
| 1 | Detalle de solicitudes | Tablas de detalle (esta propuesta) o una columna JSON (§5 preliminar) | Tablas de detalle: dan llaves foráneas al grupo y la materia. JSON solo si se esperan muchos tipos de trámite nuevos con campos distintos. |
| 2 | Borrado | Borrado físico (hoy) o lógico (`deleted_at`) en tareas y avisos | Físico en tareas y avisos, como hoy. Lógico (`is_active`) en personas y catálogos. |
| 3 | Auditoría general | Solo bitácoras de solicitudes y casos, o *temporal tables* de SQL Server en tablas sensibles | Activar `SYSTEM_VERSIONING` en `lms.submissions` y `acad.kardex_entries` para saber quién cambió una calificación y cuándo. |
| 4 | Profesor por grupo | Uno (esta propuesta) o varios (tabla `group_teachers`) | Uno, como el frontend. Cambiar si se necesitan grupos compartidos. |
| 5 | Documentos emitidos | Generados al vuelo (hoy) o guardados en `lms.files` al aprobar | Guardar el PDF emitido para que el documento oficial no cambie si después cambian los datos. |
| 6 | Firma del token | HS256 compartido o RS256 (`PropuestaBACKEND.md` §4.2) | No afecta al esquema; `auth_sessions.jti` sirve para ambas. |
