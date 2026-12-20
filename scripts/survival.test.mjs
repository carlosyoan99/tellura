import test from "node:test";
import assert from "node:assert/strict";

import {
  Survival,
  MAX_HEALTH,
  MAX_FOOD,
  MAX_AIR,
  darknessRate,
} from "../src/survival/Survival.js";
import { harvestInfo, rollBonusDrops } from "../src/items/harvest.js";
import { blockByName } from "../src/blocks/BlockRegistry.js";
import { getItem } from "../src/items/ItemRegistry.js";
import {
  tickFurnace,
  canSmelt,
  addToSlots,
  BlockEntities,
  createEntity,
  COOK_TIME,
} from "../src/inventory/Containers.js";

const still = {
  x: 0,
  z: 0,
  sprinting: false,
  submerged: false,
  inWater: false,
};

test("supervivencia: daño, invulnerabilidad breve y muerte", () => {
  let died = null,
    hurt = 0;
  const s = new Survival({
    onHurt: () => hurt++,
    onDeath: (src) => {
      died = src;
    },
  });
  assert.equal(s.damage(5, "lava"), true);
  assert.equal(s.health, 15);
  assert.equal(s.damage(5, "lava"), false, "invulnerable 0,5 s");
  s.update(0.6, still);
  assert.equal(s.damage(5, "lava"), true);
  assert.equal(
    s.damage(3, "fall"),
    true,
    "la caída ignora la invulnerabilidad",
  );
  assert.equal(s.health, 7);
  s.update(0.6, still);
  s.damage(100, "fall");
  assert.equal(s.dead, true);
  assert.equal(died, "fall");
  assert.equal(s.health, 0);
  assert.equal(s.damage(1), false, "un muerto no recibe más daño");
  s.reset();
  assert.equal(s.health, MAX_HEALTH);
  assert.equal(s.dead, false);
  assert.ok(hurt >= 3);
});

test("supervivencia: el modo creativo no recibe daño ni gasta hambre", () => {
  const s = new Survival({ isCreative: () => true });
  assert.equal(s.damage(10), false);
  s.addExhaustion(100);
  assert.equal(s.food, MAX_FOOD);
});

test("supervivencia: el cansancio gasta saturación y luego hambre", () => {
  const s = new Survival();
  s.saturation = 2;
  s.addExhaustion(4);
  assert.equal(s.saturation, 1);
  s.addExhaustion(4);
  assert.equal(s.saturation, 0);
  assert.equal(s.food, 20);
  s.addExhaustion(4);
  assert.equal(s.food, 19);
  // Correr consume más que caminar
  const a = new Survival(),
    b = new Survival();
  a.saturation = b.saturation = 100;
  for (let i = 0; i < 100; i++) {
    a.update(0.05, { ...still, x: i * 0.2, sprinting: true });
    b.update(0.05, { ...still, x: i * 0.2, sprinting: false });
  }
  assert.ok(a.exhaustion > b.exhaustion);
  assert.equal(b.exhaustion, 0);
});

test("supervivencia: regeneración con hambre alta y hambre sin comida", () => {
  const s = new Survival();
  s.health = 10;
  for (let i = 0; i < 85; i++) s.update(0.05, still); // un poco más de 4 s (evita el redondeo)
  assert.equal(s.health, 11);
  s.food = 10;
  s.health = 10;
  for (let i = 0; i < 200; i++) s.update(0.05, still);
  assert.equal(s.health, 10, "con hambre media no regenera");
  s.food = 0;
  s.health = 3;
  for (let i = 0; i < 400; i++) s.update(0.05, still); // 20 s
  assert.equal(s.health, 1, "el hambre baja la vida pero nunca mata");
  assert.equal(s.dead, false);
});

test("supervivencia: ahogamiento y recuperación de aire", () => {
  const s = new Survival();
  const under = { ...still, submerged: true };
  for (let i = 0; i < 20 * 10; i++) s.update(0.05, under); // 10 s: se agota el aire
  assert.equal(s.air, 0);
  assert.equal(s.health, 20);
  for (let i = 0; i < 20 * 3; i++) s.update(0.05, under); // 3 s más
  assert.ok(s.health <= 14 && s.health >= 12, `vida ${s.health}`);
  for (let i = 0; i < 40; i++) s.update(0.05, still);
  assert.equal(s.air, MAX_AIR);
});

test("supervivencia: comer y guardar/restaurar", () => {
  const s = new Survival();
  assert.equal(s.eat(getItem("manzana").food), false, "lleno: no come");
  s.food = 10;
  s.saturation = 0;
  assert.equal(s.eat(getItem("manzana").food), true);
  assert.equal(s.food, 14);
  assert.ok(Math.abs(s.saturation - 2.4) < 1e-9);
  const t = new Survival();
  t.restore({ ...s.toJSON(), health: -5, food: 999 });
  assert.equal(t.health, 1, "vida mínima 1 al restaurar");
  assert.equal(t.food, MAX_FOOD);
  t.restore({ health: "x" });
  assert.equal(t.health, MAX_HEALTH, "datos corruptos → valores por defecto");
});

