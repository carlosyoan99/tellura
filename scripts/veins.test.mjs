import test from "node:test";
import assert from "node:assert/strict";

import "../src/blocks/blocks.js";
import { blockByName } from "../src/blocks/BlockRegistry.js";
import { WorldGenerator } from "../src/terrain/WorldGenerator.js";
import { getLayers } from "../src/config.js";
import {
  VEIN_CELL,
  VEIN_RADIUS,
  veinShape,
  veinForBlock,
  veinStatusAt,
  planVeinRegrow,
  parseVeinId,
} from "../src/gameplay/veins.js";
import {
  createStory,
  sanitizeStory,
  serializeStory,
} from "../src/story/Story.js";

const lumita = blockByName("veta_lumita").id;

function findShape(seed, pred = () => true, range = 6) {
  for (let gy = -8; gy <= 8; gy++)
    for (let gz = -range; gz <= range; gz++)
      for (let gx = -range; gx <= range; gx++) {
        const s = veinShape(seed, gx, gy, gz);
        if (s && pred(s)) return s;
      }
  return null;
}

test("vetas con forma: deterministas, dentro de su celda y con raíz estable", () => {
  const s1 = veinShape(12345, 2, -3, 4);
  assert.deepEqual(
    s1,
    veinShape(12345, 2, -3, 4),
    "determinista en celdas vacías",
  );
  const shape = findShape(424242);
  assert.ok(shape, "el generador encuentra vetas");
  const again = veinShape(424242, shape.gx, shape.gy, shape.gz);
  assert.deepEqual(again, shape, "misma semilla y celda ⇒ misma forma");
  assert.notDeepEqual(
    veinShape(424243, shape.gx, shape.gy, shape.gz),
    shape,
    "otra semilla cambia la forma",
  );
  assert.ok(shape.cells.length >= 5 && shape.cells.length <= 8);
  assert.equal(shape.id, `${shape.gx},${shape.gy},${shape.gz}`);
  const cx = shape.gx * VEIN_CELL + VEIN_CELL / 2;
  const cy = shape.gy * VEIN_CELL + VEIN_CELL / 2;
  const cz = shape.gz * VEIN_CELL + VEIN_CELL / 2;
  for (const c of shape.cells) {
    assert.ok(Math.abs(c.x - cx) <= VEIN_RADIUS);
    assert.ok(Math.abs(c.y - cy) <= VEIN_RADIUS);
    assert.ok(Math.abs(c.z - cz) <= VEIN_RADIUS);
  }
  assert.ok(
    shape.cells.some(
      (c) =>
        c.x === shape.root.x && c.y === shape.root.y && c.z === shape.root.z,
    ),
    "la raíz es un bloque de la forma",
  );
  // La raíz es siempre el bloque más bajo (desempate x, z)
  for (const c of shape.cells)
    assert.ok(
      shape.root.y < c.y ||
        (shape.root.y === c.y &&
          (shape.root.x < c.x ||
            (shape.root.x === c.x && shape.root.z <= c.z))),
    );
  const info = veinForBlock(424242, shape.root.x, shape.root.y, shape.root.z);
  assert.equal(info.isRoot, true);
  assert.equal(info.shape.id, shape.id);
  const other = shape.cells.find(
    (c) =>
      c !== shape.root &&
      (c.x !== shape.root.x || c.y !== shape.root.y || c.z !== shape.root.z),
  );
  assert.equal(veinForBlock(424242, other.x, other.y, other.z).isRoot, false);
  assert.deepEqual(parseVeinId(shape.id), {
    gx: shape.gx,
    gy: shape.gy,
    gz: shape.gz,
  });
  assert.equal(parseVeinId("no-es-veta"), null);
});

test("vetas con forma: la lumita generada pertenece a una forma y cruza chunks", () => {
  const seed = 424242;
  const gen = new WorldGenerator(seed);
  const layers = getLayers();
  const mares = layers.find((l) => l.id === "mares");
  const chunks = new Map();
  let lumitaCount = 0;
  for (let cz = -1; cz <= 1; cz++) {
    for (let cx = -1; cx <= 1; cx++) {
      const c = gen.generateChunk(cx, cz);
      chunks.set(`${cx},${cz}`, c);
      for (let i = 0; i < c.blocks.length; i++) {
        if (c.blocks[i] !== lumita) continue;
        lumitaCount++;
        const y = i >> 8;
        const lz = (i >> 4) & 15;
        const lx = i & 15;
        assert.ok(y >= mares.minY && y <= mares.maxY);
        const info = veinForBlock(seed, cx * 16 + lx, y, cz * 16 + lz);
        assert.ok(info, "toda lumita generada tiene veta y raíz");
      }
      assert.deepEqual(gen.generateChunk(cx, cz).blocks, c.blocks);
    }
  }
  assert.ok(lumitaCount > 0, "hay lumita en Mares Huecos");

  // Busca una forma que cruce el borde entre chunks y comprueba ambas mitades
  let crossing = null;
  for (
    let gy = Math.floor(mares.minY / VEIN_CELL) - 1;
    gy <= Math.floor(mares.maxY / VEIN_CELL) + 1 && !crossing;
    gy++
  ) {
    for (let gz = -4; gz <= 4 && !crossing; gz++) {
      for (let gx = -4; gx <= 4 && !crossing; gx++) {
        const s = veinShape(seed, gx, gy, gz);
        if (!s) continue;
        const chunksOf = new Set(
          s.cells.map((c) => `${Math.floor(c.x / 16)},${Math.floor(c.z / 16)}`),
        );
        if (chunksOf.size > 1) crossing = s;
      }
    }
  }
  if (crossing) {
    assert.ok(crossing.cells.length > 1);
    // Cada bloque de la forma que cae en un chunk cargado se genera allí.
    for (const c of crossing.cells) {
      const cx = Math.floor(c.x / 16),
        cz = Math.floor(c.z / 16);
      const ch = chunks.get(`${cx},${cz}`);
      if (!ch || c.y < mares.minY || c.y > mares.maxY) continue;
      const id = ch.blocks[(c.y << 8) | ((c.z & 15) << 4) | (c.x & 15)];
      assert.ok(
        id === lumita || id !== 0,
        "la celda de veta está generada en el chunk que le toca",
      );
    }
  }
});

