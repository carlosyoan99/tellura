// Faros: nodos de reaparición, comodidades y elección de punto de reaparición.
// Lógica pura (sin DOM ni Three.js).
import { getBlock } from "../blocks/BlockRegistry.js";

export const FARO_COMFORT_RADIUS = 8;
export const FARO_COMFORT_TOTAL = 5;
export const FARO_LIGHT_NEEDED = 4;
// Viaje rápido y pulso de los Faros (0.4)
export const FARO_TRAVEL_HOLD = 1.2;
export const FARO_TRAVEL_RANGE = 6;
export const FARO_PULSE_RADIUS = 50;
export const FARO_PULSE_MAX = 100;
export const FARO_PULSE_RATE = 0.5; // pulso por segundo

const LIGHT_SKIP = new Set(["lava", "faro_encendido"]);

/** Comprueba las comodidades alrededor de un Faro: cama, horno, cofre, puerta y ≥4 luces. */
export function checkFaroComforts(
  world,
  x,
  y,
  z,
  radius = FARO_COMFORT_RADIUS,
) {
  let cama = false,
    horno = false,
    cofre = false,
    puerta = false,
    luz = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const wx = x + dx,
          wy = y + dy,
          wz = z + dz;
        if (wy < 0) continue;
        const def = getBlock(world.getBlock(wx, wy, wz));
        if (!def || def.id === 0) continue;
        if (def.name === "cama") cama = true;
        else if (def.name === "furnace") horno = true;
        else if (def.name === "chest") cofre = true;
        else if (def.name === "puerta") puerta = true;
        if (
          def.light > 0 &&
          !LIGHT_SKIP.has(def.name) &&
          !(dx === 0 && dy === 0 && dz === 0)
        )
          luz++;
      }
    }
  }
  const luzOk = luz >= FARO_LIGHT_NEEDED;
  const count = [cama, horno, cofre, puerta, luzOk].filter(Boolean).length;
  return {
    cama,
    horno,
    cofre,
    puerta,
    luz,
    luzOk,
    count,
    total: FARO_COMFORT_TOTAL,
    all: count >= FARO_COMFORT_TOTAL,
  };
}

const same = (a, b) => a?.x === b?.x && a?.y === b?.y && a?.z === b?.z;
const floorPos = (p) => ({
  x: Math.floor(p.x),
  y: Math.floor(p.y),
  z: Math.floor(p.z),
});
const faroList = (farosOrStory) =>
  Array.isArray(farosOrStory) ? farosOrStory : (farosOrStory?.faros ?? []);

/** Registra un Faro encendido (idempotente). */
export function addFaro(story, pos) {
  const fp = floorPos(pos);
  const p = { x: fp.x, y: fp.y, z: fp.z, pulso: 0 };
  const list = faroList(story);
  if (!Array.isArray(story?.faros)) return p;
  if (!list.some((f) => same(f, p))) story.faros.push(p);
  return story.faros.find((f) => same(f, p)) ?? p;
}

/** Quita un Faro por posición. Devuelve true si existía. */
export function removeFaro(story, pos) {
  const list = faroList(story);
  const p = floorPos(pos);
  const i = list.findIndex((f) => same(f, p));
  if (i < 0 || !Array.isArray(story?.faros)) return false;
  story.faros.splice(i, 1);
  return true;
}

/** Faro más cercano (acepta story o lista de Faros). */
export function nearestFaro(farosOrStory, pos) {
  let best = null,
    bestD = Infinity;
  for (const f of faroList(farosOrStory)) {
    if (!f) continue;
    const d = Math.hypot(
      f.x + 0.5 - pos.x,
      f.y + 0.5 - pos.y,
      f.z + 0.5 - pos.z,
    );
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

/** Faro encendido a ≤ `range` del jugador (posición de pies; centro del Faro). */
export function findFaroWithin(farosOrStory, pos, range = FARO_TRAVEL_RANGE) {
  let best = null,
    bestD = Infinity;
  for (const f of faroList(farosOrStory)) {
    if (!f) continue;
    const d = Math.hypot(
      f.x + 0.5 - pos.x,
      f.y + 0.5 - pos.y,
      f.z + 0.5 - pos.z,
    );
    if (d <= range && d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

/** Faro encendido más cercano a ≤ `radius` (para el Pulso/rebrote amplificados). */
export function nearestFaroWithin(
  farosOrStory,
  pos,
  radius = FARO_PULSE_RADIUS,
) {
  return findFaroWithin(farosOrStory, pos, radius);
}

/** Candidatos de viaje rápido: todos los Faros encendidos menos el de origen. */
export function faroCandidates(farosOrStory, origin = null) {
  return faroList(farosOrStory).filter(
    (f) => f && (!origin || !same(f, origin)),
  );
}

/** Acumula pulso en un Faro con el tiempo (0..100). Devuelve el nuevo valor. */
export function advanceFaroPulse(faro, dt) {
  if (!faro) return 0;
  const cur = Number.isFinite(+faro.pulso) ? +faro.pulso : 0;
  faro.pulso = Math.max(
    0,
    Math.min(FARO_PULSE_MAX, cur + Math.max(0, dt) * FARO_PULSE_RATE),
  );
  return faro.pulso;
}

/**
 * Elige el punto de reaparición.
 * - Faros encendidos y anclaje de cuerda (si moriste atado): el más cercano a la muerte;
 *   en empate gana el Faro (la cuerda solo si está más cerca).
 * - Si no hay ninguno: la cama, y si no, el inicio.
 * Devuelve { x, y, z, kind: "faro"|"cuerda"|"cama"|"inicio" }.
 */
export function chooseRespawn({
  start,
  faros = [],
  bed = null,
  rope = null,
  death = null,
} = {}) {
  const origin = start ?? { x: 0, y: 0, z: 0 };
  const target = death ?? { x: 0, y: 0, z: 0 };
  let best = null,
    bestD = Infinity;
  for (const f of faroList(faros)) {
    if (!f) continue;
    const d = Math.hypot(f.x - target.x, f.y - target.y, f.z - target.z);
    if (d < bestD) {
      bestD = d;
      best = { x: f.x + 0.5, y: f.y + 1, z: f.z + 0.5, kind: "faro" };
    }
  }
  if (rope) {
    const d = Math.hypot(
      rope.x - target.x,
      rope.y - target.y,
      rope.z - target.z,
    );
    if (d < bestD) {
      bestD = d;
      best = {
        x: rope.x + 0.5,
        y: rope.y + 1,
        z: rope.z + 0.5,
        kind: "cuerda",
      };
    }
  }
  if (best) return best;
  if (bed) return { x: bed.x + 0.5, y: bed.y, z: bed.z + 0.5, kind: "cama" };
  return { x: origin.x, y: origin.y, z: origin.z, kind: "inicio" };
}
