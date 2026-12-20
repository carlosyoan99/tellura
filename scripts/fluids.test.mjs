import test from "node:test";
import assert from "node:assert/strict";

import "../src/blocks/blocks.js";
import { blockByName } from "../src/blocks/BlockRegistry.js";
import { World } from "../src/world/World.js";
import {
  FluidSimulator,
  liquidInfo,
  liquidBlockId,
  liquidSurfaceHeight,
  WATER_MAX_SPREAD,
  LAVA_MAX_SPREAD,
} from "../src/gameplay/fluids.js";
import { liquidAt } from "../src/physics/Physics.js";
import { meshChunk, gatherNeighbors } from "../src/rendering/Mesher.js";

const STONE = blockByName("stone").id;
const WATER = blockByName("water").id;
const LAVA = blockByName("lava").id;

function flatWorld(groundY = 4, range = 2) {
  const w = new World();
  for (let cz = -range; cz <= range; cz++) {
    for (let cx = -range; cx <= range; cx++) {
      const c = w.ensureChunk(cx, cz);
      c.state = "lit";
      c.light.fill(0xf0);
      for (let z = 0; z < 16; z++)
        for (let x = 0; x < 16; x++)
          for (let y = 0; y <= groundY; y++)
            c.blocks[(y << 8) | (z << 4) | x] = STONE;
    }
  }
  return w;
}

const runTicks = (sim, w, n) => {
  for (let i = 0; i < n; i++) sim.tick(w);
};

test("líquidos: bloques de nivel, alturas de superficie y validación", () => {
  assert.equal(liquidInfo(WATER).source, true);
  assert.equal(liquidInfo(WATER).amount, 8);
  assert.equal(liquidInfo(LAVA).source, true);
  const w3 = liquidBlockId("water", 3);
  const info3 = liquidInfo(w3);
  assert.equal(info3.kind, "water");
  assert.equal(info3.amount, 3);
  assert.equal(info3.source, false);
  assert.ok(liquidSurfaceHeight(w3) < liquidSurfaceHeight(WATER));
  assert.ok(liquidSurfaceHeight(blockByName("lava_2").id) < 0.9);
  const falling = liquidBlockId("water", 8, { falling: true });
  assert.equal(liquidInfo(falling).falling, true);
  assert.equal(liquidInfo(falling).kind, "water");
  assert.equal(liquidInfo(0), null);
  assert.equal(liquidInfo(STONE), null);
});

test("líquidos: el agua cae hacia abajo y se extiende con niveles decrecientes", () => {
  const w = flatWorld();
  const sourceY = 10;
  w.setBlock(0, sourceY, 0, WATER);
  const sim = new FluidSimulator({ maxPerTick: 256 });
  sim.scheduleAround(0, sourceY, 0);
  runTicks(sim, w, 2);
  const below = liquidInfo(w.getBlock(0, sourceY - 1, 0));
  assert.ok(below, "hay agua debajo del manantial");
  assert.equal(below.kind, "water");
  assert.equal(below.falling, true, "la columna que cae se marca como caída");

  // En el suelo se reparte en cruz con nivel máximo decreciente.
  const w2 = flatWorld();
  w2.setBlock(0, 5, 0, WATER);
  const sim2 = new FluidSimulator({ maxPerTick: 512 });
  sim2.scheduleAround(0, 5, 0);
  runTicks(sim2, w2, 40);
  assert.equal(liquidInfo(w2.getBlock(1, 5, 0)).amount, 7);
  assert.equal(liquidInfo(w2.getBlock(2, 5, 0)).amount, 6);
  assert.equal(liquidInfo(w2.getBlock(WATER_MAX_SPREAD - 1, 5, 0))?.amount, 2);
  assert.equal(liquidInfo(w2.getBlock(WATER_MAX_SPREAD, 5, 0))?.amount, 1);
  assert.equal(
    w2.getBlock(WATER_MAX_SPREAD + 1, 5, 0),
    0,
    "no se extiende más allá del alcance máximo",
  );
  // Al quitar el manantial, el agua extendida desaparece de forma determinista.
  w2.setBlock(0, 5, 0, 0);
  sim2.scheduleAround(0, 5, 0);
  runTicks(sim2, w2, 80);
  for (let d = 1; d <= WATER_MAX_SPREAD; d++)
    assert.equal(w2.getBlock(d, 5, 0), 0, `celda a ${d} se seca`);
  assert.equal(sim2.pendingCount, 0, "la cola se vacía al estabilizarse");
});

