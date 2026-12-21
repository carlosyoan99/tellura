// Cuerdas: anclajes con usos, alcance y descenso seguro. Lógica pura (sin DOM/Three.js).
import { getBlock } from "../blocks/BlockRegistry.js";

export const ROPE_LENGTH = 28;
export const ROPE_REACH_XZ = 1.8;
export const ROPE_USES = 20;
export const ROPE_USES_REINFORCED = 40;
export const ROPE_DESCENT_STEP = 2.5;
export const ROPE_SAFE_FALL_SPEED = 3.2;

// Margen vertical sobre el anclaje donde aún se considera "colgado" (pies del jugador).
const ROPE_ATTACH_TOP_SLACK = 1.3;

function toCellCoord(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.floor(n) : null;
}

function floorPos(pos) {
  if (!pos || typeof pos !== "object") return null;
  const x = toCellCoord(pos.x);
  const y = toCellCoord(pos.y);
  const z = toCellCoord(pos.z);
  if (x === null || y === null || z === null) return null;
  return { x, y, z };
}

function sameCell(a, b) {
  return a.x === b.x && a.y === b.y && a.z === b.z;
}

function ropeList(story) {
  return story && Array.isArray(story.ropes) ? story.ropes : null;
}

function normalizeMaxUses(maxUses) {
  const n = Number(maxUses);
  if (!Number.isFinite(n)) return ROPE_USES;
  const floored = Math.floor(n);
  // Preserva el comportamiento previo: 0/valor vacío cae al default, negativos se acotan a 1.
  if (floored === 0) return ROPE_USES;
  return Math.max(1, floored);
}

function ropeAnchorCenterX(rope) {
  return rope.x + 0.5;
}

function ropeAnchorCenterZ(rope) {
  return rope.z + 0.5;
}

function horizontalDistanceSq(rope, pos) {
  const dx = pos.x - ropeAnchorCenterX(rope);
  const dz = pos.z - ropeAnchorCenterZ(rope);
  return dx * dx + dz * dz;
}

/** Añade un anclaje en la celda indicada; si ya existe, lo devuelve (sin cambiar usos). */
export function addRope(story, pos, maxUses = ROPE_USES) {
  const ropes = ropeList(story);
  const p = floorPos(pos);
  if (!ropes || !p) return null;

  const existing = ropes.find((r) => sameCell(r, p));
  if (existing) return existing;

  const max = normalizeMaxUses(maxUses);
  const rope = { ...p, maxUses: max, uses: max };
  ropes.push(rope);
  return rope;
}

export function removeRope(story, pos) {
  const ropes = ropeList(story);
  const p = floorPos(pos);
  if (!ropes || !p) return false;

  const index = ropes.findIndex((r) => sameCell(r, p));
  if (index < 0) return false;
  ropes.splice(index, 1);
  return true;
}

/** ¿Está el jugador (pies en pos) colgado de este anclaje? */
export function isAttached(rope, pos) {
  if (!rope || !pos || typeof pos !== "object") return false;
  const x = Number(pos.x);
  const y = Number(pos.y);
  const z = Number(pos.z);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
    return false;
  }

  const dx = x - ropeAnchorCenterX(rope);
  const dz = z - ropeAnchorCenterZ(rope);
  const withinReach = dx * dx + dz * dz <= ROPE_REACH_XZ * ROPE_REACH_XZ;
  if (!withinReach) return false;

  const top = rope.y + ROPE_ATTACH_TOP_SLACK;
  const bottom = rope.y - ROPE_LENGTH;
  return y <= top && y >= bottom;
}

/** Anclaje activo más cercano en horizontal, o null. */
export function findAttachedRope(story, pos) {
  const ropes = ropeList(story);
  if (!ropes || !pos || typeof pos !== "object") return null;
  const x = Number(pos.x);
  const z = Number(pos.z);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;

  let best = null;
  let bestDistSq = Infinity;

  for (const rope of ropes) {
    if (!isAttached(rope, pos)) continue;
    const distSq = horizontalDistanceSq(rope, { x, z });
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = rope;
    }
  }

  return best;
}

/**
 * Descuenta un descenso del anclaje.
 * Devuelve true si la cuerda se agotó (uses <= 0) y debe retirarse.
 */
export function consumeDescent(rope) {
  if (!rope || typeof rope !== "object") return false;
  const current = Number.isFinite(Number(rope.uses))
    ? Math.floor(Number(rope.uses))
    : 0;
  const next = Math.max(0, current - 1);
  rope.uses = next;
  return next <= 0;
}

/**
 * ¿Se puede colocar un anclaje en (x,y,z)?
 * Requiere un bloque firme justo debajo y una celda libre o reemplazable.
 */
export function canAnchorAt(world, x, y, z) {
  if (!world || typeof world.getBlock !== "function") return false;
  const bx = toCellCoord(x);
  const by = toCellCoord(y);
  const bz = toCellCoord(z);
  if (bx === null || by === null || bz === null) return false;

  const here = getBlock(world.getBlock(bx, by, bz));
  if (!here?.replaceable) return false;

  const below = getBlock(world.getBlock(bx, by - 1, bz));
  // Un bloque "firme" es cualquier bloque sólido con colisión.
  return !!below && below.collision !== false;
}
