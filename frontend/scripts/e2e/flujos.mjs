/**
 * Prueba de punta a punta de los flujos completos entre portales.
 *
 * Recorre, contra la app en ejecución, los flujos que conectan a alumno,
 * profesor y administrativo, tal como los haría una persona en el navegador:
 *  1. Salud del servicio y autenticación de las 6 cuentas.
 *  2. Trámites: el alumno pide varios documentos a la vez → el administrativo
 *     toma y aprueba → el alumno ve su documento y descarga el comprobante.
 *     También rechazo, cancelación, aclaración con respuesta obligatoria,
 *     credencial con archivos, datos de contacto y mensaje al tutor.
 *  3. Alta y baja: el administrativo aprueba y cambian el horario del alumno
 *     y la lista del profesor.
 *  4. Oferta y registro: el administrativo crea un grupo → el profesor lo
 *     acepta → periodo y turnos (promedio y rifa) → el alumno agenda → se
 *     cierra el registro → el profesor crea el tablón → el alumno acepta la invitación.
 *  5. Aula virtual: actividad con material → el alumno descarga y entrega →
 *     el profesor descarga y califica → el alumno ve su calificación → la
 *     detección temprana lo marca en riesgo → se abre y resuelve un caso.
 *  6. Artículos 33 y 34 (solicitud, baja y dictamen) y colegiatura (pago,
 *     conciliación, comprobante y condonación).
 *  7. Aislamiento entre usuarios y cierre de sesión.
 *
 * Cómo se comunica con la app:
 *  - Inicia sesión con la Server Action `login` real (sin firmar tokens) y
 *    reutiliza la cookie que devuelve.
 *  - Invoca las Server Actions igual que el cliente de React: `POST` a una
 *    página con el encabezado `Next-Action` y el cuerpo serializado con
 *    `encodeReply`. Los ids de las acciones se leen de los chunks de
 *    JavaScript que sirve la propia app (`createServerReference("<id>", …, "<nombre>")`).
 *
 * Uso:
 *   Docker (parte de datos recién sembrados; `--reset` BORRA todo lo que haya en la base):
 *     docker compose run --rm db-migrate python -m app.db.seed --reset
 *     docker compose --profile test run --rm --build e2e
 *   Local (desde frontend/, con la app en http://localhost:3000):
 *     npm run test:flujos
 * Variable opcional: E2E_BASE_URL (por defecto http://localhost:3000).
 * Termina con código 1 si alguna comprobación falla.
 */
import { createRequire } from "node:module";

// El serializador de argumentos de Server Actions que usa React en el cliente.
const require = createRequire(import.meta.url);
const { encodeReply } = require("next/dist/compiled/react-server-dom-webpack/client.node");

const BASE = (process.env.E2E_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Cuentas de prueba (las mismas del panel del login). */
const ACCOUNTS = {
  ana: { code: "219345678", password: "Alumno2024", home: "/alumno" },
  diego: { code: "220456789", password: "Alumno2024", home: "/alumno" },
  valeria: { code: "226000123", password: "Alumno2024", home: "/alumno" },
  vazquez: { code: "208765432", password: "Profesor2024", home: "/profesor" },
  navarro: { code: "205123456", password: "Mixto2024", home: "/profesor" },
  laura: { code: "201987654", password: "Admin2024", home: "/admin" },
};

// ============================================================ Utilidades

let passed = 0;
const failures = [];

/** Registra una comprobación y la imprime. */
function check(name, condition, detail = "") {
  if (condition) passed++;
  else failures.push(name);
  console.log(`${condition ? "  ✓" : "  ✗"} ${name}${!condition && detail ? `  → ${String(detail).slice(0, 220)}` : ""}`);
}

/** Encabezado de sección en la salida. */
const section = (title) => console.log(`\n${title}`);

/** Cookies de sesión por usuario (se llenan al iniciar sesión). */
const cookies = {};

/** Ids de Server Actions por nombre, y chunks ya revisados. */
const actionIds = {};
const seenChunks = new Set();

/**
 * Busca en el HTML los chunks de JavaScript que aún no se revisaron y
 * extrae de ellos los ids de las Server Actions que referencian.
 */
async function harvestActions(html) {
  const chunks = [...new Set(html.match(/\/_next\/static\/chunks\/[\w\-./]+\.js/g) ?? [])].filter((c) => !seenChunks.has(c));
  await Promise.all(
    chunks.map(async (chunk) => {
      seenChunks.add(chunk);
      const js = await (await fetch(BASE + chunk)).text();
      // Búsqueda perezosa: dos referencias seguidas (`a=…("id1",…,"x"),b=…("id2",…)`) no se mezclan.
      for (const m of js.matchAll(/createServerReference\)?\("([0-9a-f]{20,})"[^;]{0,200}?"(\w+)"\)/g)) {
        actionIds[m[2]] = m[1];
      }
    }),
  );
}

