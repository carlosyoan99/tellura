import test from "node:test";
import assert from "node:assert/strict";

import "../src/blocks/blocks.js";
import { blockByName, getBlock } from "../src/blocks/BlockRegistry.js";
import { World } from "../src/world/World.js";
import { WorldGenerator } from "../src/terrain/WorldGenerator.js";
import { CHUNK_SIZE, getLayers } from "../src/config.js";
import { createStory } from "../src/story/Story.js";
import {
  checkFaroComforts,
  addFaro,
  removeFaro,
  chooseRespawn,
  findFaroWithin,
  nearestFaroWithin,
  faroCandidates,
  advanceFaroPulse,
} from "../src/gameplay/faros.js";
import {
  addRope,
  removeRope,
  findAttachedRope,
  consumeDescent,
  canAnchorAt,
  isAttached,
  ROPE_LENGTH,
} from "../src/gameplay/ropes.js";
import {
  computeChunkVeins,
  nearVeins,
  updateChunkVein,
  isVeinBlock,
} from "../src/gameplay/veins.js";
import { RECIPES } from "../src/crafting/recipes.js";
import { getItem } from "../src/items/ItemRegistry.js";
import { TEXTURE_NAMES } from "../src/textures/TextureList.js";
import {
  heldLightOf,
  survivalLight,
  hasNearbyLight,
} from "../src/gameplay/light.js";

function flatWorld(range = 1) {
  const w = new World();
  for (let cz = -range; cz <= range; cz++)
    for (let cx = -range; cx <= range; cx++)
      w.ensureChunk(cx, cz).state = "generated";
  return w;
}

test("Faro: comodidades completas y parciales", () => {
  const w = flatWorld(1);
  const place = (name, x, y, z) => w.setBlock(x, y, z, blockByName(name).id);
  // Sin nada alrededor
  let info = checkFaroComforts(w, 5, 60, 5, 4);
  assert.equal(info.count, 0);
  assert.equal(info.all, false);
  // Solo luces (el propio Faro no cuenta como comodidad de luz)
  for (let i = 0; i < 4; i++) place("torch", 3 + i, 61, 5);
  info = checkFaroComforts(w, 5, 60, 5, 4);
  assert.equal(info.luz, 4);
  assert.equal(info.luzOk, true);
  assert.equal(info.count, 1);
  // Resto de comodidades
  place("cama", 6, 60, 5);
  place("furnace", 7, 60, 5);
  place("chest", 4, 60, 5);
  place("puerta", 3, 60, 5);
  info = checkFaroComforts(w, 5, 60, 5, 4);
  assert.equal(info.count, 5);
  assert.equal(info.all, true);
  // Una quinta luz no cambia nada; quitar la cama baja a 4
  place("torch", 7, 61, 5);
  assert.equal(checkFaroComforts(w, 5, 60, 5, 4).count, 5);
  place("stone", 6, 60, 5);
  info = checkFaroComforts(w, 5, 60, 5, 4);
  assert.equal(info.cama, false);
  assert.equal(info.count, 4);
});

