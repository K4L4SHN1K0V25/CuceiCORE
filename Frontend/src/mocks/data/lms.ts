/**
 * Contenido inicial del aula virtual: tareas, avisos y entregas.
 *
 * Todas las fechas se calculan RELATIVAS al momento de arranque del servidor
 * (`now`), para que la demostración siempre tenga tareas vencidas, próximas y
 * futuras sin importar cuándo se ejecute.
 *
 * Las entregas y calificaciones se generan de forma determinista con un hash
 * (mismo alumno + misma tarea → mismo resultado en cada arranque), más algunos
 * casos forzados para mostrar todos los estados posibles.
 */
import { CLASS_GROUPS } from "@/mocks/data/classes";
import { templateAttachment } from "@/mocks/data/templates";
import type { Announcement, Submission, Task, TaskCategory, TaskMode } from "@/types/lms";

/**
 * Especificación compacta de una tarea:
 * [título, modalidad, categoría, ponderación %, días desde hoy, descripción, plantillas].
 * Días negativos = fecha límite ya pasada.
 */
type TaskSpec = [string, TaskMode, TaskCategory, number, number, string, string[]?];

/** Tareas de cada grupo (NRC). La suma de ponderaciones de cada grupo es 100. */
const TASK_SPECS: Record<string, TaskSpec[]> = {
  // CC600 Ingeniería de Software II
  "204511": [
    ["Propuesta de proyecto semestral", "online", "Proyecto", 10, -28, "Entreguen la propuesta de su proyecto en equipo usando la plantilla adjunta.", ["tpl-propuesta-proyecto"]],
    ["Plan de pruebas", "online", "Tarea", 10, -12, "Elaboren el plan de pruebas (unitarias, integración y aceptación) de su proyecto."],
    ["Examen parcial 1", "presencial", "Examen", 20, -6, "Examen escrito sobre modelos de proceso y pruebas de software. Traer calculadora."],
    ["Revisión de código en pares", "online", "Práctica", 10, 4, "Revisen el código de otro equipo y entreguen el reporte de hallazgos.", ["tpl-reporte-practica"]],
    ["Examen parcial 2", "presencial", "Examen", 20, 38, "Examen escrito sobre calidad de software y métricas."],
    ["Entrega final del proyecto", "online", "Proyecto", 30, 70, "Código fuente, manual técnico y presentación del proyecto.", ["tpl-rubrica"]],
  ],
  // CC601 Traductores de Lenguajes II
  "204523": [
    ["Fase 1: Analizador semántico", "online", "Proyecto", 15, -21, "Implementen la tabla de símbolos y la verificación de tipos de su compilador."],
    ["Ejercicios de código intermedio", "online", "Tarea", 10, -2, "Resuelvan los ejercicios de código de tres direcciones del documento de la clase."],
    ["Participación en clase", "presencial", "Participación", 10, -1, "Resolución de ejercicios en el pizarrón durante el mes."],
    ["Fase 2: Generación de código", "online", "Proyecto", 20, 16, "Generen código intermedio a partir del árbol sintáctico.", ["tpl-reporte-practica"]],
    ["Examen departamental", "presencial", "Examen", 20, 45, "Examen departamental de la academia de Traductores."],
    ["Fase 3: Optimización y entrega final", "online", "Proyecto", 25, 72, "Compilador completo con optimizaciones de mirilla.", ["tpl-rubrica"]],
  ],
  // CC602 Sistemas Distribuidos
  "204537": [
    ["Práctica: sockets TCP", "online", "Práctica", 15, -25, "Implementen un chat cliente-servidor con sockets TCP.", ["tpl-reporte-practica"]],
    ["Práctica: RPC", "online", "Práctica", 15, -9, "Implementen un servicio de calculadora remota usando gRPC.", ["tpl-reporte-practica"]],
    ["Examen parcial", "presencial", "Examen", 25, 10, "Temas: modelos de sistemas distribuidos, comunicación y sincronización."],
    ["Práctica: algoritmo de consenso", "online", "Práctica", 15, 30, "Simulen el algoritmo Raft con tres nodos."],
    ["Proyecto final", "online", "Proyecto", 30, 68, "Sistema distribuido con replicación y tolerancia a fallas.", ["tpl-rubrica"]],
  ],
  // CC603 Inteligencia Artificial
  "204542": [
    ["Tarea 1: búsqueda no informada", "online", "Tarea", 10, -26, "Resuelvan el problema del 8-puzzle con BFS y DFS y comparen resultados."],
    ["Tarea 2: búsqueda heurística", "online", "Tarea", 10, -13, "Implementen A* con dos heurísticas admisibles distintas."],
    ["Examen parcial 1", "presencial", "Examen", 20, -4, "Búsqueda y representación del conocimiento."],
    ["Tarea 3: redes bayesianas", "online", "Tarea", 10, 3, "Modelen un problema de diagnóstico con una red bayesiana."],
    ["Examen parcial 2", "presencial", "Examen", 20, 40, "Razonamiento probabilístico y aprendizaje."],
    ["Proyecto: agente inteligente", "online", "Proyecto", 30, 66, "Diseñen un agente que juegue Conecta 4 usando minimax con poda alfa-beta.", ["tpl-propuesta-proyecto", "tpl-rubrica"]],
  ],
  // CC604 Seminario de IA
  "204548": [
    ["Práctica 1: A* en cuadrícula", "online", "Práctica", 20, -17, "Visualicen A* en una cuadrícula con obstáculos.", ["tpl-reporte-practica"]],
    ["Práctica 2: algoritmo genético", "online", "Práctica", 20, 1, "Resuelvan el problema de la mochila con un algoritmo genético.", ["tpl-reporte-practica"]],
    ["Práctica 3: perceptrón", "online", "Práctica", 20, 24, "Implementen un perceptrón desde cero para compuertas lógicas.", ["tpl-reporte-practica"]],
    ["Exposición final", "presencial", "Proyecto", 40, 60, "Presentación de un algoritmo de IA aplicado a un problema real."],
  ],
  // CC605 Seguridad de la Información
  "204555": [
    ["Ensayo: principios de seguridad", "online", "Tarea", 10, -24, "Ensayo de dos cuartillas sobre la tríada CIA con ejemplos reales.", ["tpl-portada"]],
    ["Práctica: cifrado clásico", "online", "Práctica", 15, -10, "Implementen los cifrados César y Vigenère y su criptoanálisis.", ["tpl-reporte-practica"]],
    ["Examen parcial", "presencial", "Examen", 25, -3, "Criptografía simétrica y asimétrica."],
    ["Práctica: análisis de vulnerabilidades", "online", "Práctica", 20, 20, "Analicen una aplicación web vulnerable con OWASP ZAP.", ["tpl-reporte-practica"]],
    ["Proyecto final: auditoría", "online", "Proyecto", 30, 64, "Auditoría de seguridad de un sistema ficticio.", ["tpl-rubrica"]],
  ],
  // MT300 Ecuaciones Diferenciales
  "203410": [
    ["Serie 1: EDO de primer orden", "online", "Tarea", 15, -20, "Resolver los ejercicios 1 a 20 del capítulo 2 del libro de texto."],
    ["Examen parcial 1", "presencial", "Examen", 25, -5, "EDO de primer orden y aplicaciones."],
    ["Serie 2: EDO de orden superior", "online", "Tarea", 15, 8, "Ejercicios del capítulo 4."],
    ["Examen parcial 2", "presencial", "Examen", 25, 35, "Transformada de Laplace."],
    ["Serie 3: sistemas de ecuaciones", "online", "Tarea", 20, 60, "Ejercicios del capítulo 8."],
  ],
  // MT301 Probabilidad y Estadística
  "203422": [
    ["Tarea 1: probabilidad básica", "online", "Tarea", 15, -18, "Problemas de conteo y probabilidad condicional."],
    ["Examen parcial 1", "presencial", "Examen", 25, -3, "Probabilidad y variables aleatorias discretas."],
    ["Tarea 2: distribuciones", "online", "Tarea", 15, 12, "Problemas de distribuciones binomial, Poisson y normal."],
    ["Proyecto: análisis de datos", "online", "Proyecto", 20, 50, "Análisis estadístico de un conjunto de datos público.", ["tpl-portada"]],
    ["Examen final", "presencial", "Examen", 25, 74, "Todos los temas del curso."],
  ],
  // CC300 Estructuras de Datos II
  "203435": [
    ["Práctica 1: árbol AVL", "online", "Práctica", 15, -22, "Implementen un árbol AVL con inserción, eliminación y recorridos.", ["tpl-reporte-practica"]],
    ["Práctica 2: tabla hash", "online", "Práctica", 15, -8, "Tabla hash con encadenamiento y direccionamiento abierto.", ["tpl-reporte-practica"]],
    ["Examen parcial 1", "presencial", "Examen", 20, -2, "Árboles balanceados y tablas hash."],
    ["Práctica 3: grafos", "online", "Práctica", 15, 5, "Implementen BFS, DFS y Dijkstra sobre un grafo leído de archivo.", ["tpl-reporte-practica"]],
    ["Proyecto final", "online", "Proyecto", 35, 65, "Aplicación que use al menos tres estructuras de datos vistas en clase.", ["tpl-propuesta-proyecto", "tpl-rubrica"]],
  ],
  // CC301 Seminario de ED II
  "203441": [
    ["Actividad 1: árboles", "online", "Práctica", 25, -15, "Problemas de programación competitiva sobre árboles."],
    ["Actividad 2: hashing", "online", "Práctica", 25, 2, "Problemas de programación competitiva sobre hashing."],
    ["Actividad 3: grafos", "online", "Práctica", 25, 26, "Problemas de programación competitiva sobre grafos."],
    ["Concurso interno", "presencial", "Examen", 25, 55, "Concurso de programación por equipos en el laboratorio."],
  ],
  // CC302 Programación Orientada a Objetos
  "203456": [
    ["Tarea 1: clases y objetos", "online", "Tarea", 10, -23, "Modelen un sistema de biblioteca con clases en C++."],
    ["Tarea 2: herencia y polimorfismo", "online", "Tarea", 10, -7, "Jerarquía de figuras geométricas con métodos virtuales."],
    ["Examen parcial", "presencial", "Examen", 25, 6, "Conceptos de POO y diagramas UML."],
    ["Tarea 3: patrones de diseño", "online", "Tarea", 15, 22, "Apliquen los patrones Strategy y Observer."],
    ["Proyecto final", "online", "Proyecto", 40, 69, "Videojuego sencillo aplicando POO.", ["tpl-propuesta-proyecto", "tpl-rubrica"]],
  ],
  // ET300 Arquitectura de Computadoras
  "203468": [
    ["Práctica 1: ALU en simulador", "online", "Práctica", 15, -19, "Diseñen una ALU de 4 bits en Logisim.", ["tpl-reporte-practica"]],
    ["Examen parcial 1", "presencial", "Examen", 25, -4, "Representación de datos y diseño de la ALU."],
    ["Práctica 2: ensamblador", "online", "Práctica", 15, 9, "Programas en ensamblador x86 para operaciones aritméticas.", ["tpl-reporte-practica"]],
    ["Práctica 3: memoria caché", "online", "Práctica", 15, 33, "Simulación de políticas de reemplazo de caché."],
    ["Examen final", "presencial", "Examen", 30, 71, "Todos los temas del curso."],
  ],
};

