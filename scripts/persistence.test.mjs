import test from "node:test";
import assert from "node:assert/strict";

import { Inventory } from "../src/inventory/Inventory.js";
import { blockByName } from "../src/blocks/BlockRegistry.js";
import { BlockEntities } from "../src/inventory/Containers.js";
import { MemoryStorage } from "../src/persistence/Storage.js";
import { WorldGenerator } from "../src/terrain/WorldGenerator.js";
import { setWorldHeight, DEFAULT_WORLD_HEIGHT } from "../src/config.js";
import {
  sanitizeStack,
  serializeInventory,
  restoreInventory,
  serializeBlockEntities,
  restoreBlockEntities,
  buildRecord,
  validateRecord,
  validateChunkRecord,
  SAVE_VERSION,
} from "../src/persistence/serialize.js";

const sampleRecord = (over = {}) =>
  buildRecord({
    id: "w1",
    name: "Prueba",
    seed: 123,
    height: 192,
    latido: "prospector",
    createdAt: 1,
    time: 55,
    spawn: { x: 1, y: 130, z: 2 },
    player: { x: 3.5, y: 131, z: -4.25, yaw: 1.2, pitch: -0.3, flying: false },
    survival: { health: 12 },
    inventory: { slots: [], selected: 0 },
    blockEntities: [],
    ...over,
  });

test("guardado: las pilas se validan y se corrigen", () => {
  assert.equal(sanitizeStack({ id: "objeto_inexistente", count: 3 }), null);
  assert.equal(sanitizeStack({ id: "stone", count: 0 }), null);
  assert.equal(sanitizeStack({ id: "stone", count: 9999 }).count, 64);
  assert.deepEqual(sanitizeStack({ id: "pico_hierro", count: 5, dur: 9999 }), {
    id: "pico_hierro",
    count: 1,
    dur: 250,
  });
  assert.equal(sanitizeStack({ id: "pico_hierro", count: 1, dur: -4 }).dur, 1);
  assert.equal(sanitizeStack(null), null);
});

test("guardado: inventario y contenedores hacen viaje de ida y vuelta", () => {
  const inv = new Inventory();
  inv.add("stone", 70);
  inv.add("pico_piedra");
  inv.slots[2].dur = 40;
  const data = JSON.parse(JSON.stringify(serializeInventory(inv, 3)));
  const inv2 = new Inventory();
  const sel = restoreInventory(inv2, data);
  assert.equal(sel, 3);
  assert.deepEqual(inv2.slots, inv.slots);

  const be = new BlockEntities();
  be.getOrCreate(5, 60, -7, "chest").slots[0] = { id: "dirt", count: 12 };
  const f = be.getOrCreate(1, 61, 1, "furnace");
  f.slots[0] = { id: "iron_ore", count: 3 };
  f.burn = 30;
  f.burnMax = 80;
  f.cook = 4;
  const saved = JSON.parse(JSON.stringify(serializeBlockEntities(be)));
  const be2 = new BlockEntities();
  restoreBlockEntities(be2, saved);
  assert.deepEqual(be2.get(5, 60, -7).slots[0], { id: "dirt", count: 12 });
  const f2 = be2.get(1, 61, 1);
  assert.deepEqual([f2.burn, f2.burnMax, f2.cook], [30, 80, 4]);
  // Entradas corruptas se ignoran
  restoreBlockEntities(be2, [
    { key: "xx", type: "chest" },
    { key: "1,2,3", type: "nave" },
    null,
  ]);
  assert.equal(be2.map.size, 0);
});

test("guardado: el registro se valida y normaliza", () => {
  const ok = validateRecord(sampleRecord());
  assert.equal(ok.version, SAVE_VERSION);
  assert.equal(ok.player.x, 3.5);
  assert.equal(
    validateRecord({ ...sampleRecord(), height: 100 }),
    null,
    "altura no permitida",
  );
  assert.equal(
    validateRecord({ ...sampleRecord(), version: 99 }),
    null,
    "versión desconocida",
  );
  assert.equal(validateRecord({ ...sampleRecord(), seed: NaN }), null);
  assert.equal(validateRecord(null), null);
  const odd = validateRecord({
    ...sampleRecord(),
    latido: "caos",
    player: { x: "a", y: NaN },
  });
  assert.equal(odd.latido, "explorador");
  assert.equal(odd.player.x, 0);
});

test("guardado: un chunk solo es válido con el tamaño y los bloques correctos", () => {
  setWorldHeight(192);
  try {
    const c = new WorldGenerator(7).generateChunk(2, 3);
    const rec = {
      cx: 2,
      cz: 3,
      blocks: c.blocks,
      biomes: c.biomes,
      heights: c.heights,
    };
    assert.equal(validateChunkRecord(rec, 192), true);
    assert.equal(validateChunkRecord(rec, 128), false, "altura distinta");
    assert.equal(
      validateChunkRecord({ ...rec, blocks: c.blocks.slice(0, 1000) }, 192),
      false,
      "truncado",
    );
    const bad = c.blocks.slice();
    bad[10] = 250;
    assert.equal(
      validateChunkRecord({ ...rec, blocks: bad }, 192),
      false,
      "bloque inexistente",
    );
    assert.equal(validateChunkRecord({ ...rec, cx: 1.5 }, 192), false);
  } finally {
    setWorldHeight(DEFAULT_WORLD_HEIGHT);
  }
});

