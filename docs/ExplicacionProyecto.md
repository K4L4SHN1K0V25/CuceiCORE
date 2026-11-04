# CuceiCORE explicado desde cero

Esta guía es para quien no sabe nada de programación. Empieza por lo más básico y, al terminar, vas a entender qué pasa desde que tocas un botón hasta que se guarda un dato.

## 1. El problema que resuelve

Hoy los trámites, las clases y la información académica viven en sistemas separados que no se hablan entre sí. Si un sistema te da un dato que otro necesita, tú haces de mensajero: lo copias y lo capturas a mano.

CuceiCORE junta todo en un solo sitio. Por ahora solo contempla **Ingeniería en Computación**, para que la información sea manejable. Tiene tres tipos de usuario:

- **Alumno:** ve sus clases, tareas, calificaciones, horario, kardex, malla curricular y promedios. También pide trámites y arma su horario.
- **Profesor:** acepta los grupos que le asignan, crea el aula virtual, publica tareas y califica. También puede registrar trabajos presenciales, donde no se sube archivo y solo se anota la calificación.
- **Administrativo:** resuelve trámites, da seguimiento a problemáticas, arma la oferta de materias y organiza los turnos de registro.

Una persona puede tener más de un rol, como un profesor que también es administrativo.

## 2. Conceptos básicos

**Programa.** Es una lista de instrucciones que la computadora sigue al pie de la letra. Se escribe en un **lenguaje de programación**, un idioma preciso que entienden tanto las personas como la máquina.

**Código fuente.** Es el texto de esas instrucciones. Este proyecto es, en el fondo, una carpeta llena de archivos de texto.

**Variable y función.** Una variable es una caja con nombre que guarda un valor. Una función es una receta con nombre: recibe ingredientes, hace algo y entrega un resultado. Por ejemplo, `login(codigo, contraseña)`.

**Cliente y servidor.** El cliente pide y el servidor atiende. Tu navegador es un cliente. Un servidor es simplemente un programa que se queda encendido esperando peticiones, y puede correr en tu propia computadora.

**Internet, IP y dominio.** Internet es una red de computadoras. Cada una tiene una dirección numérica, llamada IP. Un dominio como `cuceicore.vercel.app` es un nombre fácil de recordar para esa dirección.

**Puerto.** Una máquina corre muchos programas a la vez, y el puerto indica a cuál le estás hablando. Es como el número de ventanilla de una oficina. Aquí la aplicación usa el 3000, la API el 8000, PostgreSQL el 5432 y pgAdmin el 5050.

**`localhost`.** Significa "esta misma computadora".

**Biblioteca o dependencia.** Es código que alguien más ya escribió y que reutilizamos. Nadie programa la criptografía desde cero, por ejemplo. Las del frontend se listan en `package.json` y las del backend en `requirements.txt`.

## 3. La arquitectura: tres capas

Piensa en un restaurante. Tú eres el comensal y pides al mesero. El mesero lleva el pedido a la cocina, y la cocina saca los ingredientes de la despensa.

```
 NAVEGADOR ───► FRONTEND ───► BACKEND ───► BASE DE DATOS
 comensal       mesero        cocina       despensa
 tu Chrome      Next.js       FastAPI      PostgreSQL
                :3000         :8000        :5432
```

Las capas están separadas por tres motivos:

- **Seguridad:** el navegador está en manos del usuario, y cualquiera puede alterar lo que corre ahí. Por eso las reglas importantes viven lejos de él.
- **Orden:** si la pantalla se ve mal, buscas en el frontend. Si un promedio sale mal, buscas en el backend.
- **Independencia:** se puede rediseñar todo el aspecto de la página sin tocar las reglas ni los datos.

Una regla central de este proyecto es que **el navegador nunca habla directamente con la API ni con la base**. Solo habla con el servidor de Next.js, y este habla con la API.

## 4. Cómo se comunican

### HTTP: el idioma de la web

Toda la comunicación entre navegador, frontend y API es una petición seguida de una respuesta. Una petición tiene:

