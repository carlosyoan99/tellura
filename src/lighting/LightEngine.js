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

function ensureLightQueue(world) {
  if (!world._lightQueue) {
    world._lightQueue = { c: [], x: [], y: [], z: [], head: 0 };
  }
  return world._lightQueue;
}

export function enqueueLight(world, seeds) {
  const q = ensureLightQueue(world);
  for (let i = 0; i < seeds.length; i += 3) {
    const x = seeds[i],
      y = seeds[i + 1],
      z = seeds[i + 2];
    if (y < 0 || y >= H) continue;
    const c = world.getChunkAt(x >> 4, z >> 4);
    if (!c) continue;
    q.c.push(c);
    q.x.push(x & 15);
    q.y.push(y);
    q.z.push(z & 15);
  }
}

export function drainLightQueue(world, budget = 4000) {
  const q = world._lightQueue;
  if (!q) return 0;
  let steps = 0;
  const dirty = new Set();
  while (q.head < q.c.length && steps < budget) {
    const chunk = q.c[q.head],
      lx = q.x[q.head],
      y = q.y[q.head],
      lz = q.z[q.head];
    q.head++;
    steps++;
    const li = (y << 8) | (lz << 4) | lx;
    const v = chunk.light[li];
    const sky = v >> 4;
    const blk = v & 15;
    if (sky === 0 && blk === 0) continue;
    for (let d = 0; d < 6; d++) {
      const ny = y + DIRS[d][1];
      if (ny < 0 || ny >= H) continue;
      let nlx = lx + DIRS[d][0],
        nlz = lz + DIRS[d][2];
      let nchunk = chunk;
      if (nlx < 0 || nlx > 15 || nlz < 0 || nlz > 15) {
        const ncx = chunk.cx + (nlx < 0 ? -1 : nlx > 15 ? 1 : 0);
        const ncz = chunk.cz + (nlz < 0 ? -1 : nlz > 15 ? 1 : 0);
        nchunk = world.getChunkAt(ncx, ncz);
        if (!nchunk) continue;
        nlx = (nlx + 16) & 15;
        nlz = (nlz + 16) & 15;
      }
      const nli = (ny << 8) | (nlz << 4) | nlx;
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
          dirty.add(nchunk);
          changed = true;
        }
      }
      if (blk > 0) {
        const nb = blk - Math.max(1, def.opaque ? 15 : 1);
        if (nb > (nv & 15)) {
          nchunk.light[nli] = withBlk(nchunk.light[nli], nb);
          dirty.add(nchunk);
          changed = true;
        }
      }
      if (changed) {
        q.c.push(nchunk);
        q.x.push(nlx);
        q.y.push(ny);
        q.z.push(nlz);
      }
    }
  }
  for (const c of dirty) world.markChunkDirty(c);
  if (q.head > 1024 && q.head > q.c.length / 2) {
    q.c = q.c.slice(q.head);
    q.x = q.x.slice(q.head);
    q.y = q.y.slice(q.head);
    q.z = q.z.slice(q.head);
    q.head = 0;
  }
  return q.c.length - q.head;
}

/** Propagación global a través de chunks cargados. seeds = [x,y,z,x,y,z,...] */
export function propagateLight(world, seeds, budget = Infinity) {
  enqueueLight(world, seeds);
  if (budget === Infinity) {
    // Drenaje completo síncrono (comportamiento anterior).
    while (drainLightQueue(world, 1_000_000) > 0) {}
  } else {
    drainLightQueue(world, budget);
  }
}

