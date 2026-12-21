// Mesher de chunks: genera geometría (posiciones, UV, luz, tinte, índices)
// para las capas sólida (alpha-cutout) y de agua (transparente).
// Módulo puro: se usa igual en el worker y en el hilo principal.
import { CHUNK_SIZE, WORLD_HEIGHT as H } from "../config.js";
import { getBlock, faceTexture } from "../blocks/BlockRegistry.js";
import {
  tileUV,
  TILE_PX,
  ATLAS_PX,
  tileIndex,
} from "../textures/TextureList.js";
import { biomes } from "../world/biomes.js";
import { liquidInfo, liquidSurfaceHeight } from "../gameplay/fluids.js";

const CS = CHUNK_SIZE;

// Caras del cubo: orden de vértices CCW visto desde fuera.
const FACES = [
  {
    face: "east",
    dir: [1, 0, 0],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.82,
  },
  {
    face: "west",
    dir: [-1, 0, 0],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.82,
  },
  {
    face: "top",
    dir: [0, 1, 0],
    corners: [
      [0, 1, 0],
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
    ],
    uvs: [
      [0, 1],
      [0, 0],
      [1, 0],
      [1, 1],
    ],
    shade: 1.0,
  },
  {
    face: "bottom",
    dir: [0, -1, 0],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.55,
  },
  {
    face: "south",
    dir: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.72,
  },
  {
    face: "north",
    dir: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.72,
  },
];

const AO_LEVELS = [0.5, 0.68, 0.84, 1.0];

class Builder {
  constructor() {
    this.pos = [];
    this.uv = [];
    this.alt = []; // aLight: sky, block, shade
    this.tint = [];
    this.norm = [];
    this.idx = [];
    this.count = 0;
  }

  vertex(x, y, z, u, v, sky, blk, shade, tr, tg, tb, nx = 0, ny = 1, nz = 0) {
    this.pos.push(x, y, z);
    this.uv.push(u, v);
    this.alt.push(sky, blk, shade);
    this.tint.push(tr, tg, tb);
    this.norm.push(nx, ny, nz);
    return this.count++;
  }

  quad(a, b, c, d, flip) {
    if (flip) this.idx.push(b, c, d, b, d, a);
    else this.idx.push(a, b, c, a, c, d);
  }

  finish() {
    return {
      positions: new Float32Array(this.pos),
      uvs: new Float32Array(this.uv),
      light: new Float32Array(this.alt),
      tint: new Float32Array(this.tint),
      normals: new Float32Array(this.norm),
      indices: new Uint32Array(this.idx),
      vertexCount: this.count,
    };
  }
}

const TINT_WHITE = [1, 1, 1];

