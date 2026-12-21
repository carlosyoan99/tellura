// Mesher de chunks: genera geometría (posiciones, UV, luz, tinte, índices)
// para las capas sólida (alpha-cutout) y de agua (transparente).
// Módulo puro: se usa igual en el worker y en el hilo principal.
import { CHUNK_SIZE, WORLD_HEIGHT as H } from "../config.js";
import { getBlock, faceTexture } from "../blocks/BlockRegistry.js";
import { tileUV, TILE_PX, ATLAS_PX } from "../textures/TextureList.js";
import { biomes } from "../world/biomes.js";
import { liquidInfo, liquidSurfaceHeight } from "../gameplay/fluids.js";

const CS = CHUNK_SIZE;
// Epsilon para evitar fract(entero)==0 en bordes de quads fusionados.
// Mantiene el muestreo dentro del tile sin seam visible.
const UV_EPS = 0.001;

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

// Para cada cara: ¿el eje UV U/V sigue el eje de plano ta(u) o tb(v)?
// uDim/vDim: 'u' => tamaño de merge en ta, 'v' => tamaño de merge en tb.
const FACE_UV_MAP = [
  { uDim: 1, vDim: 0 }, // east:  uvU->tb(wv), uvV->ta(wu)
  { uDim: 1, vDim: 0 }, // west
  { uDim: 0, vDim: 1 }, // top:   uvU->ta(wu), uvV->tb(wv)
  { uDim: 0, vDim: 1 }, // bottom
  { uDim: 0, vDim: 1 }, // south
  { uDim: 0, vDim: 1 }, // north
];

const AO_LEVELS = [0.5, 0.68, 0.84, 1.0];

class Builder {
  constructor() {
    this.pos = [];
    this.uv = []; // coords locales de repetición (0..W, 0..H) en unidades de tile
    this.tile = []; // rect atlas (u0,v0,u1,v1) por vértice
    this.alt = []; // aLight: sky, block, shade
    this.tint = [];
    this.norm = [];
    this.idx = [];
    this.count = 0;
  }

  vertex(
    x,
    y,
    z,
    lu,
    lv,
    u0,
    v0,
    u1,
    v1,
    sky,
    blk,
    shade,
    tr,
    tg,
    tb,
    nx = 0,
    ny = 1,
    nz = 0,
  ) {
    this.pos.push(x, y, z);
    this.uv.push(lu, lv);
    this.tile.push(u0, v0, u1, v1);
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
      tile: new Float32Array(this.tile),
      light: new Float32Array(this.alt),
      tint: new Float32Array(this.tint),
      normals: new Float32Array(this.norm),
      indices: new Uint32Array(this.idx),
      vertexCount: this.count,
    };
  }
}

const TINT_WHITE = [1, 1, 1];

// Scratch reutilizable para greedy meshing (una malla a la vez, hilo único).
const _mask = [];
const _pool = [];
let _poolN = 0;

function _faceRec() {
  if (_poolN < _pool.length) return _pool[_poolN++];
  const o = {
    id: 0,
    tex: "",
    tr: 0,
    tg: 0,
    tb: 0,
    u0: 0,
    v0: 0,
    u1: 0,
    v1: 0,
    // 4 vértices: luz (sky,blk) y AO
    s0: 0,
    b0: 0,
    a0: 0,
    s1: 0,
    b1: 0,
    a1: 0,
    s2: 0,
    b2: 0,
    a2: 0,
    s3: 0,
    b3: 0,
    a3: 0,
    flip: false,
  };
  _pool.push(o);
  _poolN++;
  return o;
}

