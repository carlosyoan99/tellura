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
  lumita: ["#8a5cff", "#d0b8ff", "#4a2a9a"],
  telurita: ["#3fd6c0", "#b8fff2", "#1a7a70"],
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
  cobre: (ctx) => {
    for (let y = 6; y <= 10; y++)
      for (let x = 3 + (10 - y); x <= 11 + (10 - y); x++) {
        px(ctx, x, y, y === 6 ? "#ffd0a0" : y === 10 ? "#8a4a1e" : "#c8783a");
      }
  },
  luz_fanal: (ctx) => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++)
        if (Math.hypot(x - 7.5, y - 7.5) <= 4.2)
          px(
            ctx,
            x,
            y,
            x + y < 13 ? "#fff2b0" : x + y > 18 ? "#58b8c0" : "#9ae8e0",
          );
  },
  brujula_de_veta: (ctx) => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++)
        if (Math.hypot(x - 7.5, y - 7.5) <= 6.2) px(ctx, x, y, "#c8783a");
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++)
        if (Math.hypot(x - 7.5, y - 7.5) <= 4.6) px(ctx, x, y, "#1d2430");
    line(ctx, 7, 11, 7, 5, "#8a5cff");
    px(ctx, 6, 6, "#d0b8ff");
    px(ctx, 8, 6, "#d0b8ff");
    px(ctx, 7, 4, "#ffffff");
  },
  farol_portatil: (ctx) => {
    px(ctx, 7, 1, "#3a3f4c");
    px(ctx, 8, 1, "#3a3f4c");
    px(ctx, 6, 2, "#5a6470");
    px(ctx, 9, 2, "#5a6470");
    for (let y = 3; y <= 11; y++)
      for (let x = 5; x <= 10; x++) {
        const edge = x === 5 || x === 10 || y === 3 || y === 11;
        px(
          ctx,
          x,
          y,
          edge
            ? "#3a3f4c"
            : x >= 7 && x <= 8 && y >= 5 && y <= 9
              ? "#fff2b0"
              : "#ffb84a",
        );
      }
    ctx.fillStyle = "#2a2e38";
    ctx.fillRect(4, 12, 8, 2);
    ctx.fillStyle = "#c8b06a";
    ctx.fillRect(5, 12, 6, 1);
  },
  cuerda: (ctx) => {
    for (let y = 2; y < 14; y++) {
      const x = 4 + Math.round(Math.sin(y * 0.9) * 2);
      px(ctx, x, y, "#d8c080");
      px(ctx, x + 1, y, "#9a8050");
    }
    px(ctx, 3, 2, "#c8b06a");
    px(ctx, 4, 1, "#c8b06a");
    px(ctx, 10, 13, "#c8b06a");
    px(ctx, 11, 12, "#c8b06a");
  },
  cuerda_reforzada: (ctx) => {
    ART.cuerda(ctx);
    for (const [x, y] of [
      [6, 5],
      [4, 8],
      [9, 10],
      [7, 12],
    ])
      px(ctx, x, y, "#c8783a");
  },
  semilla_vena_1: (ctx) => {
    for (let y = 4; y <= 12; y++)
      for (let x = 5; x <= 10; x++)
        if (Math.abs(x - 7.5) + Math.abs(y - 8) < 5)
          px(ctx, x, y, x + y < 14 ? "#b8ff9a" : "#4ea060");
    px(ctx, 7, 3, "#d8ffd0");
    px(ctx, 8, 3, "#d8ffd0");
  },
  semilla_vena_2: (ctx) => {
    for (let y = 4; y <= 12; y++)
      for (let x = 5; x <= 10; x++)
        if (Math.abs(x - 7.5) + Math.abs(y - 8) < 5)
          px(ctx, x, y, x + y < 14 ? "#9ad8ff" : "#3a78b8");
    px(ctx, 7, 3, "#d0f0ff");
    px(ctx, 8, 3, "#d0f0ff");
  },
  semilla_vena_3: (ctx) => {
    for (let y = 4; y <= 12; y++)
      for (let x = 5; x <= 10; x++)
        if (Math.abs(x - 7.5) + Math.abs(y - 8) < 5)
          px(ctx, x, y, x + y < 14 ? "#ffc89a" : "#c8683a");
    px(ctx, 7, 3, "#ffe8d0");
    px(ctx, 8, 3, "#ffe8d0");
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