/** BFS local dentro de un chunk recién generado (rápido, sin lookups globales). */
function localBfs(chunk, qx, qy, qz) {
  const { blocks, light } = chunk;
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
    if (sky === 0 && blk === 0) continue;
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

/** Calcula la luz local de un chunk (cielo, emisores y BFS interno).
 *  No toca vecinos: apta para ejecutarse en el worker de chunks. */
export function computeLocalLight(blocks) {
  const light = new Uint8Array(blocks.length);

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

  // 2. Emisores de luz de bloque y semillas de BFS local
  const qx = [],
    qy = [],
    qz = [];
  for (let i = 0; i < blocks.length; i++) {
    const def = getBlock(blocks[i]);
    if (def.light > 0) {
      light[i] = withBlk(light[i], def.light);
      qx.push(i & 15);
      qy.push(i >> 8);
      qz.push((i >> 4) & 15);
    }
  }

  // 3. Sembrar solo los bordes donde la luz del cielo puede difundirse
  //    lateralmente (diferencia > 1); el resto de columnas ya es uniforme.
  for (let z = 0; z < 16; z++) {
    for (let x = 0; x < 16; x++) {
      if (x < 15) {
        for (let y = 0; y < H; y++) {
          const i = (y << 8) | (z << 4) | x;
          const a = light[i] >> 4,
            b = light[i + 1] >> 4;
          if (a > b + 1) {
            qx.push(x);
            qy.push(y);
            qz.push(z);
          } else if (b > a + 1) {
            qx.push(x + 1);
            qy.push(y);
            qz.push(z);
          }
        }
      }
      if (z < 15) {
        for (let y = 0; y < H; y++) {
          const i = (y << 8) | (z << 4) | x;
          const a = light[i] >> 4,
            b = light[i + 16] >> 4;
          if (a > b + 1) {
            qx.push(x);
            qy.push(y);
            qz.push(z);
          } else if (b > a + 1) {
            qx.push(x);
            qy.push(y);
            qz.push(z + 1);
          }
        }
      }
    }
  }

  localBfs({ blocks, light }, qx, qy, qz);
  return light;
}

/** Empuja la luz del chunk contra sus vecinos cargados (intercambio de bordes). */
export function propagateChunkBorders(world, chunk, budget = Infinity) {
  const { light } = chunk;
  const baseX = chunk.cx * 16,
    baseZ = chunk.cz * 16;
  const seeds = [];
  const sides = [
    [1, 0, 15],
    [-1, 0, 0],
    [0, 1, 15],
    [0, -1, 0],
  ];
  for (const [dx, dz, edge] of sides) {
    const n = world.getChunkAt(chunk.cx + dx, chunk.cz + dz);
    if (!n) continue;
    for (let t = 0; t < 16; t++) {
      const x = dx === 0 ? t : edge,
        z = dz === 0 ? t : edge;
      const nlx = dx === 1 ? 0 : dx === -1 ? 15 : x;
      const nlz = dz === 1 ? 0 : dz === -1 ? 15 : z;
      const ox = baseX + x,
        oz = baseZ + z;
      const nwx = n.cx * 16 + nlx,
        nwz = n.cz * 16 + nlz;
      for (let y = 0; y < H; y++) {
        const i = (y << 8) | (z << 4) | x;
        const ni = (y << 8) | (nlz << 4) | nlx;
        // Un bloque opaco no deja pasar luz: no hace falta sembrar el par.
        if (getBlock(n.blocks[ni]).lightOpacity >= 15) continue;
        const lv = light[i],
          nv = n.light[ni];
        // Solo sembrar si la diferencia supera la pérdida mínima de 1.
        const aSky = lv >> 4,
          bSky = nv >> 4;
        if (aSky > bSky + 1) seeds.push(ox, y, oz);
        else if (bSky > aSky + 1) seeds.push(nwx, y, nwz);
        const aBlk = lv & 15,
          bBlk = nv & 15;
        if (aBlk > bBlk + 1) seeds.push(ox, y, oz);
        else if (bBlk > aBlk + 1) seeds.push(nwx, y, nwz);
      }
    }
  }
  propagateLight(world, seeds, budget);
  world.markChunkDirty(chunk);
}

/** Calcula la luz de un chunk desde cero y la propaga a los vecinos cargados. */
export function computeChunkLight(world, chunk) {
  const light = computeLocalLight(chunk.blocks);
  if (chunk.light && chunk.light.length === light.length)
    chunk.light.set(light);
  else chunk.light = light;
  propagateChunkBorders(world, chunk);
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
