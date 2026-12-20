// Faros: nodos de reaparición, comodidades y elección de punto de reaparición.
// Lógica pura (sin DOM ni Three.js).
import { getBlock } from "../blocks/BlockRegistry.js";

export const FARO_COMFORT_RADIUS = 8;
export const FARO_COMFORT_TOTAL = 5;
export const FARO_LIGHT_NEEDED = 4;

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

const same = (a, b) => a.x === b.x && a.y === b.y && a.z === b.z;

export function addFaro(story, pos) {
  const p = { x: pos.x, y: pos.y, z: pos.z };
  if (!story.faros.some((f) => same(f, p))) story.faros.push(p);
  return p;
}

export function removeFaro(story, pos) {
  const i = story.faros.findIndex((f) => same(f, pos));
  if (i < 0) return false;
  story.faros.splice(i, 1);
  return true;
}

export function nearestFaro(story, pos) {
  let best = null,
    bestD = Infinity;
  for (const f of story.faros ?? []) {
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
}) {
  const target = death ?? { x: 0, y: 0, z: 0 };
  let best = null,
    bestD = Infinity;
  for (const f of faros) {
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
  return { x: start.x, y: start.y, z: start.z, kind: "inicio" };
}
