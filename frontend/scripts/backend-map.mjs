/**
 * Mapa de conexión con el backend: valida las etiquetas `@backend` del código
 * y genera la tabla "endpoint → funciones del frontend" de `docs/PropuestaBACKEND.md`.
 *
 * Uso (desde `frontend/`, requiere Node ≥ 22.18 para cargar TypeScript):
 *   npm run backend:map        → resumen y validación (sale con código 1 si hay errores)
 *   npm run backend:map:md     → imprime la tabla en Markdown
 *
 * Reglas que valida:
 *  1. Cada `@backend <id>` usa un id que existe en `src/lib/api/endpoints.ts`
 *     (o la palabra `local` para cálculos que no necesitan endpoint).
 *  2. Toda función exportada de `src/services/*.ts` y `src/lib/actions/*.ts`
 *     tiene al menos una etiqueta en su JSDoc.
 *  3. Todo archivo que usa `getDb()` (fuera de `mocks/`) tiene etiquetas.
 * Además avisa de los endpoints del catálogo que ninguna función referencia.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SRC = join(ROOT, "src");
const markdown = process.argv.includes("--markdown");

// Node carga el catálogo directamente: solo tiene sintaxis de tipos borrable.
const { API_ENDPOINTS } = await import(pathToFileURL(join(SRC, "lib", "api", "endpoints.ts")).href);

/** Lista recursiva de archivos .ts y .tsx. */
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.tsx?$/.test(name) ? [full] : [];
  });
}

/** Ruta relativa a `src/` con barras normales (igual en Windows y Linux). */
const rel = (file) => relative(SRC, file).split(sep).join("/");

const errors = [];
/** Usos por endpoint: id → [{ file, symbol }]. */
const usages = new Map(Object.keys(API_ENDPOINTS).map((id) => [id, []]));
let localCount = 0;

for (const file of walk(SRC)) {
  const path = rel(file);
  if (path === "lib/api/endpoints.ts" || path === "lib/api/client.ts") continue;
  const text = readFileSync(file, "utf8");
  const lines = text.split("\n");

  // --- 1. Etiquetas y a qué símbolo pertenecen ---
  let tagCount = 0;
  lines.forEach((line, i) => {
    const match = line.match(/@backend\s+([\w.]+)/);
    if (!match) return;
    tagCount++;
    const id = match[1];
    if (id === "local") return void localCount++;
    if (!usages.has(id)) return void errors.push(`${path}:${i + 1} usa un endpoint desconocido: ${id}`);
    // El símbolo es la primera declaración después de la etiqueta.
    const decl = lines
      .slice(i + 1)
      .map((l) => l.match(/(?:function|const)\s+(\w+)/))
      .find(Boolean);
    usages.get(id).push({ file: path, symbol: decl?.[1] ?? "(archivo)" });
  });

  // --- 2. Funciones exportadas de servicios y acciones sin etiqueta ---
  if (/^(services|lib\/actions)\/[^/]+\.ts$/.test(path)) {
    for (const m of text.matchAll(/^export (?:async )?function (\w+)/gm)) {
      // JSDoc inmediatamente anterior a la función.
      const before = text.slice(0, m.index);
      const doc = before.match(/\/\*\*(?:(?!\*\/)[\s\S])*\*\/\s*$/)?.[0] ?? "";
      if (!doc.includes("@backend")) errors.push(`${path}: ${m[1]} no tiene etiqueta @backend`);
    }
  }

  // --- 3. Archivos que tocan la base simulada ---
  if (!path.startsWith("mocks/") && text.includes("getDb()") && tagCount === 0) {
    errors.push(`${path}: usa getDb() pero no tiene etiquetas @backend`);
  }
}

const unused = [...usages].filter(([, list]) => list.length === 0).map(([id]) => id);

if (markdown) {
  console.log("| Endpoint | Método y ruta | Funciones del frontend |");
  console.log("|---|---|---|");
  for (const [id, list] of usages) {
    const { method, path } = API_ENDPOINTS[id];
    const where = list.map((u) => `\`${u.symbol}\` (${u.file})`).join("<br>") || "—";
    console.log(`| \`${id}\` | \`${method} /api/v1${path}\` | ${where} |`);
  }
} else {
  const tagged = [...usages.values()].reduce((sum, list) => sum + list.length, 0);
  console.log(`Endpoints en el catálogo: ${usages.size}`);
  console.log(`Etiquetas con endpoint: ${tagged} · etiquetas "local": ${localCount}`);
  if (unused.length) console.log(`Aviso: endpoints sin uso en el frontend: ${unused.join(", ")}`);
}

if (errors.length) {
  console.error(`\n${errors.length} error(es):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
if (!markdown) console.log("Mapa de conexión válido.");
