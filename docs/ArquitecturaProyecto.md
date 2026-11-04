# CuceiCORE: arquitectura técnica

**Alcance:** describe el sistema hasta la migración `f7c2a9e4b1d6`, incluidos los artículos 33 a 35, la colegiatura, el correo interno y las noticias. El diseño detallado está en [PropuestaBACKEND.md](PropuestaBACKEND.md) y [PropuestaBASEDATOS.md](PropuestaBASEDATOS.md).

## 1. Resumen

CuceiCORE es un sistema académico y LMS para una carrera piloto (Ingeniería en Computación), con tres roles no excluyentes: alumno, profesor y administrativo. Es un monolito modular de tres niveles: Next.js como BFF, una API REST en FastAPI y PostgreSQL como única fuente de verdad.

Las decisiones que más condicionan el resto del sistema son:

- **El navegador solo habla con Next.js.** La API no configura CORS porque recibe llamadas de servidor a servidor.
- **La autorización definitiva está en la API.** El proxy y los layouts de Next.js solo adelantan el rechazo y deciden la navegación.
- **Una transacción por petición.** Las reglas entre varias filas se aplican con bloqueos pesimistas dentro de ella.
- **Lo derivado no se persiste.** Promedios, créditos, cupo y estados se calculan al leer.
- **Lo institucional no se borra.** Se usan bitácoras de eventos, bajas lógicas y un trigger de auditoría de calificaciones.

## 2. Topología

```mermaid
flowchart LR
    B[Navegador] -- "HTTPS · cookie httpOnly · Server Actions" --> N["Next.js 16<br/>Proxy · RSC · Route Handlers"]
    N -- "REST/JSON o multipart · Bearer JWT" --> A["FastAPI<br/>/api/v1"]
    A -- "SQLAlchemy 2 · psycopg 3" --> P[("PostgreSQL 18<br/>core · acad · lms · adm")]
    A -- "contenido de archivos" --> F[("Volumen backend-files")]
    M["db-migrate<br/>Alembic + seed"] --> P
```

| Capa | Tecnología | Versión |
|---|---|---|
| Frontend | Next.js (App Router) · React · TypeScript | 16.3.6 · 19.2.8 · 5 |
| UI | Tailwind · Base UI y shadcn | 4 · 1.8 |
| Validación y JWT en el frontend | Zod · jose | 4 · 6 |
| API | FastAPI · Uvicorn · Pydantic | 0.159 · 0.54 · vía FastAPI |
| Persistencia | SQLAlchemy · Alembic · psycopg | 2.1 · 1.20 · 3.3 |
| Seguridad | argon2-cffi · PyJWT | 25.1 · 2.15 |
| Runtime | Node · Python · PostgreSQL | 24-alpine · 3.13-slim · 18 |

## 3. Contrato entre frontend y API

La fuente del contrato es [endpoints.ts](../frontend/src/lib/api/endpoints.ts). Cada id (`área.acción`) define método, ruta, roles y tipos de entrada y salida. La API expone 90 rutas: `me` 27, `admin` 25, `teaching` 22, `auth` 8, `catalog` 7 y `health` 1.

Toda llamada pasa por `apiRequest` en [client.ts](../frontend/src/lib/api/client.ts), un módulo `server-only` que resuelve la ruta, adjunta el Bearer de la cookie y aplica un timeout de 10 s y `cache: "no-store"`. Cada función de datos lleva la etiqueta `@backend <id>`, y `npm run backend:map` verifica que todas la tengan.

Convenciones:

| Tema | Regla |
|---|---|
| Nombres | JSON en camelCase (`CamelModel` en las entradas) y snake_case en Python y SQL |
| Salida | [data.py](../backend/app/services/data.py) arma la forma exacta de los tipos de TypeScript |
| Opcionales | Los `campo?` se omiten y los `campo \| null` viajan como `null`, porque el frontend compara con `undefined` |
| Fechas | ISO 8601 UTC con milisegundos, igual a `toISOString()`, porque el frontend a veces las compara como texto |
| Reglas de calendario | Se evalúan en `America/Mexico_City` |
| Errores | `{ detail, fieldErrors? }`, en español, con las claves iguales a los campos del formulario |

