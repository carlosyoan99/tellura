import test from "node:test";
import assert from "node:assert/strict";

import { allBlocks, blockByName } from "../src/blocks/BlockRegistry.js";
import { getItem, allItems } from "../src/items/ItemRegistry.js";
import { harvestInfo } from "../src/items/harvest.js";
import { RECIPES, matchRecipe } from "../src/crafting/recipes.js";
import { Inventory, clickSlot } from "../src/inventory/Inventory.js";

const S = (id, count = 1) => ({ id, count });
const grid = (size, cells) =>
  Array.from({ length: size * size }, (_, i) => cells[i] ?? null);

test("objetos: todo drop de bloque y toda receta apuntan a objetos que existen", () => {
  for (const b of allBlocks())
    if (b.drops)
      assert.ok(getItem(b.drops), `drop sin objeto: ${b.name} → ${b.drops}`);
  for (const r of RECIPES) {
    assert.ok(getItem(r.result.id), `resultado inexistente: ${r.result.id}`);
    const ings = r.type === "shaped" ? Object.values(r.key) : r.ingredients;
    for (const ing of ings)
      if (!ing.startsWith("#"))
        assert.ok(getItem(ing), `ingrediente inexistente: ${ing}`);
  }
  assert.ok(allItems().length > 60);
});

test("inventario: apilar, desbordar y herramientas sin apilar", () => {
  const inv = new Inventory();
  assert.equal(inv.add("dirt", 100), 0);
  assert.deepEqual([inv.slots[0].count, inv.slots[1].count], [64, 36]);
  assert.equal(inv.add("dirt", 30), 0);
  assert.equal(inv.slots[1].count, 64);
  inv.add("pico_madera");
  inv.add("pico_madera");
  assert.equal(inv.slots.filter((s) => s?.id === "pico_madera").length, 2);
  assert.equal(inv.slots.find((s) => s?.id === "pico_madera").dur, 59);
  const full = new Inventory();
  for (let i = 0; i < 36; i++) full.add("stone", 64);
  assert.equal(full.add("stone", 5), 5, "lo que no cabe se devuelve");
  assert.equal(full.canFit("dirt", 1), false);
});

test("inventario: clics izquierdo y derecho", () => {
  const inv = new Inventory();
  inv.slots[0] = S("stone", 10);
  clickSlot(inv.slots, 0, 0, inv); // coger todo
  assert.equal(inv.cursor.count, 10);
  assert.equal(inv.slots[0], null);
  clickSlot(inv.slots, 1, 0, inv); // soltar en vacío
  assert.equal(inv.slots[1].count, 10);
  assert.equal(inv.cursor, null);
  clickSlot(inv.slots, 1, 2, inv); // clic derecho: mitad
  assert.equal(inv.cursor.count, 5);
  assert.equal(inv.slots[1].count, 5);
  clickSlot(inv.slots, 2, 2, inv); // clic derecho: una unidad
  assert.equal(inv.slots[2].count, 1);
  assert.equal(inv.cursor.count, 4);
  inv.slots[3] = S("dirt", 3);
  clickSlot(inv.slots, 3, 0, inv); // distinto objeto: intercambio
  assert.equal(inv.slots[3].id, "stone");
  assert.equal(inv.cursor.id, "dirt");
  inv.cursor = S("stone", 60);
  inv.slots[4] = S("stone", 60);
  clickSlot(inv.slots, 4, 0, inv); // fusionar hasta el máximo
  assert.equal(inv.slots[4].count, 64);
  assert.equal(inv.cursor.count, 56);
});

test("inventario: mover con Mayús entre barra rápida e inventario", () => {
  const inv = new Inventory();
  inv.slots[0] = S("stone", 5);
  inv.quickMove(0);
  assert.equal(inv.slots[0], null);
  assert.equal(inv.slots[9].count, 5);
  inv.quickMove(9);
  assert.equal(inv.slots[0].count, 5);
});

test("recetas: tronco → tablones → palos → banco de trabajo", () => {
  assert.deepEqual(matchRecipe(grid(2, ["log_birch"]), 2), {
    id: "planks_birch",
    count: 4,
  });
  assert.deepEqual(
    matchRecipe(grid(2, ["planks_oak", null, "planks_birch"]), 2),
    { id: "palo", count: 4 },
    "etiqueta #planks admite cualquier madera",
  );
  assert.deepEqual(
    matchRecipe(
      grid(2, ["planks_oak", "planks_oak", "planks_oak", "planks_oak"]),
      2,
    ),
    { id: "banco_de_trabajo", count: 1 },
  );
  assert.equal(matchRecipe(grid(2, ["dirt"]), 2), null);
});

