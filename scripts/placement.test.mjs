import test from "node:test";
import assert from "node:assert/strict";

import "../src/blocks/blocks.js";
import { blockByName } from "../src/blocks/BlockRegistry.js";
import { World } from "../src/world/World.js";
import {
  needsSolidSupport,
  hasSolidSupport,
  canPlaceBlock,
} from "../src/gameplay/placement.js";

function worldWithFloor() {
  const w = new World();
  const c = w.ensureChunk(0, 0);
  c.state = "generated";
  const stone = blockByName("stone").id;
  for (let z = 0; z < 16; z++)
    for (let x = 0; x < 16; x++) c.blocks[(10 << 8) | (z << 4) | x] = stone;
  return w;
}

test("colocación: decoraciones necesitan soporte sólido", () => {
  const torch = blockByName("torch");
  const info = {
    name: torch?.name,
    r: torch?.render,
    c: torch?.collision,
    l: torch?.liquid,
    solid: torch?.solid,
  };
  assert.deepEqual(info, {
    name: "torch",
    r: "cross",
    c: false,
    l: false,
    solid: false,
  });
  assert.equal(needsSolidSupport(blockByName("flower_red")), true);
  assert.equal(needsSolidSupport(blockByName("tall_grass")), true);
  assert.equal(needsSolidSupport(blockByName("stone")), false);
  assert.equal(needsSolidSupport(blockByName("water")), false);
});

test("colocación: antorcha no se coloca sobre aire, agua u otra antorcha", () => {
  const w = worldWithFloor();
  const torch = blockByName("torch");
  const stone = blockByName("stone");
  const water = blockByName("water").id;

  assert.equal(canPlaceBlock(w, 5, 11, 5, torch), true, "sobre piedra sí");
  assert.equal(canPlaceBlock(w, 5, 12, 5, torch), false, "sobre aire no");
  w.setBlock(5, 11, 5, blockByName("torch").id);
  assert.equal(canPlaceBlock(w, 5, 12, 5, torch), false, "sobre antorcha no");

  w.setBlock(6, 10, 5, water);
  assert.equal(canPlaceBlock(w, 6, 11, 5, torch), false, "sobre agua no");
  assert.equal(canPlaceBlock(w, 5, 11, 5, stone), false, "destino ocupado");
});

test("colocación: bloques normales no requieren soporte debajo", () => {
  const w = worldWithFloor();
  const stone = blockByName("stone");
  assert.equal(canPlaceBlock(w, 5, 20, 5, stone), true);
});