Códigos usados: 401 para autenticación, 403 para rol, 404 también para recursos ajenos (evita confirmar su existencia), 409 para conflictos de estado, 422 para validación y 429 para el límite de intentos.

## 4. Frontend

**Rutas.** Los portales cuelgan del grupo `app/(dashboard)` y el login de `app/(auth)`. [routes.ts](../frontend/src/lib/routes.ts) concentra las URL y la relación entre ruta y rol.

**Lectura.** Las páginas son Server Components: llaman a `requireRole` y a `services/*`, que a su vez usan `apiRequest`. `getCurrentUser` usa `cache()` de React para que layout y página hagan una sola llamada a `/auth/me` por render.

**Escritura.** Las Server Actions de `lib/actions/*` validan con Zod, llaman a la API, traducen `ApiError` a `ActionState` y revalidan los layouts de los tres portales con `revalidatePath`. El cuerpo admite hasta 6 MB porque las entregas llegan a 5 MB.

**Route Handlers.** Solo hay cuatro, y existen para lo que no es navegación: descarga de archivos, comprobante PDF, CSV de calificaciones y `/api/health`.

## 5. Autenticación y sesión

```mermaid
sequenceDiagram
    participant B as Navegador
    participant N as Next.js
    participant A as FastAPI
    participant D as PostgreSQL
    B->>N: Server Action login(code, password)
    N->>N: Zod
    N->>A: POST /auth/login
    A->>D: cuenta fallos en 15 min
    A->>D: lee core.users y verifica Argon2id
    A->>D: INSERT login_attempts
    alt credenciales válidas
        A->>D: INSERT auth_sessions (jti)
        A-->>N: accessToken, expiresIn, user
        N-->>B: Set-Cookie httpOnly y redirect
    else credenciales inválidas
        A-->>N: 401 (la transacción confirma el intento)
        N-->>B: error genérico
    end
```

**Credenciales.** Argon2id en formato PHC. Si el código no existe, se verifica contra un hash de relleno para reducir la enumeración por tiempo. El 401 se devuelve como `JSONResponse` y no como excepción, porque una excepción revertiría el registro del intento.

**Token.** JWT HS256 con `sub`, `roles` (principal primero), `iat`, `exp` y `jti`, válido 8 h. Lo firma la API y Next.js lo verifica con el mismo `SESSION_SECRET`.

**Revocación.** El JWT por sí solo no se puede invalidar, así que `core.auth_sessions` guarda cada `jti`. `current_user` lo consulta en cada petición y reconstruye los roles desde la base, de modo que un cambio de rol surte efecto de inmediato. Cambiar la contraseña cierra las demás sesiones.

**Cookie.** `cuceicore_session`, con `httpOnly`, `sameSite=lax`, `secure` en producción y `maxAge` igual a la vida del token.

**Autorización en tres niveles:**

| Nivel | Dónde | Revisa | Para qué |
|---|---|---|---|
| 1 | [proxy.ts](../frontend/src/proxy.ts) | Firma, expiración y rol del token | Redirigir sin consultar datos |
| 2 | [dal.ts](../frontend/src/lib/auth/dal.ts) | `/auth/me` | Detectar revocación; `/login?expirada=1` borra la cookie y evita un ciclo de redirecciones |
| 3 | [deps.py](../backend/app/core/deps.py) | Firma, sesión en base, usuario activo y rol | Autoridad final |

Las rutas `/me/*` y `/teaching/*` obtienen la identidad del token y nunca de un parámetro, lo que elimina por construcción la clase de IDOR por código de usuario. `?next=` solo acepta rutas internas de un portal que el usuario tenga, lo que evita el open redirect.

## 6. API

```
api/       Rutas y dependencias
schemas/   Entrada (Pydantic)
services/  Reglas: student, teacher, admin, offer, documents, academic
           data.py: lectura y serialización, memoiza catálogos por petición
core/      Seguridad, dependencias, errores, reloj, almacenamiento
models/    ORM, un módulo por esquema
```

La sesión se abre con `SessionLocal.begin()` en `get_db`. Con `Depends(scope="function")`, el commit ocurre **antes** de enviar la respuesta, así que el cliente nunca lee datos sin confirmar. Las rutas son mayormente síncronas y corren en el threadpool; las multipart son `async` para leer el formulario. En Docker el pool es de 5 conexiones más 5 de desborde.

