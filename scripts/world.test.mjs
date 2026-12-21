import test from "node:test";
import assert from "node:assert/strict";

import "../src/blocks/blocks.js";
import { blockByName } from "../src/blocks/BlockRegistry.js";
import { WorldGenerator } from "../src/terrain/WorldGenerator.js";
import { World } from "../src/world/World.js";
import {
  computeChunkLight,
  relightAfterChange,
} from "../src/lighting/LightEngine.js";
import { meshChunk, gatherNeighbors } from "../src/rendering/Mesher.js";
import {
  moveWithCollision,
  applyGravityAndFluids,
} from "../src/physics/Physics.js";
import { raycastVoxel } from "../src/physics/Raycast.js";
import { WORLD_HEIGHT, SEA_LEVEL, CHUNK_SIZE } from "../src/config.js";

// Mundo de pruebas con un chunk vacío ya cargado (World ignora escrituras en chunks no cargados).
function worldWithChunks(range = 0) {
  const world = new World();
  for (let cz = -range; cz <= range; cz++) {
    for (let cx = -range; cx <= range; cx++)
      world.ensureChunk(cx, cz).state = "generated";
  }
  return world;
}

test("generador: determinismo y estructura básica", () => {
  const g1 = new WorldGenerator(12345);
  const g2 = new WorldGenerator(12345);
  const a = g1.generateChunk(0, 0);
  const b = g2.generateChunk(0, 0);
  assert.deepEqual(a.blocks, b.blocks, "misma semilla ⇒ mismos bloques");
  const g3 = new WorldGenerator(54321);
  const c = g3.generateChunk(0, 0);
  assert.notDeepEqual(a.blocks, c.blocks, "otra semilla ⇒ otro mundo");
  let nonAir = 0;
  for (let i = 0; i < a.blocks.length; i++) if (a.blocks[i] !== 0) nonAir++;
  assert.ok(nonAir > CHUNK_SIZE * CHUNK_SIZE * 20, "hay terreno sólido");
  // bedrock en y=0
  for (let z = 0; z < 16; z++)
    for (let x = 0; x < 16; x++) {
      assert.equal(a.blocks[(z << 4) | x], blockByName("bedrock").id);
    }
});

test("generador: aparecen distintos biomas y bloques", () => {
  const g = new WorldGenerator(9876);
  const found = new Set();
  const blocks = new Set();
  for (let cx = -6; cx <= 6; cx += 2) {
    for (let cz = -6; cz <= 6; cz += 2) {
      const r = g.generateChunk(cx, cz);
      for (const b of r.biomes) found.add(b);
      for (let i = 0; i < r.blocks.length; i += 7) blocks.add(r.blocks[i]);
    }
  }
  assert.ok(found.size >= 4, `biomas encontrados: ${found.size}`);
  const names = new Set([...blocks].map((id) => blockByName("air") && id));
  assert.ok(names.size > 8, "variedad de bloques");
});

test("luz: skylight, actualización tras colocar bloque y antorcha", () => {
  const world = new World();
  const g = new WorldGenerator(777);
  for (let cz = -1; cz <= 1; cz++) {
    for (let cx = -1; cx <= 1; cx++) {
      const c = world.ensureChunk(cx, cz);
      const r = g.generateChunk(cx, cz);
      c.blocks = r.blocks;
      c.heights = r.heights;
      c.biomes = r.biomes;
      c.state = "generated";
      c.dirtyMesh = true;
    }
  }
  for (let cz = -1; cz <= 1; cz++)
    for (let cx = -1; cx <= 1; cx++)
      computeChunkLight(world, world.getChunkAt(cx, cz));

  // Columna en (0,0): encima del terreno hay cielo 15
  const topY = world.topSolid(0, 0);
  assert.ok(topY > 0);
  assert.equal(world.getSky(0, WORLD_HEIGHT - 1, 0), 15, "cielo arriba");
  assert.equal(
    world.getSky(0, topY + 1, 0),
    15,
    "aire sobre superficie con luz solar",
  );

  // Colocar una losa de piedra sobre el jugador y verificar sombra
  const placeY = topY + 5;
  world.setBlock(5, placeY, 5, blockByName("stone").id);
  relightAfterChange(world, 5, placeY, 5);
  assert.equal(
    world.getSky(5, placeY - 1, 5) < 15,
    true,
    "la sombra reduce la luz solar",
  );

  // Antorcha ilumina
  const torY = topY + 1;
  world.setBlock(2, torY, 2, blockByName("torch").id);
  relightAfterChange(world, 2, torY, 2);
  assert.ok(
    world.getBlockLight(3, torY, 2) >= 13,
    "luz de antorcha se propaga",
  );
  assert.ok(
    world.getBlockLight(5, torY, 2) >= 11,
    "antorcha alcanza 3 bloques",
  );
});