export function meshChunk(data) {
  const { blocks, light, biomes: chunkBiomes, neighbors } = data;
  const nBlocks = neighbors.blocks;
  const nLights = neighbors.light;

  const blockAt = (x, y, z) => {
    if (y < 0) return -1; // sólido fuera del mundo
    if (y >= H) return 0;
    const dx = x >> 4,
      dz = z >> 4;
    if (dx === 0 && dz === 0)
      return blocks[(y << 8) | ((z & 15) << 4) | (x & 15)];
    const nb = nBlocks[dx + 1 + (dz + 1) * 3];
    if (!nb) return -1;
    return nb[(y << 8) | ((z & 15) << 4) | (x & 15)];
  };

  const lightAt = (x, y, z) => {
    if (y < 0) return 0;
    if (y >= H) return 0xf0;
    const dx = x >> 4,
      dz = z >> 4;
    if (dx === 0 && dz === 0)
      return light[(y << 8) | ((z & 15) << 4) | (x & 15)];
    const nl = nLights[dx + 1 + (dz + 1) * 3];
    if (!nl) return 0xf0;
    return nl[(y << 8) | ((z & 15) << 4) | (x & 15)];
  };

  // -1 (desconocido) se considera opaco para no dibujar caras al vacío
  const opaqueAt = (x, y, z) => {
    const id = blockAt(x, y, z);
    if (id < 0) return true;
    return getBlock(id).opaque;
  };

  const solid = new Builder();
  const water = new Builder();

  for (let y = 0; y < H; y++) {
    for (let z = 0; z < CS; z++) {
      for (let x = 0; x < CS; x++) {
        const id = blocks[(y << 8) | (z << 4) | x];
        if (id === 0) continue;
        const def = getBlock(id);
        const render = def.render;

        if (render === "cross") {
          emitCross(solid, def, x, y, z, lightAt, chunkBiomes);
          continue;
        }
        if (render === "liquid") {
          emitLiquid(
            def,
            id,
            x,
            y,
            z,
            solid,
            water,
            blockAt,
            lightAt,
            opaqueAt,
          );
          continue;
        }

        // Cubo (opaco o translúcido tipo cristal/hojas/hielo)
        for (let f = 0; f < 6; f++) {
          const F = FACES[f];
          const nx = x + F.dir[0],
            ny = y + F.dir[1],
            nz = z + F.dir[2];
          if (ny < 0) continue; // nunca se ve la cara inferior del mundo
          const nid = blockAt(nx, ny, nz);
          let show;
          if (nid === 0) show = true;
          else if (nid < 0) show = false;
          else {
            const ndef = getBlock(nid);
            if (ndef.opaque) show = false;
            else if (ndef.render === "liquid") show = true;
            else if (nid === id)
              show = false; // cristal/hojas contiguas
            else show = true;
          }
          if (!show) continue;

          const texName = faceTexture(def, F.face);
          const [u0, v0, u1, v1] = tileUV(texName);
          // margen: uv en el borde exacto del tile
          let tint = TINT_WHITE;
          if (def.tint && texName !== "grass_side") {
            const b =
              biomes[chunkBiomes ? chunkBiomes[(z << 4) | x] : 0] ?? biomes[2];
            tint = def.tint === "foliage" ? b.foliage : b.grass;
          }

          const verts = [];
          const ao = [];
          for (let c = 0; c < 4; c++) {
            const cx = F.corners[c][0],
              cy = F.corners[c][1],
              cz = F.corners[c][2];
            const px = x + cx,
              py = y + cy,
              pz = z + cz;
            const u = F.uvs[c][0] ? u1 : u0;
            const v = F.uvs[c][1] ? v1 : v0;

            // Muestras de luz/AO en la capa frontal
            const dir = F.dir;
            const axis = dir[0] !== 0 ? 0 : dir[1] !== 0 ? 1 : 2;
            const ta = axis === 0 ? 1 : 0;
            const tb = axis === 2 ? 1 : 2;
            // offsets tangentes hacia la esquina
            const offA = [0, 0, 0];
            const offB = [0, 0, 0];
            offA[ta] = F.corners[c][ta] === 1 ? 1 : -1;
            offB[tb] = F.corners[c][tb] === 1 ? 1 : -1;
            const fx = nx,
              fy = ny,
              fz = nz;
            const s1x = fx + offA[0],
              s1y = fy + offA[1],
              s1z = fz + offA[2];
            const s2x = fx + offB[0],
              s2y = fy + offB[1],
              s2z = fz + offB[2];
            const scx = fx + offA[0] + offB[0],
              scy = fy + offA[1] + offB[1],
              scz = fz + offA[2] + offB[2];

            const o1 = opaqueAt(s1x, s1y, s1z) ? 1 : 0;
            const o2 = opaqueAt(s2x, s2y, s2z) ? 1 : 0;
            const o3 = opaqueAt(scx, scy, scz) ? 1 : 0;
            const aoLevel = o1 && o2 ? 0 : 3 - (o1 + o2 + o3);
            ao.push(aoLevel);

            let sumSky = 0,
              sumBlk = 0,
              cnt = 0;
            const addSample = (sx, sy, sz) => {
              if (opaqueAt(sx, sy, sz)) return;
              const lv = lightAt(sx, sy, sz);
              sumSky += lv >> 4;
              sumBlk += lv & 15;
              cnt++;
            };
            addSample(fx, fy, fz);
            addSample(s1x, s1y, s1z);
            addSample(s2x, s2y, s2z);
            addSample(scx, scy, scz);
            if (cnt === 0) {
              const lv = lightAt(fx, fy, fz);
              sumSky = lv >> 4;
              sumBlk = lv & 15;
              cnt = 1;
            }
            const sky = sumSky / cnt / 15;
            const blk = sumBlk / cnt / 15;
            const shade = F.shade * AO_LEVELS[aoLevel];
            verts.push([px, py, pz, u, v, sky, blk, shade]);
          }

          // Añadir quad; voltear diagonal si mejora el AO
          const base = [];
          for (let c = 0; c < 4; c++) {
            const vv = verts[c];
            base.push(
              solid.vertex(
                vv[0],
                vv[1],
                vv[2],
                vv[3],
                vv[4],
                vv[5],
                vv[6],
                vv[7],
                tint[0],
                tint[1],
                tint[2],
                F.dir[0],
                F.dir[1],
                F.dir[2],
              ),
            );
          }
          const flip = ao[0] + ao[2] < ao[1] + ao[3];
          solid.quad(base[0], base[1], base[2], base[3], flip);
        }
      }
    }
  }

  return { solid: solid.finish(), water: water.finish() };
}

