import test from "node:test";
import assert from "node:assert/strict";

import "../src/blocks/blocks.js";
import { blockByName } from "../src/blocks/BlockRegistry.js";
import { World } from "../src/world/World.js";
import {
  computeChunkLight,
  relightAfterChange,
} from "../src/lighting/LightEngine.js";
import { WORLD_HEIGHT } from "../src/config.js";

const STONE = blockByName("stone").id;
const TORCH = blockByName("torch").id;
const VEIN = blockByName("veta_lumita").id;

function buildRoom() {
  const w = new World();
  for (let cz = 0; cz <= 1; cz++)
    for (let cx = 0; cx <= 1; cx++) {
      const c = w.ensureChunk(cx, cz);
      c.state = "generated";
      for (let y = 0; y < WORLD_HEIGHT; y++)
        for (let z = 0; z < 16; z++)
          for (let x = 0; x < 16; x++) {
            const wx = cx * 16 + x,
              wz = cz * 16 + z;
            let id = 0;
            if (y === 5 || y === 25) id = STONE;
            if (wx === 1 || wx === 30 || wz === 1 || wz === 30) id = STONE;
            c.blocks[(y << 8) | (z << 4) | x] = id;
          }
    }
  return w;
}

function fullBlockLight(w) {
  const chunks = [...w.chunks.values()];
  for (let pass = 0; pass < 2; pass++)
    for (const c of chunks) computeChunkLight(w, c);
  const out = new Map();
  for (const c of chunks) out.set(`${c.cx},${c.cz}`, c.light.slice());
  return out;
}

function compareBlockLight(w, label) {
  const cur = new Map();
  for (const c of w.chunks.values())
    cur.set(`${c.cx},${c.cz}`, c.light.slice());
  const full = fullBlockLight(w);
  for (const c of w.chunks.values()) c.light.set(cur.get(`${c.cx},${c.cz}`));
  let diffs = 0;
  for (const c of w.chunks.values()) {
    const f = full.get(`${c.cx},${c.cz}`);
    for (let i = 0; i < c.light.length; i++)
      if ((c.light[i] & 15) !== (f[i] & 15)) diffs++;
  }
  assert.equal(diffs, 0, `${label}: relight incremental coincide con completo`);
}

function blockLight(w, x, y, z) {
  return w.getLight(x, y, z) & 15;
}

test("luz: dos fuentes se combinan y no dejan un hueco oscuro", () => {
  const w = buildRoom();
  w.setBlock(8, 6, 8, TORCH);
  w.setBlock(12, 6, 8, VEIN);
  relightAfterChange(w, 8, 6, 8);
  relightAfterChange(w, 12, 6, 8);
  assert.ok(blockLight(w, 8, 6, 8) >= 14, "antorcha ilumina su celda");
  assert.ok(blockLight(w, 12, 6, 8) >= 6, "veta ilumina su celda");
  for (let x = 8; x <= 12; x++)
    assert.ok(blockLight(w, x, 6, 8) > 0, `sin hueco oscuro en x=${x}`);
  compareBlockLight(w, "dos fuentes");
});

test("luz: quitar una fuente no deja luz fantasma", () => {
  const w = buildRoom();
  w.setBlock(8, 6, 8, TORCH);
  w.setBlock(20, 6, 8, TORCH);
  relightAfterChange(w, 8, 6, 8);
  relightAfterChange(w, 20, 6, 8);
  assert.ok(blockLight(w, 8, 6, 8) >= 14);
  w.setBlock(8, 6, 8, 0);
  relightAfterChange(w, 8, 6, 8);
  assert.ok(blockLight(w, 8, 6, 8) < 14, "la celda ya no tiene la antorcha");
  compareBlockLight(w, "fuente retirada");
});

test("luz: fuentes en chunks vecinos se propagan por el borde", () => {
  const w = buildRoom();
  w.setBlock(15, 6, 8, TORCH);
  w.setBlock(16, 6, 8, VEIN);
  relightAfterChange(w, 15, 6, 8);
  relightAfterChange(w, 16, 6, 8);
  assert.ok(blockLight(w, 15, 6, 8) >= 14);
  assert.ok(blockLight(w, 16, 6, 8) >= 6);
  assert.ok(blockLight(w, 17, 6, 8) > 0, "la luz cruza el borde del chunk");
  compareBlockLight(w, "borde de chunk");
});
