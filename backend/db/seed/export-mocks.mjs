/**
 * Exporta los datos de prueba del frontend (frontend/src/mocks y los
 * catálogos de frontend/src/config) a `mock-data.json`, que es lo que lee el
 * seed de la base (backend/app/db/seed.py).
 *
 * Por qué un JSON fijo y no reescribir los mocks en Python: las entregas y
 * calificaciones del mock se generan con un hash y reglas de fechas; importar
 * los .ts reales garantiza que la base tenga EXACTAMENTE los mismos datos que
 * el frontend (la prueba E2E depende de ellos). Además el JSON sobrevive
 * cuando se borre frontend/src/mocks al conectar el backend.
 *
 * Las fechas relativas ("hace 3 días") se calculan con un "ahora" fijo
 * (REFERENCE_NOW, medianoche en Guadalajara). El seed recorre todas las
 * fechas los días que haya entre esa medianoche y la de hoy, así los datos
 * quedan relativos al día en que se siembra, igual que en el mock.
 *
 * Uso (desde la raíz del repositorio, Node ≥ 23; no requiere npm install):
 *   node backend/db/seed/export-mocks.mjs
 * Regenerarlo solo hace falta si cambian los mocks del frontend.
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { register } from "node:module";

// Las fechas del mock usan setHours() en la zona del proceso: debe ser la de
// Guadalajara. Node aplica el cambio de TZ en tiempo de ejecución (se fija
// aquí porque algunas terminales, como Git Bash en Windows, no pasan la variable).
process.env.TZ = "America/Mexico_City";

// Alias "@/", imports sin extensión y "server-only" (ver mock-loader.mjs).
register("./mock-loader.mjs", import.meta.url);

/** "Ahora" fijo de la exportación: medianoche del 1 de octubre de 2026 en Guadalajara. */
const REFERENCE_NOW = new Date("2026-10-01T00:00:00-06:00");

// Imports dinámicos: deben ir después de registrar el loader.
const { MOCK_USERS } = await import("../../../frontend/src/mocks/users.ts");
const students = await import("../../../frontend/src/mocks/data/students.ts");
const { CURRICULUM, TOTAL_REQUIRED_CREDITS } = await import("../../../frontend/src/mocks/data/curriculum.ts");
const { CLASS_GROUPS } = await import("../../../frontend/src/mocks/data/classes.ts");
const { offeringFor } = await import("../../../frontend/src/mocks/data/offering.ts");
const { buildLmsSeed } = await import("../../../frontend/src/mocks/data/lms.ts");
const { TEMPLATE_FILES } = await import("../../../frontend/src/mocks/data/templates.ts");
const requestsSeed = await import("../../../frontend/src/mocks/data/requests.ts");
const casesSeed = await import("../../../frontend/src/mocks/data/cases.ts");
const { REQUEST_TYPES } = await import("../../../frontend/src/config/request-types.ts");
const { CASE_CATEGORIES } = await import("../../../frontend/src/config/cases.ts");

const lms = buildLmsSeed(REFERENCE_NOW);

const data = {
  // Metadatos de la exportación.
  referenceNow: REFERENCE_NOW.toISOString(),
  timezone: process.env.TZ,
  currentCalendar: students.CURRENT_CALENDAR,
  totalRequiredCredits: TOTAL_REQUIRED_CREDITS,

  // Personas y datos escolares.
  users: MOCK_USERS,
  studentProfiles: Object.values(students.STUDENT_PROFILES),
  kardex: students.KARDEX,
  classmates: students.CLASSMATES,

  // Plan de estudios, grupos inscritos y oferta (2 grupos por materia).
  curriculum: CURRICULUM,
  classGroups: CLASS_GROUPS,
  offering: CURRICULUM.flatMap((course) => offeringFor(course.key)),

  // Aula virtual (con fechas calculadas sobre REFERENCE_NOW).
  tasks: lms.tasks,
  submissions: lms.submissions,
  announcements: lms.announcements,
  templates: Object.values(TEMPLATE_FILES).map(({ content, ...meta }) => ({
    ...meta,
    sha256: createHash("sha256").update(content).digest("hex"),
  })),

  // Trámites y problemáticas.
  requests: requestsSeed.buildRequestsSeed(REFERENCE_NOW),
  nextRequestNumber: requestsSeed.NEXT_REQUEST_NUMBER,
  cases: casesSeed.buildCasesSeed(REFERENCE_NOW),
  nextCaseNumber: casesSeed.NEXT_CASE_NUMBER,

  // Catálogos (sin íconos ni clases de estilo, que son solo de la interfaz).
  requestTypes: Object.entries(REQUEST_TYPES).map(([type, info]) => ({
    type,
    title: info.title,
    description: info.description,
    cost: info.cost,
    processingDays: info.processingDays,
    area: info.area,
  })),
  caseTopics: Object.entries(CASE_CATEGORIES).flatMap(([category, info]) =>
    info.topics.map((name) => ({ category, name })),
  ),
};

const here = new URL(".", import.meta.url);
writeFileSync(new URL("mock-data.json", here), JSON.stringify(data, null, 2) + "\n");

// Contenido de las plantillas: lo servirá el almacenamiento de archivos de la
// API (storage_key "plantillas/<nombre>").
mkdirSync(new URL("plantillas/", here), { recursive: true });
for (const tpl of Object.values(TEMPLATE_FILES)) {
  writeFileSync(new URL(`plantillas/${tpl.name}`, here), tpl.content);
}

console.log(
  `mock-data.json: ${data.users.length} cuentas, ${data.classGroups.length} grupos, ` +
    `${data.offering.length} grupos ofertados, ${data.tasks.length} tareas, ` +
    `${data.submissions.length} entregas, ${data.requests.length} solicitudes, ${data.cases.length} casos.`,
);