- **Método**, que indica la intención: `GET` leer, `POST` crear, `PUT` o `PATCH` modificar, `DELETE` borrar.
- **Ruta**, que indica sobre qué: `/api/v1/auth/login`.
- **Encabezados**, que son datos adicionales, como quién eres.
- **Cuerpo**, que son los datos que envías.

La respuesta trae un **código de estado**, que es un número con significado fijo:

| Código | Significado | Ejemplo en este proyecto |
|---|---|---|
| 200 / 201 | Todo bien / se creó algo | Trámite creado |
| 204 | Bien, sin contenido que devolver | Una acción sin datos de respuesta |
| 401 | No sé quién eres | Contraseña incorrecta o sesión vencida |
| 403 | Sé quién eres, pero no tienes permiso | Un alumno llamando algo de administrativo |
| 404 | No existe | Un archivo que no es tuyo |
| 409 | Choca con el estado actual | Ya tienes una credencial en proceso |
| 422 | Los datos no son válidos | Un código que no tiene 9 dígitos |
| 429 | Demasiados intentos | Muchas contraseñas fallidas |

### JSON: el formato de los datos

Es texto organizado en pares de nombre y valor, que cualquier lenguaje puede leer:

```json
{ "code": "219345678", "password": "••••••" }
```

Cuando hay archivos, como una entrega, se usa **multipart**, un formato que permite mandar archivos junto con campos de texto.

### API: el menú de la cocina

API significa interfaz de programación. Es la lista de pedidos que el sistema acepta, cada uno con un método y una ruta. Todos llevan el prefijo `/api/v1`, donde `v1` indica la versión.

El frontend tiene ese menú escrito en [endpoints.ts](../frontend/src/lib/api/endpoints.ts), con entradas como esta:

```ts
"auth.login": { method: "POST", path: "/auth/login", roles: "publico", ... }
```

### Errores

Todos los errores de la API tienen la misma forma, y los mensajes están en español:

```json
{ "detail": "Revisa los campos marcados.",
  "fieldErrors": { "code": ["El código debe tener exactamente 9 dígitos numéricos."] } }
```

`detail` es el aviso general. `fieldErrors` permite mostrar cada mensaje justo debajo del campo que falló.

## 5. El frontend: lo que ves

Vive en `frontend/`. Corre sobre **Node.js**, un programa que permite ejecutar JavaScript fuera del navegador.

### Los lenguajes

- **HTML:** la estructura. "Aquí va un título, aquí un botón".
- **CSS:** la apariencia. Colores, tamaños y posiciones.
- **JavaScript:** el comportamiento. "Al hacer clic, haz esto".
- **TypeScript:** JavaScript con tipos. Si declaras que un valor es un número y le pones texto, te avisa antes de ejecutar. Los archivos `.ts` y `.tsx` usan este lenguaje.

### React

Permite construir la pantalla con **componentes**, piezas reutilizables como un botón o una tarjeta. La barra lateral se escribe una vez y se usa en muchas páginas. `.tsx` es el formato que mezcla la lógica con algo muy parecido a HTML.

### Next.js

Es el marco que organiza la aplicación sobre React. Esto es lo que más usa este proyecto.

**Rutas por carpetas.** La estructura de carpetas define las direcciones:

| Carpeta | Dirección |
|---|---|
| `app/(auth)/login/page.tsx` | `/login` |
| `app/(dashboard)/alumno/kardex/page.tsx` | `/alumno/kardex` |
| `app/(dashboard)/alumno/tramites/[id]/page.tsx` | `/alumno/tramites/TR-2026-00019` |

Los paréntesis solo agrupan y no aparecen en la dirección. Los corchetes indican una parte variable.

**Componentes de servidor y de cliente.**

- Los **de servidor** corren en el servidor, y ahí pueden pedir datos con seguridad. Por ejemplo, [la página del kardex](../frontend/src/app/(dashboard)/alumno/kardex/page.tsx) verifica tu rol con `requireRole` y pide los datos a `@/services/student`. Al navegador le llega la página ya armada.
- Los **de cliente** corren en tu navegador y manejan lo interactivo, como menús y animaciones.

**Server Actions.** Son funciones marcadas con `"use server"`. Se ven como una función común, pero al llamarlas el navegador manda una petición `POST` y el código corre en el servidor. Así funcionan los formularios, como `login` en [actions.ts](../frontend/src/lib/auth/actions.ts).

