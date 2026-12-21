// Generador procedural del atlas de texturas (16x16 px por tile, pixel-art).
// Todo se dibuja con canvas 2D: sin imágenes externas.
import {
  TEXTURE_NAMES,
  tileIndex,
  ATLAS_PX,
  TILE_PX,
  ATLAS_COLS,
} from "./TextureList.js";
import { mulberry32 } from "../core/MathUtils.js";

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  // Empuje de saturación/contraste (estética más pintada).
  const avg = (r + g + b) / 3;
  const sat = 1.14;
  r = avg + (r - avg) * sat;
  g = avg + (g - avg) * sat;
  b = avg + (b - avg) * sat;
  // Curva suave para separar luces/sombras sin quemar.
  const ff = f <= 1 ? Math.pow(f, 1.05) : 1 + (f - 1) * 1.1;
  r = Math.max(0, Math.min(255, Math.round(r * ff)));
  g = Math.max(0, Math.min(255, Math.round(g * ff)));
  b = Math.max(0, Math.min(255, Math.round(b * ff)));
  return `rgb(${r},${g},${b})`;
}

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/**
 * Rellena un tile usando una paleta y ruido con semilla.
 * variant: función opcional (x,y) => factor extra.
 */
function fillNoise(ctx, palette, seed, salt = 0) {
  const rand = mulberry32(seed + salt);
  const weights = palette.map((p) => p[1]);
  const total = weights.reduce((a, b) => a + b, 0);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      let r = rand() * total;
      let color = palette[0][0];
      for (const [c, w] of palette) {
        r -= w;
        if (r <= 0) {
          color = c;
          break;
        }
      }
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function px(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

function blobs(ctx, seed, color, count, size = 3) {
  const rand = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const cx = Math.floor(rand() * 16);
    const cy = Math.floor(rand() * 16);
    const w = 1 + Math.floor(rand() * size);
    const h = 1 + Math.floor(rand() * size);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        if (rand() < 0.8)
          px(
            ctx,
            (cx + dx) % 16,
            (cy + dy) % 16,
            rand() < 0.3 ? shade(color, 1.15) : color,
          );
      }
    }
  }
}

/** Patrón de "piedra" reutilizable */
function stoneBase(ctx, seed) {
  fillNoise(
    ctx,
    [
      ["#7f7f7f", 5],
      ["#747474", 3],
      ["#909090", 2],
      ["#686868", 2],
      ["#9a9a9a", 1],
      ["#5f5f5f", 1],
    ],
    seed,
  );
  // grietas y relieve pintado
  const rand = mulberry32(seed + 77);
  for (let i = 0; i < 7; i++) {
    const x = Math.floor(rand() * 16),
      y = Math.floor(rand() * 16);
    px(ctx, x, y, "#5f5f5f");
    if (rand() < 0.7) px(ctx, (x + 1) % 16, y, "#666666");
    if (rand() < 0.35) px(ctx, x, (y + 1) % 16, "#565656");
  }
  for (let i = 0; i < 5; i++) {
    const x = Math.floor(rand() * 16),
      y = Math.floor(rand() * 16);
    px(ctx, x, y, "#a3a3a3");
  }
}

function dirtBase(ctx, seed) {
  fillNoise(
    ctx,
    [
      ["#866043", 5],
      ["#745236", 3],
      ["#9a704e", 2],
      ["#65452e", 2],
      ["#8d6446", 1],
      ["#a07856", 1],
    ],
    seed,
  );
  const rand = mulberry32(seed + 5);
  for (let i = 0; i < 12; i++)
    px(ctx, Math.floor(rand() * 16), Math.floor(rand() * 16), "#583c24");
  for (let i = 0; i < 5; i++)
    px(ctx, Math.floor(rand() * 16), Math.floor(rand() * 16), "#a67a56");
}

function oreTile(ctx, seed, color, highlight, dark) {
  stoneBase(ctx, seed);
  const rand = mulberry32(seed + 111);
  for (let i = 0; i < 6; i++) {
    const cx = 2 + Math.floor(rand() * 12),
      cy = 2 + Math.floor(rand() * 12);
    const size = 3 + Math.floor(rand() * 2);
    for (let d = 0; d < size; d++) {
      const x = cx + Math.floor(rand() * 3) - 1;
      const y = cy + Math.floor(rand() * 3) - 1;
      if (x < 0 || x > 15 || y < 0 || y > 15) continue;
      px(ctx, x, y, rand() < 0.45 ? color : rand() < 0.55 ? highlight : dark);
    }
    // brillo pintado
    px(
      ctx,
      Math.max(0, Math.min(15, cx - 1)),
      Math.max(0, Math.min(15, cy - 1)),
      highlight,
    );
    if (rand() < 0.5)
      px(
        ctx,
        Math.max(0, Math.min(15, cx + 1)),
        Math.max(0, Math.min(15, cy + 1)),
        dark,
      );
  }
}