test("recolección: manzanas con probabilidad al romper hojas", () => {
  const leaves = blockByName("leaves_oak"),
    stone = blockByName("stone");
  assert.deepEqual(
    rollBonusDrops(leaves, () => 0.01),
    ["manzana"],
  );
  assert.deepEqual(
    rollBonusDrops(leaves, () => 0.5),
    [],
  );
  assert.deepEqual(
    rollBonusDrops(stone, () => 0),
    [],
  );
  assert.equal(harvestInfo(leaves, null).canHarvest, true);
});

test("horno: fundir con combustible y respetar la salida", () => {
  const f = createEntity("furnace");
  f.slots[0] = { id: "iron_ore", count: 2 };
  f.slots[1] = { id: "carbon", count: 1 };
  assert.ok(canSmelt(f));
  for (let t = 0; t < COOK_TIME * 2 + 1; t += 0.1) tickFurnace(f, 0.1);
  assert.equal(f.slots[2].id, "lingote_hierro");
  assert.equal(f.slots[2].count, 2);
  assert.equal(f.slots[0], null);
  assert.equal(f.slots[1], null);
  assert.ok(f.burn > 0, "el carbón dura más que dos objetos (80 s)");
  // Sin nada que fundir no se gasta combustible
  const g = createEntity("furnace");
  g.slots[1] = { id: "carbon", count: 3 };
  for (let i = 0; i < 100; i++) tickFurnace(g, 0.1);
  assert.equal(g.slots[1].count, 3);
  // Salida ocupada por otro objeto: se detiene
  const h = createEntity("furnace");
  h.slots[0] = { id: "sand", count: 1 };
  h.slots[1] = { id: "carbon", count: 1 };
  h.slots[2] = { id: "dirt", count: 1 };
  assert.equal(canSmelt(h), null);
});

test("horno: se apaga al agotar el combustible", () => {
  const f = createEntity("furnace");
  f.slots[0] = { id: "cobblestone", count: 20 };
  f.slots[1] = { id: "palo", count: 1 }; // 5 s: no llega a fundir uno
  for (let i = 0; i < 300; i++) tickFurnace(f, 0.1);
  assert.equal(f.slots[2], null);
  assert.equal(f.burn, 0);
});

test("supervivencia: la penumbra daña tras permanecer en oscuridad", () => {
  const s = new Survival();
  // Luz suficiente: no hay daño.
  for (let i = 0; i < 20; i++) s.update(1, { x: 0, z: 0, light: 8 });
  assert.equal(s.health, 20);
  assert.equal(s.dead, false);

  // Oscuridad total: avisa por tiempo y termina dañando.
  const d = new Survival();
  let src = null;
  d.onDeath = (reason) => {
    src = reason;
  };
  for (let i = 0; i < 40; i++) d.update(1, { x: 0, z: 0, light: 0 });
  assert.ok(d.health < 20);
  // Sin luz puede llegar a la muerte por penumbra.
  for (let i = 0; i < 400 && !d.dead; i++)
    d.update(1, { x: 0, z: 0, light: 0 });
  assert.equal(d.dead, true);
  assert.equal(src, "darkness");
});

test("contenedores: reparto de pilas y gestor por posición", () => {
  const slots = [{ id: "dirt", count: 60 }, null];
  assert.equal(addToSlots(slots, { id: "dirt", count: 10 }), 0);
  assert.deepEqual([slots[0].count, slots[1].count], [64, 6]);
  assert.equal(
    addToSlots([{ id: "stone", count: 64 }], { id: "stone", count: 5 }),
    5,
  );
  const be = new BlockEntities();
  const a = be.getOrCreate(1, 2, 3, "chest");
  assert.equal(be.getOrCreate(1, 2, 3, "chest"), a);
  assert.equal(be.get(1, 2, 3), a);
  assert.equal(be.remove(1, 2, 3), a);
  assert.equal(be.get(1, 2, 3), null);
});

test("supervivencia: capas profundas aceleran la penumbra y la luz en mano protege", () => {
  // La penumbra crece con la profundidad.
  assert.ok(darknessRate("corazon") > darknessRate("mares"));
  assert.ok(darknessRate("mares") > darknessRate("raices"));
  assert.ok(darknessRate("raices") > darknessRate("altos"));
  assert.equal(darknessRate("altos"), 0.7);

  // Simular 30 s a oscuras en Raíces frente a Corazón: el Corazón daña antes.
  const shallow = new Survival();
  const deep = new Survival();
  for (let i = 0; i < 30; i++) {
    shallow.update(1, { x: 0, z: 0, light: 0, darkMul: 1 });
    deep.update(1, { x: 0, z: 0, light: 0, darkMul: 1.9 });
  }
  assert.ok(shallow.health < 20);
  assert.ok(deep.health < shallow.health);

  // Llevar luz en mano evita por completo el daño de penumbra.
  const lit = new Survival();
  for (let i = 0; i < 60; i++)
    lit.update(1, { x: 0, z: 0, light: 14, darkMul: 1.9 });
  assert.equal(lit.health, 20);
  assert.equal(lit.darkTimer, 0);
});