test("almacenamiento: guardar, listar, cargar y borrar", async () => {
  const st = new MemoryStorage();
  const blocks = new Uint8Array(16 * 16 * 192).fill(1);
  await st.save(sampleRecord(), [
    { cx: 0, cz: 0, blocks },
    { cx: -1, cz: 4, blocks },
  ]);
  await st.save(sampleRecord({ id: "w2", name: "Otro" }), [
    { cx: 0, cz: 0, blocks },
  ]);
  assert.equal((await st.listWorlds()).length, 2);
  const chunks = await st.getChunks("w1");
  assert.deepEqual([...chunks.keys()].sort(), ["-1,4", "0,0"]);
  assert.equal(chunks.get("0,0").blocks[5], 1);
  assert.equal((await st.getWorld("w1")).name, "Prueba");
  await st.deleteWorld("w1");
  assert.equal(await st.getWorld("w1"), null);
  assert.equal((await st.getChunks("w1")).size, 0);
  assert.equal(
    (await st.getChunks("w2")).size,
    1,
    "borrar un mundo no toca los demás",
  );
  // Guardar de nuevo actualiza en lugar de duplicar
  await st.save(sampleRecord({ id: "w2", name: "Renombrado" }), []);
  assert.equal((await st.listWorlds()).length, 1);
  assert.equal((await st.getWorld("w2")).name, "Renombrado");
});

test("guardado: las ediciones de bloques sobreviven al ciclo guardar → cargar", async () => {
  const { World } = await import("../src/world/World.js");
  setWorldHeight(192);
  try {
    const gen = new WorldGenerator(2024);
    const stone = blockByName("stone").id;
    const make = (modified) => {
      const w = new World();
      w.modifiedData = modified ?? new Map();
      const c = w.ensureChunk(4, -3);
      const r = gen.generateChunk(4, -3);
      c.blocks = r.blocks;
      c.heights = r.heights;
      c.biomes = r.biomes;
      c.state = "generated";
      w.applyModified(c);
      return { w, c };
    };
    // Mundo 1: se edita un bloque y se guarda como lo hace Game.saveWorld()
    const { w, c } = make();
    const wx = 4 * 16 + 5,
      wz = -3 * 16 + 9,
      y = 150;
    const before = w.getBlock(wx, y, wz);
    w.setBlock(wx, y, wz, stone);
    assert.equal(c.modified, true);
    w.dirtySave.add(c.key);
    w.snapshotModified(c);
    const d = w.modifiedData.get(c.key);
    const st = new MemoryStorage();
    await st.save(sampleRecord(), [
      {
        cx: d.cx,
        cz: d.cz,
        blocks: d.blocks,
        biomes: d.biomes,
        heights: d.heights,
      },
    ]);
    // Mundo 2 (sesión nueva): se carga, se valida y se aplica sobre el terreno regenerado
    const saved = await st.getChunks("w1");
    const modified = new Map();
    for (const [k, rec] of saved)
      assert.equal(validateChunkRecord(rec, 192), true) || modified.set(k, rec);
    const { w: w2 } = make(modified);
    assert.equal(w2.getBlock(wx, y, wz), stone);
    assert.notEqual(
      before,
      stone,
      "la prueba solo vale si el bloque cambió de verdad",
    );
  } finally {
    setWorldHeight(DEFAULT_WORLD_HEIGHT);
  }
});

test("guardado de entidades: se validan tipos, posiciones, salud y pilas", async () => {
  const { sanitizeEntities } = await import("../src/persistence/serialize.js");
  const clean = sanitizeEntities({
    mobs: [
      { type: "lanudo", x: 1, y: 100, z: 2, yaw: 0.5, health: 99 }, // salud limitada
      { type: "tejedor", x: 1, y: 100, z: 2 }, // hostil: no se guarda
      { type: "dragon", x: 1, y: 100, z: 2 }, // desconocido
      { type: "pico", x: NaN, y: 100, z: 2 }, // posición inválida
      { type: "pico", x: 5, y: 9999, z: 2 }, // fuera de altura
      { type: "trufero", x: 5, y: 100, z: 2, health: -4 }, // salud mínima 1
      null,
    ],
    items: [
      {
        kind: "item",
        x: 0,
        y: 100,
        z: 0,
        stacks: [
          { id: "stone", count: 500 },
          { id: "dirt", count: 1 },
        ],
      }, // solo una pila
      {
        kind: "bag",
        x: 0,
        y: 100,
        z: 0,
        stacks: [
          { id: "stone", count: 3 },
          { id: "inexistente", count: 1 },
          { id: "pico_hierro", count: 1, dur: 5000 },
        ],
      },
      {
        kind: "item",
        x: 0,
        y: 100,
        z: 0,
        stacks: [{ id: "inexistente", count: 1 }],
      }, // vacío tras sanear
      {
        kind: "bag",
        x: Infinity,
        y: 100,
        z: 0,
        stacks: [{ id: "stone", count: 1 }],
      },
    ],
  });
  assert.deepEqual(
    clean.mobs.map((m) => [m.type, m.health]),
    [
      ["lanudo", 8],
      ["trufero", 1],
    ],
  );
  assert.equal(clean.items.length, 2);
  assert.equal(clean.items[0].stacks.length, 1);
  assert.equal(clean.items[0].stacks[0].count, 64);
  assert.deepEqual(
    clean.items[1].stacks.map((s) => s.id),
    ["stone", "pico_hierro"],
  );
  assert.equal(clean.items[1].stacks[1].dur, 250);
  assert.deepEqual(sanitizeEntities(undefined), { mobs: [], items: [] });
});

test("guardado de entidades: los registros antiguos sin entidades siguen cargando", () => {
  const rec = validateRecord(sampleRecord());
  assert.deepEqual(rec.entities, { mobs: [], items: [] });
  const withEnt = validateRecord(
    sampleRecord({
      entities: {
        mobs: [{ type: "pico", x: 1, y: 100, z: 1, health: 2 }],
        items: [],
      },
    }),
  );
  assert.equal(withEnt.entities.mobs.length, 1);
});
