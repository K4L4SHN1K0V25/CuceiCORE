# Proyecto: CuceiCORE - Sistema Unificado Académico y LMS

## Descripción del Proyecto
Actualmente, la gestión de servicios académicos y administrativos de la institución se encuentra fragmentada en diversas plataformas independientes que carecen de interoperabilidad. Esto obliga a la comunidad estudiantil a realizar procesos manuales y secuenciales —como extraer información de un sistema para ingresarla en otro—, generando tiempos de espera innecesarios y una experiencia de usuario deficiente. A esta descentralización tecnológica se suma la falta de un entorno virtual de aprendizaje (LMS) integrado, lo que dificulta el seguimiento académico continuo. El problema central radica en la ineficiencia operativa y académica causada por la falta de un sistema unificado que centralice trámites y clases en un solo entorno.

## Restricciones y Alcance
- **Carrera Piloto:** Tomaremos solamente en consideración la Ingeniería en Computación para mantener la información manejable y enfocada.

## Stack Tecnológico
- **Frontend:** Next.js (App Router recomendado).
- **Backend:** FastAPI (configurable para su despliegue en Vercel mediante Serverless Functions) o Next.js API Routes. *Nota: En esta etapa el enfoque principal es el Frontend, el backend es de conocimiento general para la arquitectura.*
- **Base de Datos:** SQL Server (Futura implementación).
- **Entorno de Pruebas Local:** Docker. Se debe proveer contenedorización completa para levantar el entorno sin necesidad de instalar dependencias locales.

## Directrices Fundamentales para el Agente (Claude)
1. **Permisos Totales:** Tienes permiso total de descargar lo necesario (dependencias, librerías) y hacer los cambios arquitectónicos que requieras.
2. **Código Comentado:** **TODO EL CÓDIGO DEBE ESTAR COMENTADO.** Es vital explicar la lógica de funciones, componentes y configuraciones para el mantenimiento futuro.
3. **Control de Flujo:** No sobrecargues generando todo el código de golpe. Sigue estrictamente la sección **"Pasos a Seguir"**. Completa una tarea, pide el visto bueno del usuario, y solo entonces marca la casilla con una `[x]` y continúa.
4. **Mock de Datos y Funcionalidad Total:** Las funciones deben ser completamente operativas en el frontend. Utiliza mocks para simular entregas de tareas, uso de plantillas de documentos, creación simulada de clases o materias, y banderas internas de estado (ej. "se entregó", "se solicitó"). El objetivo es un frontend que simule fielmente cómo será el funcionamiento en producción.
5. **Dockerización Continua:** En **cada fase** del desarrollo debes actualizar la imagen de Docker, proporcionar los comandos y volver a levantar el servicio para que el usuario pueda ir probando paso a paso lo que se acaba de implementar.

---

## Arquitectura de Vistas (Roles)

### 1. Vista de Autenticación (Login)
- Pantalla de inicio de sesión única.
- El inicio de sesión será **exclusivamente mediante un código de 9 números** y una contraseña.
- Las cuentas de prueba deben contar con un correo Gmail administrativo asociado (puedes inventarlos o usar los de los integrantes del equipo).
- **NO** contará con creación de cuenta (registro).
- El sistema deberá enrutar al usuario a su dashboard correspondiente según las credenciales estáticas proporcionadas (Alumno, Profesor, Administrativo).

### 2. Vista de Alumnos
- **Módulo LMS (Tipo Classroom):** Listado de clases, visualización de tareas, fechas de entrega, envío de trabajos, visualización de calificaciones.
- **Módulo de Trámites:** Solicitud de constancias, solicitud de kardex certificado, y formatos de alta/baja de materias comunes en la universidad.
- **Módulo de Información Académica:** 
  - Horarios y agenda de clases.
  - Créditos actuales.
  - Malla curricular (representación mediante imagen/gráfico).
  - Historial de materias de otros semestres (Kardex).
  - Promedio general y del semestre en curso.