**Route Handlers.** Son direcciones que devuelven datos en vez de una página. Se usan, por ejemplo, para descargar archivos en `/api/archivos/[id]`. También existe `/api/health`, que responde si el servicio está vivo.

**Proxy.** [proxy.ts](../frontend/src/proxy.ts) corre antes de cada página y funciona como un guardia en la entrada. La sección 8 explica qué revisa.

**`revalidatePath`.** Next.js puede guardar páginas ya armadas. Después de un cambio, esta función le avisa que están viejas. Por eso, al aprobar un trámite, los portales muestran el dato nuevo.

### Las piezas que completan el frontend

| Pieza | Para qué sirve |
|---|---|
| **Tailwind CSS** | Estilos con clases cortas directamente en el componente |
| **shadcn y Base UI** | Componentes base accesibles: menús, ventanas, selectores |
| **Zod** | Revisa que los datos de un formulario sean válidos |
| **jose** | Verifica la firma del gafete de sesión |
| **lucide-react** | Íconos |
| **sonner** | Avisos emergentes |
| **next-themes** | Modo claro y oscuro |
| **`server-only`** | Provoca un error si código privado termina en el navegador |

La identidad visual de la UdeG, con sus colores y tipografías, está en [globals.css](../frontend/src/app/globals.css).

### Cómo se organiza por dentro

```
frontend/src/
├── app/         Páginas y rutas
├── components/  Piezas visuales (portal, admin, marca…)
├── services/    Funciones que leen datos de la API
├── lib/actions/ Server Actions (formularios)
├── lib/auth/    Sesión y permisos
├── lib/api/     Cliente HTTP y catálogo de endpoints
├── lib/routes.ts Direcciones y qué rol exige cada una
└── types/       Definición de los tipos de datos
```

Todas las llamadas pasan por una sola función, `apiRequest`, en [client.ts](../frontend/src/lib/api/client.ts). Esta función:

1. Busca la ruta en el catálogo.
2. Lee el token de la cookie y lo agrega como `Authorization: Bearer <token>`.
3. Manda la petición y espera un máximo de 10 segundos.
4. Convierte los errores en un `ApiError`, que los formularios saben mostrar.

Además pide `cache: "no-store"`, para que los datos de una persona siempre estén frescos.

## 6. El backend: las reglas

Vive en `backend/` y está escrito en **Python**.

- **FastAPI** define las rutas de la API.
- **Uvicorn** es el servidor que las mantiene escuchando.
- **Pydantic** revisa la forma de los datos que llegan.
- **python-multipart** lee los formularios con archivos.

### Sus capas

```
backend/app/
├── main.py     Punto de entrada: arma la aplicación y une las rutas
├── api/        Recibe la petición (auth, catalog, me, teaching, admin, health)
├── schemas/    Forma válida de los datos de entrada
├── services/   Las reglas de negocio
├── models/     Las tablas, descritas en Python
├── core/       Seguridad, errores, hora, archivos
└── db/         Conexión a la base y datos de prueba
```

Por ejemplo, `api/me.py` recibe la petición de un alumno y `services/student.py` decide qué hacer. La parte `api` atiende el HTTP y la parte `services` contiene las reglas.

### Quién puede hacer qué

Los permisos se declaran directamente en cada ruta:

```python
def create_documents(body: DocumentBatchBody, user: Alumno, db: DB):
```

Con solo escribir `user: Alumno`, antes de entrar a la función FastAPI:

1. Lee el token del encabezado.
2. Verifica su firma y su vencimiento.
3. Revisa en la base que la sesión exista y no se haya cerrado.
4. Reconstruye al usuario y confirma que tenga el rol. Si no, responde 401 o 403.

El código de la persona sale **del token**, nunca de un dato que mande el usuario. Por eso las rutas se llaman `/me/...` ("yo"), y un alumno no puede pedir las calificaciones de otro cambiando un número.

### Transacciones: todo o nada

Una **transacción** agrupa varios cambios para que se apliquen todos o ninguno. Aquí cada petición tiene su propia transacción, definida en [deps.py](../backend/app/core/deps.py):

