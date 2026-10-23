/**
 * Hooks de resolución de módulos para importar los mocks del frontend
 * (archivos .ts) directamente con Node, sin compilarlos ni instalar nada.
 *
 * Node ≥ 23 ejecuta TypeScript quitando los tipos, pero no entiende:
 *  - el alias "@/…" del tsconfig del frontend (→ frontend/src/…);
 *  - imports sin extensión ("./students" → "./students.ts");
 *  - "server-only", que lanza un error fuera de React Server Components.
 * Este archivo resuelve esos tres casos. Lo registra export-mocks.mjs.
 */
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Carpeta `frontend/src/` como URL (destino del alias "@/"). */
const SRC = new URL("../../../frontend/src/", import.meta.url);

/** Prueba `ruta.ts`, `ruta.tsx` y `ruta/index.ts`; devuelve la primera que exista. */
function withExtension(url) {
  for (const candidate of [`${url}.ts`, `${url}.tsx`, `${url}/index.ts`]) {
    if (existsSync(fileURLToPath(candidate))) return candidate;
  }
  return null;
}

/** Hook `resolve` de Node: se ejecuta para cada `import`. */
export async function resolve(specifier, context, nextResolve) {
  // "server-only" solo protege que el código no llegue al navegador: aquí es un módulo vacío.
  if (specifier === "server-only") {
    return { url: "data:text/javascript,export {};", shortCircuit: true };
  }
  // Alias del frontend: "@/mocks/data/classes" → frontend/src/mocks/data/classes.ts
  if (specifier.startsWith("@/")) {
    const url = withExtension(new URL(specifier.slice(2), SRC).href);
    if (url) return { url, shortCircuit: true };
  }
  // Import relativo sin extensión desde un archivo .ts del frontend.
  if (specifier.startsWith(".") && context.parentURL?.endsWith(".ts")) {
    const url = withExtension(new URL(specifier, context.parentURL).href);
    if (url) return { url, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

// Exporta la URL base por si se necesita depurar la resolución.
export const FRONTEND_SRC = fileURLToPath(SRC);
export const FRONTEND_SRC_URL = pathToFileURL(FRONTEND_SRC).href;
