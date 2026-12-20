// Iconos de 16×16 de los objetos: bloques desde el atlas; el resto, dibujados por código.
import { getItem } from "./ItemRegistry.js";
import { getBlock, faceTexture } from "../blocks/BlockRegistry.js";
import { tileIndex } from "../textures/TextureList.js";
import { ATLAS_COLS } from "../textures/TextureList.js";

let atlas = null;
const cache = new Map();

export function setIconAtlas(canvas) {
  atlas = canvas;
  cache.clear();
}

const MAT = {
  madera: ["#b08850", "#d4ad6c", "#7d5e34"],
  piedra: ["#9a9a9a", "#c6c6c6", "#6a6a6a"],
  hierro: ["#d6d6d6", "#ffffff", "#8f8f8f"],
};
const HANDLE = ["#7a5430", "#5a3d22"];

const px = (ctx, x, y, c) => {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, 1, 1);
};

function line(ctx, x0, y0, x1, y1, cols) {
  const dx = Math.abs(x1 - x0),
    dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1,
    sy = y0 < y1 ? 1 : -1;
  let err = dx - dy,
    i = 0;
  for (;;) {
    px(ctx, x0, y0, cols[i++ % cols.length]);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
}

function drawTool(ctx, type, mat) {
  const [m, hi, dk] = MAT[mat];
  if (type === "sword") {
    for (let x = 6; x <= 14; x++) {
      px(ctx, x, 16 - x, hi);
      px(ctx, x, 15 - x, m);
      px(ctx, x, 17 - x, dk);
    }
    for (let k = -2; k <= 2; k++) px(ctx, 5 + k, 11 + k, HANDLE[0]);
    line(ctx, 4, 12, 2, 14, HANDLE);
    return;
  }
  line(ctx, 3, 13, 10, 6, HANDLE);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      if (type === "pickaxe") {
        const d = Math.hypot(x - 4, y - 12);
        if (d >= 7.2 && d <= 9.2 && x >= 5 && y <= 9)
          px(ctx, x, y, d < 8 ? hi : d < 8.7 ? m : dk);
      } else if (type === "axe") {
        const t = x - y;
        if (
          x >= 6 &&
          x <= 13 &&
          y >= 2 &&
          y <= 8 &&
          t >= 1 &&
          t <= 8 &&
          !(y <= 3 && x < 8)
        ) {
          px(ctx, x, y, x >= 12 ? dk : y <= 4 ? hi : m);
        }
      } else if (type === "shovel") {
        const e = ((x - 12) / 3) ** 2 + ((y - 4) / 4) ** 2;
        if (e <= 1) px(ctx, x, y, e < 0.35 ? hi : e < 0.8 ? m : dk);
      }
    }
}

function gem(ctx, c, light, dark) {
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      if (Math.abs(x - 8) + Math.abs(y - 8) <= 5)
        px(ctx, x, y, x + y < 14 ? light : x + y > 18 ? dark : c);
    }
}

const ART = {
  palo: (ctx) => line(ctx, 3, 13, 12, 4, HANDLE),
  carbon: (ctx) => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++)
        if (Math.hypot(x - 7.5, y - 7.5) <= 4.6) px(ctx, x, y, "#2b2b2f");
    px(ctx, 6, 6, "#55555c");
    px(ctx, 7, 6, "#4a4a50");
    px(ctx, 9, 9, "#3a3a40");
  },
  diamante: (ctx) => gem(ctx, "#4fd8e0", "#a8f4f8", "#2a98a6"),
  esmeralda: (ctx) => gem(ctx, "#3cc060", "#8ae8a0", "#1f8a40"),
  lumita: (ctx) => gem(ctx, "#8a5cff", "#d0b8ff", "#4a2a9a"),
  bola_arcilla: (ctx) => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++)
        if (Math.hypot(x - 7.5, y - 7.5) <= 4) px(ctx, x, y, "#9aa3b5");
    px(ctx, 6, 6, "#c4cbd8");
    px(ctx, 7, 6, "#b4bccb");
    px(ctx, 9, 9, "#7a8398");
  },
  lingote_hierro: (ctx) => {
    for (let y = 6; y <= 10; y++)
      for (let x = 3 + (10 - y); x <= 11 + (10 - y); x++) {
        px(ctx, x, y, y === 6 ? "#ffffff" : y === 10 ? "#8f8f8f" : "#d6d6d6");
      }
  },
};

export function getIcon(id) {
  let c = cache.get(id);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext("2d");
  const item = getItem(id);
  if (item?.block != null && atlas) {
    const t = tileIndex(faceTexture(getBlock(item.block), "side"));
    ctx.drawImage(
      atlas,
      (t % ATLAS_COLS) * 16,
      Math.floor(t / ATLAS_COLS) * 16,
      16,
      16,
      0,
      0,
      16,
      16,
    );
  } else if (item?.tool) {
    drawTool(ctx, item.tool.type, item.tool.material);
  } else if (ART[id]) {
    ART[id](ctx);
  } else {
    ctx.fillStyle = "#c0508c";
    ctx.fillRect(4, 4, 8, 8);
  }
  cache.set(id, c);
  return c;
}