- Si todo sale bien, se confirma (*commit*).
- Si ocurre un error, se deshace (*rollback*).

Sin esto, un alta de materia podría aprobarse a medias: el trámite queda aprobado pero el alumno sin inscribir.

### Bloqueos: el último lugar

Imagina dos altas aprobadas al mismo tiempo para el último lugar de un grupo. Por eso `resolve`, en [admin.py](../backend/app/services/admin.py), usa `with_for_update()`: bloquea el grupo un instante para que el segundo espere y vea el cupo real.

## 7. La base de datos: la memoria

### Qué es

**PostgreSQL** guarda los datos de forma permanente, aunque se apague todo. Es una base **relacional**: los datos están en **tablas**, con columnas y filas, y las tablas se conectan entre sí.

```
core.users                         acad.enrollments
código     | nombre                alumno     | grupo
219345678  | (una alumna)  ◄────── 219345678  | (NRC de un grupo)
```

- **Llave primaria:** el identificador único de cada fila, como tu código de 9 dígitos.
- **Llave foránea:** una columna que apunta a otra tabla, como la inscripción que apunta a su alumno. La base impide apuntar a algo que no existe.
- **SQL:** el idioma para hablarle a la base. Por ejemplo, `SELECT nombre FROM usuarios WHERE codigo = '219345678'`.
- **Restricción (`CHECK`):** una regla que la propia base hace cumplir, como que el estado de un trámite solo tenga ciertos valores.
- **Vista:** una consulta guardada que se comporta como una tabla.
- **Trigger:** una acción automática ante un cambio. Aquí, cada cambio de calificación queda registrado en `core.grade_audit`, y otro trigger actualiza la fecha de modificación.
- **Secuencia:** un contador que nunca repite un número, y se usa para generar NRC.

### Sus cuatro esquemas

Un esquema es como una carpeta de tablas. Hay 45 tablas, repartidas así:

| Esquema | Contiene |
|---|---|
| `core` | Personas, roles, sesiones, intentos de acceso, avisos, correo interno, noticias |
| `acad` | Carreras, materias, malla, calendarios, grupos, inscripciones, kardex |
| `lms` | Tareas, entregas, avisos de clase, archivos |
| `adm` | Trámites con su bitácora, casos de problemáticas, situación escolar, colegiaturas |

La idea central es esta: una **materia** se abre cada **calendario** como uno o varios **grupos**, identificados por su NRC. Los alumnos entran por una **inscripción**. Al cerrar el calendario, la calificación final pasa al **kardex**.

### Decisiones de diseño importantes

- **Una sola tabla de personas.** Alumnos, profesores y administrativos están en `core.users`, y los roles se indican en `core.user_roles`. Así una persona puede tener varios.
- **Lo calculado no se guarda.** El promedio se calcula cuando se necesita. Si se guardara, podría quedar desactualizado, y dos portales podrían mostrar cifras distintas.
- **El historial no se borra.** Cada cambio de un trámite agrega una fila a `adm.request_events`, y una baja marca la inscripción como `baja` en vez de eliminarla.
- **Los archivos no van en la base.** La tabla `lms.files` guarda nombre, tipo y ubicación, y el contenido va en un disco aparte. Sus identificadores son UUID, unos códigos larguísimos imposibles de adivinar.

### Las herramientas de Python para hablar con la base

- **psycopg:** el conector de bajo nivel.
- **SQLAlchemy (ORM):** permite trabajar con tablas como si fueran objetos de Python. En lugar de escribir SQL, se escribe `db.get(User, code)`.
- **Alembic (migraciones):** una migración es un archivo que describe un cambio en la estructura, como "agrega esta tabla". Están en `backend/migrations/versions/` y se aplican en orden. Así, todas las copias de la base quedan iguales, y los datos ya guardados no se pierden.
- **Seed:** carga los datos de prueba desde `backend/db/seed/mock-data.json`, como cuentas, clases y trámites. Solo siembra si la base está vacía.
- **pgAdmin:** una página para ver la base por dentro.

## 8. Seguridad, pieza por pieza