## 7. Modelo de datos

Son cuatro esquemas y 38 declaraciones de tabla en el ORM: `acad` 14, `adm` 10, `core` 8 y `lms` 6. La cifra de 36 en `PropuestaBASEDATOS.md` no se actualizó con la última migración.

```mermaid
flowchart LR
    C[acad.courses] --> G["acad.class_groups<br/>PK: nrc"]
    K[acad.calendars] --> G
    U[core.users] -- profesor --> G
    U -- alumno --> E[acad.enrollments]
    G --> E
    G --> T[lms.tasks]
    T --> S[lms.submissions]
    U --> R[adm.requests]
    R --> RE[adm.request_events]
    R -. origen del alta/baja .-> E
    E -. cierre de calendario .-> X[acad.kardex_entries]
```

Criterios de diseño:

- **Llaves naturales** donde la institución ya las tiene: código de 9 dígitos, NRC, clave de materia, calendario y folio. Identity para registros internos y UUID para archivos, para que su id no se pueda adivinar.
- **Una sola tabla de personas.** Los roles van en `core.user_roles`. `password_hash NULL` representa a quien no tiene acceso.
- **`grupo` como oferta y como aula.** El LMS es una etapa del grupo (`lms_opened_at`), y la participación es una etapa de la inscripción (`lms_joined_at`).
- **Tablas de detalle por tipo de trámite**, en lugar de JSON, para tener llaves foráneas reales.
- **`CHECK` en vez de `ENUM`**, porque modificar los valores es una migración simple.
- **Contenido fuera de la base.** `lms.files` guarda metadatos y `storage_key`.

**Objetos de base de datos:**

| Objeto | Función |
|---|---|
| `core.set_updated_at` | Mantiene `updated_at` |
| `core.audit_grade` → `core.grade_audit` | Audita calificaciones de entregas y kardex. El autor llega con `set_config('app.user_code', …, true)` |
| `core.next_folio` y `core.folio_counters` | Folios `TR-AAAA-NNNNN` y `CS-AAAA-NNNN` por prefijo y año |
| `acad.nrc_seq` | NRC de grupos nuevos |
| `vw_group_seats`, `vw_class_grades`, `vw_student_progress`, `vw_curriculum_status` | Vistas de cálculo para consulta (ver §12) |

El contador de folios en tabla, a diferencia de una secuencia, participa en la transacción: un rollback no deja huecos, a cambio de serializar a quienes generan folios del mismo prefijo y año.

`set_config(..., true)` y `pg_advisory_xact_lock` tienen alcance de transacción, por lo que siguen siendo correctos detrás de un pooler en modo transacción.

**Migraciones:** `95c44a1ed0f9` (esquema inicial), `b7d2e4a91c3f` (trámites) y `c4f8a1d2e6b9` (oferta y registro). Funciones, triggers, secuencia y vistas están escritos a mano con `op.execute`, porque `autogenerate` no los detecta.

**Seed:** es idempotente y corre en una sola transacción. Desplaza las fechas para que queden relativas al día de siembra, y usa UUID deterministas (`uuid5`) y `app.skip_grade_audit` para que la auditoría empiece vacía.

## 8. Concurrencia e integridad

Lo que no se puede expresar con una restricción se resuelve bloqueando primero la fila padre y validando después:

| Riesgo | Mecanismo | Dónde |
|---|---|---|
| Dos altas toman el último lugar | `FOR UPDATE` en el grupo y revalidación al aprobar | `admin.resolve` |
| Dos alumnos agendan el último lugar | `FOR UPDATE` en los grupos, **ordenados por NRC** para evitar deadlocks | `offer.register` |
| Doble envío de un mismo trámite | `FOR UPDATE` en el alumno y comprobación de solicitudes activas | `student._lock_student` |
| Dos administrativos resuelven una solicitud | `FOR UPDATE` en la solicitud | `admin._active_request` |
| Choques de profesor o aula al armar la oferta | `pg_advisory_xact_lock(hashtext('acad.offer'))`, que serializa las escrituras, e intersección de sesiones | `offer._lock_offer` |
| Ponderación mayor a 100 % en un grupo | Bloqueo del grupo y suma antes de escribir | `teacher` |