/** Avisos iniciales por grupo: [días desde hoy (negativos), texto]. */
const ANNOUNCEMENT_SPECS: Record<string, [number, string][]> = {
  "204511": [[-35, "¡Bienvenidos al curso! Formen equipos de 3 personas antes de la segunda semana."], [-7, "El examen parcial 1 será en el aula habitual. Estudien los capítulos 1 a 4."]],
  "204523": [[-34, "Bienvenidos. El proyecto del compilador es acumulativo: no se atrasen en ninguna fase."], [-3, "Recuerden que los ejercicios de código intermedio vencen esta semana."]],
  "204537": [[-33, "Instalen Docker y Python 3.12 para las prácticas del curso."]],
  "204542": [[-36, "Bienvenidos. El material del curso está basado en Russell & Norvig, 4.ª edición."], [-5, "Las calificaciones del examen se publicarán la próxima semana."]],
  "204548": [[-30, "Las prácticas se realizan en Python con Jupyter Notebook."]],
  "204555": [[-32, "Bienvenidos. Traigan laptop a todas las sesiones de laboratorio."]],
  "203410": [[-34, "El libro de texto es Zill, Ecuaciones diferenciales con aplicaciones de modelado."]],
  "203422": [[-33, "Asesorías los viernes de 12:00 a 13:00 en el cubículo 14 del Módulo S."]],
  "203435": [[-35, "¡Bienvenidos! Las prácticas se entregan en C++17."], [-4, "El examen parcial incluye árboles AVL y tablas hash."]],
  "203441": [[-30, "Regístrense en la plataforma de jueces en línea con su código de alumno."]],
  "203456": [[-34, "Usaremos C++ y diagramas UML con PlantUML."]],
  "203468": [[-33, "Descarguen Logisim Evolution para las prácticas."]],
};