### La contraseña

**Nunca se guarda la contraseña.** Se guarda un **hash**, el resultado de pasarla por una función de un solo sentido. De la contraseña se obtiene el hash, pero del hash no se puede obtener la contraseña. Al iniciar sesión se comprueba que lo que escribiste corresponda al hash guardado.

Aquí se usa **Argon2id**, diseñado para ser lento a propósito y volver costosos los ataques de prueba y error.

### El gafete: JWT

Después de iniciar sesión recibes un **JWT**, un texto firmado de tres partes separadas por puntos:

```
encabezado . datos . firma
```

Los datos son estos:

```json
{ "sub": "219345678", "roles": ["alumno"], "iat": ..., "exp": ..., "jti": "..." }
```

- `sub`: tu código.
- `roles`: tus roles, con el principal primero.
- `iat` y `exp`: cuándo se emitió y cuándo vence. Dura 8 horas.
- `jti`: un identificador único de ese gafete.

**La firma es lo que le da valor.** Se calcula con una clave secreta, `SESSION_SECRET`, que solo conocen los servidores. Si alguien cambia `"alumno"` por `"admin"`, la firma deja de coincidir y se rechaza.

Eso sí, los datos **se pueden leer**, porque están firmados pero no cifrados. Por eso el token no incluye información personal ni contraseñas.

**¿Y el `jti`?** Un JWT es válido hasta que vence, incluso si cierras sesión. Para resolverlo, cada sesión se registra en `core.auth_sessions`. Al cerrar sesión se marca como revocada, y la API lo revisa en cada petición.

### La cookie

Una cookie es un dato que el navegador guarda y manda solo en cada visita al sitio. La de aquí se llama `cuceicore_session` y tiene estas protecciones, definidas en [session.ts](../frontend/src/lib/auth/session.ts):

- **`httpOnly`:** el JavaScript de la página no puede leerla. Si alguien lograra inyectar código malicioso, no podría robarla.
- **`secure`:** en producción, solo viaja por HTTPS, la versión cifrada de HTTP.
- **`sameSite: lax`:** no se envía en peticiones `POST` desde otros sitios. Esto mitiga el ataque llamado CSRF.
- **`maxAge`:** vence junto con el token.

### Tres revisiones

1. **Proxy:** revisa la firma, rápido, y redirige si no corresponde.
2. **`requireRole`:** en el servidor de Next.js, antes de armar la página, y además le pregunta a la API.
3. **La API:** revisa todo en cada petición, y es la autoridad final.

Si una capa falla o se configura mal, las otras siguen protegiendo los datos.

### Otras protecciones

- **Cinco intentos:** con 5 fallos en 15 minutos para un código, responde 429.
- **Mensaje genérico:** siempre dice "Código o contraseña incorrectos", para no revelar qué códigos existen.
- **Tiempo igualado:** si el código no existe, compara contra un hash de relleno. Así la respuesta tarda lo mismo.
- **Redirección segura:** `?next=` solo acepta rutas internas de tu rol, para que nadie te mande a un sitio falso.
- **Validación doble:** Zod revisa en el frontend para responder rápido, y la API vuelve a revisar porque es la única que no se puede saltar.

## 9. Recorrido completo: iniciar sesión

Escribes tu código y contraseña, y le das a entrar.

**En el navegador**

1. El formulario invoca la Server Action `login`, y el navegador manda un `POST` a Next.js.

**En el servidor de Next.js**

2. Zod revisa que el código tenga 9 dígitos y que la contraseña no esté vacía. Si no, responde sin molestar a la API.
3. `apiRequest("auth.login", …)` manda un `POST` a `http://backend:8000/api/v1/auth/login`. El nombre `backend` funciona porque Docker conecta los servicios entre sí.

**En FastAPI** ([auth.py](../backend/app/api/auth.py))

4. Revisa otra vez el formato del código.
5. Cuenta los fallos recientes de ese código y, si son demasiados, responde 429.
6. Busca al usuario en `core.users` y verifica la contraseña contra el hash.
7. Registra el intento en `core.login_attempts`, salga bien o mal.
8. Si falló, responde 401. Aquí hay un detalle: responde sin lanzar un error, porque un error desharía la transacción y **se perdería el registro del intento fallido**.
9. Si salió bien, firma el JWT, registra la sesión y devuelve el token, su duración y los datos del usuario.

