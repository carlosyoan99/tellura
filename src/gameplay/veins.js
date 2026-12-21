// Vetas de mineral: posiciones compactas por chunk para Escuchar y la brújula.
// Lógica pura (también la usa el generador en el worker).
import { getBlock } from "../blocks/BlockRegistry.js";
import { hash3, mulberry32 } from "../core/MathUtils.js";

/** Rejilla global de vetas con forma (0.4): celda de 12³ con radio 4. */
export const VEIN_CELL = 12;
export const VEIN_RADIUS = 4;
const VEIN_HALF = VEIN_CELL / 2;
const VEIN_CHANCE = 0.55;
const VEIN_STEPS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

export function veinIdAt(gx, gy, gz) {
  return `${gx},${gy},${gz}`;
}

export function parseVeinId(id) {
  if (typeof id !== "string") return null;
  const m = /^(-?\d+),(-?\d+),(-?\d+)$/.exec(id);
  if (!m) return null;
  const gx = +m[1],
    gy = +m[2],
    gz = +m[3];
  if (![gx, gy, gz].every(Number.isFinite)) return null;
  return { gx, gy, gz };
}

/**
 * Forma determinista de una veta a partir de (semilla, celda global). Devuelve
 * null si esa celda no alberga veta. `cells` son coordenadas de mundo; `root`
 * es el bloque más bajo (desempate por x, z).
 */
export function veinShape(seed, gx, gy, gz) {
  const s = seed >>> 0;
  if (hash3(gx, gy, gz, s ^ 0x51a7e) >= VEIN_CHANCE) return null;
  const rng = mulberry32(
    Math.floor(hash3(gx, gy, gz, s ^ 0x29f31) * 4294967296) >>> 0,
  );
  const length = 5 + Math.floor(rng() * 4);
  const seen = new Set(["0,0,0"]);
  const offsets = [[0, 0, 0]];
  for (let step = 1; step < length; step++) {
    const dirs = VEIN_STEPS.slice();
    for (let i = dirs.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
    }
    let moved = false;
    for (const [dx, dy, dz] of dirs) {
      const ax = offsets[offsets.length - 1][0] + dx;
      const ay = offsets[offsets.length - 1][1] + dy;
      const az = offsets[offsets.length - 1][2] + dz;
      if (
        Math.abs(ax) > VEIN_RADIUS ||
        Math.abs(ay) > VEIN_RADIUS ||
        Math.abs(az) > VEIN_RADIUS
      )
        continue;
      const key = `${ax},${ay},${az}`;
      if (seen.has(key)) continue;
      seen.add(key);
      offsets.push([ax, ay, az]);
      moved = true;
      break;
    }
    if (!moved) break;
  }
  const cx = gx * VEIN_CELL + VEIN_HALF;
  const cy = gy * VEIN_CELL + VEIN_HALF;
  const cz = gz * VEIN_CELL + VEIN_HALF;
  const cells = offsets.map(([dx, dy, dz]) => ({
    x: cx + dx,
    y: cy + dy,
    z: cz + dz,
  }));
  const sorted = cells
    .slice()
    .sort((a, b) => a.y - b.y || a.x - b.x || a.z - b.z);
  return {
    id: veinIdAt(gx, gy, gz),
    gx,
    gy,
    gz,
    cells,
    root: sorted[0],
  };
}

/** Busca la veta con forma que contiene un bloque (o null si no es de veta). */
export function veinForBlock(seed, x, y, z) {
  const gx = Math.floor(x / VEIN_CELL);
  const gy = Math.floor(y / VEIN_CELL);
  const gz = Math.floor(z / VEIN_CELL);
  const shape = veinShape(seed, gx, gy, gz);
  if (!shape) return null;
  const c = shape.cells.find((p) => p.x === x && p.y === y && p.z === z);
  if (!c) return null;
  return {
    shape,
    isRoot: shape.root.x === x && shape.root.y === y && shape.root.z === z,
  };
}

/** Estado de salud/raíz de una veta en el mundo (para el HUD al apuntar). */
export function veinStatusAt(world, seed, x, y, z, blockId, story) {
  const info = veinForBlock(seed, x, y, z);
  if (!info) return null;
  const { shape } = info;
  const state = story?.veins?.[shape.id];
  let remaining = 0;
  for (const c of shape.cells)
    if (world.getBlock(c.x, c.y, c.z) === blockId) remaining++;
  const total = shape.cells.length;
  return {
    id: shape.id,
    isRoot: info.isRoot,
    remaining,
    total,
    ratio: total ? remaining / total : 0,
    dead: !!state?.raizRota || state?.viva === false,
    state: state ?? null,
  };
}

/**
 * Bloques que faltan para que una veta rebrote hasta `targetRatio` de su forma
 * (80 % por defecto; un Faro cercano puede acelerar el rebrote). Nunca rellena
 * la raíz rota (eso lo decide el llamador) ni sustituye bloques que no sean aire.
 * `isLoaded` permite saltar chunks no cargados.
 */
export function planVeinRegrow(
  world,
  seed,
  id,
  blockId,
  isLoaded = () => true,
  targetRatio = 0.8,
) {
  const p = parseVeinId(id);
  if (!p) return [];
  const shape = veinShape(seed, p.gx, p.gy, p.gz);
  if (!shape) return [];
  const ratio = Math.max(0, Math.min(1, Number(targetRatio) || 0.8));
  const target = Math.max(1, Math.ceil(shape.cells.length * ratio));
  let remaining = 0;
  const loaded = new Map();
  for (const c of shape.cells) {
    const ok = isLoaded(c);
    loaded.set(`${c.x},${c.y},${c.z}`, ok);
    if (ok && world.getBlock(c.x, c.y, c.z) === blockId) remaining++;
  }
  if (remaining >= target) return [];
  const ordered = [
    shape.root,
    ...shape.cells.filter(
      (c) =>
        c.x !== shape.root.x || c.y !== shape.root.y || c.z !== shape.root.z,
    ),
  ];
  const add = [];
  for (const c of ordered) {
    if (remaining + add.length >= target) break;
    if (!loaded.get(`${c.x},${c.y},${c.z}`)) continue;
    if (world.getBlock(c.x, c.y, c.z) !== 0) continue;
    add.push({ x: c.x, y: c.y, z: c.z });
  }
  return add;
}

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