### 3. Vista de Profesores
*Nota: Los profesores pueden tener casos excepcionales donde posean también permisos de Administrativo.*
- **Gestión de Clases en LMS:** Creación de su materia, personalización del entorno, visualización de listas de alumnos.
- **Gestión de Tareas y Evaluaciones:** Creación de tareas, ponderaciones, tiempos de entrega, ejercicios.
- **Tareas Presenciales:** Capacidad de registrar "tareas/trabajos presenciales" en el LMS donde no se requiera subir archivo, simplemente un espacio para asentar la calificación directamente.
- **Administración Académica:** Promedios finales, manejo de múltiples clases/grupos en un mismo semestre.

### 4. Vista de Administrativos
- **Gestión y Resolución:** Todo lo relacionado con las solicitudes de trámites enviadas por los alumnos.
- **Control Institucional:** Resolución de problemáticas en coordinación, control escolar, tutorías, aprobaciones de altas/bajas, etc.

---

## Pasos a Seguir (Roadmap de Desarrollo)
*Instrucción para el modelo: Ve marcando con `[x]` cada tarea conforme la vayas completando y después de recibir el "Visto Bueno" (Feedback) del usuario. Esto previene re-trabajos si la sesión se reinicia o clona.*

### Fase 1: Inicialización y Estructura Base
- [x] Inicializar el proyecto en Next.js (TypeScript recomendado).
- [x] Configurar Docker (`Dockerfile` y `docker-compose.yml`) para levantar la aplicación en entorno local.
- [x] Instalar y configurar dependencias clave (Tailwind CSS, íconos, librerías de UI como Shadcn o Material).
- [x] Crear layout base y el enrutador inicial de la aplicación.

### Fase 2: Autenticación y Ruteo por Roles
- [x] Desarrollar la pantalla de Login.
- [x] Crear archivo de credenciales estáticas mockeadas (alumnos, profesores, administrativos, roles mixtos).
- [x] Implementar sistema de enrutamiento protegido (Middleware) que redirija al dashboard correcto según el rol.
- [x] Proveer comandos de Docker para probar el login.

### Fase 3: Dashboard de Alumnos
- [x] Desarrollar interfaz general del alumno (Sidebars/Navegación).
- [x] Desarrollar Módulo de Información Académica (Horarios, créditos, promedio, visualizador de malla curricular).
- [x] Desarrollar Módulo LMS del Alumno (Ver materias, tareas pendientes y entregas).
- [x] Desarrollar Módulo de Trámites (Formularios de solicitud de constancias y kardex).

### Fase 4: Dashboard de Profesores
- [x] Desarrollar interfaz general del profesor.
- [x] Desarrollar módulo de creación y gestión de clases (Manejo de varias clases simultáneas).
- [x] Desarrollar sistema de creación de tareas (On-line y presenciales) y ponderaciones.
- [x] Desarrollar vista de evaluación (listas de alumnos, calificaciones y cálculo de promedios).

### Fase 5: Dashboard de Administrativos
- [x] Desarrollar panel principal de administrativos.
- [x] Implementar bandeja de entrada/gestión de solicitudes (aprobar, rechazar constancias y altas/bajas).
- [x] Módulo de seguimiento de problemáticas de coordinación y control escolar.

### Fase 6: Documentación y Contexto para el Backend
*Nota: El objetivo de este proyecto es SOLO CREAR EL FRONTEND.*
- [x] Mapear y dejar documentados los lugares exactos en el código frontend donde se tendrá que conectar el backend en el futuro.
- [x] Crear un archivo `.md` a modo de contexto (similar a este documento) donde se detallen todos los endpoints esperados, la estructura de los payloads y los recursos ya apuntados.
- [x] Validar que los flujos completos (ej. alumno solicitando trámite y administrativo resolviendo) funcionen a la perfección con el mock, listos para ser reemplazados por peticiones reales.
- [x] Revisión final de comentarios en todo el código y optimización de la imagen Docker.

### Ajustes posteriores al roadmap
- [x] Concentrar todos los datos de prueba en `frontend/src/mocks/` (incluida la base simulada) para que borrar esa carpeta elimine toda la información de prueba.
- [x] Persistir los datos simulados en un volumen de Docker (sobreviven a reinicios y reconstrucciones; `docker compose down -v` los reinicia).
- [x] Renombrar la carpeta `Frontend` a `frontend` y `BACKEND.md` a `PropuestaBACKEND.md` (con la sección "Puntos a tomar en cuenta").