/** Retroalimentaciones de ejemplo que se asignan a las entregas calificadas. */
const FEEDBACK = [
  "Buen trabajo, cumple con todos los requisitos.",
  "Excelente desarrollo y documentación.",
  "Correcto, pero faltó profundizar en las conclusiones.",
  "Revisa el formato de las referencias.",
  "Buen análisis; cuida la ortografía.",
  "Cumple, aunque el código necesita más comentarios.",
];

/** Tareas que Ana NO entregó (para mostrar el estado "faltante"). */
const FORCED_MISSING = new Set(["204555-t1:219345678"]);
/** Tareas entregadas con retraso (para mostrar el estado "entregada tarde"). */
const FORCED_LATE = new Set(["204537-t2:219345678", "203456-t2:220456789"]);

/** Número de días tras la fecha límite en que el profesor ya calificó. */
const GRADING_DELAY_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Hash entero simple (FNV-1a) para generar valores deterministas a partir de
 * un texto. No es criptográfico; solo reparte valores de forma estable.
 */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Resultado de la semilla del LMS. */
export interface LmsSeed {
  tasks: Task[];
  announcements: Announcement[];
  submissions: Submission[];
}

/**
 * Construye tareas, avisos y entregas con fechas relativas a `now`.
 * Se invoca una sola vez al inicializar la base de datos simulada.
 */
