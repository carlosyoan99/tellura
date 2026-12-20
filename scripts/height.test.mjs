import test, { after } from "node:test";
import assert from "node:assert/strict";

import "../src/blocks/blocks.js";
import { blockByName } from "../src/blocks/BlockRegistry.js";
import { WorldGenerator } from "../src/terrain/WorldGenerator.js";
import { World } from "../src/world/World.js";
import { computeChunkLight } from "../src/lighting/LightEngine.js";
import { meshChunk, gatherNeighbors } from "../src/rendering/Mesher.js";
import {
  WORLD_HEIGHTS,
  DEFAULT_WORLD_HEIGHT,
  WORLD_HEIGHT,
  SEA_LEVEL,
  SKY_BLOCKS,
  setWorldHeight,
  getLayers,
  layerAt,
} from "../src/config.js";

after(() => setWorldHeight(DEFAULT_WORLD_HEIGHT));

test("altura: valores permitidos y por defecto", () => {
  assert.deepEqual(WORLD_HEIGHTS, [128, 192, 256]);
  assert.equal(DEFAULT_WORLD_HEIGHT, 192);
  assert.throws(() => setWorldHeight(100));
  assert.throws(() => setWorldHeight(512));
});

for (const h of WORLD_HEIGHTS) {
  test(`altura ${h}: nivel del mar, generación determinista y capas`, () => {
    setWorldHeight(h);
    assert.equal(WORLD_HEIGHT, h);
    assert.equal(SEA_LEVEL, h - SKY_BLOCKS);

    const a = new WorldGenerator(31337).generateChunk(3, -2);
    const b = new WorldGenerator(31337).generateChunk(3, -2);
    assert.equal(a.blocks.length, 16 * 16 * h);
    assert.deepEqual(a.blocks, b.blocks, "misma semilla ⇒ mismo chunk");
    const bedrock = blockByName("bedrock").id;
    for (let i = 0; i < 256; i++)
      assert.equal(a.blocks[i], bedrock, "base indestructible en y=0");

    // El relieve queda cerca del nivel del mar, sea cual sea la altura
    const g = new WorldGenerator(555);
    let sum = 0,
      n = 0,
      max = 0;
    for (let cx = -4; cx <= 4; cx += 2)
      for (let cz = -4; cz <= 4; cz += 2) {
        for (const y of g.generateChunk(cx, cz).heights) {
          sum += y;
          n++;
          max = Math.max(max, y);
        }
      }
    const mean = sum / n;
    assert.ok(
      mean > SEA_LEVEL - 25 && mean < SEA_LEVEL + 40,
      `altura media ${mean.toFixed(1)} vs mar ${SEA_LEVEL}`,
    );
    assert.ok(max <= h - 12, `techo del terreno ${max} ≤ ${h - 12}`);

    // Capas contiguas, sin huecos ni solapes, y proporcionales a la profundidad
    const layers = getLayers();
    assert.equal(layers[0].maxY, h - 1);
    assert.equal(layers.at(-1).minY, 0);
    for (let i = 0; i < layers.length - 1; i++)
      assert.equal(layers[i].minY, layers[i + 1].maxY + 1);
    assert.equal(layerAt(SEA_LEVEL).id, "altos");
    assert.equal(layerAt(SEA_LEVEL - 1).id, "raices");
    assert.equal(layerAt(1).id, "corazon");
  });

  test(`altura ${h}: luz y mesher funcionan en el mundo completo`, () => {
    setWorldHeight(h);
    const world = new World();
    const g = new WorldGenerator(4242);
    for (let cz = -1; cz <= 1; cz++)
      for (let cx = -1; cx <= 1; cx++) {
        const c = world.ensureChunk(cx, cz);
        const r = g.generateChunk(cx, cz);
        c.blocks = r.blocks;
        c.heights = r.heights;
        c.biomes = r.biomes;
        c.state = "generated";
      }
    for (let cz = -1; cz <= 1; cz++)
      for (let cx = -1; cx <= 1; cx++)
        computeChunkLight(world, world.getChunkAt(cx, cz));
    // Cielo despejado en lo más alto, oscuridad bajo tierra
    assert.equal(world.getSky(0, h - 1, 0), 15);
    const top = world.topSolid(0, 0);
    assert.equal(world.getSky(0, top + 1, 0), 15);
    const chunk = world.getChunkAt(0, 0);
    const mesh = meshChunk({
      blocks: chunk.blocks,
      light: chunk.light,
      biomes: chunk.biomes,
      neighbors: gatherNeighbors(world, 0, 0),
    });
    assert.ok(mesh.solid.indices.length > 0);
    let maxY = 0;
    for (let i = 1; i < mesh.solid.positions.length; i += 3)
      maxY = Math.max(maxY, mesh.solid.positions[i]);
    assert.ok(
      maxY <= h,
      `la geometría no sobrepasa la altura (${maxY} ≤ ${h})`,
    );
  });
}

test("altura 128: el terreno conserva la forma original", () => {
  setWorldHeight(128);
  assert.equal(SEA_LEVEL, 62);
  const g = new WorldGenerator(9876);
  const found = new Set();
  for (let cx = -6; cx <= 6; cx += 2)
    for (let cz = -6; cz <= 6; cz += 2) {
      for (const b of g.generateChunk(cx, cz).biomes) found.add(b);
    }
  assert.ok(found.size >= 4, `biomas ${found.size}`);
});
