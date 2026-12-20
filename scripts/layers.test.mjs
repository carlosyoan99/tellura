import test from "node:test";
import assert from "node:assert/strict";

import "../src/blocks/blocks.js";
import { blockByName, getBlock } from "../src/blocks/BlockRegistry.js";
import { WorldGenerator } from "../src/terrain/WorldGenerator.js";
import { getLayers } from "../src/config.js";
import { getItem, MATERIALS } from "../src/items/ItemRegistry.js";
import { harvestInfo } from "../src/items/harvest.js";
import { matchRecipe } from "../src/crafting/recipes.js";
import { TEXTURE_NAMES } from "../src/textures/TextureList.js";

const grid = (size, cells) =>
  Array.from({ length: size * size }, (_, i) => cells[i] ?? null);

test("0.4 capas: lumita en Mares Huecos, telurita y rocas profundas por capa", () => {
  const g1 = new WorldGenerator(424242);
  const g2 = new WorldGenerator(424242);
  const layers = getLayers();
  const layerOf = (id) => layers.find((l) => l.id === id);
  const mares = layerOf("mares");
  const corazon = layerOf("corazon");
  const raices = layerOf("raices");

  const idOf = (name) => blockByName(name).id;
  const lumita = idOf("veta_lumita");
  const telurita = idOf("veta_telurita");
  const basalto = idOf("basalto_hueco");
  const arena = idOf("arena_umbria");
  const palida = idOf("piedra_palida");
  const counts = {
    lumita: 0,
    telurita: 0,
    basalto: 0,
    arena: 0,
    palida: 0,
  };

  for (let cz = 0; cz < 3; cz++) {
    for (let cx = 0; cx < 3; cx++) {
      const a = g1.generateChunk(cx, cz);
      const b = g2.generateChunk(cx, cz);
      assert.deepEqual(a.blocks, b.blocks, "generación determinista");
      for (let i = 0; i < a.blocks.length; i++) {
        const id = a.blocks[i];
        if (
          id !== lumita &&
          id !== telurita &&
          id !== basalto &&
          id !== arena &&
          id !== palida
        )
          continue;
        const y = i >> 8;
        if (id === lumita) {
          counts.lumita++;
          assert.ok(y >= mares.minY && y <= mares.maxY, `lumita en y=${y}`);
        } else if (id === telurita) {
          counts.telurita++;
          assert.ok(y >= corazon.minY && y <= corazon.maxY, `telurita y=${y}`);
        } else if (id === basalto) {
          counts.basalto++;
          assert.ok(
            y >= corazon.minY && y <= corazon.maxY,
            `basalto en y=${y}`,
          );
        } else if (id === arena) {
          counts.arena++;
          assert.ok(y >= mares.minY && y <= mares.maxY, `arena umbría y=${y}`);
        } else if (id === palida) {
          counts.palida++;
          assert.ok(
            y >= raices.minY && y <= raices.maxY,
            `piedra pálida en y=${y}`,
          );
        }
      }
      // La telurita aparece en el índice de vetas para Escuchar y la brújula
      let teluritaInVeins = 0;
      for (let i = 0; i < a.veins.length; i += 3) {
        const x = a.veins[i],
          y = a.veins[i + 1],
          z = a.veins[i + 2];
        const id = a.blocks[(y << 8) | (z << 4) | x];
        assert.ok(getBlock(id).vein);
        if (id === telurita) teluritaInVeins++;
      }
      if (a.blocks.includes(telurita)) assert.ok(teluritaInVeins > 0);
    }
  }
  assert.ok(counts.lumita > 0, "hay lumita en Mares Huecos");
  assert.ok(counts.telurita > 0, "hay telurita en el Corazón");
  assert.ok(counts.basalto > 0, "hay basalto hueco en el Corazón");
  assert.ok(counts.arena > 0, "hay arena umbría en Mares Huecos");
  assert.ok(counts.palida > 0, "hay piedra pálida en Raíces");
});

test("0.4 capas: bloques, objetos y herramientas de lumita y telurita", () => {
  const def = blockByName("veta_telurita");
  assert.ok(def);
  assert.equal(def.vein, true);
  assert.equal(def.drops, "telurita");
  assert.equal(def.minTier, 4);
  assert.ok(TEXTURE_NAMES.includes("veta_telurita"));
  assert.equal(getItem("veta_telurita").block, def.id);
  assert.ok(getItem("telurita"));
  assert.equal(getItem("telurita").name, "Telurita");

  const lumita = MATERIALS.find((m) => m.key === "lumita");
  const telurita = MATERIALS.find((m) => m.key === "telurita");
  assert.equal(lumita.tier, 4);
  assert.equal(telurita.tier, 5);
  assert.ok(telurita.durability > lumita.durability);
  assert.ok(telurita.speed > lumita.speed);
  assert.equal(getItem("pico_lumita").tool.tier, 4);
  assert.equal(getItem("pico_telurita").tool.tier, 5);
  assert.equal(getItem("pico_telurita").durability, telurita.durability);

  const K = "palo";
  for (const mat of ["lumita", "telurita"]) {
    const ing = mat;
    assert.equal(
      matchRecipe(grid(3, [ing, ing, ing, null, K, null, null, K]), 3)?.id,
      `pico_${mat}`,
    );
    assert.equal(
      matchRecipe(grid(3, [ing, ing, null, K, ing, null, K]), 3)?.id,
      `hacha_${mat}`,
    );
    assert.equal(
      matchRecipe(grid(3, [null, ing, null, null, K, null, null, K]), 3).id,
      `pala_${mat}`,
    );
    assert.equal(
      matchRecipe(grid(3, [ing, null, null, ing, null, null, K]), 3)?.id,
      `espada_${mat}`,
    );
  }

  // La telurita exige pico de lumita (nivel 4) o superior
  const iron = { id: "pico_hierro", count: 1, dur: 250 };
  const lumitaPick = { id: "pico_lumita", count: 1, dur: 450 };
  const teluritaPick = { id: "pico_telurita", count: 1, dur: 700 };
  assert.equal(harvestInfo(def, null).canHarvest, false);
  assert.equal(harvestInfo(def, iron).canHarvest, false);
  assert.equal(harvestInfo(def, lumitaPick).canHarvest, true);
  assert.equal(harvestInfo(def, teluritaPick).canHarvest, true);
  assert.ok(
    harvestInfo(def, teluritaPick).time < harvestInfo(def, lumitaPick).time,
  );
});
