/**
 * Prueba de los datos del mapa del campus (`npm run test:campus`).
 *
 * Revisa que cada aula de los datos de prueba lleve a un edificio del mapa, que
 * un texto desconocido no lleve a ninguno y que la distancia sea correcta.
 * Node ejecuta el TypeScript de `config/campus.ts` directamente (Node 22.18+).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { CAMPUS_CENTER, CAMPUS_PLACES, CAMPUS_RADIUS_M, distanceMeters, placeByKey, placeFromRoom } from "../src/config/campus.ts";

// --- Aulas: formas válidas, mayúsculas y texto libre desconocido ---
assert.equal(placeFromRoom("Módulo X · Aula 12")?.key, "X");
assert.equal(placeFromRoom("Módulo V2 · Laboratorio 3")?.key, "V2");
assert.equal(placeFromRoom("modulo t · Aula 11")?.key, "T");
assert.equal(placeFromRoom("Salón de usos múltiples"), undefined);
assert.equal(placeFromRoom("Módulo Ñ · Aula 1"), undefined);
// Un servicio no es un módulo, aunque alguien escriba su clave en el aula
assert.equal(placeFromRoom("Módulo biblioteca"), undefined);

// --- Clave de la URL: una editada a mano no debe encontrar nada ---
assert.equal(placeByKey("X")?.name, "Módulo X");
assert.equal(placeByKey("no-existe"), undefined);
assert.equal(placeByKey(undefined), undefined);

// --- Cada módulo usado por los datos de prueba debe estar en el mapa ---
const seeds = ["mock-data.json", "sistema-vivo.sql"].map((file) => readFileSync(new URL(`../../backend/db/seed/${file}`, import.meta.url), "utf8"));
const seedModules = new Set(seeds.flatMap((text) => [...text.matchAll(/Módulo [A-Za-z0-9]+/g)].map((m) => m[0])));
assert.ok(seedModules.size > 0, "No se encontraron aulas en los datos de prueba");
for (const room of seedModules) assert.ok(placeFromRoom(room), `${room} no está en el mapa`);

// --- Datos: claves únicas y todo dentro del área del campus ---
assert.equal(new Set(CAMPUS_PLACES.map((p) => p.key)).size, CAMPUS_PLACES.length, "Hay claves repetidas");
for (const place of CAMPUS_PLACES) {
  assert.ok(distanceMeters(CAMPUS_CENTER, place) <= CAMPUS_RADIUS_M, `${place.name} queda fuera del campus`);
}

// --- Distancia: un grado de latitud mide unos 111 km ---
const oneDegree = distanceMeters({ lat: 20, lng: -103 }, { lat: 21, lng: -103 });
assert.ok(Math.abs(oneDegree - 111195) < 100, `Distancia inesperada: ${oneDegree}`);

console.log(`Mapa del campus: ${CAMPUS_PLACES.length} lugares; aulas de prueba correctas (${[...seedModules].join(", ")}).`);