export function buildLmsSeed(now: Date): LmsSeed {
  /** Fecha ISO a `days` días de `now`, a la hora indicada (hora del servidor). */
  const at = (days: number, hour = 23, minute = 59) => {
    const d = new Date(now.getTime() + days * DAY_MS);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
  };

  const tasks: Task[] = [];
  const announcements: Announcement[] = [];
  const submissions: Submission[] = [];

  for (const group of CLASS_GROUPS) {
    // --- Tareas ---
    (TASK_SPECS[group.id] ?? []).forEach(([title, mode, category, weight, days, description, tpls], i) => {
      tasks.push({
        id: `${group.id}-t${i + 1}`,
        classId: group.id,
        title,
        description,
        mode,
        category,
        weight,
        dueAt: at(days),
        // Se publica dos semanas antes de la fecha límite (sin ser anterior al inicio del curso).
        createdAt: at(Math.max(days - 14, -38), 9, 0),
        attachments: (tpls ?? []).map(templateAttachment),
      });
    });

    // --- Avisos ---
    (ANNOUNCEMENT_SPECS[group.id] ?? []).forEach(([days, body], i) => {
      announcements.push({
        id: `${group.id}-a${i + 1}`,
        classId: group.id,
        authorName: group.professorName,
        body,
        createdAt: at(days, 10, 15),
      });
    });
  }

  // --- Entregas y calificaciones de tareas vencidas ---
  for (const task of tasks) {
    const due = new Date(task.dueAt).getTime();
    if (due > now.getTime()) continue; // Tareas futuras: sin entregas todavía.

    const graded = now.getTime() - due > GRADING_DELAY_DAYS * DAY_MS;
    const group = CLASS_GROUPS.find((g) => g.id === task.classId)!;

    for (const studentCode of group.studentCodes) {
      const key = `${task.id}:${studentCode}`;
      const h = hash(key);
      const hasAccount = studentCode === "219345678" || studentCode === "220456789";
      const grade = 65 + (h % 36); // 65 a 100
      const feedback = FEEDBACK[h % FEEDBACK.length];

      if (task.mode === "presencial") {
        // Presencial: no hay archivo; solo calificación cuando ya pasó el plazo de revisión.
        if (graded) submissions.push({ taskId: task.id, studentCode, files: [], grade, gradedAt: at(-1, 18, 0) });
        continue;
      }

      // Online: los alumnos sin cuenta omiten ~8 % de las entregas; los de
      // cuenta solo las indicadas en FORCED_MISSING.
      const missing = hasAccount ? FORCED_MISSING.has(key) : h % 100 < 8;
      if (missing) continue;

      const late = hasAccount ? FORCED_LATE.has(key) : h % 100 < 14;
      // A tiempo: entre 2 y 41 horas antes del límite. Tarde: 5 horas después
      // (sin rebasar `now`, para no generar entregas "en el futuro").
      const offsetHours = late ? 5 : -((h % 40) + 2);
      const submittedAt = new Date(Math.min(due + offsetHours * 60 * 60 * 1000, now.getTime())).toISOString();
      const fileName = `${task.title.replace(/[^\p{L}\p{N}]+/gu, "_")}_${studentCode}.pdf`;

      submissions.push({
        taskId: task.id,
        studentCode,
        files: [{ id: `sub-${key}`, name: fileName, size: 180_000 + (h % 900_000), mimeType: "application/pdf" }],
        submittedAt,
        // Las entregas tardías se califican con una penalización de 10 puntos.
        ...(graded ? { grade: late ? Math.max(grade - 10, 0) : grade, feedback, gradedAt: at(-1, 18, 0) } : {}),
      });
    }
  }

  return { tasks, announcements, submissions };
}
