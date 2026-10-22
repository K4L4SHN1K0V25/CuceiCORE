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

### Portal del alumno

| Módulo | Qué resuelve |
|---|---|
| **Aula virtual** | Clases inscritas al estilo Classroom: tablón de avisos, tareas con fechas límite, material de apoyo, entrega de archivos y calificaciones por actividad. |
| **Pendientes** | Todas las tareas de todas las clases en un solo lugar: por entregar, vencidas, en revisión y calificadas. |
| **Información académica** | Horario semanal, créditos aprobados, promedio general y del semestre, kardex por calendario y malla curricular interactiva con el estado de cada materia. |
| **Trámites** | Constancias (de estudios, calificaciones u horario), kardex certificado, y alta o baja de materias. Cada solicitud tiene un folio, una línea de tiempo con su estado y, al aprobarse, un documento listo para imprimir. |

### Portal del profesor

| Módulo | Qué resuelve |
|---|---|
| **Gestión de clases** | Creación y configuración de grupos (portada, horario, lista de alumnos) y manejo de varios grupos en el mismo semestre. |
| **Tareas y evaluaciones** | Actividades en línea con material adjunto y **actividades presenciales**, en las que no se sube archivo y la calificación se asienta directamente. Incluye ponderaciones controladas para no pasar del 100 % y publicación en varios grupos a la vez. |
| **Evaluación** | Lista de evaluación por actividad, libreta de calificaciones con promedios, exportación a CSV y vista de alumnos en riesgo. |
| **Seguimiento** | Entregas pendientes de revisar, clases del día y fechas límite próximas. |

### Portal administrativo

| Módulo | Qué resuelve |
|---|---|
| **Bandeja de solicitudes** | Atención de los trámites de los alumnos: tomarlos, aprobarlos o rechazarlos con un motivo. Muestra el plazo de respuesta en días hábiles y alerta las solicitudes fuera de plazo. Las altas y bajas aprobadas se aplican al grupo automáticamente, después de revisar cupo y traslapes de horario. |
| **Problemáticas** | Registro y seguimiento de casos de control escolar, coordinación y tutorías, con prioridad, responsable, fecha compromiso y bitácora de cada acción. |
| **Detección temprana** | Identificación automática de alumnos con promedio reprobatorio, actividades faltantes o materias reprobadas sin acreditar, con acceso directo para abrirles un caso de tutoría. |
| **Expediente del alumno** | Resumen académico (promedios, créditos, tutor, materias pendientes) junto a sus solicitudes y casos, disponible al atender cualquier trámite. |

---

## Estado del proyecto

| Componente | Estado |
|---|---|
| **Frontend** (los tres portales) | Completo y funcional con datos simulados. |
| **Datos simulados** | Persistentes en Docker: lo que se crea durante las pruebas se conserva entre reinicios. |
| **Contrato con el backend** | Documentado: 59 endpoints, payloads, reglas de negocio y un modelo de datos propuesto para SQL Server. |
| **Backend** (FastAPI + SQL Server) | Pendiente de construcción, siguiendo la propuesta documentada. |

El frontend se construyó para simular con fidelidad el funcionamiento en producción. Las entregas, los trámites, las calificaciones y los casos funcionan de punta a punta. Cada punto del código que hoy usa datos simulados está marcado e identificado con el endpoint real que lo va a sustituir, de modo que conectar el backend no requiera rehacer la interfaz.

---

## Tecnologías

| Capa | Tecnología |
|---|---|
| Frontend | Next.js 16 (App Router) con TypeScript |
| Interfaz | Tailwind CSS 4, shadcn/ui sobre Base UI, íconos Lucide |
| Validación y sesión | Zod, JWT (jose) en cookie `httpOnly` |
| Backend propuesto | FastAPI, desplegable como funciones serverless |
| Base de datos propuesta | SQL Server |
| Entorno local | Docker y Docker Compose |

---

## Cómo levantar el proyecto

El único requisito es tener **Docker Desktop** instalado; no hace falta instalar Node ni ninguna dependencia local.

Desde la raíz del repositorio:

```bash
docker compose up --build -d
```

La aplicación queda disponible en **http://localhost:3000**.

| Acción | Comando |
|---|---|
| Ver los registros | `docker compose logs -f frontend` |
| Detener (los datos se conservan) | `docker compose down` |
| Volver a los datos iniciales | `docker compose down -v && docker compose up -d` |
| Modo desarrollo con recarga en caliente | `docker compose --profile dev up --build frontend-dev` |
| Prueba automática de los flujos completos | `docker compose --profile test run --rm --build e2e` |

### Cuentas de prueba

La pantalla de inicio de sesión incluye un panel con estas cuentas para rellenar el formulario con un clic.

| Rol | Código | Contraseña | Nombre |
|---|---|---|---|
| Alumno | `219345678` | `Alumno2024` | Ana Sofía Ramírez Torres |
| Alumno | `220456789` | `Alumno2024` | Diego Hernández Castillo |
| Profesor | `208765432` | `Profesor2024` | Dra. María Elena Vázquez Ruiz |
| Profesor y administrativo | `205123456` | `Mixto2024` | Mtro. Jorge Luis Navarro Pérez |
| Administrativo | `201987654` | `Admin2024` | Lic. Laura Patricia Gómez Silva |

### Un recorrido sugerido

1. Entra como **Ana** y solicita una constancia de estudios desde *Trámites*.
2. Entra como **Laura**, toma la solicitud en la bandeja y apruébala.
3. Vuelve con **Ana**: la solicitud aparece aprobada, con su historial completo y el documento listo para imprimir.
4. Entra como la **Dra. Vázquez**, publica una actividad en uno de sus grupos y califica las entregas. Los alumnos ven el resultado al instante en su aula virtual.

---

## Estructura del repositorio

```
CuceiCORE/
├── CLAUDE.md               Especificación del proyecto, alcance y roadmap (local, no se versiona)
├── docs/
│   ├── README.md           Este documento
│   ├── CONTEXTO.md         Bitácora técnica: cómo funciona el frontend por dentro
│   ├── PropuestaBACKEND.md Contrato para el backend: endpoints, datos y reglas de negocio
│   └── PropuestaBASEDATOS.md Propuesta del modelo relacional de la base de datos
├── docker-compose.yml      Orquestación del entorno local (frontend, PostgreSQL y pgAdmin)
├── backend/                Backend (en construcción) y scripts de inicialización de la base
└── frontend/               Aplicación web (Next.js)
    └── src/
        ├── app/            Páginas de los tres portales
        ├── components/     Componentes de interfaz
        ├── services/       Lectura de datos por portal
        ├── lib/            Autenticación, acciones, cálculos académicos y cliente de la API
        └── mocks/          Todos los datos de prueba (se elimina al conectar el backend)
```

## Documentación

| Documento | Para quién | Contenido |
|---|---|---|
| `CLAUDE.md` | Todo el equipo | Descripción del problema, arquitectura de vistas por rol y roadmap por fases. |
| `docs/CONTEXTO.md` | Quien mantenga el frontend | Rutas, decisiones técnicas, datos de prueba, seguridad y comandos. |
| `docs/PropuestaBACKEND.md` | Quien construya el backend | Arquitectura objetivo, autenticación, modelo de datos, los 59 endpoints con sus reglas y el plan de conexión. |
| `docs/PropuestaBASEDATOS.md` | Quien construya el backend | Modelo relacional propuesto: tablas, vistas y reglas de integridad. |
| `frontend/README.md` | Quien trabaje en el código | Comandos, estructura del frontend y cómo se conecta con el backend. |

---

## Próximos pasos

1. Construir el backend en FastAPI con SQL Server a partir de `PropuestaBACKEND.md`.
2. Sustituir, módulo por módulo, los datos simulados por peticiones reales, validando cada paso con la prueba automática de flujos.
3. Retirar los datos de prueba y preparar el despliegue a producción: HTTPS, contraseñas cifradas y credenciales reales.
4. Extender la plataforma a otras carreras una vez validado el piloto de Ingeniería en Computación.