/** GET de una página como `who` (o sin sesión); devuelve estado, HTML y texto visible. */
async function get(who, path) {
  const res = await fetch(BASE + path, { redirect: "manual", headers: who ? { Cookie: cookies[who] } : {} });
  const isHtml = res.headers.get("content-type")?.includes("text/html");
  const body = isHtml ? await res.text() : "";
  if (isHtml) await harvestActions(body);
  const text = body.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  return { status: res.status, html: body, text, location: res.headers.get("location"), res };
}

/**
 * Invoca una Server Action como `who`. `page` es la ruta desde la que se
 * llama (el proxy aplica sus reglas de acceso a esa ruta).
 */
async function action(who, name, args, page) {
  const id = actionIds[name];
  if (!id) throw new Error(`No se encontró el id de la acción "${name}" (visita primero una página que la use)`);
  const res = await fetch(BASE + page, {
    method: "POST",
    redirect: "manual",
    headers: {
      "Next-Action": id,
      Accept: "text/x-component",
      Origin: BASE,
      ...(who ? { Cookie: cookies[who] } : {}),
    },
    body: await encodeReply(args),
  });
  return { status: res.status, redirect: res.headers.get("x-action-redirect"), text: await res.text(), res };
}

/** `FormData` a partir de un objeto; los arreglos generan un campo repetido. */
function form(fields, files = []) {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) for (const v of [value].flat()) fd.append(key, v);
  for (const [key, blob, name] of files) fd.append(key, blob, name);
  return fd;
}

/** ¿La respuesta de la página es la 404? (con `loading.tsx` el estado HTTP es 200). */
const is404 = (page) => page.html.includes("NEXT_HTTP_ERROR_FALLBACK;404");
/** ¿La acción devolvió `ok: true`? */
const ok = (result) => result.text.includes('"ok":true');
/** Folio que aparece en la redirección de una acción. */
const folioFrom = (result, pattern) => result.redirect?.match(pattern)?.[0];

/** Inicia sesión con el formulario real y guarda la cookie. */
async function login(who) {
  const { code, password } = ACCOUNTS[who];
  const result = await action(null, "login", [{}, form({ code, password, next: "" })], "/login");
  const setCookie = result.res.headers.get("set-cookie") ?? "";
  cookies[who] = setCookie.split(";")[0];
  return result;
}

// ============================================================ 1. Salud y autenticación

section("1. Salud del servicio y autenticación");
const health = await (await fetch(`${BASE}/api/health`)).json().catch(() => ({}));
check("GET /api/health responde ok con datos de la API", health.status === "ok" && health.dataSource === "api", JSON.stringify(health));

await get(null, "/login");
let r = await action(null, "login", [{}, form({ code: "12345", password: "x", next: "" })], "/login");
check("Login rechaza un código que no tiene 9 dígitos", r.text.includes("9 dígitos"), r.text);
r = await action(null, "login", [{}, form({ code: "219345678", password: "incorrecta", next: "" })], "/login");
check("Login rechaza una contraseña incorrecta con mensaje genérico", r.text.includes("Código o contraseña incorrectos"), r.text);

for (const who of Object.keys(ACCOUNTS)) {
  r = await login(who);
  check(`${who} inicia sesión y llega a ${ACCOUNTS[who].home}`, r.redirect?.startsWith(ACCOUNTS[who].home) && cookies[who].startsWith("cuceicore_session="), `${r.status} ${r.redirect}`);
}
check("Rol mixto (Navarro) también entra a /admin", (await get("navarro", "/admin")).status === 200);
check("Alumno no entra a /admin (redirige a su portal)", (await get("ana", "/admin")).location?.endsWith("/alumno"));
check("Sin sesión se redirige al login", (await get(null, "/profesor")).location?.includes("/login"));

// ============================================================ 2. Trámites (documentos, aclaraciones, credencial, perfil y tutor)

section("2. Trámites: el alumno solicita y el administrativo resuelve");
await get("ana", "/alumno/tramites/documentos");
r = await action("ana", "createDocuments", [{}, form({
  doc: ["constancia-estudios", "copia-acta"], "copies-constancia-estudios": "1", "copies-copia-acta": "2",
  purpose: "Trámite de beca", format: "digital",
})], "/alumno/tramites/documentos");
const [constancia, copia] = r.redirect?.match(/TR-\d{4}-\d{5}/g) ?? [];
check("Ana pide dos documentos a la vez (una solicitud por documento)", !!constancia && !!copia, r.text);
// El encabezado de redirección termina en ";push" (lo agrega Next para el router del cliente).
let hub = await get("ana", r.redirect?.split(";")[0] ?? "/alumno/tramites");
check("El menú de trámites confirma los folios creados", hub.text.includes("Se registraron 2 solicitudes") && hub.text.includes(copia));
const receipt = await get("ana", `/api/tramites/${copia}/comprobante`);
check("Ana descarga el comprobante en PDF", receipt.status === 200 && receipt.res.headers.get("content-type") === "application/pdf");
check("El comprobante de otro alumno no existe (404)", (await get("diego", `/api/tramites/${copia}/comprobante`)).status === 404);