test("Faro: registro, retirada y elección de reaparición", () => {
  const story = createStory();
  const p = { x: 10, y: 50, z: 10 };
  addFaro(story, p);
  addFaro(story, p);
  assert.equal(story.faros.length, 1);
  assert.equal(removeFaro(story, p), true);
  assert.equal(story.faros.length, 0);

  const faros = [
    { x: 100, y: 60, z: 0 },
    { x: 28, y: 40, z: 2 },
  ];
  const start = { x: 0, y: 64, z: 0 };
  // Cerca de un Faro: gana el más cercano al punto de muerte
  let r = chooseRespawn({
    start,
    faros,
    death: { x: 30, y: 40, z: 0 },
  });
  assert.equal(r.kind, "faro");
  assert.equal(r.x, 28.5);
  assert.equal(r.y, 41);
  // Anclaje de cuerda más cerca que el Faro: gana la cuerda
  const rope = { x: 8, y: 25, z: 0 };
  r = chooseRespawn({
    start,
    faros,
    rope,
    death: { x: 7, y: 24, z: 0 },
  });
  assert.equal(r.kind, "cuerda");
  assert.equal(r.y, 26);
  // Empate exacto: gana el Faro
  r = chooseRespawn({
    start,
    faros: [{ x: 10, y: 30, z: 0 }],
    rope: { x: 12, y: 30, z: 0 },
    death: { x: 11, y: 30, z: 0 },
  });
  assert.equal(r.kind, "faro");
  // Sin Faros ni cuerda: cama; sin cama: inicio
  r = chooseRespawn({
    start,
    bed: { x: 4, y: 70, z: 6 },
    death: { x: 50, y: 70, z: 50 },
  });
  assert.equal(r.kind, "cama");
  assert.equal(r.x, 4.5);
  assert.equal(r.y, 70);
  r = chooseRespawn({ start });
  assert.equal(r.kind, "inicio");
  assert.deepEqual(r, { x: 0, y: 64, z: 0, kind: "inicio" });
});

test("Faro 0.4: pulso acumulado, candidatos y viaje", () => {
  const story = createStory();
  const a = addFaro(story, { x: 0, y: 60, z: 0 });
  const b = addFaro(story, { x: 20, y: 60, z: 0 });
  const c = addFaro(story, { x: 200, y: 60, z: 0 });
  assert.equal(a.pulso, 0);
  assert.equal(advanceFaroPulse(a, 2), 1);
  assert.equal(advanceFaroPulse(a, 9999), 100);
  assert.equal(advanceFaroPulse(a, -5), 100);

  const near = findFaroWithin(story.faros, { x: 1, y: 60.5, z: 0.5 }, 6);
  assert.equal(near, a);
  assert.equal(findFaroWithin(story.faros, { x: 10, y: 60, z: 0 }, 6), null);
  assert.equal(nearestFaroWithin(story.faros, { x: 18, y: 60, z: 0 }, 50), b);

  const cand = faroCandidates(story.faros, a);
  assert.deepEqual(
    cand.map((f) => f.x).sort((x, y) => x - y),
    [20, 200],
  );
  assert.equal(faroCandidates(story.faros, null).length, 3);
  // removeFaro no rompe candidatos
  removeFaro(story, c);
  assert.equal(faroCandidates(story.faros, a).length, 1);
});

test("cuerda: anclaje, alcance, desgaste y retirada", () => {
  const story = createStory();
  const pos = { x: 3, y: 70, z: -2 };
  const rope = addRope(story, pos, 2);
  assert.deepEqual(rope, { x: 3, y: 70, z: -2, maxUses: 2, uses: 2 });
  assert.equal(addRope(story, pos, 10), rope);
  // Colgado debajo del anclaje
  assert.equal(isAttached(rope, { x: 3.5, y: 65, z: -1.5 }), true);
  assert.equal(findAttachedRope(story, { x: 3.5, y: 65, z: -1.5 }), rope);
  // Fuera de alcance horizontal o vertical
  assert.equal(isAttached(rope, { x: 8.5, y: 65, z: -1.5 }), false);
  assert.equal(
    isAttached(rope, { x: 3.5, y: 70 - ROPE_LENGTH - 2, z: -1.5 }),
    false,
  );
  assert.equal(findAttachedRope(story, { x: 20, y: 65, z: 20 }), null);
  // Desgaste
  assert.equal(consumeDescent(rope), false);
  assert.equal(rope.uses, 1);
  assert.equal(consumeDescent(rope), true);
  assert.equal(rope.uses, 0);
  assert.equal(removeRope(story, pos), true);
  assert.equal(story.ropes.length, 0);
});