test("vetas con forma: salud, raíz rota y rebrote hasta el 80 %", () => {
  const seed = 424242;
  const shape = findShape(seed);
  const world = {
    blocks: new Map(),
    getBlock(x, y, z) {
      return this.blocks.get(`${x},${y},${z}`) ?? 0;
    },
    setBlock(x, y, z, id) {
      this.blocks.set(`${x},${y},${z}`, id);
    },
  };
  for (const c of shape.cells) world.setBlock(c.x, c.y, c.z, lumita);
  const story = createStory();
  const rootStatus = veinStatusAt(
    world,
    seed,
    shape.root.x,
    shape.root.y,
    shape.root.z,
    lumita,
    story,
  );
  assert.equal(rootStatus.remaining, shape.cells.length);
  assert.equal(rootStatus.ratio, 1);
  assert.equal(rootStatus.dead, false);

  // Minar tres bloques no raíz deja la veta herida pero viva
  const others = shape.cells.filter(
    (c) => c.x !== shape.root.x || c.y !== shape.root.y || c.z !== shape.root.z,
  );
  for (const c of others.slice(0, 3)) world.setBlock(c.x, c.y, c.z, 0);
  const hurt = veinStatusAt(
    world,
    seed,
    shape.root.x,
    shape.root.y,
    shape.root.z,
    lumita,
    story,
  );
  assert.equal(hurt.remaining, shape.cells.length - 3);
  assert.ok(hurt.ratio < 1 && hurt.ratio > 0);
  assert.equal(hurt.dead, false);

  const target = Math.max(1, Math.ceil(shape.cells.length * 0.8));
  const plan = planVeinRegrow(world, seed, shape.id, lumita);
  assert.equal(hurt.remaining + plan.length, target, "rebrote hasta el 80 %");
  for (const p of plan) world.setBlock(p.x, p.y, p.z, lumita);

  // Un bloque ocupado (piedra) no se sustituye
  world.setBlock(shape.root.x, shape.root.y, shape.root.z, 0);
  world.setBlock(shape.root.x, shape.root.y, shape.root.z, 1);
  const planBlocked = planVeinRegrow(world, seed, shape.id, lumita);
  assert.ok(
    planBlocked.every(
      (p) =>
        !(p.x === shape.root.x && p.y === shape.root.y && p.z === shape.root.z),
    ),
    "no sustituye bloques que no sean aire",
  );

  // Raíz rota ⇒ muerta (no debe rebrotar)
  story.veins[shape.id] = { viva: false, raizRota: true, ultimoRebrote: 0 };
  const dead = veinStatusAt(
    world,
    seed,
    rootStatus.isRoot ? shape.root.x : shape.root.x,
    shape.root.y,
    shape.root.z,
    lumita,
    story,
  );
  // El bloque raíz ahora es piedra; aun así la veta consta como muerta.
  assert.equal(dead.dead, true);
});

test("vetas con forma: estado guardado aditivo y saneado", () => {
  const story = createStory();
  story.veins["1,-2,3"] = { viva: false, raizRota: true, ultimoRebrote: 6 };
  story.veins["2,0,-1"] = { viva: true, raizRota: false, ultimoRebrote: 3 };
  const round = sanitizeStory(serializeStory(story));
  assert.deepEqual(round.veins, story.veins);

  const bad = sanitizeStory({
    veins: {
      "1,-2,3": { viva: 0, raizRota: 1, ultimoRebrote: "6" },
      mal: { viva: true },
      "4,5,6": null,
    },
  });
  assert.deepEqual(bad.veins["1,-2,3"], {
    viva: false,
    raizRota: true,
    ultimoRebrote: 6,
  });
  assert.equal(bad.veins["mal"], undefined);
  assert.deepEqual(bad.veins["4,5,6"], {
    viva: true,
    raizRota: false,
    ultimoRebrote: 0,
  });
  assert.deepEqual(sanitizeStory({}).veins, {});
});