test("recetas: herramientas, espejo y tamaño de la cuadrícula", () => {
  const P = "planks_oak",
    K = "palo";
  assert.equal(
    matchRecipe(grid(3, [P, P, P, null, K, null, null, K]), 3).id,
    "pico_madera",
  );
  assert.equal(
    matchRecipe(grid(3, [P, P, null, K, P, null, K]), 3).id,
    "hacha_madera",
    "hacha en espejo",
  );
  assert.equal(
    matchRecipe(grid(3, [P, P, null, P, K, null, null, K]), 3).id,
    "hacha_madera",
  );
  assert.equal(
    matchRecipe(
      grid(3, [null, "cobblestone", null, null, "cobblestone", null, null, K]),
      3,
    ).id,
    "espada_piedra",
    "desplazada en la cuadrícula",
  );
  assert.equal(
    matchRecipe(grid(2, [P, P, null, K]), 2),
    null,
    "el pico no cabe en 2×2",
  );
  assert.equal(
    matchRecipe(
      grid(3, [
        "cobblestone",
        "cobblestone",
        "cobblestone",
        "cobblestone",
        null,
        "cobblestone",
        "cobblestone",
        "cobblestone",
        "cobblestone",
      ]),
      3,
    ).id,
    "furnace",
  );
  assert.equal(
    matchRecipe(grid(2, ["iron_ore", "carbon"]), 2),
    null,
    "el hierro se funde en el horno, no se fabrica",
  );
  assert.equal(
    matchRecipe(grid(2, ["iron_ore", "carbon", "dirt"]), 2),
    null,
    "sin ingredientes de más",
  );
});

test("fabricación: consumir ingredientes y fabricar en masa", () => {
  const inv = new Inventory();
  inv.setGridSize(2);
  inv.grid[0] = S("log_oak", 3);
  assert.equal(inv.takeResult(false), 1);
  assert.equal(inv.cursor.id, "planks_oak");
  assert.equal(inv.cursor.count, 4);
  assert.equal(inv.grid[0].count, 2);
  inv.cursor = null;
  assert.equal(inv.takeResult(true), 2, "Mayús fabrica todo lo posible");
  assert.equal(inv.count("planks_oak"), 8);
  assert.equal(inv.grid[0], null);
  // el resultado no se mezcla con otro objeto en el cursor
  inv.grid[0] = S("log_oak", 1);
  inv.cursor = S("dirt", 1);
  assert.equal(inv.takeResult(false), 0);
});

test("fabricación: la cuadrícula se devuelve al inventario", () => {
  const inv = new Inventory();
  inv.setGridSize(3);
  inv.grid[4] = S("stone", 7);
  inv.cursor = S("pico_piedra", 1);
  inv.cursor.dur = 40;
  assert.equal(inv.returnGrid(), 0);
  assert.equal(inv.count("stone"), 7);
  assert.equal(
    inv.slots.find((s) => s?.id === "pico_piedra").dur,
    40,
    "se conserva la durabilidad",
  );
});

test("herramientas: durabilidad y rotura", () => {
  const inv = new Inventory();
  inv.slots[0] = { id: "pico_madera", count: 1, dur: 2 };
  assert.equal(inv.useTool(0), false);
  assert.equal(inv.useTool(0), true);
  assert.equal(inv.slots[0], null);
});

test("recolección: niveles de herramienta y velocidad", () => {
  const stone = blockByName("stone"),
    coal = blockByName("coal_ore"),
    iron = blockByName("iron_ore"),
    gold = blockByName("gold_ore"),
    log = blockByName("log_oak"),
    dirt = blockByName("dirt"),
    lumita = blockByName("veta_lumita"),
    bedrock = blockByName("bedrock");
  const tool = (id) => ({ id, count: 1, dur: 10 });
  assert.equal(
    harvestInfo(stone, null).canHarvest,
    false,
    "la piedra a mano no suelta nada",
  );
  assert.equal(harvestInfo(stone, tool("pico_madera")).canHarvest, true);
  assert.equal(harvestInfo(coal, tool("pico_madera")).canHarvest, true);
  assert.equal(harvestInfo(iron, tool("pico_madera")).canHarvest, false);
  assert.equal(harvestInfo(iron, tool("pico_piedra")).canHarvest, true);
  assert.equal(harvestInfo(gold, tool("pico_piedra")).canHarvest, false);
  assert.equal(harvestInfo(gold, tool("pico_hierro")).canHarvest, true);
  assert.equal(harvestInfo(lumita, tool("pico_hierro")).canHarvest, true);
  assert.equal(
    harvestInfo(log, null).canHarvest,
    true,
    "un tronco se recoge a mano",
  );
  assert.ok(
    harvestInfo(log, tool("hacha_hierro")).time <
      harvestInfo(log, tool("hacha_madera")).time,
  );
  assert.ok(
    harvestInfo(log, tool("hacha_madera")).time < harvestInfo(log, null).time,
  );
  assert.equal(
    harvestInfo(log, tool("pico_hierro")).usesTool,
    false,
    "herramienta equivocada: sin bonus ni desgaste",
  );
  assert.ok(
    harvestInfo(dirt, tool("pala_hierro")).time < harvestInfo(dirt, null).time,
  );
  assert.equal(
    harvestInfo(bedrock, tool("pico_hierro")).time,
    Infinity,
    "la base no se rompe",
  );
});