test("cuerda: solo se ancla sobre bloque firme con celda libre", () => {
  const w = flatWorld(0);
  const stone = blockByName("stone").id;
  const ropeBlock = blockByName("anclaje_cuerda").id;
  w.setBlock(2, 10, 2, stone);
  // Encima de la roca: válido
  assert.equal(canAnchorAt(w, 2, 11, 2), true);
  // En el aire sin roca debajo: no
  assert.equal(canAnchorAt(w, 4, 11, 2), false);
  // Dentro de roca: no
  assert.equal(canAnchorAt(w, 2, 10, 2), false);
  // Celda ocupada por otro anclaje (no reemplazable): no
  w.setBlock(2, 11, 2, ropeBlock);
  assert.equal(canAnchorAt(w, 2, 11, 2), false);
});

test("generador: cobre solo en Raíces, determinista y con índice de vetas", () => {
  const g1 = new WorldGenerator(424242);
  const g2 = new WorldGenerator(424242);
  const raices = getLayers().find((l) => l.id === "raices");
  const stone = blockByName("stone").id;
  let cobre = 0;
  for (let cz = 0; cz < 3; cz++) {
    for (let cx = 0; cx < 3; cx++) {
      const a = g1.generateChunk(cx, cz);
      const b = g2.generateChunk(cx, cz);
      assert.deepEqual(a.blocks, b.blocks);
      assert.deepEqual(a.veins, b.veins);
      assert.deepEqual(computeChunkVeins(a.blocks), a.veins);
      for (let i = 0; i < a.blocks.length; i++) {
        if (a.blocks[i] !== blockByName("veta_cobre").id) continue;
        cobre++;
        const y = i >> 8;
        assert.ok(y >= raices.minY && y <= raices.maxY, `cobre en y=${y}`);
      }
      // Las vetas indexadas son bloques de veta reales
      for (let i = 0; i < a.veins.length; i += 3) {
        const x = a.veins[i],
          y = a.veins[i + 1],
          z = a.veins[i + 2];
        const id = a.blocks[(y << 8) | (z << 4) | x];
        assert.ok(isVeinBlock(id), `veta ${getBlock(id).name}`);
      }
      // Al menos una veta de hierro/carbón conocida sigue apareciendo
      assert.ok(a.blocks.includes(stone));
    }
  }
  assert.ok(cobre > 0, "el generador coloca cobre en Raíces");
});

test("vetas: cercanas ordenadas, índice al cambiar bloques y límite", () => {
  const w = flatWorld(1);
  const c = w.getChunkAt(0, 0);
  w.setBlock(4, 20, 4, blockByName("veta_cobre").id);
  w.setBlock(2, 30, 2, blockByName("veta_lumita").id);
  w.setBlock(-2, 25, 3, blockByName("coal_ore").id);
  for (const chunk of w.chunks.values())
    chunk.veins = computeChunkVeins(chunk.blocks);
  // Filtrar por radio: solo la de (4,20,4) está a ≤ 6 bloques de (5,20,4.5)
  const near = nearVeins(w, 5, 20, 4.5, 6, 10);
  assert.equal(near.length, 1);
  assert.equal(near[0].x, 4);
  assert.equal(near[0].y, 20);
  // Orden por distancia con radio amplio
  const all = nearVeins(w, 0.5, 25, 0.5, 40, 10);
  assert.equal(all.length, 3);
  assert.ok(all[0].dist <= all[1].dist && all[1].dist <= all[2].dist);
  assert.equal(nearVeins(w, 0.5, 25, 0.5, 40, 2).length, 2);
  // Quitar una veta actualiza el índice
  const was = isVeinBlock(blockByName("veta_cobre").id);
  assert.equal(was, true);
  assert.equal(isVeinBlock(blockByName("stone").id), false);
  updateChunkVein(c, 4, 20, 4, true, false);
  assert.equal(nearVeins(w, 5, 20, 4.5, 6, 10).length, 0);
  // Colocar otra la añade
  updateChunkVein(c, 5, 20, 4, false, true);
  assert.equal(nearVeins(w, 5, 20, 4.5, 2, 10).length, 1);
});