Traslape de horario: mismo `weekday` y `a.start < b.end AND b.start < a.end`.

Las operaciones por lote (grupos, calificaciones, registro) son todo o nada, gracias a la transacción por petición.

## 9. Dominios principales

### Trámites

```mermaid
stateDiagram-v2
    [*] --> enviada
    enviada --> en_revision
    enviada --> cancelada
    enviada --> aprobada: registra antes la revisión
    enviada --> rechazada: registra antes la revisión
    en_revision --> aprobada
    en_revision --> rechazada
    aprobada --> [*]
    rechazada --> [*]
    cancelada --> [*]
```

Cada transición agrega una fila a `adm.request_events`. El carrito de documentos crea una solicitud por documento, cada una con su folio, costo y referencia de pago. `admin.resolve` hace en la misma transacción:

- **Alta o baja:** revalida con el grupo bloqueado y aplica el movimiento en `enrollments`, con `request_id` como trazabilidad.
- **Constancia o kardex:** genera y guarda el PDF, y el documento queda inmutable aunque cambien los datos del alumno. El PDF 1.4 se genera sin biblioteca en [documents.py](../backend/app/services/documents.py). Las copias certificadas se entregan impresas.
- **Aclaración o credencial:** exige una respuesta de al menos 10 caracteres.

### Oferta y registro

1. **Oferta.** El administrativo crea grupos por lote desde la malla, con validación de choques.
2. **Asignación.** El profesor acepta o propone otro horario (`assignment_status`, `group_proposals`). El profesor no crea grupos.
3. **Periodos.** `registration_windows` y `window_releases` liberan lugares de forma escalonada. Lugares disponibles = `min(cupo, liberados en periodos abiertos) − inscritos`.
4. **Turnos.** Orden por promedio descendente, luego créditos descendentes y luego código. Quien no tiene promedio va al final, por rifa con `secrets.randbelow`. La rifa se conserva al regenerar, salvo que se pida `reshuffle`. Los turnos salen en lotes de `batch_size`, separados por `interval` minutos.
5. **Registro.** Todo o nada, con turno iniciado, lugares, un grupo por materia y sin choques.
6. **Tablón.** Requiere grupo aceptado y ningún periodo abierto o programado. Genera la invitación, y el grupo aparece en las clases del alumno al aceptarla (`lms_joined_at`).

### Situación escolar y colegiatura

- **Artículos 33, 34 y 35.** El alumno los solicita como trámite (`request_article_details`); al aprobarlos cambia su situación, con registro en `student_status_events`. El texto sale del reglamento de la UdeG; el procedimiento, los plazos y el número de dictamen son una simulación.
- **Colegiatura.** `tuition_periods` define importes y fecha límite, y `tuition_orders` guarda cada orden. Los trámites con costo se suman como extras al leerla, y un trámite posterior la reabre solo por la diferencia. El pago es simulado. Prórrogas, conciliación y condonaciones quedan en `tuition_events`.
- **Bloqueo.** Una colegiatura vencida o una baja impiden agendar materias.

### Correo interno y noticias

- **Correo.** `core.mails` guarda una fila por destinatario, con remitente, asunto, cuerpo y rutas de adjuntos. Cualquier cuenta puede escribirle a cualquiera, y cada aviso de `offer.notify` llega también como correo del sistema (remitente nulo).
- **Noticias.** `core.news` alimenta el carrusel del login; se edita en `/admin/noticias`.

### LMS y calificaciones

Actividades en línea o presenciales, con material adjunto y ponderación. Promedio actual = `Σ(calificación × peso) / Σ(pesos calificados)`. La aprobación es ≥ 60. El promedio general incluye reprobadas y extraordinarios, y cada materia aprobada suma sus créditos una sola vez.

## 10. Infraestructura

### Docker

```
db (healthy) → db-migrate (completed) → backend (healthy) → frontend
                                      → pgadmin
```

- **Imágenes:** una por servicio con etiqueta fija. Las de `frontend` y `backend` corren con usuario sin privilegios, y `runner` además elimina npm, npx, corepack y yarn.
- **Frontend multi-stage:** `deps`, `dev`, `builder`, `e2e` y `runner`, con salida `standalone` y sin `sharp`.
- **`db-migrate`:** imagen separada que solo incluye `app/db`, `app/models`, migraciones y seed. Corre `alembic upgrade head && python -m app.db.seed`.
- **Estado:** volúmenes `pg-data`, `backend-files` y `pgadmin-data`. PostgreSQL está fijo en la versión mayor porque sus archivos de datos no son compatibles entre versiones mayores.