function _sameFace(a, b) {
  return (
    a.id === b.id &&
    a.tex === b.tex &&
    a.tr === b.tr &&
    a.tg === b.tg &&
    a.tb === b.tb &&
    a.u0 === b.u0 &&
    a.v0 === b.v0 &&
    a.u1 === b.u1 &&
    a.v1 === b.v1 &&
    a.s0 === b.s0 &&
    a.b0 === b.b0 &&
    a.a0 === b.a0 &&
    a.s1 === b.s1 &&
    a.b1 === b.b1 &&
    a.a1 === b.a1 &&
    a.s2 === b.s2 &&
    a.b2 === b.b2 &&
    a.a2 === b.a2 &&
    a.s3 === b.s3 &&
    a.b3 === b.b3 &&
    a.a3 === b.a3
  );
}

function _axisSize(axis) {
  return axis === 1 ? H : CS;
}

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

  // Pase 1: cross y líquidos (sin cambios de comportamiento).
  for (let y = 0; y < H; y++) {
    for (let z = 0; z < CS; z++) {
      for (let x = 0; x < CS; x++) {
        const id = blocks[(y << 8) | (z << 4) | x];
        if (id === 0) continue;
        const def = getBlock(id);
        const render = def.render;
        if (render === "cross") {
          emitCross(solid, def, x, y, z, lightAt, chunkBiomes);
        } else if (render === "liquid") {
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
        }
      }
    }
  }

  // Pase 2: greedy meshing para cubos sólidos/opacos/translúcidos tipo cubo.
  meshCubesGreedy(blocks, chunkBiomes, blockAt, lightAt, opaqueAt, solid);

  return { solid: solid.finish(), water: water.finish() };
}