function planksTile(ctx, base, dark, light, seed) {
  fillNoise(
    ctx,
    [
      [base, 6],
      [light, 3],
      [dark, 2],
      [shade(base, 0.88), 2],
      [shade(base, 1.1), 1],
    ],
    seed,
  );
  const rand = mulberry32(seed + 33);
  for (let y = 0; y < 16; y += 4) {
    rect(ctx, 0, y, 16, 1, shade(dark, 0.85));
    rect(ctx, 0, y + 1, 16, 1, shade(base, 1.06));
    const joint = ((y / 4) * 5 + 3) % 16;
    rect(ctx, joint, y + 1, 1, 3, shade(dark, 0.75));
    rect(ctx, (joint + 1) % 16, y + 2, 1, 2, "rgba(0,0,0,0.12)");
    for (let x = 0; x < 16; x++) {
      if ((x * 7 + y * 3 + seed) % 11 === 0) px(ctx, x, y + 2, light);
      if (rand() < 0.08)
        px(ctx, x, y + 2 + Math.floor(rand() * 2), shade(base, 0.82));
    }
  }
}

function logSide(ctx, bark, dark, light, seed) {
  fillNoise(
    ctx,
    [
      [bark, 6],
      [dark, 3],
      [light, 2],
      [shade(bark, 1.12), 1],
    ],
    seed,
  );
  const rand = mulberry32(seed + 9);
  for (let x = 0; x < 16; x += 3) {
    const len = 4 + Math.floor(rand() * 8);
    const y0 = Math.floor(rand() * 16);
    for (let d = 0; d < len; d++) {
      const xx = x + Math.floor(rand() * 2);
      px(ctx, xx, (y0 + d) % 16, dark);
      if (rand() < 0.25) px(ctx, Math.min(15, xx + 1), (y0 + d) % 16, light);
    }
  }
}

function logTop(ctx, wood, dark, ring, seed) {
  fillNoise(
    ctx,
    [
      [wood, 5],
      [shade(wood, 0.88), 3],
      [shade(wood, 1.1), 1],
    ],
    seed,
  );
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      if (d > 6.6) {
        px(ctx, x, y, dark);
        continue;
      }
      if (d > 6.0) {
        px(ctx, x, y, shade(dark, 1.15));
        continue;
      }
      if (
        Math.abs(d - 5) < 0.5 ||
        Math.abs(d - 3) < 0.5 ||
        Math.abs(d - 1) < 0.5
      )
        px(ctx, x, y, ring);
      if (d < 1.2) px(ctx, x, y, shade(wood, 0.82));
    }
  }
}

function leavesTile(ctx, seed, holeRate = 0.1) {
  // gris claro para teñir con el color de follaje del bioma
  const rand = mulberry32(seed);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const v = rand();
      if (v < holeRate) continue;
      const c = 175 + Math.floor(rand() * 75);
      ctx.fillStyle = `rgb(${c},${c},${c})`;
      ctx.fillRect(x, y, 1, 1);
      if (rand() < 0.28)
        rect(
          ctx,
          x,
          y,
          1,
          1,
          `rgb(${Math.max(0, c - 70)},${Math.max(0, c - 70)},${Math.max(0, c - 70)})`,
        );
      else if (rand() < 0.1)
        rect(
          ctx,
          x,
          y,
          1,
          1,
          `rgb(${Math.min(255, c + 35)},${Math.min(255, c + 35)},${Math.min(255, c + 35)})`,
        );
    }
  }
}

