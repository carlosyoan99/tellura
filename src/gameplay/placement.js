// Reglas puras de colocación (sin DOM/Three.js).
import { getBlock } from "../blocks/BlockRegistry.js";

/** Bloques decorativos que necesitan un soporte sólido debajo. */
export function needsSolidSupport(def) {
  return (
    !!def && def.render === "cross" && def.collision === false && !def.liquid
  );
}

/** True si la celda (x,y,z) tiene debajo un bloque sólido que puede sostener decoraciones. */
export function hasSolidSupport(world, x, y, z) {
  const below = getBlock(world.getBlock(x, y - 1, z));
  return !!(
    below &&
    below.solid &&
    !below.replaceable &&
    !below.liquid &&
    below.collision !== false
  );
}

export function canPlaceBlock(world, x, y, z, def) {
  if (!def) return false;
  const target = getBlock(world.getBlock(x, y, z));
  if (!target.replaceable) return false;
  if (needsSolidSupport(def) && !hasSolidSupport(world, x, y, z)) return false;
  return true;
}