function meshCubesGreedy(
  blocks,
  chunkBiomes,
  blockAt,
  lightAt,
  opaqueAt,
  solid,
) {
  _poolN = 0;

  for (let fi = 0; fi < 6; fi++) {
    const F = FACES[fi];
    const dir = F.dir;
    const dAxis = dir[0] !== 0 ? 0 : dir[1] !== 0 ? 1 : 2;
    const dSign = dir[dAxis];
    const ta = dAxis === 0 ? 1 : 0;
    const tb = dAxis === 2 ? 1 : 2;
    const uSize = _axisSize(ta);
    const vSize = _axisSize(tb);
    const dSize = _axisSize(dAxis);
    const uvMap = FACE_UV_MAP[fi];
    const planeSize = uSize * vSize;

    for (let d = 0; d < dSize; d++) {
      // Limpiar máscara del plano.
      for (let i = 0; i < planeSize; i++) _mask[i] = null;

      for (let v = 0; v < vSize; v++) {
        for (let u = 0; u < uSize; u++) {
          // Coordenadas del bloque en el chunk (ta/tb son los ejes del plano).
          let x, y, z;
          if (dAxis === 0) {
            x = d;
            y = u;
            z = v;
          } // ta=1(y), tb=2(z)
          else if (dAxis === 1) {
            y = d;
            x = u;
            z = v;
          } // ta=0(x), tb=2(z)
          else {
            z = d;
            x = u;
            y = v;
          } // ta=0(x), tb=1(y)

          const id = blocks[(y << 8) | (z << 4) | x];
          if (id === 0) continue;
          const def = getBlock(id);
          const render = def.render;
          if (render === "cross" || render === "liquid") continue;

          const nx = x + dir[0];
          const ny = y + dir[1];
          const nz = z + dir[2];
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
          const uvRect = tileUV(texName);
          const u0 = uvRect[0],
            v0 = uvRect[1],
            u1 = uvRect[2],
            v1 = uvRect[3];
          let tr = 1,
            tg = 1,
            tbCol = 1;
          if (def.tint && texName !== "grass_side") {
            const b =
              biomes[chunkBiomes ? chunkBiomes[(z << 4) | x] : 0] ?? biomes[2];
            const tint = def.tint === "foliage" ? b.foliage : b.grass;
            tr = tint[0];
            tg = tint[1];
            tbCol = tint[2];
          }

          const rec = _faceRec();
          rec.id = id;
          rec.tex = texName;
          rec.tr = tr;
          rec.tg = tg;
          rec.tb = tbCol;
          rec.u0 = u0;
          rec.v0 = v0;
          rec.u1 = u1;
          rec.v1 = v1;

          // Calcular AO/luz por vértice (mismo orden que F.corners).
          let a0 = 0,
            a1 = 0,
            a2 = 0,
            a3 = 0;
          for (let c = 0; c < 4; c++) {
            const corner = F.corners[c];
            // offsets tangentes hacia la esquina
            const offA0 = corner[ta] === 1 ? 1 : -1;
            const offB0 = corner[tb] === 1 ? 1 : -1;

            let s1x = nx,
              s1y = ny,
              s1z = nz;
            let s2x = nx,
              s2y = ny,
              s2z = nz;
            let scx = nx,
              scy = ny,
              scz = nz;
            if (ta === 0) {
              s1x += offA0;
              scx += offA0;
            } else if (ta === 1) {
              s1y += offA0;
              scy += offA0;
            } else {
              s1z += offA0;
              scz += offA0;
            }
            if (tb === 0) {
              s2x += offB0;
              scx += offB0;
            } else if (tb === 1) {
              s2y += offB0;
              scy += offB0;
            } else {
              s2z += offB0;
              scz += offB0;
            }

            const o1 = opaqueAt(s1x, s1y, s1z) ? 1 : 0;
            const o2 = opaqueAt(s2x, s2y, s2z) ? 1 : 0;
            const o3 = opaqueAt(scx, scy, scz) ? 1 : 0;
            const aoLevel = o1 && o2 ? 0 : 3 - (o1 + o2 + o3);

            let sumSky = 0,
              sumBlk = 0,
              cnt = 0;
            // sample front
            if (!opaqueAt(nx, ny, nz)) {
              const lv2 = lightAt(nx, ny, nz);
              sumSky += lv2 >> 4;
              sumBlk += lv2 & 15;
              cnt++;
            }
            if (!opaqueAt(s1x, s1y, s1z)) {
              const lv2 = lightAt(s1x, s1y, s1z);
              sumSky += lv2 >> 4;
              sumBlk += lv2 & 15;
              cnt++;
            }
            if (!opaqueAt(s2x, s2y, s2z)) {
              const lv2 = lightAt(s2x, s2y, s2z);
              sumSky += lv2 >> 4;
              sumBlk += lv2 & 15;
              cnt++;
            }
            if (!opaqueAt(scx, scy, scz)) {
              const lv2 = lightAt(scx, scy, scz);
              sumSky += lv2 >> 4;
              sumBlk += lv2 & 15;
              cnt++;
            }
            if (cnt === 0) {
              const lv2 = lightAt(nx, ny, nz);
              sumSky = lv2 >> 4;
              sumBlk = lv2 & 15;
              cnt = 1;
            }
            const sky = sumSky / cnt / 15;
            const blk = sumBlk / cnt / 15;

            if (c === 0) {
              rec.s0 = sky;
              rec.b0 = blk;
              rec.a0 = aoLevel;
              a0 = aoLevel;
            } else if (c === 1) {
              rec.s1 = sky;
              rec.b1 = blk;
              rec.a1 = aoLevel;
              a1 = aoLevel;
            } else if (c === 2) {
              rec.s2 = sky;
              rec.b2 = blk;
              rec.a2 = aoLevel;
              a2 = aoLevel;
            } else {
              rec.s3 = sky;
              rec.b3 = blk;
              rec.a3 = aoLevel;
              a3 = aoLevel;
            }
          }
          rec.flip = a0 + a2 < a1 + a3;

          _mask[v * uSize + u] = rec;
        }
      }

      // Greedy merge del plano.
      for (let j = 0; j < vSize; j++) {
        for (let i = 0; i < uSize;) {
          const m = _mask[j * uSize + i];
          if (!m) {
            i++;
            continue;
          }
          let w = 1;
          while (i + w < uSize) {
            const n = _mask[j * uSize + i + w];
            if (!n || !_sameFace(m, n)) break;
            w++;
          }
          let h = 1;
          let grow = true;
          while (j + h < vSize && grow) {
            for (let k = 0; k < w; k++) {
              const n = _mask[(j + h) * uSize + i + k];
              if (!n || !_sameFace(m, n)) {
                grow = false;
                break;
              }
            }
            if (grow) h++;
          }

          emitGreedyQuad(solid, F, uvMap, dAxis, ta, tb, d, i, j, w, h, m);

          for (let dj = 0; dj < h; dj++) {
            const row = (j + dj) * uSize;
            for (let di = 0; di < w; di++) _mask[row + i + di] = null;
          }
          i += w;
        }
      }
    }
  }
}

