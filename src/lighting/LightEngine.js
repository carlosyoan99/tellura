// Motor de iluminación por voxels: luz del cielo y luz de bloques.
// Formato por celda: nibble alto = sky (0..15), nibble bajo = block (0..15).
import { WORLD_HEIGHT as H } from "../config.js";
import { getBlock } from "../blocks/BlockRegistry.js";

const DIRS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

const skyOf = (v) => v >> 4;
const blkOf = (v) => v & 15;
const withSky = (v, s) => (v & 15) | (s << 4);
const withBlk = (v, b) => (v & 0xf0) | b;

/** Propagación global a través de chunks cargados. seeds = [x,y,z,x,y,z,...] */
export function propagateLight(world, seeds) {
  let head = 0;
  while (head < seeds.length) {
    const x = seeds[head++],
      y = seeds[head++],
      z = seeds[head++];
    if (y < 0 || y >= H) continue;
    const chunk = world.getChunkAt(x >> 4, z >> 4);
    if (!chunk) continue;
    const li = (y << 8) | ((z & 15) << 4) | (x & 15);
    const v = chunk.light[li];
    const sky = v >> 4;
    const blk = v & 15;
    if (sky === 0 && blk === 0) continue;
    for (let d = 0; d < 6; d++) {
      const nx = x + DIRS[d][0],
        ny = y + DIRS[d][1],
        nz = z + DIRS[d][2];
      if (ny < 0 || ny >= H) continue;
      const nchunk = world.getChunkAt(nx >> 4, nz >> 4);
      if (!nchunk) continue;
      const nli = (ny << 8) | ((nz & 15) << 4) | (nx & 15);
      const nid = nchunk.blocks[nli];
      const def = getBlock(nid);
      const op = def.lightOpacity;
      if (op >= 15) continue;
      const nv = nchunk.light[nli];
      let changed = false;
      if (sky > 0) {
        const ns = sky - Math.max(1, op);
        if (ns > nv >> 4) {
          nchunk.light[nli] = withSky(nv, ns);
          world.markChunkDirty(nchunk);
          changed = true;
        }
      }
      if (blk > 0) {
        const nb = blk - Math.max(1, def.opaque ? 15 : 1);
        if (nb > (nv & 15)) {
          nchunk.light[nli] = withBlk(nchunk.light[nli], nb);
          world.markChunkDirty(nchunk);
          changed = true;
        }
      }
      if (changed) seeds.push(nx, ny, nz);
    }
  }
}

/** BFS local dentro de un chunk recién generado (rápido, sin lookups globales). */
function localBfs(chunk) {
  const { blocks, light } = chunk;
  // Semillas: todas las celdas con luz no nula
  const qx = [],
    qy = [],
    qz = [];
  for (let i = 0; i < light.length; i++) {
    if (light[i] !== 0) {
      const x = i & 15,
        z = (i >> 4) & 15,
        y = i >> 8;
      qx.push(x);
      qy.push(y);
      qz.push(z);
    }
  }
  let head = 0;
  while (head < qx.length) {
    const x = qx[head],
      y = qy[head],
      z = qz[head];
    head++;
    const i = (y << 8) | (z << 4) | x;
    const v = light[i];
    const sky = v >> 4,
      blk = v & 15;
    for (let d = 0; d < 6; d++) {
      const nx = x + DIRS[d][0],
        ny = y + DIRS[d][1],
        nz = z + DIRS[d][2];
      if (nx < 0 || nx > 15 || nz < 0 || nz > 15 || ny < 0 || ny >= H) continue;
      const ni = (ny << 8) | (nz << 4) | nx;
      const nid = blocks[ni];
      const def = getBlock(nid);
      const op = def.lightOpacity;
      if (op >= 15) continue;
      const nv = light[ni];
      let changed = false;
      if (sky > 0) {
        const ns = sky - Math.max(1, op);
        if (ns > nv >> 4) {
          light[ni] = withSky(nv, ns);
          changed = true;
        }
      }
      if (blk > 0) {
        const nb = blk - Math.max(1, def.opaque ? 15 : 1);
        if (nb > (nv & 15)) {
          light[ni] = withBlk(light[ni], nb);
          changed = true;
        }
      }
      if (changed) {
        qx.push(nx);
        qy.push(ny);
        qz.push(nz);
      }
    }
  }
}