function crossGrass(ctx, seed) {
  const rand = mulberry32(seed);
  for (let x = 1; x < 16; x += 2) {
    const h = 5 + Math.floor(rand() * 10);
    for (let i = 0; i < h; i++) {
      const y = 15 - i;
      const v = 160 + Math.floor(rand() * 90) - Math.floor(i * 3);
      const vv = Math.max(60, Math.min(255, v));
      ctx.fillStyle = `rgb(${vv},${vv},${vv})`;
      ctx.fillRect(x + (rand() < 0.25 ? 1 : 0), y, 1, 1);
      if (i === h - 1 && rand() < 0.4) {
        ctx.fillStyle = `rgb(${Math.min(255, vv + 35)},${Math.min(255, vv + 35)},${Math.min(255, vv + 35)})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}

function flowerTile(ctx, col, center) {
  // tallo
  rect(ctx, 7, 9, 2, 7, "#3f7f2f");
  rect(ctx, 6, 11, 1, 3, "#356f28");
  // pétalos
  const petals = [
    [7, 4],
    [8, 4],
    [6, 5],
    [9, 5],
    [6, 6],
    [9, 6],
    [7, 7],
    [8, 7],
    [5, 4],
    [10, 4],
    [7, 3],
    [8, 3],
  ];
  for (const [x, y] of petals) rect(ctx, x, y, 1, 1, col);
  rect(ctx, 7, 5, 2, 2, center);
}

function crackTile(ctx, seed, level) {
  const rand = mulberry32(seed);
  const count = level * 7;
  for (let i = 0; i < count; i++) {
    let x = 8 + Math.floor((rand() - 0.5) * level * 5);
    let y = 8 + Math.floor((rand() - 0.5) * level * 5);
    const len = 2 + Math.floor(rand() * 4);
    for (let d = 0; d < len; d++) {
      if (x >= 0 && x < 16 && y >= 0 && y < 16)
        px(ctx, x, y, "rgba(0,0,0,0.75)");
      x += Math.floor(rand() * 3) - 1;
      y += Math.floor(rand() * 3) - 1;
    }
  }
}

// ---------------------------------------------------------------- pintores

const PAINTERS = {
  stone: (c) => stoneBase(c, 1),
  dirt: (c) => dirtBase(c, 2),
  grass_top: (c) => {
    fillNoise(
      c,
      [
        ["#bcbcbc", 5],
        ["#9f9f9f", 3],
        ["#d6d6d6", 3],
        ["#8f8f8f", 2],
        ["#e6e6e6", 1],
      ],
      3,
    );
    const r = mulberry32(303);
    for (let i = 0; i < 18; i++) {
      const x = Math.floor(r() * 16),
        y = Math.floor(r() * 16);
      px(c, x, y, r() < 0.5 ? "#7f7f7f" : "#ececec");
    }
  },
  grass_side: (c, seed) => {
    dirtBase(c, seed);
    const rand = mulberry32(seed + 44);
    for (let x = 0; x < 16; x++) {
      const h = 3 + (rand() < 0.5 ? 1 : 0) + (rand() < 0.25 ? 1 : 0);
      for (let y = 0; y < h; y++) {
        const f = 0.72 + rand() * 0.45;
        px(c, x, y, shade("#5f9636", f));
        if (y === h - 1 && rand() < 0.35)
          px(c, x, y + 1, shade("#4f7f2d", 0.75));
      }
      if (rand() < 0.18) px(c, x, 0, shade("#86c45a", 0.95));
    }
  },
  sand: (c) => {
    fillNoise(
      c,
      [
        ["#ddd29f", 5],
        ["#cfc389", 3],
        ["#ece2b2", 2],
        ["#c2b67c", 1],
        ["#f2e9bf", 1],
      ],
      4,
    );
    const r = mulberry32(404);
    for (let i = 0; i < 10; i++)
      px(c, Math.floor(r() * 16), Math.floor(r() * 16), "#b9ad72");
    for (let i = 0; i < 6; i++)
      px(c, Math.floor(r() * 16), Math.floor(r() * 16), "#f4ebc6");
  },
  gravel: (c) =>
    fillNoise(
      c,
      [
        ["#847f7d", 4],
        ["#77726f", 3],
        ["#99938f", 2],
        ["#625e5c", 2],
        ["#a8a29e", 1],
      ],
      5,
    ),
  cobblestone: (c) => {
    fillNoise(
      c,
      [
        ["#7b7b7b", 5],
        ["#686868", 3],
        ["#949494", 2],
        ["#575757", 2],
        ["#a2a2a2", 1],
      ],
      6,
    );
    // juntas
    const lines = [
      [0, 3, 16, 1],
      [0, 8, 16, 1],
      [0, 12, 16, 1],
      [4, 0, 1, 3],
      [10, 0, 1, 4],
      [2, 4, 1, 4],
      [8, 4, 1, 4],
      [13, 4, 1, 4],
      [6, 8, 1, 4],
      [11, 9, 1, 3],
      [3, 12, 1, 4],
      [12, 13, 1, 3],
    ];
    for (const [x, y, w, h] of lines) rect(c, x, y, w, h, "#454545");
    const r = mulberry32(606);
    for (let i = 0; i < 10; i++)
      px(c, Math.floor(r() * 16), Math.floor(r() * 16), "#b0b0b0");
  },
  bedrock: (c) => {
    fillNoise(
      c,
      [
        ["#3a3a3a", 5],
        ["#5a5a5a", 3],
        ["#1e1e1e", 3],
        ["#747474", 1],
        ["#141414", 2],
      ],
      7,
    );
    const r = mulberry32(707);
    for (let i = 0; i < 10; i++)
      px(c, Math.floor(r() * 16), Math.floor(r() * 16), "#0f0f0f");
    for (let i = 0; i < 4; i++)
      px(c, Math.floor(r() * 16), Math.floor(r() * 16), "#868686");
  },
  clay: (c) =>
    fillNoise(
      c,
      [
        ["#a0a8b2", 5],
        ["#949da8", 3],
        ["#b0b8c0", 2],
        ["#8a929c", 1],
      ],
      8,
    ),
  sandstone_top: (c) =>
    fillNoise(
      c,
      [
        ["#e0d8ab", 5],
        ["#d8cfa0", 3],
        ["#e8e0b8", 2],
      ],
      9,
    ),
  sandstone_side: (c) => {
    fillNoise(
      c,
      [
        ["#dcd2a2", 5],
        ["#d3c896", 3],
        ["#e6dcb0", 2],
      ],
      10,
    );
    rect(c, 0, 3, 16, 1, "#c4b786");
    rect(c, 0, 9, 16, 1, "#c4b786");
    rect(c, 0, 14, 16, 1, "#c4b786");
    const rand = mulberry32(55);
    for (let i = 0; i < 8; i++)
      px(c, Math.floor(rand() * 16), Math.floor(rand() * 16), "#b8a878");
  },
  sandstone_bottom: (c) =>
    fillNoise(
      c,
      [
        ["#d1c590", 5],
        ["#c7bb85", 3],
        ["#dbd09d", 2],
      ],
      11,
    ),
  snow: (c) =>
    fillNoise(
      c,
      [
        ["#f2f7fb", 6],
        ["#e4edf5", 3],
        ["#ffffff", 2],
        ["#d8e3ee", 1],
      ],
      12,
    ),
  ice: (c) => {
    fillNoise(
      c,
      [
        ["#9fc4ee", 4],
        ["#8fb8e8", 3],
        ["#b4d4f5", 3],
        ["#7aa7dd", 1],
      ],
      13,
    );
    for (let i = 0; i < 4; i++)
      rect(c, (i * 5 + 1) % 16, 2 + i * 3, 3, 1, "rgba(255,255,255,0.55)");
  },
  basalto_hueco: (c) =>
    fillNoise(
      c,
      [
        ["#3d3a48", 5],
        ["#33303d", 4],
        ["#4a4658", 2],
        ["#272530", 2],
      ],
      14,
    ),
  arena_umbria: (c) =>
    fillNoise(
      c,
      [
        ["#544032", 5],
        ["#463428", 4],
        ["#66503e", 2],
        ["#3a2a20", 2],
      ],
      15,
    ),
  piedra_palida: (c) =>
    fillNoise(
      c,
      [
        ["#dcdca0", 5],
        ["#d0d092", 3],
        ["#e8e8b0", 2],
        ["#c0c080", 1],
      ],
      16,
    ),

  water: (c) =>
    fillNoise(
      c,
      [
        ["#3a6fd8", 5],
        ["#3468cc", 3],
        ["#4a80e8", 2],
        ["#2e5fc0", 2],
      ],
      17,
    ),
  lava: (c) =>
    fillNoise(
      c,
      [
        ["#d9541a", 4],
        ["#f07a1a", 3],
        ["#c43a10", 2],
        ["#ffd23a", 1],
        ["#ff9c20", 2],
      ],
      18,
    ),

  log_oak_top: (c) => logTop(c, "#b89468", "#6e5232", "#8f6f47", 19),
  log_oak_side: (c) => logSide(c, "#6b5233", "#4f3c24", "#7c6140", 20),
  log_birch_top: (c) => logTop(c, "#d6d2b8", "#8f8a70", "#b9b49a", 21),
  log_birch_side: (c) => {
    fillNoise(
      c,
      [
        ["#e3e2d6", 7],
        ["#d6d5c8", 2],
        ["#efeee4", 1],
      ],
      22,
    );
    const r = mulberry32(23);
    for (let i = 0; i < 14; i++) {
      const x = Math.floor(r() * 16),
        y = Math.floor(r() * 16);
      rect(c, x, y, 2 + Math.floor(r() * 2), 1, "#3c3a33");
    }
  },
  log_spruce_top: (c) => logTop(c, "#7a5f3c", "#4f3b25", "#664e30", 24),
  log_spruce_side: (c) => logSide(c, "#4e3620", "#3a2716", "#5c4228", 25),
  log_jungle_top: (c) => logTop(c, "#a37c4f", "#654a28", "#8a673f", 26),
  log_jungle_side: (c) => {
    fillNoise(
      c,
      [
        ["#6a4c2c", 5],
        ["#523a20", 3],
        ["#7e5d38", 2],
      ],
      27,
    );
    const r = mulberry32(28);
    for (let i = 0; i < 10; i++)
      px(c, Math.floor(r() * 16), Math.floor(r() * 16), "#2f4a1f");
  },

  planks_oak: (c) => planksTile(c, "#b08a54", "#6f532e", "#c29a62", 29),
  planks_birch: (c) => planksTile(c, "#d3c48e", "#8e7f52", "#e4d6a2", 30),
  planks_spruce: (c) => planksTile(c, "#7a5a35", "#4c361d", "#8c6a40", 31),

  leaves_oak: (c) => leavesTile(c, 32, 0.1),
  leaves_birch: (c) => leavesTile(c, 33, 0.14),
  leaves_spruce: (c) => leavesTile(c, 34, 0.12),
  leaves_jungle: (c) => leavesTile(c, 35, 0.08),

  coal_ore: (c) => oreTile(c, 36, "#2a2a2a", "#3d3d3d", "#141414"),
  iron_ore: (c) => oreTile(c, 37, "#d8b090", "#e8c8a8", "#b08060"),
  gold_ore: (c) => oreTile(c, 38, "#f5d23a", "#ffe870", "#c8a018"),
  diamond_ore: (c) => oreTile(c, 39, "#5ce0e0", "#a0f5f5", "#35b0b8"),
  emerald_ore: (c) => oreTile(c, 40, "#3fd35c", "#7ff08f", "#1f9a3a"),
  veta_lumita: (c) => oreTile(c, 41, "#8a5cff", "#d0b8ff", "#4a2a9a"),

  glass: (c) => {
    c.clearRect(0, 0, 16, 16);
    rect(c, 0, 0, 16, 1, rgba("#cfe8f5", 0.85));
    rect(c, 0, 15, 16, 1, rgba("#cfe8f5", 0.85));
    rect(c, 0, 0, 1, 16, rgba("#cfe8f5", 0.85));
    rect(c, 15, 0, 1, 16, rgba("#cfe8f5", 0.85));
    for (let i = 0; i < 5; i++)
      px(c, 3 + i, 3 + i * 2, "rgba(255,255,255,0.8)");
    px(c, 11, 3, "rgba(255,255,255,0.7)");
    px(c, 12, 4, "rgba(255,255,255,0.7)");
  },
  obsidian: (c) => {
    fillNoise(
      c,
      [
        ["#1c1428", 5],
        ["#120d1c", 3],
        ["#2a1e3c", 2],
        ["#3a2a50", 1],
      ],
      42,
    );
    blobs(c, 43, "#3a2a50", 4, 2);
  },
  bricks: (c) => {
    rect(c, 0, 0, 16, 16, "#d2c6ba");
    const r = mulberry32(44);
    for (let row = 0; row < 4; row++) {
      const y = row * 4;
      const off = row % 2 === 0 ? 0 : 4;
      for (let i = -1; i < 3; i++) {
        const x = i * 8 + off;
        const f = 0.78 + r() * 0.4;
        rect(c, (x + 1 + 16) % 16, y + 1, 6, 3, shade("#a45a46", f));
        px(c, (x + 2) % 16, y + 1, shade("#c87a64", f));
        px(c, (x + 6) % 16, y + 3, shade("#783c30", f));
      }
    }
    for (const y of [0, 4, 8, 12]) {
      rect(c, 0, y, 16, 1, "#ddd2c8");
      rect(c, 0, y, 16, 1, "rgba(0,0,0,0.06)");
    }
  },
  stone_bricks: (c) => {
    stoneBase(c, 45);
    for (const y of [0, 4, 8, 12]) {
      rect(c, 0, y, 16, 1, "#4d4d4d");
      for (let x = 0; x < 16; x++) if (x % 3 === 0) px(c, x, y + 1, "#a2a2a2");
    }
    for (const [x, y0] of [
      [7, 1],
      [15, 1],
      [3, 5],
      [11, 5],
      [7, 9],
      [15, 9],
      [3, 13],
      [11, 13],
    ]) {
      rect(c, x, y0, 1, 3, "#4d4d4d");
      if (x + 1 < 16) px(c, x + 1, y0, "#a8a8a8");
    }
    const r = mulberry32(450);
    for (let i = 0; i < 8; i++)
      px(c, Math.floor(r() * 16), Math.floor(r() * 16), "#5a5a5a");
  },
  mossy_cobblestone: (c) => {
    PAINTERS.cobblestone(c);
    blobs(c, 46, "#4f7a3a", 6, 3);
    blobs(c, 47, "#628f48", 4, 2);
  },
  bookshelf: (c) => {
    planksTile(c, "#b08a54", "#6f532e", "#c29a62", 29);
    rect(c, 0, 2, 16, 5, "#3f2c1a");
    rect(c, 0, 9, 16, 5, "#3f2c1a");
    const books = [
      "#a63a3a",
      "#3a6ea6",
      "#3a9a5a",
      "#b8a03a",
      "#8a4aa0",
      "#c26a2a",
      "#d0d0c0",
    ];
    const r = mulberry32(48);
    for (const y of [2, 9]) {
      let x = 0;
      while (x < 16) {
        const w = 1 + Math.floor(r() * 2);
        const col = books[Math.floor(r() * books.length)];
        rect(c, x, y + 1, w, 3, col);
        px(c, x, y + 2, shade(col, 1.3));
        x += w + (r() < 0.2 ? 1 : 0);
      }
    }
  },
  wool_white: (c) =>
    fillNoise(
      c,
      [
        ["#e9ecec", 6],
        ["#dfe3e3", 3],
        ["#f4f6f6", 2],
        ["#d2d8d8", 2],
      ],
      49,
    ),
  farol_de_cristal: (c) => {
    fillNoise(
      c,
      [
        ["#58b8c0", 4],
        ["#8fe0e0", 3],
        ["#c8fbf5", 2],
        ["#3a8a96", 2],
        ["#ffffff", 1],
      ],
      50,
    );
    blobs(c, 51, "#d8fff8", 5, 3);
  },
  crafting_table_top: (c) => {
    planksTile(c, "#b08a54", "#6f532e", "#c29a62", 29);
    rect(c, 0, 0, 16, 1, "#5a3f22");
    rect(c, 0, 15, 16, 1, "#5a3f22");
    rect(c, 0, 0, 1, 16, "#5a3f22");
    rect(c, 15, 0, 1, 16, "#5a3f22");
    for (const p of [5, 10]) {
      rect(c, p, 2, 1, 12, "#7a5a34");
      rect(c, 2, p, 12, 1, "#7a5a34");
    }
    const r = mulberry32(52);
    for (let i = 0; i < 10; i++)
      px(c, 2 + Math.floor(r() * 12), 2 + Math.floor(r() * 12), "#6a4a28");
  },
  crafting_table_side: (c) => {
    planksTile(c, "#b08a54", "#6f532e", "#c29a62", 29);
    rect(c, 0, 0, 16, 3, "#6f532e");
    rect(c, 1, 4, 3, 11, "#5a3f22");
    rect(c, 6, 4, 3, 11, "#5a3f22");
    rect(c, 11, 4, 3, 11, "#8a6a40");
    px(c, 12, 5, "#d0d0d0");
    px(c, 12, 6, "#a0a0a0");
    rect(c, 1, 4, 12, 1, "#c9c9c9");
  },
  furnace_top: (c) => {
    stoneBase(c, 53);
    rect(c, 0, 0, 16, 1, "#555");
    rect(c, 0, 15, 16, 1, "#555");
    rect(c, 0, 0, 1, 16, "#555");
    rect(c, 15, 0, 1, 16, "#555");
    rect(c, 4, 4, 8, 8, "#6b6b6b");
    rect(c, 5, 5, 6, 6, "#5b5b5b");
  },
  furnace_side: (c) => {
    stoneBase(c, 54);
    rect(c, 0, 0, 16, 1, "#555");
    rect(c, 0, 15, 16, 1, "#555");
    rect(c, 0, 6, 16, 1, "#5e5e5e");
    rect(c, 0, 7, 16, 1, "#8e8e8e");
  },
  furnace_front: (c) => {
    stoneBase(c, 55);
    rect(c, 0, 0, 16, 1, "#555");
    rect(c, 0, 15, 16, 1, "#555");
    rect(c, 3, 3, 10, 4, "#2a2a2a");
    rect(c, 4, 4, 8, 2, "#111");
    rect(c, 4, 10, 8, 4, "#1c1c1c");
    rect(c, 5, 11, 6, 2, "#0c0c0c");
  },
  chest_top: (c) => {
    planksTile(c, "#a67c3c", "#6a4a20", "#b98e4c", 56);
    rect(c, 0, 0, 16, 1, "#4a3214");
    rect(c, 0, 15, 16, 1, "#4a3214");
    rect(c, 0, 0, 1, 16, "#4a3214");
    rect(c, 15, 0, 1, 16, "#4a3214");
  },
  chest_side: (c) => {
    planksTile(c, "#a67c3c", "#6a4a20", "#b98e4c", 56);
    rect(c, 0, 5, 16, 1, "#3a260e");
    rect(c, 0, 0, 1, 16, "#3a260e");
    rect(c, 15, 0, 1, 16, "#3a260e");
    rect(c, 0, 15, 16, 1, "#3a260e");
  },
  chest_front: (c) => {
    PAINTERS.chest_side(c);
    rect(c, 6, 4, 4, 4, "#d8c060");
    rect(c, 7, 5, 2, 2, "#8a7430");
    px(c, 7, 6, "#3a2c10");
  },
  torch: (c) => {
    c.clearRect(0, 0, 16, 16);
    rect(c, 7, 6, 2, 9, "#7a5a34");
    rect(c, 7, 6, 1, 9, "#9a7a4a");
    px(c, 8, 14, "#5a4024");
    rect(c, 6, 3, 4, 3, "#ffb020");
    rect(c, 7, 2, 2, 1, "#ffd860");
    rect(c, 7, 4, 2, 2, "#fff2b0");
    px(c, 6, 5, "#ff7a10");
    px(c, 9, 5, "#ff7a10");
  },
  tall_grass: (c) => {
    c.clearRect(0, 0, 16, 16);
    crossGrass(c, 57);
  },
  flower_red: (c) => {
    c.clearRect(0, 0, 16, 16);
    flowerTile(c, "#d62a2a", "#f5d030");
  },
  flower_yellow: (c) => {
    c.clearRect(0, 0, 16, 16);
    flowerTile(c, "#f2d02a", "#b87a10");
  },
  dead_bush: (c) => {
    c.clearRect(0, 0, 16, 16);
    const r = mulberry32(58);
    rect(c, 7, 9, 2, 7, "#7a5a34");
    for (let i = 0; i < 12; i++) {
      const x = 3 + Math.floor(r() * 10),
        y = 3 + Math.floor(r() * 9);
      rect(c, x, y, 1 + Math.floor(r() * 2), 1, "#8a6a40");
    }
  },
  cactus_top: (c) => {
    fillNoise(
      c,
      [
        ["#3f8a3a", 5],
        ["#357a30", 3],
        ["#4f9a4a", 2],
      ],
      59,
    );
    rect(c, 4, 4, 8, 8, "#4a9645");
    for (const p of [
      [3, 7],
      [7, 3],
      [8, 12],
      [12, 8],
    ])
      px(c, p[0], p[1], "#d8e0a0");
  },
  cactus_side: (c) => {
    fillNoise(
      c,
      [
        ["#3f8a3a", 5],
        ["#357a30", 3],
        ["#4f9a4a", 2],
      ],
      60,
    );
    for (const x of [3, 8, 12]) rect(c, x, 0, 1, 16, "#2c6628");
    const r = mulberry32(61);
    for (let i = 0; i < 16; i++) {
      const x = 1 + Math.floor(r() * 14),
        y = Math.floor(r() * 16);
      px(c, x, y, "#d8e0a0");
      px(c, (x - 1 + 16) % 16, y, "#262626");
    }
  },
  veta_cobre: (c) => oreTile(c, 74, "#c8783a", "#f0b070", "#8a4a1e"),
  planks_jungle: (c) => planksTile(c, "#b47a46", "#7a4a26", "#cf9560", 75),
  faro: (c) => {
    fillNoise(
      c,
      [
        ["#2e323c", 5],
        ["#242830", 3],
        ["#3a3f4c", 2],
        ["#1c2028", 2],
      ],
      76,
    );
    rect(c, 2, 2, 12, 12, "#3a4050");
    rect(c, 3, 3, 10, 10, "#1a2030");
    rect(c, 5, 5, 6, 6, "#4a5a6a");
    rect(c, 6, 6, 4, 4, "#2e3c50");
    for (const [x, y] of [
      [1, 1],
      [14, 1],
      [1, 14],
      [14, 14],
    ])
      rect(c, x, y, 2, 2, "#c8b06a");
  },
  faro_encendido: (c) => {
    fillNoise(
      c,
      [
        ["#34303e", 5],
        ["#282432", 3],
        ["#443e54", 2],
        ["#1c1826", 2],
      ],
      76,
    );
    rect(c, 2, 2, 12, 12, "#d8a850");
    rect(c, 3, 3, 10, 10, "#ffe8a0");
    rect(c, 5, 5, 6, 6, "#ffffff");
    rect(c, 6, 6, 4, 4, "#fff6d0");
    for (const [x, y] of [
      [1, 1],
      [14, 1],
      [1, 14],
      [14, 14],
    ])
      rect(c, x, y, 2, 2, "#e8b04a");
  },
  cama_top: (c) => {
    fillNoise(
      c,
      [
        ["#7a5cc0", 6],
        ["#6a4cae", 3],
        ["#8e70d4", 2],
      ],
      77,
    );
    rect(c, 0, 0, 16, 5, "#e8e0d0");
    rect(c, 1, 1, 14, 3, "#f4eee2");
    rect(c, 0, 5, 16, 1, "#3b2718");
    rect(c, 0, 0, 1, 16, "#3b2718");
    rect(c, 15, 0, 1, 16, "#3b2718");
  },
  cama_side: (c) => {
    planksTile(c, "#9a7444", "#64482a", "#b58a58", 78);
    rect(c, 0, 0, 16, 4, "#7a5cc0");
    rect(c, 1, 0, 14, 3, "#e8e0d0");
    rect(c, 0, 4, 16, 1, "#3b2718");
    rect(c, 0, 15, 16, 1, "#3b2718");
  },
  puerta: (c) => {
    planksTile(c, "#8a6238", "#5a3d22", "#a67a4a", 79);
    rect(c, 0, 0, 16, 1, "#2e1e10");
    rect(c, 0, 15, 16, 1, "#2e1e10");
    rect(c, 0, 0, 1, 16, "#2e1e10");
    rect(c, 15, 0, 1, 16, "#2e1e10");
    rect(c, 3, 4, 10, 1, "#5a6470");
    rect(c, 3, 11, 10, 1, "#5a6470");
    rect(c, 5, 5, 6, 6, "#9a7444");
    rect(c, 11, 8, 2, 2, "#e8b04a");
  },
  anclaje_cuerda: (c) => {
    c.clearRect(0, 0, 16, 16);
    rect(c, 6, 1, 4, 4, "#c8b06a");
    rect(c, 7, 2, 2, 2, "#7a6a3a");
    for (let y = 4; y < 16; y++) {
      const x = 7 + (y % 2 === 0 ? 0 : 1);
      px(c, x, y, "#d8c080");
      px(c, x - 1, y, "#9a8050");
    }
    rect(c, 5, 7, 6, 1, "#9a8050");
    rect(c, 5, 12, 6, 1, "#9a8050");
  },
  crack_0: (c) => {
    c.clearRect(0, 0, 16, 16);
    crackTile(c, 70, 1);
  },
  crack_1: (c) => {
    c.clearRect(0, 0, 16, 16);
    crackTile(c, 71, 2);
  },
  crack_2: (c) => {
    c.clearRect(0, 0, 16, 16);
    crackTile(c, 72, 3);
  },
  crack_3: (c) => {
    c.clearRect(0, 0, 16, 16);
    crackTile(c, 73, 4);
  },
  veta_telurita: (c) => oreTile(c, 80, "#3fd6c0", "#b8fff2", "#1a7a70"),
  altar_menor: (c) => {
    const rand = mulberry32(7771);
    fillNoise(
      c,
      [
        ["#7a7a86", 5],
        ["#666672", 4],
        ["#8d8d98", 2],
      ],
      7771,
    );
    // runas violetas
    for (let i = 0; i < 18; i++) {
      const x = 2 + Math.floor(rand() * 12);
      const y = 2 + Math.floor(rand() * 12);
      c.fillStyle = i % 2 ? "#9a7cff" : "#d8c060";
      c.fillRect(x, y, 1, 1);
    }
    c.strokeStyle = "#b9a0ff";
    c.strokeRect(2.5, 2.5, 11, 11);
  },
  altar_mayor: (c) => {
    const rand = mulberry32(9913);
    fillNoise(
      c,
      [
        ["#5a4a66", 5],
        ["#4a3d56", 4],
        ["#776286", 2],
      ],
      9913,
    );
    for (let i = 0; i < 24; i++) {
      const x = 2 + Math.floor(rand() * 12);
      const y = 2 + Math.floor(rand() * 12);
      c.fillStyle = i % 3 === 0 ? "#ffd86a" : "#b08cff";
      c.fillRect(x, y, 1, 1);
    }
    c.strokeStyle = "#ffd86a";
    c.strokeRect(2.5, 2.5, 11, 11);
    c.fillStyle = "#ffd86a";
    c.fillRect(7, 7, 2, 2);
  },
  altar_guardian_raices: (c) => {
    fillNoise(
      c,
      [
        ["#6a7a5a", 5],
        ["#55664a", 4],
        ["#8a9a70", 2],
      ],
      12001,
    );
    c.fillStyle = "#9fd18a";
    c.fillRect(6, 5, 4, 4);
    c.strokeStyle = "#c9e6b0";
    c.strokeRect(3.5, 3.5, 9, 9);
  },
  altar_guardian_mares: (c) => {
    fillNoise(
      c,
      [
        ["#4a6a7a", 5],
        ["#3a5666", 4],
        ["#6a8a9a", 2],
      ],
      12002,
    );
    c.fillStyle = "#7fd0ff";
    c.fillRect(6, 5, 4, 4);
    c.strokeStyle = "#b8ecff";
    c.strokeRect(3.5, 3.5, 9, 9);
  },
  altar_guardian_corazon: (c) => {
    fillNoise(
      c,
      [
        ["#7a5a4a", 5],
        ["#66483a", 4],
        ["#9a7260", 2],
      ],
      12003,
    );
    c.fillStyle = "#ffb06a";
    c.fillRect(6, 5, 4, 4);
    c.strokeStyle = "#ffd0a0";
    c.strokeRect(3.5, 3.5, 9, 9);
  },
  altar_del_latido: (c) => {
    const rand = mulberry32(12004);
    fillNoise(
      c,
      [
        ["#5a4a72", 5],
        ["#46385c", 4],
        ["#7a6698", 2],
      ],
      12004,
    );
    for (let i = 0; i < 20; i++) {
      const x = 2 + Math.floor(rand() * 12);
      const y = 2 + Math.floor(rand() * 12);
      c.fillStyle = i % 2 ? "#ffd86a" : "#ff9ad8";
      c.fillRect(x, y, 1, 1);
    }
    c.strokeStyle = "#ffd86a";
    c.strokeRect(1.5, 1.5, 13, 13);
    c.fillStyle = "#ffe8a8";
    c.fillRect(7, 3, 2, 10);
    c.fillRect(3, 7, 10, 2);
  },
  yunque_de_vetas: (c) => {
    fillNoise(
      c,
      [
        ["#7a7f8a", 5],
        ["#5f6570", 4],
        ["#9aa0aa", 2],
      ],
      13001,
    );
    c.fillStyle = "#b8a0ff";
    c.fillRect(3, 5, 10, 3);
    c.fillStyle = "#d8c8ff";
    c.fillRect(6, 8, 4, 5);
    c.fillStyle = "#4a3a5a";
    c.fillRect(5, 12, 6, 2);
  },
};

/** Dibuja una animación de agua/lava sobre un tile ya ubicado en el atlas. */
function animateLiquid(ctx, x0, y0, kind, t) {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const wave =
        Math.sin((x + t * 1.6) * 0.8) * 0.5 +
        Math.sin((y - t * 1.1) * 0.9) * 0.5 +
        Math.sin((x + y + t) * 0.4) * 0.35;
      if (kind === "water") {
        const v = 0.78 + wave * 0.16;
        ctx.fillStyle = `rgb(${Math.round(52 * v)},${Math.round(108 * v)},${Math.round(220 * v)})`;
      } else {
        const v = 0.85 + wave * 0.25;
        const hot = Math.max(0, wave - 0.35) * 1.8;
        ctx.fillStyle = `rgb(${Math.round((214 + 30 * hot) * v)},${Math.round((88 + 90 * hot) * v)},${Math.round((26 + 20 * hot) * v)})`;
      }
      ctx.fillRect(x0 + x, y0 + y, 1, 1);
    }
  }
}

/**
 * Crea el atlas de texturas completo.
 * Devuelve { canvas, animate(kind, t) }.
 */
export function createAtlas() {
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_PX;
  canvas.height = ATLAS_PX;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  for (const name of TEXTURE_NAMES) {
    const i = tileIndex(name);
    const col = i % ATLAS_COLS;
    const row = Math.floor(i / ATLAS_COLS);
    ctx.save();
    ctx.translate(col * TILE_PX, row * TILE_PX);
    ctx.beginPath();
    ctx.rect(0, 0, TILE_PX, TILE_PX);
    ctx.clip();
    const painter = PAINTERS[name];
    if (painter) painter(ctx, i + 1);
    else
      fillNoise(
        ctx,
        [
          ["#b060b0", 5],
          ["#904090", 2],
        ],
        i + 1,
      );
    ctx.restore();
  }

  const pos = (name) => {
    const i = tileIndex(name);
    return [(i % ATLAS_COLS) * TILE_PX, Math.floor(i / ATLAS_COLS) * TILE_PX];
  };

  function animate(kind, t) {
    const [x, y] = pos(kind);
    const saved = ctx.getImageData(x, y, TILE_PX, TILE_PX);
    animateLiquid(ctx, x, y, kind, t);
    const after = ctx.getImageData(x, y, TILE_PX, TILE_PX);
    // Si no cambió nada (t casi igual), evitamos subir textura
    let changed = false;
    for (let i = 0; i < saved.data.length; i++) {
      if (saved.data[i] !== after.data[i]) {
        changed = true;
        break;
      }
    }
    return changed;
  }

  return { canvas, animate };
}