**De regreso en Next.js**

10. Guarda el token en la cookie `httpOnly`.
11. `resolvePostLoginPath` decide tu destino: tu portal, según tu rol principal.

**En el navegador**

12. Te redirige, por ejemplo, a `/alumno`. Esa nueva petición pasa primero por el proxy, que ya ve tu cookie y te deja continuar.
13. La página llama a `requireRole("alumno")`, pide tus datos a la API, y al navegador le llega la pantalla lista.

## 10. Recorrido completo: un trámite

**La alumna pide documentos.** Llena el carrito y envía el formulario.

1. La Server Action `createDocuments` valida con Zod y llama a `POST /me/requests/documents`.
2. La API confirma que tenga rol de alumno.
3. `create_documents`, en [student.py](../backend/app/services/student.py), crea **una solicitud por documento**, cada una con su folio tipo `TR-2026-00019`, costo y referencia de pago.
4. La transacción se confirma, y la acción llama a `revalidatePath` para refrescar los portales.

**El administrativo la resuelve.** Ve la solicitud en su bandeja, porque consulta la misma base, y le da aprobar. Entonces `resolve`, en una sola transacción:

1. Si estaba `enviada`, registra primero el paso a `en-revision`, para que el historial quede completo.
2. Cambia el estado a `aprobada` y agrega el evento a la bitácora.
3. Genera el PDF, lo guarda y lo vincula con la solicitud. Las copias certificadas son la excepción: se entregan impresas en ventanilla.

**La alumna descarga el documento.** Al abrir su trámite, ve el estado y la bitácora. La descarga pasa por Next.js, que a su vez lo pide a la API con el token, y la API revisa que el documento sea suyo. Si no lo es, responde 404.

Los estados posibles son estos:

```
enviada ──► en-revision ──► aprobada
   │             └────────► rechazada (motivo obligatorio)
   ├──► aprobada o rechazada (resolución directa)
   └──► cancelada (la cancela el alumno)
```

Si el trámite es un alta o baja de materia, en esa misma transacción la API vuelve a revisar las condiciones y modifica la inscripción. Por eso cambian al instante el horario del alumno y la lista del profesor.

## 11. Recorrido completo: oferta y registro de materias

1. **El administrativo** arma la oferta a partir de la malla. La API revisa que no choquen ni el profesor ni el aula, y el lote se guarda completo o no se guarda.
2. **El profesor** recibe un aviso en la campana. Acepta el grupo o propone otro horario, y el administrativo responde a esa propuesta.
3. **El administrativo** abre el periodo de registro y asigna turnos: por promedio, o por rifa en primer semestre, donde todavía no hay promedio.
4. **El alumno**, cuando llega su turno, arma su horario.
5. Al cerrar el registro, **el profesor** crea el tablón, que es el aula virtual. El profesor no crea grupos: solo crea el tablón del grupo que le asignaron.
6. **El alumno** recibe una invitación y la acepta.

A partir de ahí viene el ciclo del aula: el profesor publica tareas, con una ponderación total de máximo 100 %. El alumno entrega y el profesor califica. Cada cambio de calificación queda auditado.

## 12. Docker: que funcione en cualquier computadora

Sin Docker, habría que instalar a mano Node, Python y PostgreSQL en las versiones correctas. Con Docker, solo se instala Docker.

- **Imagen:** un paquete congelado con el programa y todo lo que necesita. Es como un molde.
- **Contenedor:** una imagen en ejecución, aislada del resto.
- **Dockerfile:** la receta para construir una imagen.
- **Capas y caché:** cada paso de la receta se guarda. Por eso las dependencias se instalan antes de copiar el código: si solo cambia el código, no se vuelven a instalar.
- **Volumen:** un espacio de almacenamiento que sobrevive aunque se borre el contenedor. Aquí está `pg-data` para la base, `backend-files` para los archivos y `pgadmin-data` para pgAdmin.
- **Docker Compose:** enciende varios contenedores juntos, según [docker-compose.yml](../docker-compose.yml).
- **Variable de entorno:** configuración que se le pasa al programa desde fuera, para no dejar claves dentro del código. `.env.example` muestra cuáles existen.