function emitGreedyQuad(
  solid,
  F,
  uvMap,
  dAxis,
  ta,
  tb,
  d,
  u0p,
  v0p,
  wu,
  wv,
  m,
) {
  // Tamaños de repetición UV según mapeo de la cara.
  const repU = uvMap.uDim === 0 ? wu : wv;
  const repV = uvMap.vDim === 0 ? wu : wv;
  const luEnd = repU - UV_EPS;
  const lvEnd = repV - UV_EPS;

  // 4 vértices en orden de F.corners
  const vtx = [0, 0, 0, 0];
  for (let c = 0; c < 4; c++) {
    const corner = F.corners[c];
    const pos = [0, 0, 0];
    pos[dAxis] = d + corner[dAxis];
    pos[ta] = u0p + (corner[ta] ? wu : 0);
    pos[tb] = v0p + (corner[tb] ? wv : 0);

    const lu = F.uvs[c][0] ? luEnd : 0;
    const lv = F.uvs[c][1] ? lvEnd : 0;
    let sky, blk, ao;
    if (c === 0) {
      sky = m.s0;
      blk = m.b0;
      ao = m.a0;
    } else if (c === 1) {
      sky = m.s1;
      blk = m.b1;
      ao = m.a1;
    } else if (c === 2) {
      sky = m.s2;
      blk = m.b2;
      ao = m.a2;
    } else {
      sky = m.s3;
      blk = m.b3;
      ao = m.a3;
    }
    const shade = F.shade * AO_LEVELS[ao];

    vtx[c] = solid.vertex(
      pos[0],
      pos[1],
      pos[2],
      lu,
      lv,
      m.u0,
      m.v0,
      m.u1,
      m.v1,
      sky,
      blk,
      shade,
      m.tr,
      m.tg,
      m.tb,
      F.dir[0],
      F.dir[1],
      F.dir[2],
    );
  }

  solid.quad(vtx[0], vtx[1], vtx[2], vtx[3], m.flip);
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
  const U = 1 - UV_EPS;
  const V = 1 - UV_EPS;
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
        0,
        0,
        u0,
        v0,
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
      const b = builder.vertex(
        x + p.b[0],
        y + p.b[1],
        z + p.b[2],
        U,
        0,
        u0,
        v0,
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
      const c = builder.vertex(
        x + p.c[0],
        y + p.c[1],
        z + p.c[2],
        U,
        V,
        u0,
        v0,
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
        0,
        V,
        u0,
        v0,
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

  const U = 1 - UV_EPS;
  const V = 1 - UV_EPS;
  const luOf = (u) => (u === u1 ? U : 0);
  const lvOf = (v) => (v === v1 ? V : 0);
  const addV = (px, py, pz, u, v, shade, nx = 0, ny = 1, nz = 0) =>
    target.vertex(
      px,
      py,
      pz,
      luOf(u),
      lvOf(v),
      u0,
      v0,
      u1,
      v1,
      sky,
      blk,
      shade,
      1,
      1,
      1,
      nx,
      ny,
      nz,
    );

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
