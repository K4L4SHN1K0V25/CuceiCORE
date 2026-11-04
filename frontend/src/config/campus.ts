/**
 * Lugares del campus CUCEI para el mapa ("/alumno/mapa").
 *
 * Las coordenadas salen de OpenStreetMap (© colaboradores de OpenStreetMap,
 * licencia ODbL) y son el centro de cada edificio. Viven aquí y no en la base
 * porque describen el terreno y casi nunca cambian.
 *
 * Este módulo no importa nada a propósito: `scripts/campus-check.mjs` lo
 * carga directo con Node para probar `placeFromRoom` contra las aulas del seed.
 */

/** Un lugar del campus que se dibuja en el mapa y se puede buscar. */
export interface CampusPlace {
  /** Clave de la URL (`?edificio=X`). En módulos es la letra que usan las aulas. */
  key: string;
  /** Nombre visible. */
  name: string;
  /** "modulo": edificio con letra; "servicio": oficina, auditorio, comida, etc. */
  kind: "modulo" | "servicio";
  lat: number;
  lng: number;
}

/** Centro del campus, según OpenStreetMap. */
export const CAMPUS_CENTER = { lat: 20.6567346, lng: -103.325319 };

/** A más de esta distancia del centro, la persona ya está fuera del campus. */
export const CAMPUS_RADIUS_M = 600;

/** Con una precisión peor que esta, se avisa que la ubicación es aproximada. */
export const LOW_ACCURACY_M = 100;

/** Atajo para declarar un módulo: la clave es lo que aparece en "Módulo X · Aula 1". */
function modulo(key: string, lat: number, lng: number, name = `Módulo ${key}`): CampusPlace {
  return { key, name, kind: "modulo", lat, lng };
}

/** Atajo para declarar un servicio. */
function servicio(key: string, name: string, lat: number, lng: number): CampusPlace {
  return { key, name, kind: "servicio", lat, lng };
}

export const CAMPUS_PLACES: CampusPlace[] = [
  // --- Servicios que más busca quien acaba de llegar ---
  servicio("coord-computacion", "Coordinación de Ingeniería en Computación", 20.6572428, -103.3262278),
  servicio("control-escolar", "Control Escolar", 20.6537282, -103.325702),
  servicio("biblioteca", "Biblioteca (CID)", 20.654812, -103.3254),
  servicio("becas", "Unidad de Becas e Intercambio", 20.6548581, -103.3256366),
  servicio("servicio-social", "Unidad de Servicio Social", 20.6542841, -103.3257811),
  servicio("comedor", "Comedor S2", 20.657891, -103.325988),
  servicio("cafe", "Café La Flor de Córdoba", 20.6578818, -103.325043),
  servicio("copias", "Sistecopy (copias)", 20.6553036, -103.3271272),
  servicio("auditorio-matute", "Auditorio Ing. Jorge Matute Remus", 20.6567625, -103.3256488),
  servicio("auditorio-alatorre", "Auditorio Antonio Alatorre", 20.657215, -103.32641),
  servicio("auditorio-mitskievich", "Auditorio Dr. Nikolai V. Mitskievich", 20.6573785, -103.3271749),
  servicio("tren", "Estación de tren CUCEI", 20.6595945, -103.3239347),

  // --- Módulos con letra ---
  modulo("A", 20.653985, -103.325744, "Módulo A (Rectoría)"),
  modulo("B", 20.653998, -103.324904),
  modulo("C", 20.654213, -103.325045),
  modulo("D", 20.654484, -103.325293),
  modulo("E", 20.65564, -103.326151),
  modulo("F", 20.655876, -103.325944),
  modulo("G", 20.655886, -103.326987),
  modulo("H", 20.656022, -103.326382),
  modulo("I", 20.656081, -103.325574),
  modulo("J", 20.65619, -103.325975),
  modulo("K", 20.656352, -103.326073),
  modulo("L", 20.656798, -103.325199),
  modulo("L2", 20.656842, -103.325652),
  modulo("M", 20.656656, -103.326173),
  modulo("N", 20.656938, -103.326187),
  modulo("O", 20.657282, -103.326245),
  modulo("P", 20.65733, -103.325391),
  modulo("Q", 20.657621, -103.324917),
  modulo("Q2", 20.656986, -103.324559),
  modulo("R", 20.657656, -103.32567),
  modulo("S", 20.657635, -103.326246),
  modulo("S2", 20.657906, -103.326455),
  modulo("T", 20.657895, -103.325451),
  modulo("U", 20.658106, -103.32543),
  modulo("V", 20.658308, -103.326258),
  modulo("V2", 20.658106, -103.326239),
  modulo("W", 20.658066, -103.326948),
  modulo("X", 20.658261, -103.326952),
  modulo("Y", 20.657248, -103.327313),
  modulo("Z", 20.657246, -103.327705),
  modulo("Z1", 20.657318, -103.327861),
  modulo("Z2", 20.6576, -103.327455),
  modulo("UCT1", 20.656441, -103.325222, "UCT1 (Alfa)"),
  modulo("UCT2", 20.656247, -103.325204, "UCT2 (Beta)"),
  modulo("CTA", 20.65648, -103.324873, "CTA (Gamma)"),
  modulo("JOBS", 20.657518, -103.324624, "JOBS"),
];

/** Busca un lugar por su clave; `undefined` si la clave no existe (p. ej. una URL editada). */
export function placeByKey(key: string | undefined): CampusPlace | undefined {
  return CAMPUS_PLACES.find((p) => p.key === key);
}

/**
 * Obtiene el edificio de un aula ("Módulo X · Aula 12" → Módulo X). El aula es
 * texto libre, así que devuelve `undefined` si no reconoce el módulo y quien
 * llama simplemente no muestra el enlace al mapa.
 */
export function placeFromRoom(room: string): CampusPlace | undefined {
  const key = room.trim().match(/^m[oó]dulo\s+([a-z0-9]+)/i)?.[1]?.toUpperCase();
  return CAMPUS_PLACES.find((p) => p.kind === "modulo" && p.key === key);
}

/** Distancia en línea recta entre dos puntos, en metros (fórmula de Haversine). */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** "85 m" o "3.2 km". */
export function formatDistance(meters: number): string {
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
}

/** Enlace a la ruta a pie en Google Maps; solo le envía el destino, nunca el origen. */
export function walkingRouteUrl(place: CampusPlace): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}&travelmode=walking`;
}