let adminInbox = await get("laura", "/admin/solicitudes?categoria=documento");
check("La solicitud aparece en la bandeja del administrativo (filtro Documentos)", adminInbox.text.includes(constancia));
let studentView = await get("ana", `/alumno/tramites/${constancia}`);
check("Ana la ve como Enviada con su referencia de pago", studentView.text.includes("Enviada") && studentView.text.includes("Referencia de pago"));

await get("laura", `/admin/solicitudes/${constancia}`);
r = await action("laura", "takeRequest", [constancia], "/admin/solicitudes");
check("Laura toma la solicitud", ok(r), r.text);
studentView = await get("ana", `/alumno/tramites/${constancia}`);
check("Ana la ve En revisión con el nombre de quien la atiende", studentView.text.includes("En revisión") && studentView.text.includes("Laura Patricia"));
r = await action("laura", "resolveRequest", [{}, form({ id: constancia, decision: "aprobada", note: "Documento disponible en la plataforma." })], "/admin/solicitudes");
check("Laura aprueba la constancia", ok(r), r.text);
const documento = await get("ana", `/alumno/tramites/${constancia}/documento`);
check("Ana ve su constancia imprimible con las fechas del calendario", documento.status === 200 && !is404(documento) && documento.text.includes("Constancia sin calificaciones") && documento.text.includes("termina el"));
r = await action("laura", "resolveRequest", [{}, form({ id: copia, decision: "aprobada", note: "Recoge tu copia en ventanilla." })], "/admin/solicitudes");
studentView = await get("ana", `/alumno/tramites/${copia}`);
check("La copia certificada aprobada muestra la respuesta y no tiene documento descargable", ok(r) && studentView.text.includes("Recoge tu copia en ventanilla") && !studentView.text.includes("Ver documento"));

r = await action("ana", "createDocuments", [{}, form({ doc: "kardex-certificado", "copies-kardex-certificado": "1", purpose: "Solicitud de movilidad estudiantil", format: "impreso" })], "/alumno/tramites/documentos");
const kardex = folioFrom(r, /TR-\d{4}-\d{5}/);
r = await action("laura", "resolveRequest", [{}, form({ id: kardex, decision: "rechazada", note: "Falta el comprobante de pago del arancel." })], "/admin/solicitudes");
check("Laura rechaza un kardex directamente desde Enviada", ok(r), r.text);
studentView = await get("ana", `/alumno/tramites/${kardex}`);
check("Ana ve el rechazo con su motivo y el ciclo completo", studentView.text.includes("Rechazada") && studentView.text.includes("comprobante de pago") && studentView.text.includes("En revisión"));
check("El documento de una solicitud rechazada no existe (404)", is404(await get("ana", `/alumno/tramites/${kardex}/documento`)));

r = await action("ana", "createDocuments", [{}, form({ doc: "constancia-horario", "copies-constancia-horario": "1", purpose: "Trámite personal", format: "digital" })], "/alumno/tramites/documentos");
const cancelable = folioFrom(r, /TR-\d{4}-\d{5}/);
await get("ana", `/alumno/tramites/${cancelable}`);
r = await action("ana", "cancelRequest", [cancelable], "/alumno/tramites");
check("Ana cancela una solicitud que aún no se toma", ok(r), r.text);
r = await action("laura", "takeRequest", [cancelable], "/admin/solicitudes");
check("El administrativo ya no puede tomar una solicitud cancelada", r.text.includes("resuelta o cancelada"), r.text);

// --- Solicitudes varias y aclaraciones
check("El módulo de aclaraciones lista los trámites", (await get("ana", "/alumno/tramites/aclaraciones")).text.includes("Recuperación de NIP de SIIAU"));
await get("ana", "/alumno/tramites/nuevo?tipo=aclaracion-estatus");
r = await action("ana", "createRequest", [{}, form({ type: "aclaracion-estatus", option: "egresado", message: "Ya cubrí todos mis créditos y SIIAU no me marca egresada." })], "/alumno/tramites/nuevo");
const aclaracion = folioFrom(r, /TR-\d{4}-\d{5}/);
check("Ana envía una aclaración de estatus", !!aclaracion, r.text);
r = await action("laura", "resolveRequest", [{}, form({ id: aclaracion, decision: "aprobada", note: "" })], "/admin/solicitudes");
check("Aprobar una aclaración sin respuesta escrita se rechaza", r.text.includes("Escribe la respuesta"), r.text);
r = await action("laura", "resolveRequest", [{}, form({ id: aclaracion, decision: "aprobada", note: "Tu estatus ya aparece como egresada en SIIAU." })], "/admin/solicitudes");
studentView = await get("ana", `/alumno/tramites/${aclaracion}`);
check("Ana ve la respuesta de Control Escolar", ok(r) && studentView.text.includes("ya aparece como egresada"));