### Vercel y Neon

[vercel.json](../vercel.json) define los servicios `web` y `api`, y enruta `/api/v1/*` a la API. Adaptaciones para serverless:

- `NullPool` y el pooler de Neon, para no agotar conexiones.
- `RestoreRoutePrefix`, porque la plataforma quita el prefijo de la ruta.
- `migrate_and_seed()` al arrancar cada instancia, porque no existe `db-migrate`.
- `/docs` y `/openapi.json` desactivados en producción.

## 11. Pruebas

| Suite | Alcance | Mecanismo |
|---|---|---|
| **pytest** ([tests/](../backend/tests/)), 33 pruebas | Formato de errores, flujos, oferta, situación escolar, colegiatura, catálogos y correo | `TestClient` contra PostgreSQL real. Cada prueba corre en una transacción con savepoints que se revierte al final |
| **E2E** ([flujos.mjs](../frontend/scripts/e2e/flujos.mjs)), 112 comprobaciones | Flujos entre portales y aislamiento entre usuarios | Sin navegador: invoca las Server Actions por HTTP con `encodeReply` y `Next-Action`, y lee los ids de los chunks servidos |

La E2E modifica datos y necesita una base recién sembrada. Las pruebas de integración de pytest se omiten si no hay base disponible, lo que puede dar un verde engañoso.

## 12. Limitaciones conocidas

| # | Limitación | Consecuencia | Dirección sugerida |
|---|---|---|---|
| 1 | El almacenamiento es disco local ([storage.py](../backend/app/core/storage.py)) | En Vercel los archivos no persisten | Almacenamiento de objetos, con la misma interfaz de claves |
| 2 | El disco no participa de la transacción | Un rollback posterior a `save` deja un archivo huérfano | Limpieza periódica o subida posterior al commit |
| 3 | El límite de intentos es por código, sin bloqueo (lee, valida e inserta) | Se puede bloquear una cuenta ajena 15 minutos, y una ráfaga concurrente puede superar los 5 intentos | Límite adicional por IP y contador atómico |
| 4 | `apiRequest` no reenvía la IP del cliente | `login_attempts.ip` y `auth_sessions.ip` registran el servidor de Next.js en lugar del usuario | Reenviar `X-Forwarded-For` y configurar los proxies de confianza |
| 5 | HS256 con secreto compartido | Next.js, que solo verifica, también podría firmar | RS256 o EdDSA |
| 6 | `compose` tiene un valor por defecto para `SESSION_SECRET` | Es aceptable en local, pero sería inseguro si llegara a un entorno expuesto | Exigirlo fuera de desarrollo |
| 7 | `academic.py` es una copia de `academic.ts` | Las reglas pueden divergir | Que los cálculos vengan solo de la API |
| 8 | Las vistas SQL no se usan en los servicios; solo aparecen en comentarios. Se calcula en Python porque el redondeo a 2 decimales haría pasar 59.996 como aprobado | Hay dos implementaciones de la regla, y los promedios se calculan en memoria | Vistas sin redondeo, o eliminarlas |
| 9 | Las migraciones corren al arrancar en Vercel | Dos arranques en frío sobre una base vacía pueden chocar; la siguiente petición funciona | Paso de migración en el despliegue |
| 10 | pytest usa una sola conexión | Sus pruebas no ejercitan los bloqueos ni las carreras de §8 | Pruebas con conexiones paralelas |
| 11 | La E2E depende de los chunks de Next y del formato interno de las Server Actions | Se puede romper al actualizar Next | Complementar con Playwright |
| 12 | La oferta solo trabaja sobre el calendario en curso | No se puede planear el siguiente | Selección de calendario por vista |
| 14 | Los adjuntos del correo y las entregas de los datos de demostración usan disco | En Vercel no se pueden descargar | Almacenamiento de objetos (#1) |
| 13 | Los días hábiles no contemplan festivos | Los plazos pueden contarse de más | Tabla de días inhábiles |