test("mesher: geometría válida, caras visibles y atributos coherentes", () => {
  const world = new World();
  const g = new WorldGenerator(4242);
  for (let cz = -1; cz <= 1; cz++) {
    for (let cx = -1; cx <= 1; cx++) {
      const c = world.ensureChunk(cx, cz);
      const r = g.generateChunk(cx, cz);
      c.blocks = r.blocks;
      c.heights = r.heights;
      c.biomes = r.biomes;
      c.state = "generated";
    }
  }
  for (let cz = -1; cz <= 1; cz++)
    for (let cx = -1; cx <= 1; cx++)
      computeChunkLight(world, world.getChunkAt(cx, cz));
  const chunk = world.getChunkAt(0, 0);
  const neighbors = gatherNeighbors(world, 0, 0);
  const mesh = meshChunk({
    blocks: chunk.blocks,
    light: chunk.light,
    biomes: chunk.biomes,
    neighbors,
  });
  assert.ok(mesh.solid.indices.length > 0, "hay geometría sólida");
  assert.equal(mesh.solid.indices.length % 6, 0);
  assert.equal(mesh.solid.light.length, mesh.solid.positions.length);
  assert.equal(mesh.solid.tint.length, mesh.solid.positions.length);
  assert.equal(mesh.solid.normals.length, mesh.solid.positions.length);
  assert.equal(mesh.solid.uvs.length / 2, mesh.solid.positions.length / 3);
  for (const layer of [mesh.solid, mesh.water]) {
    for (const v of layer.positions) assert.ok(Number.isFinite(v));
    for (const v of layer.light)
      assert.ok(v >= 0 && v <= 1, `luz fuera de rango: ${v}`);
    const n = layer.normals;
    assert.ok(n && n.length === layer.positions.length, "hay normales");
    for (let i = 0; i < n.length; i += 3) {
      const len = Math.hypot(n[i], n[i + 1], n[i + 2]);
      assert.ok(Math.abs(len - 1) < 1e-6, `normal unitaria (${len})`);
      // Caras de vóxel: cada normal apunta a un eje.
      const max = Math.max(
        Math.abs(n[i]),
        Math.abs(n[i + 1]),
        Math.abs(n[i + 2]),
      );
      assert.ok(max > 0.99, "normal alineada a un eje");
    }
    const maxIdx = layer.positions.length / 3;
    for (const i of layer.indices) assert.ok(i < maxIdx);
  }
  // Un cubo de piedra aislado genera 6 caras (24 vértices, 36 índices)
  const world2 = new World();
  const c2 = world2.ensureChunk(0, 0);
  c2.blocks.fill(0);
  c2.blocks[(10 << 8) | (5 << 4) | 5] = blockByName("stone").id;
  c2.light.fill(0xf0);
  c2.state = "generated";
  const m2 = meshChunk({
    blocks: c2.blocks,
    light: c2.light,
    biomes: c2.biomes,
    neighbors: gatherNeighbors(world2, 0, 0),
  });
  assert.equal(m2.solid.positions.length / 3, 24);
  assert.equal(m2.solid.indices.length, 36);
});

test("físicas: caída, aterrizaje y salto sobre suelo plano", () => {
  const world = worldWithChunks(1);
  const floor = blockByName("stone").id;
  for (let x = -2; x <= 2; x++)
    for (let z = -2; z <= 2; z++) world.setBlock(x, 10, z, floor);
  const e = {
    pos: { x: 0.5, y: 15, z: 0.5 },
    vel: { x: 0, y: 0, z: 0 },
    width: 0.6,
    height: 1.8,
    onGround: false,
  };
  let landed = false;
  for (let i = 0; i < 300; i++) {
    applyGravityAndFluids(world, e, 1 / 60);
    moveWithCollision(world, e, 1 / 60);
    if (!landed && e.onGround) landed = true;
  }
  assert.ok(landed, "aterriza");
  assert.ok(Math.abs(e.pos.y - 11) < 0.02, `pies sobre el suelo: ${e.pos.y}`);
  // no atraviesa pared
  for (let y = 11; y <= 12; y++) world.setBlock(1, y, 0, floor);
  for (let x = 0; x < 8; x++) world.setBlock(x, 10, 1, floor);
  e.pos = { x: 0.5, y: 11.001, z: 0.5 };
  e.vel = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < 120; i++) {
    e.vel.x = 4.5;
    applyGravityAndFluids(world, e, 1 / 60);
    moveWithCollision(world, e, 1 / 60);
  }
  assert.ok(e.pos.x < 0.85, `la pared bloquea: x=${e.pos.x}`);
});

test("raycast: acierta bloque y normal", () => {
  const world = worldWithChunks(1);
  world.setBlock(0, 10, -3, blockByName("stone").id);
  const hit = raycastVoxel(
    world,
    { x: 0.5, y: 10.5, z: 0.5 },
    { x: 0, y: 0, z: -1 },
    6,
  );
  assert.ok(hit, "impacto");
  assert.equal(hit.x, 0);
  assert.equal(hit.y, 10);
  assert.equal(hit.z, -3);
  assert.equal(hit.nz, 1);
  const miss = raycastVoxel(
    world,
    { x: 0.5, y: 10.5, z: 0.5 },
    { x: 0, y: 0, z: 1 },
    6,
  );
  assert.equal(miss, null);
});
