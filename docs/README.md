# CuceiCORE

**Sistema unificado de servicios académicos y aula virtual para el CUCEI**

CuceiCORE reúne en una sola plataforma los trámites escolares, la información académica y las clases en línea de la comunidad universitaria. Alumnos, profesores y personal administrativo trabajan sobre los mismos datos, en el mismo lugar y con una sola cuenta.

---

## La problemática

Hoy los servicios académicos y administrativos de la institución están repartidos en varias plataformas independientes que no se comunican entre sí. Esto tiene consecuencias concretas en el día a día.

- **Procesos manuales y secuenciales.** Para completar un trámite, el alumno muchas veces tiene que consultar un dato en un sistema y capturarlo en otro. Cada paso depende del anterior y ninguno está conectado.
- **Tiempos de espera innecesarios.** Una constancia, un kardex certificado o un alta de materia implican ventanillas, correos y seguimiento sin visibilidad. El alumno no sabe en qué etapa está su solicitud ni cuándo se resolverá.
- **Una experiencia fragmentada.** Horarios, calificaciones, créditos, historial académico y trámites viven en lugares distintos, con accesos y formas de uso diferentes.
- **Sin un aula virtual integrada.** No existe un entorno de aprendizaje (LMS) propio conectado a la información escolar. El seguimiento de tareas, entregas y calificaciones depende de herramientas externas que no conocen el expediente del alumno ni sus grupos.
- **Poca capacidad de seguimiento institucional.** Coordinación, control escolar y tutorías atienden problemas sin un registro común. Es difícil detectar a tiempo a un alumno en riesgo académico o saber qué casos siguen abiertos.

El problema de fondo es la **ineficiencia operativa y académica** que produce la falta de un sistema que centralice trámites y clases en un solo entorno.

## La propuesta

CuceiCORE plantea una plataforma web única con tres portales, uno por cada tipo de usuario, conectados a la misma información:

- Lo que un alumno entrega lo ve su profesor en la bandeja de revisión.
- La calificación que asienta el profesor la ve el alumno de inmediato y alimenta la detección de riesgo académico que consulta el personal administrativo.
- La solicitud que envía un alumno llega directo a la bandeja de control escolar, y el alumno sigue su avance en tiempo real hasta descargar su documento.

### Alcance del piloto

Para mantener el proyecto manejable y enfocado, la primera versión considera **únicamente la carrera de Ingeniería en Computación**: su malla curricular, sus grupos, su personal y sus trámites más comunes.

---

## Módulos por tipo de usuario

### Acceso

- Inicio de sesión con el **código institucional de 9 dígitos** y contraseña.
- No hay registro de cuentas: las cuentas las da de alta la institución.
- Cada usuario llega a su portal según su rol. Una persona puede tener más de un rol (por ejemplo, un profesor que también tiene funciones administrativas) y cambia de portal desde su menú.
- La pantalla de acceso muestra un carrusel de **noticias públicas de la UdeG**. Los avisos internos (fechas de trámites y del calendario) solo se ven después de iniciar sesión.

### Para todos los portales

- **Fácil de usar para cualquier persona**, incluidas quienes tienen TDAH, autismo o dificultades para ubicar las secciones: cada opción del menú dice qué contiene, cada sección muestra "Qué puedes hacer aquí" y los estados llevan ícono y texto.
- **Tres temas de color:** claro (colores secundarios de la UdeG), oscuro (azul marino y dorado) y modo para daltonismo.
- **Avisos** del calendario escolar, trámites y materias en el inicio de cada portal.
- **Tutorial:** un recorrido guiado la primera vez y una página **Guía** con las tareas más comunes paso a paso.

### Portal del alumno