function emitCross(builder, def, x, y, z, lightAt, chunkBiomes) {
  const texName = def.textures.all ?? def.textures.side;
  const [u0, v0, u1, v1] = tileUV(texName);
  const lv = lightAt(x, y, z);
  const sky = (lv >> 4) / 15;
  const blk = (lv & 15) / 15;
  let tint = TINT_WHITE;
  if (def.tint) {
    const b = biomes[chunkBiomes ? chunkBiomes[(z << 4) | x] : 0] ?? biomes[2];
    tint = def.tint === "foliage" ? b.foliage : b.grass;
  }
  const lo = 0.15,
    hi = 0.85;
  const planes = [
    { a: [lo, 0, lo], b: [hi, 0, hi], c: [hi, 1, hi], d: [lo, 1, lo] },
    { a: [hi, 0, lo], b: [lo, 0, hi], c: [lo, 1, hi], d: [hi, 1, lo] },
  ];
  const shade = 0.95;
  for (const p of planes) {
    for (let side = 0; side < 2; side++) {
      // lado frontal
      const a = builder.vertex(
        x + p.a[0],
        y + p.a[1],
        z + p.a[2],
        u0,
        v0,
        sky,
        blk,
        shade,
        tint[0],
        tint[1],
        tint[2],
        0,
        1,
        0,
      );
      const b = builder.vertex(
        x + p.b[0],
        y + p.b[1],
        z + p.b[2],
        u1,
        v0,
        sky,
        blk,
        shade,
        tint[0],
        tint[1],
        tint[2],
        0,
        1,
        0,
      );
      const c = builder.vertex(
        x + p.c[0],
        y + p.c[1],
        z + p.c[2],
        u1,
        v1,
        sky,
        blk,
        shade,
        tint[0],
        tint[1],
        tint[2],
        0,
        1,
        0,
      );
      const d = builder.vertex(
        x + p.d[0],
        y + p.d[1],
        z + p.d[2],
        u0,
        v1,
        sky,
        blk,
        shade,
        tint[0],
        tint[1],
        tint[2],
        0,
        1,
        0,
      );
      builder.quad(a, b, c, d, false);
      // lado trasero (mismos vértices, orden invertido)
      builder.quad(d, c, b, a, false);
    }
  }
}