/** Calcula la luz de un chunk desde cero y la propaga a los vecinos cargados. */
export function computeChunkLight(world, chunk) {
  const { blocks, light } = chunk;
  chunk.light = light || new Uint8Array(blocks.length);
  light.fill(0);

  // 1. Luz del cielo por columna
  for (let z = 0; z < 16; z++) {
    for (let x = 0; x < 16; x++) {
      let l = 15;
      for (let y = H - 1; y >= 0; y--) {
        const i = (y << 8) | (z << 4) | x;
        const def = getBlock(blocks[i]);
        const op = def.lightOpacity;
        if (op > 0) l = Math.max(0, l - op);
        if (l > 0) light[i] = l << 4;
        if (l === 0) break; // todo lo que queda debajo es 0
      }
    }
  }

  // 2. Emisores de luz de bloque
  for (let i = 0; i < blocks.length; i++) {
    const def = getBlock(blocks[i]);
    if (def.light > 0) light[i] = withBlk(light[i], def.light);
  }

  // 3. BFS local
  localBfs(chunk);

  // 4. Propagar a/desde vecinos cargados
  const baseX = chunk.cx * 16,
    baseZ = chunk.cz * 16;
  const seeds = [];
  for (let i = 0; i < light.length; i++) {
    if (light[i] !== 0)
      seeds.push(baseX + (i & 15), i >> 8, baseZ + ((i >> 4) & 15));
  }
  // Bordes de vecinos cargados (para que su luz entre en este chunk)
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dz === 0) continue;
      const n = world.getChunkAt(chunk.cx + dx, chunk.cz + dz);
      if (!n) continue;
      // Sólo la franja fronteriza que mira hacia este chunk
      const xs = dx === -1 ? [15] : dx === 1 ? [0] : null;
      const zs = dz === -1 ? [15] : dz === 1 ? [0] : null;
      for (let z = 0; z < 16; z++) {
        for (let x = 0; x < 16; x++) {
          if (xs && !xs.includes(x)) continue;
          if (zs && !zs.includes(z)) continue;
          if (!xs && !zs) continue;
          for (let y = 0; y < H; y++) {
            const i = (y << 8) | (z << 4) | x;
            if (n.light[i] !== 0) seeds.push(n.cx * 16 + x, y, n.cz * 16 + z);
          }
        }
      }
    }
  }
  propagateLight(world, seeds);
  world.markChunkDirty(chunk);
}

/**
 * Recalcula la luz tras cambiar un bloque. Región local de radio 16 con
 * re-siembra del anillo exterior: correcto y acotado en coste.
 */
export function relightAfterChange(world, wx, wy, wz) {
  const R = 16;
  const x0 = wx - R,
    x1 = wx + R;
  const z0 = wz - R,
    z1 = wz + R;
  const y0 = Math.max(0, wy - R),
    y1 = Math.min(H - 1, wy + R);
  const sx = x1 - x0 + 1,
    sz = z1 - z0 + 1;
  const oldSky = new Uint8Array(sx * sz * H);

  // 1. Guardar sky antiguo de las columnas y ponerlo a cero
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      const chunk = world.getChunkAt(x >> 4, z >> 4);
      if (!chunk) continue;
      const lx = x & 15,
        lz = z & 15;
      const col = ((z - z0) * sx + (x - x0)) * H;
      for (let y = 0; y < H; y++) {
        const i = (y << 8) | (lz << 4) | lx;
        oldSky[col + y] = chunk.light[i] >> 4;
        chunk.light[i] &= 15;
      }
      // 2. Recalcular columna de cielo
      let l = 15;
      for (let y = H - 1; y >= 0; y--) {
        const i = (y << 8) | (lz << 4) | lx;
        const def = getBlock(chunk.blocks[i]);
        const op = def.lightOpacity;
        if (op > 0) l = Math.max(0, l - op);
        if (l > 0) chunk.light[i] |= l << 4;
        if (l === 0) break;
      }
    }
  }

  // 3. Poner a cero blocklight en la caja y sembrar emisores
  const seeds = [];
  for (let y = y0; y <= y1; y++) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const chunk = world.getChunkAt(x >> 4, z >> 4);
        if (!chunk) continue;
        const i = (y << 8) | ((z & 15) << 4) | (x & 15);
        chunk.light[i] &= 0xf0;
        const def = getBlock(chunk.blocks[i]);
        if (def.light > 0) {
          chunk.light[i] = withBlk(chunk.light[i], def.light);
          seeds.push(x, y, z);
        }
      }
    }
  }

  // 4. Semillas de sky: celdas cuyo sky cambió
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      const chunk = world.getChunkAt(x >> 4, z >> 4);
      if (!chunk) continue;
      const lx = x & 15,
        lz = z & 15;
      const col = ((z - z0) * sx + (x - x0)) * H;
      for (let y = 0; y < H; y++) {
        const i = (y << 8) | (lz << 4) | lx;
        const ns = chunk.light[i] >> 4;
        if (ns !== oldSky[col + y] && ns > 0) {
          seeds.push(x, y, z);
          world.markChunkDirty(chunk);
        }
      }
    }
  }

  // 5. Semillas del anillo exterior (sky en columnas vecinas, blocklight en la cáscara)
  for (let z = z0 - 1; z <= z1 + 1; z++) {
    for (let x = x0 - 1; x <= x1 + 1; x++) {
      const chunk = world.getChunkAt(x >> 4, z >> 4);
      if (!chunk) continue;
      const lx = x & 15,
        lz = z & 15;
      const isBorderCol =
        x === x0 - 1 || x === x1 + 1 || z === z0 - 1 || z === z1 + 1;
      if (isBorderCol) {
        for (let y = 0; y < H; y++) {
          const i = (y << 8) | (lz << 4) | lx;
          if (chunk.light[i] >> 4 > 0) seeds.push(x, y, z);
        }
      }
      const isBorderY = true;
      for (let y = y0 - 1; y <= y1 + 1; y++) {
        if (y < 0 || y >= H) continue;
        if (!isBorderCol && y !== y0 - 1 && y !== y1 + 1) continue;
        const i = (y << 8) | (lz << 4) | lx;
        if ((chunk.light[i] & 15) > 0) seeds.push(x, y, z);
      }
    }
  }

  propagateLight(world, seeds);
}