test("líquidos: la lava se extiende menos y reacciona con el agua", () => {
  const w = flatWorld();
  w.setBlock(0, 5, 0, LAVA);
  const sim = new FluidSimulator({ maxPerTick: 256 });
  sim.scheduleAround(0, 5, 0);
  runTicks(sim, w, 30);
  assert.equal(liquidInfo(w.getBlock(LAVA_MAX_SPREAD, 5, 0))?.amount, 1);
  assert.equal(w.getBlock(LAVA_MAX_SPREAD + 1, 5, 0), 0);

  // Manantial de lava junto a agua: se forma obsidiana y no parpadea.
  const w2 = flatWorld();
  w2.setBlock(0, 5, 0, LAVA);
  w2.setBlock(1, 5, 0, WATER);
  const sim2 = new FluidSimulator();
  sim2.scheduleAround(0, 5, 0);
  sim2.scheduleAround(1, 5, 0);
  runTicks(sim2, w2, 3);
  assert.ok(
    [blockByName("obsidian").id, blockByName("stone").id].includes(
      w2.getBlock(1, 5, 0),
    ) ||
      [blockByName("obsidian").id, blockByName("stone").id].includes(
        w2.getBlock(0, 5, 0),
      ),
    "el contacto agua/lava solidifica",
  );
});

test("líquidos: el agua entra en plantas reemplazables pero no en sólidos", () => {
  const w = flatWorld();
  const grass = blockByName("tall_grass").id;
  w.setBlock(1, 5, 0, grass);
  w.setBlock(-1, 5, 0, STONE);
  w.setBlock(0, 5, 0, WATER);
  const sim = new FluidSimulator();
  sim.scheduleAround(0, 5, 0);
  runTicks(sim, w, 6);
  assert.equal(liquidInfo(w.getBlock(1, 5, 0))?.kind, "water");
  assert.equal(w.getBlock(-1, 5, 0), STONE);
});

test("líquidos: física usa la altura real del nivel y el mesher genera superficie baja", () => {
  const w = flatWorld();
  const shallow = liquidBlockId("water", 2);
  w.setBlock(0, 5, 0, shallow);
  assert.equal(
    liquidAt(w, -0.1, 5.05, -0.1, 0.1, 5.5, 0.1, "water"),
    "water",
    "un nivel bajo moja los pies",
  );
  assert.equal(
    liquidAt(w, -0.1, 5.25, -0.1, 0.1, 5.6, 0.1, "water"),
    null,
    "por encima de su superficie no hay líquido",
  );
  assert.ok(
    liquidSurfaceHeight(shallow) < liquidSurfaceHeight(WATER) / 2,
    "el nivel 2 es claramente más bajo que el manantial",
  );

  const chunk = w.getChunkAt(0, 0);
  const mesh = meshChunk({
    blocks: chunk.blocks,
    light: chunk.light,
    biomes: chunk.biomes,
    neighbors: gatherNeighbors(w, 0, 0),
  });
  assert.ok(mesh.water.vertexCount > 0, "se malla el agua");
  let maxY = -Infinity;
  for (let i = 0; i < mesh.water.positions.length; i += 3) {
    const px = mesh.water.positions[i];
    const pz = mesh.water.positions[i + 2];
    if (px >= -0.01 && px <= 1.01 && pz >= -0.01 && pz <= 1.01)
      maxY = Math.max(maxY, mesh.water.positions[i + 1]);
  }
  assert.ok(
    Math.abs(maxY - (5 + liquidSurfaceHeight(shallow))) < 0.01,
    `la superficie malla a la altura del nivel (${maxY})`,
  );
});