| Módulo | Qué resuelve |
|---|---|
| **Aula virtual** | Clases inscritas al estilo Classroom: tablón de avisos, tareas con fechas límite, material de apoyo, entrega de archivos y calificaciones por actividad. |
| **Pendientes** | Todas las tareas de todas las clases en un solo lugar: por entregar, vencidas, en revisión y calificadas. |
| **Información académica** | Horario semanal, créditos aprobados, promedio general y del semestre, kardex por calendario y malla curricular interactiva con el estado de cada materia. |
| **Armar horario** | Registro de materias al estilo SIIAU: buscar grupos de la oferta, elegir un NRC por materia (se bloquean los que no tienen cupo o se traslapan), ver los créditos y la vista previa de la semana y registrar la selección dentro del turno asignado. |
| **Colegiatura** | Orden de pago del calendario con los trámites con costo sumados, pago simulado y comprobante. |
| **Correo** | Correo interno entre cuentas de la plataforma, con adjuntos; los avisos del sistema también llegan aquí. |
| **Trámites** | Documentos con carrito, aclaraciones, credencial, artículos 33, 34 y 35, y alta o baja de materias. Cada solicitud tiene un folio, una línea de tiempo con su estado y, al aprobarse, un documento listo para imprimir. |
| **Mapa del campus** | Pensado para quien acaba de llegar: muestra dónde estás en tiempo real, busca módulos y servicios, da la distancia y abre la ruta a pie. El horario y las clases enlazan directo al edificio de cada salón. La ubicación no sale del dispositivo. |
| **Mi tutor y Mi perfil** | Datos del tutor y mensaje directo; actualización de los datos de contacto y la contraseña. |

### Portal del profesor

| Módulo | Qué resuelve |
|---|---|
| **Gestión de clases** | Aceptar la asignación o proponer otro horario, crear el tablón del grupo, personalizar su portada y manejar varios grupos en el mismo semestre. |
| **Tareas y evaluaciones** | Actividades en línea con material adjunto y **actividades presenciales**, en las que no se sube archivo y la calificación se asienta directamente. Incluye ponderaciones controladas para no pasar del 100 % y publicación en varios grupos a la vez. |
| **Evaluación** | Lista de evaluación por actividad, libreta de calificaciones con promedios, exportación a CSV y vista de alumnos en riesgo. |
| **Seguimiento** | Entregas pendientes de revisar, clases del día y fechas límite próximas. |

### Portal administrativo

| Módulo | Qué resuelve |
|---|---|
| **Bandeja de solicitudes** | Atención de los trámites de los alumnos: tomarlos, aprobarlos o rechazarlos con un motivo. Muestra el plazo de respuesta en días hábiles y alerta las solicitudes fuera de plazo. Las altas y bajas aprobadas se aplican al grupo automáticamente, después de revisar cupo y traslapes de horario. |
| **Problemáticas** | Registro y seguimiento de casos de control escolar, coordinación y tutorías, con prioridad, responsable, fecha compromiso y bitácora de cada acción. |
| **Detección temprana** | Identificación automática de alumnos con promedio reprobatorio, actividades faltantes o materias reprobadas sin acreditar, con acceso directo para abrirles un caso de tutoría. |
| **Oferta y registro** | Armar los grupos desde la malla, resolver las propuestas de los profesores y abrir periodos y turnos de registro. |
| **Situación escolar y colegiaturas** | Efectos de los artículos 33, 34 y 35, importes, emisión de órdenes, conciliación, prórrogas y condonaciones. |
| **Noticias** | Edición de las noticias que aparecen en la pantalla de acceso. |
| **Expediente del alumno** | Resumen académico (promedios, créditos, tutor, materias pendientes) junto a sus solicitudes y casos, disponible al atender cualquier trámite. |

---

## Estado del proyecto

