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
