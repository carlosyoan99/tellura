// Vetas de mineral: posiciones compactas por chunk para Escuchar y la brújula.
// Lógica pura (también la usa el generador en el worker).
import { getBlock } from "../blocks/BlockRegistry.js";

export function isVeinBlock(id) {
  return !!getBlock(id)?.vein;
}

/** Recorre los bloques de un chunk (array Uint8Array indexado (y<<8)|(z<<4)|x). */
export function computeChunkVeins(blocks) {
  const out = [];
  for (let i = 0; i < blocks.length; i++) {
    if (!isVeinBlock(blocks[i])) continue;
    out.push(i & 15, i >> 8, (i >> 4) & 15);
  }
  return new Uint16Array(out);
}

export function addVeinAt(chunk, lx, y, lz) {
  if (!chunk || !(y >= 0 && y <= 0xffff)) return;
  const v = chunk.veins ?? new Uint16Array(0);
  for (let i = 0; i < v.length; i += 3)
    if (v[i] === lx && v[i + 1] === y && v[i + 2] === lz) return;
  const next = new Uint16Array(v.length + 3);
  next.set(v);
  next[v.length] = lx;
  next[v.length + 1] = y;
  next[v.length + 2] = lz;
  chunk.veins = next;
}

export function removeVeinAt(chunk, lx, y, lz) {
  if (!chunk?.veins?.length) return;
  const v = chunk.veins;
  const out = [];
  for (let i = 0; i < v.length; i += 3) {
    if (v[i] === lx && v[i + 1] === y && v[i + 2] === lz) continue;
    out.push(v[i], v[i + 1], v[i + 2]);
  }
  chunk.veins = new Uint16Array(out);
}

/** Actualiza la lista de vetas de un chunk al cambiar un bloque. */
export function updateChunkVein(chunk, lx, y, lz, wasVein, isVein) {
  if (wasVein && !isVein) removeVeinAt(chunk, lx, y, lz);
  else if (!wasVein && isVein) addVeinAt(chunk, lx, y, lz);
}

const GROW_DIRS = [
  [0, 1, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
  [0, -1, 0],
];

/**
 * Espora al morir: busca la veta más cercana a ≤ `radius` y la hace crecer en
 * un bloque de piedra adyacente. Devuelve { vein, added, id } o null.
 */
export function fertilizeNearestVein(world, pos, radius = 8) {
  const near = nearVeins(world, pos.x, pos.y, pos.z, radius, 12);
  for (const v of near) {
    const id = world.getBlock(v.x, v.y, v.z);
    if (!isVeinBlock(id)) continue;
    for (const [dx, dy, dz] of GROW_DIRS) {
      const tx = v.x + dx,
        ty = v.y + dy,
        tz = v.z + dz;
      if (getBlock(world.getBlock(tx, ty, tz))?.name !== "stone") continue;
      world.setBlock(tx, ty, tz, id);
      const c = world.getChunkAt(Math.floor(tx / 16), Math.floor(tz / 16));
      if (c) updateChunkVein(c, tx & 15, ty, tz & 15, false, true);
      return {
        vein: { x: v.x, y: v.y, z: v.z },
        added: { x: tx, y: ty, z: tz },
        id,
      };
    }
  }
  return null;
}

/**
 * Vetas cargadas a ≤ `radius` bloques de (px,py,pz), ordenadas por distancia.
 * Máximo `max` posiciones. Cada elemento: { x, y, z, dist }.
 */
export function nearVeins(world, px, py, pz, radius = 24, max = 200) {
  const r2 = radius * radius;
  const out = [];
  const pcx = Math.floor(px / 16),
    pcz = Math.floor(pz / 16);
  const cRad = Math.ceil(radius / 16) + 1;
  for (let cz = pcz - cRad; cz <= pcz + cRad; cz++) {
    for (let cx = pcx - cRad; cx <= pcx + cRad; cx++) {
      const c = world.getChunkAt(cx, cz);
      if (!c?.veins?.length) continue;
      const bx = cx * 16,
        bz = cz * 16;
      const v = c.veins;
      for (let i = 0; i < v.length; i += 3) {
        const x = bx + v[i],
          y = v[i + 1],
          z = bz + v[i + 2];
        const dx = x + 0.5 - px,
          dy = y + 0.5 - py,
          dz = z + 0.5 - pz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > r2) continue;
        out.push({ x, y, z, dist: Math.sqrt(d2) });
      }
    }
  }
  out.sort((a, b) => a.dist - b.dist);
  return out.length > max ? out.slice(0, max) : out;
}
