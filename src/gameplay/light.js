// Luz portátil y fuentes cercanas: lógica pura compartida por Game y criaturas.
import { getBlock } from "../blocks/BlockRegistry.js";
import { WORLD_HEIGHT } from "../config.js";

/** ¿Hay algún bloque que emita luz (antorcha, Faro, etc.) en el cubo de radio dado? */
export function hasNearbyLight(world, pos, radius = 6) {
  const r = Math.max(0, Math.floor(radius));
  const x0 = Math.floor(pos.x) - r,
    x1 = Math.floor(pos.x) + r;
  const y0 = Math.max(0, Math.floor(pos.y) - r),
    y1 = Math.min(WORLD_HEIGHT - 1, Math.floor(pos.y) + r);
  const z0 = Math.floor(pos.z) - r,
    z1 = Math.floor(pos.z) + r;
  for (let y = y0; y <= y1; y++)
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const def = getBlock(world.getBlock(x, y, z));
        if (def?.light > 0) return true;
      }
  return false;
}

/** Luz (0..15) que aporta un objeto sostenido en la mano (antorcha, farol…). */
export function heldLightOf(item) {
  const v = Number(item?.heldLight) || 0;
  return Math.max(0, Math.min(15, Math.round(v)));
}

/**
 * Luz efectiva para la penumbra a partir de la luz cruda del mundo
 * (nibble alto cielo, bajo bloque), la luz del día y la luz en mano.
 * Bajo cielo abierto de noche nunca baja del umbral seguro (4).
 */
export function survivalLight(raw, daylight = 1, held = 0) {
  const v = raw | 0;
  const block = v & 15;
  const skyRaw = v >> 4;
  const day = Math.max(0.15, Math.min(1, Number(daylight) || 1));
  let sky = Math.round(skyRaw * day);
  if (skyRaw >= 10) sky = Math.max(sky, 4);
  const h = Math.max(0, Math.min(15, Math.round(Number(held) || 0)));
  return Math.max(block, sky, h);
}