function emitLiquid(
  def,
  id,
  x,
  y,
  z,
  solid,
  water,
  blockAt,
  lightAt,
  opaqueAt,
) {
  const info = liquidInfo(id);
  const isWater = info ? info.kind === "water" : def.name === "water";
  const target = isWater ? water : solid;
  const texName = isWater ? "water" : "lava";
  const [u0, v0, u1, v1] = tileUV(texName);
  const lv = lightAt(x, y, z);
  const sky = (lv >> 4) / 15;
  const blk = (lv & 15) / 15;
  const topH = info
    ? Math.max(0.06, liquidSurfaceHeight(info))
    : isWater
      ? 0.875
      : 0.9;
  const kind = info?.kind ?? (isWater ? "water" : "lava");

  const above = blockAt(x, y + 1, z);
  const aboveDef = above > 0 ? getBlock(above) : null;
  const aboveInfo = above > 0 ? liquidInfo(above) : null;
  const aboveSame = !!aboveInfo && aboveInfo.kind === kind;
  const aboveBlocks =
    aboveDef && (aboveSame || (aboveDef.opaque && !aboveInfo));
  const hasTop = !aboveBlocks && y + 1 < H;

  const addV = (px, py, pz, u, v, shade, nx = 0, ny = 1, nz = 0) =>
    target.vertex(px, py, pz, u, v, sky, blk, shade, 1, 1, 1, nx, ny, nz);

  if (hasTop) {
    const q = [
      addV(x, y + topH, z, u0, v1, 1.0),
      addV(x, y + topH, z + 1, u0, v0, 1.0),
      addV(x + 1, y + topH, z + 1, u1, v0, 1.0),
      addV(x + 1, y + topH, z, u1, v1, 1.0),
    ];
    target.quad(q[0], q[1], q[2], q[3], false);
  }

  // Caras laterales: se ajustan a la altura del líquido vecino.
  const sideTop = aboveSame ? 1.0 : topH;
  const sides = [
    {
      dx: 1,
      dz: 0,
      c: [
        [1, 0, 1],
        [1, 0, 0],
        [1, 1, 0],
        [1, 1, 1],
      ],
      shade: 0.85,
    },
    {
      dx: -1,
      dz: 0,
      c: [
        [0, 0, 0],
        [0, 0, 1],
        [0, 1, 1],
        [0, 1, 0],
      ],
      shade: 0.85,
    },
    {
      dx: 0,
      dz: 1,
      c: [
        [0, 0, 1],
        [1, 0, 1],
        [1, 1, 1],
        [0, 1, 1],
      ],
      shade: 0.78,
    },
    {
      dx: 0,
      dz: -1,
      c: [
        [1, 0, 0],
        [0, 0, 0],
        [0, 1, 0],
        [1, 1, 0],
      ],
      shade: 0.78,
    },
  ];
  for (const s of sides) {
    const nid = blockAt(x + s.dx, y, z + s.dz);
    if (nid < 0) continue;
    let bottom = 0;
    let top = sideTop;
    if (nid > 0) {
      const ndef = getBlock(nid);
      const ninfo = liquidInfo(nid);
      if (ninfo && ninfo.kind === kind) {
        const nTop = liquidSurfaceHeight(ninfo);
        if (nTop >= topH - 0.001) continue; // cubierta por el vecino
        bottom = nTop;
        top = topH;
      } else if (ndef.opaque) continue;
      else if (ninfo && ninfo.kind !== kind) {
        // contacto con el otro líquido (se convertirá en sólido)
        top = sideTop;
      }
    }
    if (top - bottom < 0.002) continue;
    const q = [
      addV(
        x + s.c[0][0],
        y + bottom,
        z + s.c[0][2],
        u0,
        v0,
        s.shade,
        s.dx,
        0,
        s.dz,
      ),
      addV(
        x + s.c[1][0],
        y + bottom,
        z + s.c[1][2],
        u1,
        v0,
        s.shade,
        s.dx,
        0,
        s.dz,
      ),
      addV(
        x + s.c[2][0],
        y + top,
        z + s.c[2][2],
        u1,
        v1,
        s.shade,
        s.dx,
        0,
        s.dz,
      ),
      addV(
        x + s.c[3][0],
        y + top,
        z + s.c[3][2],
        u0,
        v1,
        s.shade,
        s.dx,
        0,
        s.dz,
      ),
    ];
    target.quad(q[0], q[1], q[2], q[3], false);
  }

  // Cara inferior
  if (y > 0) {
    const below = blockAt(x, y - 1, z);
    let showBelow = true;
    if (below > 0) {
      const bdef = getBlock(below);
      const binfo = liquidInfo(below);
      if (bdef.opaque || (binfo && binfo.kind === kind)) showBelow = false;
    } else if (below < 0) showBelow = false;
    if (showBelow) {
      const q = [
        addV(x, y, z, u0, v0, 0.6, 0, -1, 0),
        addV(x + 1, y, z, u1, v0, 0.6, 0, -1, 0),
        addV(x + 1, y, z + 1, u1, v1, 0.6, 0, -1, 0),
        addV(x, y, z + 1, u0, v1, 0.6, 0, -1, 0),
      ];
      target.quad(q[0], q[1], q[2], q[3], false);
    }
  }
}

/** Construye el objeto `neighbors` que espera meshChunk desde un world. */
export function gatherNeighbors(world, cx, cz, blocks, light, biomesArr) {
  const nb = new Array(9).fill(null);
  const nl = new Array(9).fill(null);
  const nbi = new Array(9).fill(null);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dz === 0) continue;
      const c = world.getChunkAt(cx + dx, cz + dz);
      const i = dx + 1 + (dz + 1) * 3;
      if (c) {
        nb[i] = c.blocks;
        nl[i] = c.light;
        nbi[i] = c.biomes;
      }
    }
  }
  return { blocks: nb, light: nl, biomes: nbi };
}

export { TILE_PX, ATLAS_PX };