// --- Credencial: foto, firma e identificación
await get("ana", "/alumno/tramites/credencial");
const png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])], { type: "image/png" });
r = await action("ana", "createCredential", [{}, form({}, [["photo", png, "foto.png"], ["signature", png, "firma.png"], ["idCard", new Blob(["%PDF-1.4"], { type: "application/pdf" }), "ine.pdf"]])], "/alumno/tramites/credencial");
const credencial = folioFrom(r, /TR-\d{4}-\d{5}/);
check("Ana sube foto, firma e identificación", !!credencial, r.text);
const credencialAdmin = await get("laura", `/admin/solicitudes/${credencial}`);
check("El administrativo ve los archivos de la credencial", credencialAdmin.text.includes("Ver fotografía"));
check("La página de credencial avisa que ya hay una en proceso", (await get("ana", "/alumno/tramites/credencial")).text.includes("Ya tienes una solicitud de credencial"));

// --- Perfil y tutor
await get("ana", "/alumno/perfil");
r = await action("ana", "updateContact", [{}, form({ altEmail: "ana.e2e@gmail.com", homePhone: "33 1234 5678", mobilePhone: "" })], "/alumno/perfil");
check("Ana actualiza sus datos de contacto", ok(r) && (await get("ana", "/alumno/perfil")).html.includes("3312345678"), r.text);
r = await action("ana", "changePassword", [{}, form({ currentPassword: "incorrecta", newPassword: "NuevaClave2026", confirmPassword: "NuevaClave2026" })], "/alumno/perfil");
check("Cambiar la contraseña exige la actual", r.text.includes("no es correcta"), r.text);
// Lo envía Diego: un mensaje al tutor es un caso activo y la sección 4 revisa los casos de Ana.
await get("diego", "/alumno/tutor");
r = await action("diego", "sendTutorMessage", [{}, form({ topic: "Orientación de trayectoria", title: "Elección de especialidad", description: "Quisiera orientación para elegir mi especialidad el próximo calendario." })], "/alumno/tutor");
check("Diego le escribe a su tutor", ok(r), r.text);
check("El mensaje llega a Problemáticas (Tutorías)", (await get("navarro", "/admin/problematicas")).text.includes("Elección de especialidad"));

// ============================================================ 3. Alta y baja

section("3. Alta y baja de materias");
await get("diego", "/alumno/tramites/nuevo?tipo=alta-materia");
r = await action("diego", "createRequest", [{}, form({ type: "alta-materia", courseKey: "FI200", groupId: "205023", reason: "Recursar la materia reprobada el calendario pasado." })], "/alumno/tramites/nuevo");
const alta = folioFrom(r, /TR-\d{4}-\d{5}/);
check("Diego solicita el alta de Electricidad y Magnetismo", !!alta, r.text);
const altaAdmin = await get("laura", `/admin/solicitudes/${alta}`);
check("El detalle valida cupo y traslapes", altaAdmin.text.includes("Validación del movimiento") && altaAdmin.text.includes("1 lugar disponible"));
r = await action("laura", "resolveRequest", [{}, form({ id: alta, decision: "aprobada", note: "" })], "/admin/solicitudes");
check("Laura aprueba el alta", ok(r), r.text);
check("La materia aparece en el horario de Diego", (await get("diego", "/alumno/horario")).text.includes("Electricidad y Magnetismo"));

check("Diego está en la lista del grupo 203435 de la Dra. Vázquez", (await get("vazquez", "/profesor/alumnos")).text.includes("Diego Hernández"));
r = await action("diego", "createRequest", [{}, form({ type: "baja-materia", groupId: "203435", reason: "Baja por carga académica del calendario." })], "/alumno/tramites/nuevo");
const baja = folioFrom(r, /TR-\d{4}-\d{5}/);
r = await action("laura", "resolveRequest", [{}, form({ id: baja, decision: "aprobada", note: "" })], "/admin/solicitudes");
check("Laura aprueba la baja", ok(r), r.text);
check("Diego pierde acceso al aula del grupo (404)", is404(await get("diego", "/alumno/clases/203435")));
check("La Dra. Vázquez ya no ve a Diego entre sus alumnos", !(await get("vazquez", "/profesor/alumnos")).text.includes("Diego Hernández"));