### El orden de arranque

```
db (PostgreSQL)              espera a estar lista
   ▼
db-migrate                   aplica migraciones y seed, y TERMINA
   ▼
backend (FastAPI)            espera a que /api/v1/health responda
   ▼
frontend (Next.js)
```

pgAdmin también espera a que termine `db-migrate`. El **healthcheck** es la prueba periódica que le dice a Docker si un servicio ya está sano.

### Cómo encenderlo

```bash
docker compose up --build -d
```

| Dirección | Qué es |
|---|---|
| http://localhost:3000 | La aplicación |
| http://localhost:8000/docs | La lista de pedidos de la API, y se pueden probar ahí mismo |
| http://localhost:5050 | pgAdmin |

### Cómo se construye la imagen del frontend

Su [Dockerfile](../frontend/Dockerfile) tiene varias etapas, y solo la última se ejecuta en producción:

1. `deps` instala las dependencias.
2. `dev` sirve para desarrollar, con recarga automática.
3. `builder` compila la aplicación.
4. `e2e` corre las pruebas de flujos.
5. `runner` es la imagen final: solo lo indispensable, sin npm y con un usuario sin privilegios. Si alguien entrara, tendría muy poco con qué trabajar.

## 13. Pruebas

Son programas que verifican que el sistema funciona, para no tener que revisarlo a mano cada vez.

- **pytest** ([backend/tests/](../backend/tests/)): 33 pruebas de la API y sus reglas.
- **E2E** ([flujos.mjs](../frontend/scripts/e2e/flujos.mjs)): 112 comprobaciones que recorren flujos completos entre portales, como trámites, altas, registro y aula virtual. También comprueba que un usuario no pueda ver lo de otro. No abre un navegador: manda las mismas peticiones que mandaría el navegador, incluidas las Server Actions.

## 14. En internet: Vercel y Neon

En tu computadora todo corre con Docker. La versión publicada es distinta:

- **Vercel** aloja el frontend y la API. [vercel.json](../vercel.json) reparte el tráfico: `/api/v1/...` va a la API y todo lo demás a Next.js.
- **Neon** aloja PostgreSQL.

Vercel usa **funciones serverless**: el código se enciende cuando llega una petición, en vez de quedarse encendido. Esto obliga a tres ajustes:

- **Sin pool de conexiones:** normalmente, la API mantiene varias conexiones abiertas para reutilizarlas. Aquí cada instancia tendría las suyas y saturaría la base, así que se usa el *pooler* de Neon.
- **Sin `db-migrate`:** cada instancia aplica las migraciones pendientes al arrancar.
- **Sin disco permanente:** el código actual guarda los archivos en disco local, y en Vercel ese disco no es permanente. [storage.py](../backend/app/core/storage.py) lo marca como pendiente: se necesita un almacenamiento de objetos como S3 o Vercel Blob.

La documentación interactiva de `/docs` solo se publica fuera de producción.

## 15. Git: el historial

**Git** guarda el historial de cambios del código. Cada **commit** es una fotografía con su descripción, y una **rama** es una línea de trabajo paralela. **GitHub** guarda el repositorio en internet. La rama principal del proyecto es `main`.

## 16. Todo junto

Imagina que la alumna abre su kardex:

```
1. Navegador    GET /alumno/kardex, con la cookie
2. Proxy        ¿firma válida? ¿tiene rol de alumno? Pasa
3. Página       requireRole("alumno") pregunta a la API por la sesión
4. Servicio     apiRequest manda la petición con Bearer <token>
5. FastAPI      revisa firma, sesión y rol
6. Servicio     consulta PostgreSQL y calcula los promedios
7. Respuesta    JSON de regreso a Next.js
8. Next.js      convierte los datos en una página
9. Navegador    muestra la página y carga lo interactivo
```

Todo esto ocurre en una fracción de segundo. Con esto ya tienes el mapa completo: qué hace cada pieza, por qué existe y cómo le habla a las demás.