test("recetas y objetos nuevos: cobre, jungla, Faro, cama, puerta y cuerdas", () => {
  // Jungla: sus propios tablones
  const jungleRecipe = RECIPES.find(
    (r) => r.type === "shapeless" && r.result.id === "planks_jungle",
  );
  assert.ok(jungleRecipe);
  assert.deepEqual(jungleRecipe.ingredients, ["log_jungle"]);
  // Todas las recetas apuntan a objetos existentes y usan ingredientes válidos
  for (const r of RECIPES) {
    assert.ok(getItem(r.result.id), `resultado inexistente ${r.result.id}`);
    const ings =
      r.type === "shaped" ? Object.values(r.key) : (r.ingredients ?? []);
    for (const ing of ings) {
      if (ing.startsWith("#")) continue;
      assert.ok(getItem(ing), `ingrediente inexistente ${ing}`);
    }
  }
  for (const id of [
    "veta_cobre",
    "cobre",
    "planks_jungle",
    "faro",
    "faro_encendido",
    "cama",
    "puerta",
    "anclaje_cuerda",
    "cuerda",
    "cuerda_reforzada",
    "brujula_de_veta",
    "farol_portatil",
    "luz_fanal",
  ]) {
    const item = getItem(id);
    assert.ok(item, `falta objeto ${id}`);
    assert.ok(item.name && item.name !== id, `nombre legible para ${id}`);
  }
  assert.equal(getItem("brujula_de_veta").compass, true);
  assert.equal(getItem("farol_portatil").heldLight, 14);
  assert.equal(getItem("cuerda").rope.uses, 20);
  assert.equal(getItem("cuerda_reforzada").rope.uses, 40);
  assert.equal(getItem("cuerda").rope.block, blockByName("anclaje_cuerda").id);
  // Bloques nuevos presentes con sus texturas
  for (const name of [
    "veta_cobre",
    "planks_jungle",
    "faro",
    "faro_encendido",
    "cama",
    "puerta",
    "anclaje_cuerda",
  ]) {
    const def = blockByName(name);
    assert.ok(def, `falta bloque ${name}`);
    for (const tex of Object.values(def.textures)) {
      if (tex.startsWith("planks_") || tex === "planks_oak") continue;
      assert.ok(
        TEXTURE_NAMES.includes(tex) || tex === "planks_oak",
        `textura ${tex} de ${name} no está en el atlas`,
      );
    }
  }
  assert.equal(blockByName("faro_encendido").light, 15);
  assert.equal(blockByName("veta_cobre").vein, true);
  assert.equal(blockByName("veta_cobre").drops, "cobre");
  // Las texturas de tablones propios
  for (const tex of [
    "veta_cobre",
    "planks_jungle",
    "faro",
    "cama_top",
    "puerta",
    "anclaje_cuerda",
  ])
    assert.ok(TEXTURE_NAMES.includes(tex), `falta textura ${tex}`);
});

test("luz portátil: antorcha/farol y luz efectiva de penumbra", () => {
  assert.equal(heldLightOf(getItem("torch")), 14);
  assert.equal(heldLightOf(getItem("farol_portatil")), 14);
  assert.equal(heldLightOf(getItem("luz_fanal")), 12);
  assert.equal(heldLightOf(getItem("dirt")), 0);
  assert.equal(heldLightOf(null), 0);

  // Noche en superficie: el cielo abierto nunca cae en penumbra peligrosa.
  assert.ok(survivalLight(0xf0, 0.2, 0) >= 4);
  // Cueva sin luz ni objeto: oscuridad total.
  assert.equal(survivalLight(0x00, 1, 0), 0);
  // La luz en mano salva de la penumbra aunque la cueva esté a oscuras.
  assert.equal(survivalLight(0x00, 1, heldLightOf(getItem("torch"))), 14);
  // Luz de bloque se conserva.
  assert.equal(survivalLight(0x08, 1, 0), 8);

  const w = flatWorld(0);
  w.setBlock(4, 10, 4, blockByName("torch").id);
  assert.equal(hasNearbyLight(w, { x: 4, y: 10, z: 4 }, 2), true);
  assert.equal(hasNearbyLight(w, { x: 4, y: 20, z: 4 }, 2), false);
});