// ============================================================ 4. Oferta y registro → 5. Aula virtual → evaluación → detección temprana

section("4. Oferta y registro: grupo, aceptación, turnos, agenda e invitación");
// El administrativo crea el grupo desde la malla y se lo asigna a la Dra. Vázquez.
await get("laura", "/admin/oferta/nueva");
const saturday = [{ day: 6, start: "13:00", end: "14:55", room: "Módulo X · Aula 20" }];
r = await action("laura", "createGroups", [{}, form({
  groups: JSON.stringify([{ courseKey: "CC700", section: "D09", capacity: 30, professorCode: "208765432", sessions: saturday }]),
})], "/admin/oferta/nueva");
check("Laura crea un grupo de la oferta", r.redirect?.includes("/admin/oferta?creados=1"), `${r.redirect} ${r.text}`);
// El NRC nuevo es el mayor de la oferta (los de la secuencia empiezan en 209001).
const offerPage = await get("laura", "/admin/oferta");
const classId = String(Math.max(...[...offerPage.html.matchAll(/\/admin\/oferta\/(\d{6})/g)].map((m) => Number(m[1]))));
check("El grupo aparece en la oferta como Por aceptar", Number(classId) >= 209001 && offerPage.text.includes("Por aceptar"), classId);

const assignmentsPage = await get("vazquez", "/profesor/asignaciones");
check("La Dra. Vázquez ve el grupo en Asignaciones", assignmentsPage.text.includes(`NRC ${classId}`));
r = await action("vazquez", "acceptAssignment", [classId], "/profesor/asignaciones");
check("La Dra. Vázquez acepta el grupo", ok(r), r.text);

/** Valor de un `<input type="datetime-local">` en hora de Guadalajara, a `minutes` de ahora. */
function localInput(minutes) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(Date.now() + minutes * 60_000));
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// Periodo abierto desde hace 2 minutos con todos los lugares del grupo, y turnos para todos.
await get("laura", "/admin/registro");
r = await action("laura", "saveWindow", [{}, form({
  label: "Registro E2E", opensAt: localInput(-2), closesAt: localInput(60), releases: JSON.stringify([{ groupId: classId, seats: 30 }]),
})], "/admin/registro");
check("Laura programa un periodo de registro", ok(r), r.text);
r = await action("laura", "generateTurns", [{}, form({ startsAt: localInput(-2), batchSize: "500", intervalMinutes: "0" })], "/admin/registro");
check("Laura genera los turnos", ok(r), r.text);
check("Valeria (primer semestre) recibe turno por rifa", (await get("valeria", "/alumno/registro")).text.includes("asignado por rifa"));

const registroPage = await get("ana", "/alumno/registro");
check("Ana ya puede agendar y ve el grupo en la oferta", registroPage.text.includes("Ya puedes agendar") && registroPage.text.includes(`NRC ${classId}`));
r = await action("ana", "registerGroups", [[classId]], "/alumno/registro");
check("Ana agenda la materia", ok(r), r.text);
check("La materia aparece en el horario de Ana", (await get("ana", "/alumno/horario")).text.includes("Computación en la Nube"));

