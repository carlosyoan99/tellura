// Cuerdas: anclajes con usos, alcance y descenso seguro. Lógica pura.
import { getBlock } from "../blocks/BlockRegistry.js";

export const ROPE_LENGTH = 28;
export const ROPE_REACH_XZ = 1.8;
export const ROPE_USES = 20;
export const ROPE_USES_REINFORCED = 40;
export const ROPE_DESCENT_STEP = 2.5;
export const ROPE_SAFE_FALL_SPEED = 3.2;

const same = (a, b) => a.x === b.x && a.y === b.y && a.z === b.z;
const floorPos = (p) => ({
  x: Math.floor(p.x),
  y: Math.floor(p.y),
  z: Math.floor(p.z),
});

/** Añade un anclaje en la celda indicada; si ya existe, lo devuelve. */
export function addRope(story, pos, maxUses = ROPE_USES) {
  const p = floorPos(pos);
  const existing = story.ropes.find((r) => same(r, p));
  if (existing) return existing;
  const max = Math.max(1, Math.floor(maxUses) || ROPE_USES);
  const r = { ...p, maxUses: max, uses: max };
  story.ropes.push(r);
  return r;
}

export function removeRope(story, pos) {
  const p = floorPos(pos);
  const i = story.ropes.findIndex((r) => same(r, p));
  if (i < 0) return false;
  story.ropes.splice(i, 1);
  return true;
}

/** ¿Está el jugador (pies en pos) colgado de este anclaje? */
export function isAttached(rope, pos) {
  if (!rope) return false;
  const dx = pos.x - (rope.x + 0.5),
    dz = pos.z - (rope.z + 0.5);
  if (dx * dx + dz * dz > ROPE_REACH_XZ * ROPE_REACH_XZ) return false;
  return pos.y <= rope.y + 1.3 && pos.y >= rope.y - ROPE_LENGTH;
}

/** Anclaje activo más cercano en horizontal, o null. */
export function findAttachedRope(story, pos) {
  let best = null,
    bestD = Infinity;
  for (const r of story.ropes ?? []) {
    if (!isAttached(r, pos)) continue;
    const d = Math.hypot(pos.x - (r.x + 0.5), pos.z - (r.z + 0.5));
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

/** Descuenta un descenso del anclaje. Devuelve true si la cuerda se agotó. */
export function consumeDescent(rope) {
  rope.uses = Math.max(0, (rope.uses ?? 0) - 1);
  return rope.uses <= 0;
}

/**
 * ¿Se puede colocar un anclaje en (x,y,z)?
 * Requiere un bloque firme justo debajo y una celda libre o reemplazable.
 */
export function canAnchorAt(world, x, y, z) {
  const here = getBlock(world.getBlock(x, y, z));
  if (!here?.replaceable) return false;
  const below = getBlock(world.getBlock(x, y - 1, z));
  return !!below && below.collision !== false;
}