| Componente | Estado |
|---|---|
| **Frontend** (los tres portales) | Completo y conectado a la API: ya no usa datos simulados. |
| **Backend** (FastAPI) | Completo: 113 operaciones de API (`PropuestaBACKEND.md`) con sus reglas de negocio, sesión con revocación y límite de intentos. |
| **Base de datos** (PostgreSQL) | 45 tablas en 4 esquemas, migraciones con Alembic y seed con los datos de prueba (`PropuestaBASEDATOS.md`). |
| **Pruebas** | Prueba de flujos de punta a punta entre portales (112 comprobaciones), 33 pruebas de la API con pytest y revisión de los datos del mapa del campus. |
| **Despliegue** | Configurado para Vercel como un solo proyecto con dos servicios (web y API) y PostgreSQL en Neon. Detalle en [LEVANTAR.md](../LEVANTAR.md#desplegar-en-vercel). |

Las entregas, los trámites, las calificaciones y los casos funcionan de punta a punta y se guardan en PostgreSQL; los archivos (material, entregas y documentos emitidos) en un volumen de Docker.

---

## Tecnologías

| Capa | Tecnología |
|---|---|
| Frontend | Next.js 16 (App Router) con TypeScript |
| Interfaz | Tailwind CSS 4, shadcn/ui sobre Base UI, íconos Lucide |
| Mapa del campus | Leaflet con mapas y datos de OpenStreetMap, y la geolocalización del navegador |
| Validación y sesión | Zod, JWT (jose) en cookie `httpOnly` |
| Backend | FastAPI + Pydantic, JWT HS256 (PyJWT), contraseñas Argon2id |
| Base de datos | PostgreSQL 18 (SQLAlchemy 2 + Alembic) |
| Entorno local | Docker y Docker Compose |

---

## Cómo levantar el proyecto

El único requisito es tener **Docker Desktop** instalado; no hace falta instalar Node ni ninguna dependencia local.

Desde la raíz del repositorio:

```bash
docker compose up --build -d
```

Se levantan PostgreSQL (con migraciones y datos de prueba), la API y el frontend:

| Servicio | URL |
|---|---|
| Aplicación | **http://localhost:3000** |
| API (documentación interactiva) | http://localhost:8000/docs |
| pgAdmin | http://localhost:5050 |

| Acción | Comando |
|---|---|
| Ver los registros | `docker compose logs -f frontend backend` |
| Detener (los datos se conservan) | `docker compose down` |
| Volver a los datos iniciales | `docker compose run --rm db-migrate python -m app.db.seed --reset` |
| Modo desarrollo con recarga en caliente | `docker compose --profile dev up --build frontend-dev` |
| Prueba automática de los flujos completos (con datos recién sembrados) | `docker compose --profile test run --rm --build e2e` y después `docker rmi cuceicore-frontend:e2e` |
| Pruebas de la API (desde `backend/`, con la base levantada y recién sembrada) | `python -m pip install -r requirements-dev.txt && python -m pytest` |
| Revisión de los datos del mapa (desde `frontend/`, con Node 22.18 o superior) | `npm run test:campus` |

> El mapa usa la ubicación del navegador, que solo funciona en `localhost` o con HTTPS. Para probarlo en un celular hace falta un despliegue con HTTPS. En una computadora la ubicación suele ser aproximada; por eso la pantalla permite elegir a mano dónde estás.

### Cuentas de prueba

Las crea el seed de la base (`backend/db/seed/mock-data.json`); sus contraseñas se guardan cifradas con Argon2id.

| Rol | Código | Contraseña | Nombre |
|---|---|---|---|
| Alumno | `219345678` | `Alumno2024` | Ana Sofía Ramírez Torres |
| Alumno | `220456789` | `Alumno2024` | Diego Hernández Castillo |
| Alumno | `226000123` | `Alumno2024` | Valeria Ortiz Guzmán (primer semestre) |
| Profesor | `208765432` | `Profesor2024` | Dra. María Elena Vázquez Ruiz |
| Profesor y administrativo | `205123456` | `Mixto2024` | Mtro. Jorge Luis Navarro Pérez |
| Administrativo | `201987654` | `Admin2024` | Lic. Laura Patricia Gómez Silva |

### Datos de demostración

Para simular un sistema en uso, `backend/db/seed/sistema-vivo.sql` agrega 100 alumnos, 30 profesores (10 de ellos también con rol administrativo) y 10 administrativos, con su actividad académica. En producción la API los carga sola al desplegar.

Con estos datos cargados, **cada cuenta tiene su propia contraseña, incluidas las de la tabla anterior**. Todas las cuentas ficticias están en [`cuentas-sistema-vivo.html`](cuentas-sistema-vivo.html). `seed --reset` borra estos datos y devuelve las contraseñas de la tabla.

### Un recorrido sugerido

1. Entra como **Ana** y solicita una constancia de estudios desde *Trámites*.
2. Entra como **Laura**, toma la solicitud en la bandeja y apruébala.
3. Vuelve con **Ana**: la solicitud aparece aprobada, con su historial completo y el documento listo para imprimir.
4. Entra como la **Dra. Vázquez**, publica una actividad en uno de sus grupos y califica las entregas. Los alumnos ven el resultado al instante en su aula virtual.
5. Entra como **Valeria**, alumna de primer semestre, y abre el **Mapa del campus** desde la tarjeta de bienvenida del inicio.

---

## Estructura del repositorio

```
CuceiCORE/
├── LEVANTAR.md             Guía paso a paso para levantar el proyecto
├── docs/
│   ├── README.md           Este documento
│   ├── ArquitecturaProyecto.md Cómo está construido el sistema
│   ├── ExplicacionProyecto.md  Explicación del proyecto paso a paso
│   ├── PropuestaFRONTEND.md Bases de diseño de la interfaz
│   ├── PropuestaBACKEND.md Contrato para el backend: endpoints, datos y reglas de negocio
│   ├── PropuestaBASEDATOS.md Propuesta del modelo relacional de la base de datos
│   ├── cuentas-sistema-vivo.html Cuentas ficticias de los datos de demostración
│   └── mapa cucei.jpeg     Imagen de referencia del campus
├── docker-compose.yml      Orquestación del entorno local (frontend, API, PostgreSQL y pgAdmin)
├── vercel.json             Despliegue en Vercel (servicios web y API)
├── backend/                API (FastAPI) y base de datos (modelos, migraciones y seed)
│   ├── app/api/            Endpoints por portal (auth, catálogos, alumno, profesor, admin)
│   ├── app/services/       Reglas de negocio y cálculos académicos
│   ├── app/core/           Configuración, seguridad, errores, fechas y archivos
│   ├── app/models/, migrations/, db/   Base de datos (ver PropuestaBASEDATOS.md)
│   └── tests/              Pruebas de la API (pytest)
└── frontend/               Aplicación web (Next.js)
    └── src/
        ├── app/            Páginas de los tres portales
        ├── components/     Componentes de interfaz
        ├── services/       Lectura de datos por portal (llamadas a la API)
        └── lib/            Autenticación, acciones, cálculos académicos y cliente de la API
```

## Documentación

| Documento | Para quién | Contenido |
|---|---|---|
| [`LEVANTAR.md`](../LEVANTAR.md) | Quien instale el proyecto | Requisitos, variables de entorno, comandos de Docker y despliegue en Vercel. |
| [`docs/PropuestaFRONTEND.md`](PropuestaFRONTEND.md) | Quien mantenga la interfaz | Identidad visual, componentes y reglas de diseño. |
| [`docs/PropuestaBACKEND.md`](PropuestaBACKEND.md) | Quien mantenga la API | Arquitectura, autenticación, los endpoints con sus reglas y las fórmulas de cálculo. |
| [`docs/PropuestaBASEDATOS.md`](PropuestaBASEDATOS.md) | Quien mantenga la base | Modelo relacional: tablas, vistas y reglas de integridad. |
| [`docs/ArquitecturaProyecto.md`](ArquitecturaProyecto.md) | Quien se integre al equipo | Componentes, flujos y pruebas del sistema. |
| [`docs/ExplicacionProyecto.md`](ExplicacionProyecto.md) | Quien quiera entender el proyecto | Explicación general, sin dar por hecho conocimientos previos. |
| [`frontend/README.md`](../frontend/README.md) | Quien trabaje en el código | Comandos, estructura del frontend y cómo se conecta con el backend. |

---

## Próximos pasos

1. Preparar el despliegue a producción: HTTPS, secretos reales (`SESSION_SECRET`), almacenamiento de objetos para los archivos (si se despliega en serverless) y análisis antivirus de los archivos subidos.
2. Probar el mapa del campus caminando con celulares reales y confirmar la ubicación de cada edificio.
3. Extender la plataforma a otras carreras una vez validado el piloto de Ingeniería en Computación.

---

## Créditos de datos

El mapa del campus usa mapas y coordenadas de [OpenStreetMap](https://www.openstreetmap.org/copyright), © colaboradores de OpenStreetMap, con licencia ODbL.