check("El tablón no se puede crear con el registro abierto", (await get("vazquez", "/profesor/clases/nueva")).text.includes("Todavía no puedes crear tableros"));
const windowId = (await get("laura", "/admin/registro")).html.match(/\\"id\\":\\"(\d+)\\",\\"label\\":\\"Registro E2E/)?.[1];
r = await action("laura", "closeWindow", [windowId], "/admin/registro");
check("Laura cierra el periodo", ok(r), `${windowId} ${r.text}`);

await get("vazquez", "/profesor/clases/nueva");
r = await action("vazquez", "openBoard", [{}, form({ classId, color: "rose", description: "Grupo de la prueba de flujos.", welcome: "Bienvenidos al grupo." })], "/profesor/clases/nueva");
check("La Dra. Vázquez crea el tablón", r.redirect?.includes(`/profesor/clases/${classId}`), `${r.redirect} ${r.text}`);

const invited = await get("ana", "/alumno/clases");
check("Ana recibe la invitación a la clase", invited.text.includes("invitación") && invited.text.includes("Unirme"));
check("Antes de unirse, el aula no existe para Ana (404)", is404(await get("ana", `/alumno/clases/${classId}`)));
r = await action("ana", "acceptInvitation", [classId], "/alumno/clases");
check("Ana acepta la invitación", ok(r), r.text);
check("Ana ve el aviso de bienvenida en el aula", (await get("ana", `/alumno/clases/${classId}`)).text.includes("Bienvenidos al grupo."));
check("Diego no la ve (404 en el aula)", is404(await get("diego", `/alumno/clases/${classId}`)));
const groupPage = await get("laura", `/admin/oferta/${classId}`);
check("El detalle del grupo muestra el tablón creado y 1 inscrito", groupPage.text.includes("Tablón creado") && groupPage.text.includes("1 de 30"));
check("La configuración del aula solo cambia la portada", (await get("vazquez", `/profesor/clases/${classId}/configuracion`)).text.includes("Personalización del aula"));

section("5. Aula virtual: actividad, entrega, calificación y seguimiento");

await get("vazquez", `/profesor/tareas/nueva?grupo=${classId}`);
r = await action("vazquez", "saveTask", [{}, form(
  { classIds: [classId], title: "Proyecto integrador", description: "Entrega el reporte final.", mode: "online", category: "Proyecto", weight: "100", dueAt: "2030-06-30T23:59", announce: "on" },
  [["files", new Blob(["Rúbrica del proyecto"], { type: "text/plain" }), "rubrica.txt"]],
)], "/profesor/tareas/nueva");
// La cabecera de redirección puede traer un sufijo como ";push": se toma solo el id.
const taskId = r.redirect?.match(/tareas\/([\w-]+)/)?.[1];
check("Publica una actividad en línea con material", !!taskId, `${r.redirect} ${r.text}`);

let taskPage = await get("ana", `/alumno/clases/${classId}/tareas/${taskId}`);
// Id del archivo: "file-7" con el mock o un UUID con la base real; [\w-]+ acepta ambos.
const materialId = taskPage.html.match(/\/api\/archivos\/([\w-]+)/)?.[1];
const material = await fetch(`${BASE}/api/archivos/${materialId}`, { headers: { Cookie: cookies.ana } });
check("Ana descarga el material", material.status === 200 && (await material.text()) === "Rúbrica del proyecto");
check("Diego no puede descargar el material (404)", (await fetch(`${BASE}/api/archivos/${materialId}`, { headers: { Cookie: cookies.diego } })).status === 404);

r = await action("ana", "submitTask", [{}, form({ classId, taskId, comment: "Adjunto mi reporte." }, [["files", new Blob(["%PDF reporte de Ana"], { type: "application/pdf" }), "reporte.pdf"]])], `/alumno/clases/${classId}/tareas/${taskId}`);
check("Ana entrega su trabajo", ok(r), r.text);
check("La entrega aparece en la bandeja de la profesora", (await get("vazquez", "/profesor")).text.includes("Proyecto integrador"));
taskPage = await get("vazquez", `/profesor/clases/${classId}/tareas/${taskId}`);
const deliveryId = [...taskPage.html.matchAll(/\/api\/archivos\/([\w-]+)/g)].map((m) => m[1]).find((id) => id !== materialId);
check("La profesora descarga la entrega", (await fetch(`${BASE}/api/archivos/${deliveryId}`, { headers: { Cookie: cookies.vazquez } })).status === 200);
check("Otro alumno no puede descargar la entrega (404)", (await fetch(`${BASE}/api/archivos/${deliveryId}`, { headers: { Cookie: cookies.diego } })).status === 404);

r = await action("vazquez", "gradeTask", [{}, form({ classId, taskId, "grade-219345678": "35", "feedback-219345678": "Faltan secciones del reporte." })], `/profesor/clases/${classId}/tareas/${taskId}`);
check("La profesora califica con 35", ok(r), r.text);
const grades = await get("ana", "/alumno/calificaciones");
check("Ana ve su calificación reprobatoria", grades.text.includes("35"));
r = await action("ana", "unsubmitTask", [classId, taskId], `/alumno/clases/${classId}/tareas/${taskId}`).catch((e) => ({ text: String(e) }));
check("Ana ya no puede anular una entrega calificada", !ok(r), r.text);

const alerts = await get("laura", "/admin/problematicas");
check("La detección temprana marca a Ana en riesgo", /Ana Sofía Ramírez Torres \d{9} Promedio de 35\.0/.test(alerts.text), alerts.text.slice(alerts.text.indexOf("Detección temprana"), alerts.text.indexOf("Detección temprana") + 600));

await get("laura", "/admin/problematicas/nuevo?alumno=219345678&area=tutorias&canal=deteccion");
r = await action("laura", "createCase", [{}, form({
  category: "tutorias", topic: "Riesgo académico", title: "Promedio reprobatorio en el proyecto integrador",
  description: "La detección temprana reporta un promedio de 35 en el grupo de la prueba de flujos.",
  studentCode: "219345678", reportedBy: "Detección temprana de CuceiCORE", channel: "deteccion",
  priority: "alta", assigneeCode: "205123456", dueAt: "2030-01-31",
})], "/admin/problematicas/nuevo");
const caseId = folioFrom(r, /CS-\d{4}-\d{4}/);
check("Laura abre un caso de tutoría asignado a Navarro", !!caseId, r.text);
check("Navarro lo ve en 'Asignados a mí'", (await get("navarro", "/admin/problematicas?mios=1")).text.includes(caseId));
await get("navarro", `/admin/problematicas/${caseId}`);
r = await action("navarro", "addCaseNote", [{}, form({ id: caseId, body: "Se citó a la alumna con su tutor." })], "/admin/problematicas");
check("Navarro registra una nota (el caso pasa a seguimiento)", ok(r), r.text);
r = await action("navarro", "updateCase", [{}, form({ id: caseId, status: "resuelto", priority: "alta", assigneeCode: "205123456", dueAt: "2030-01-31", resolution: "Se acordó un plan de regularización con el tutor." })], "/admin/problematicas");
check("Navarro resuelve el caso", ok(r), r.text);
const casePage = await get("laura", `/admin/problematicas/${caseId}`);
check("El caso muestra la solución y la bitácora completa", casePage.text.includes("plan de regularización") && casePage.text.includes("Abierto → En seguimiento"));
// Con el caso resuelto, la alerta de Ana vuelve a ofrecer "Abrir caso" en lugar de enlazar al caso.
check("Con el caso resuelto, la alerta vuelve a ofrecer 'Abrir caso'", (await get("laura", "/admin/problematicas")).html.includes("/admin/problematicas/nuevo?alumno=219345678"));

// ============================================================ 5b. Artículos y colegiatura

section("5b. Artículos 33, 34 y 35 y colegiatura");
const articulos = await get("diego", "/alumno/tramites/articulos");
check("Diego ve su situación y la materia que adeuda", articulos.text.includes("Tu situación escolar") && articulos.text.includes("FI200"));
const ESCRITO = "Reprobé por motivos de salud y ya tengo un plan de estudio con mi tutor.";
r = await action("diego", "createRequest", [{}, form({ type: "articulo-34", message: ESCRITO })], "/alumno/tramites/articulos");
check("El artículo 34 se rechaza si no corresponde a su etapa", r.text.includes("Solo se pide con baja"), r.text);
r = await action("diego", "createRequest", [{}, form({ type: "articulo-33", message: ESCRITO })], "/alumno/tramites/articulos");
const art33 = folioFrom(r, /TR-\d{4}-\d{5}/);
check("Diego solicita el artículo 33", !!art33, r.text);
await get("laura", `/admin/solicitudes/${art33}`);
r = await action("laura", "resolveRequest", [{}, form({ id: art33, decision: "aprobada", note: "La coordinación autoriza que repitas la materia." })], "/admin/solicitudes");
check("Laura aprueba y Diego pasa a Artículo 33", ok(r) && (await get("diego", "/alumno/tramites/articulos")).text.includes("Artículo 33"), r.text);
const situacion = await get("laura", "/admin/situacion");
check("Laura ve a Diego en Situación escolar", situacion.text.includes("220456789") && situacion.text.includes("Baja artículo 33"));
r = await action("laura", "changeStanding", [{}, form({ code: "220456789", status: "Baja artículo 33", note: "No acreditó la materia al repetirla." })], "/admin/situacion");
check("Laura aplica la baja por artículo 33", ok(r), r.text);
r = await action("diego", "createRequest", [{}, form({ type: "articulo-34", message: ESCRITO })], "/alumno/tramites/articulos");
const art34 = folioFrom(r, /TR-\d{4}-\d{5}/);
check("Con la baja, Diego ya puede pedir el artículo 34", !!art34, r.text);
await get("laura", `/admin/solicitudes/${art34}`);
r = await action("laura", "resolveRequest", [{}, form({ id: art34, decision: "aprobada", note: "La Comisión de Educación autoriza una última oportunidad." })], "/admin/solicitudes");
check("El artículo 34 aprobado lleva dictamen", ok(r) && (await get("diego", `/alumno/tramites/${art34}`)).text.includes("CONS-CUCEI/CE/"), r.text);

const colegiatura = await get("ana", "/alumno/colegiatura");
check("Ana ve su colegiatura y sus trámites como extras", colegiatura.text.includes("$201.00") && colegiatura.text.includes("$39.00") && colegiatura.text.includes("Constancia sin calificaciones") && colegiatura.text.includes("Kardex certificado"));
r = await action("ana", "payTuition", ["transferencia"], "/alumno/colegiatura");
check("Ana reporta una transferencia", ok(r), r.text);
const conciliar = await get("laura", "/admin/colegiaturas?estado=por-conciliar&q=219345678");
const ordenAna = conciliar.text.match(/OP-\d{4}-\d{5}/)?.[0];
check("Laura ve el pago por conciliar", !!ordenAna && conciliar.text.includes("Conciliar"));
r = await action("laura", "tuitionAction", [{}, form({ id: ordenAna, action: "confirm" })], "/admin/colegiaturas");
check("Laura lo concilia y la orden queda pagada", ok(r) && (await get("ana", "/alumno/colegiatura")).text.includes("Pagada"), r.text);
const pdf = await fetch(`${BASE}/api/colegiatura/${ordenAna}/comprobante`, { headers: { cookie: cookies.ana }, redirect: "manual" });
check("Ana descarga su comprobante en PDF", pdf.status === 200 && (pdf.headers.get("content-type") ?? "").includes("application/pdf"), String(pdf.status));
const ajeno = await fetch(`${BASE}/api/colegiatura/${ordenAna}/comprobante`, { headers: { cookie: cookies.valeria }, redirect: "manual" });
check("Valeria no puede descargar el comprobante de Ana", ajeno.status === 404, String(ajeno.status));

r = await action("valeria", "createRequest", [{}, form({ type: "condonacion", option: "economica", message: "Mi familia perdió su ingreso este semestre." })], "/alumno/tramites/aclaraciones");
const condonacion = folioFrom(r, /TR-\d{4}-\d{5}/);
check("Valeria solicita condonación", !!condonacion, r.text);
await get("laura", `/admin/solicitudes/${condonacion}`);
r = await action("laura", "resolveRequest", [{}, form({ id: condonacion, decision: "aprobada", note: "La Comisión de Condonaciones autorizó tu solicitud." })], "/admin/solicitudes");
check("Al aprobarla, su colegiatura queda condonada", ok(r) && (await get("valeria", "/alumno/colegiatura")).text.includes("Condonada"), r.text);

// ============================================================ 5c. Catálogos y noticias desde la base

section("5c. Catálogos y noticias desde la base");
const loginPublico = await (await fetch(`${BASE}/login`)).text();
check("El login muestra las noticias de la base sin sesión", loginPublico.includes("Convocatorias de becas y apoyos"));
await get("laura", "/admin/noticias");
r = await action("laura", "createNews", [{}, form({ section: "Avisos", title: "Noticia desde la prueba E2E", summary: "Esta noticia la publicó un administrativo.", href: "javascript:alert(1)" })], "/admin/noticias");
check("Un enlace que no es web se rechaza", !ok(r) && r.text.includes("https://"), r.text);
r = await action("laura", "createNews", [{}, form({ section: "Avisos", title: "Noticia desde la prueba E2E", summary: "Esta noticia la publicó un administrativo.", href: "https://www.cucei.udg.mx/aviso" })], "/admin/noticias");
check("Laura publica una noticia", ok(r), r.text);
check("La noticia aparece en el login público", (await (await fetch(`${BASE}/login`)).text()).includes("Noticia desde la prueba E2E"));
check("Los temas de caso salen de la base", (await get("laura", "/admin/problematicas/nuevo")).html.includes("Error en kardex"));

// ============================================================ Correo interno

section("Correo interno");
await get("laura", "/admin/correo/nuevo");
r = await action("laura", "sendMail", [{}, form({ to: ["219345678", "220456789"], subject: "Revisión de expediente", body: "Pasen a ventanilla esta semana." }, [["files", new Blob(["requisitos"], { type: "text/plain" }), "requisitos.txt"]])], "/admin/correo/nuevo");
check("Laura envía un correo a dos alumnos con adjunto", ok(r), r.text);
check("Aparece en los enviados de Laura", (await get("laura", "/admin/correo?carpeta=enviados")).text.includes("Revisión de expediente"));
const inbox = await get("diego", "/alumno/correo");
check("Diego lo recibe en su bandeja", inbox.text.includes("Revisión de expediente"));
const mailId = inbox.html.match(/\/alumno\/correo\/(\d+)/)?.[1];
check("Diego abre el correo", !!mailId && (await get("diego", `/alumno/correo/${mailId}`)).text.includes("Pasen a ventanilla"));
check("Diego descarga el adjunto", (await (await get("diego", `/api/correo/${mailId}/0`)).res.text()) === "requisitos");
check("Otra persona no puede abrirlo", is404(await get("vazquez", `/profesor/correo/${mailId}`)));

// ============================================================ 6. Cierre de sesión

section("6. Cierre de sesión");
await get("ana", "/alumno");
r = await action("ana", "logout", [], "/alumno");
check("Logout redirige al login y borra la cookie", r.redirect?.includes("/login") && /cuceicore_session=;|Max-Age=0|Expires=Thu, 01 Jan 1970/.test(r.res.headers.get("set-cookie") ?? ""), `${r.redirect} ${r.res.headers.get("set-cookie")}`);

// ============================================================ Resumen

console.log(`\n${passed} comprobaciones correctas, ${failures.length} fallidas.`);
if (failures.length) {
  console.log("Fallaron:");
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}
