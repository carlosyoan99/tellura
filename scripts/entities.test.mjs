import test from "node:test";
import assert from "node:assert/strict";

import "../src/blocks/blocks.js";
import { blockByName } from "../src/blocks/BlockRegistry.js";
import { World } from "../src/world/World.js";
import { BIOME } from "../src/world/biomes.js";
import { SEA_LEVEL, WORLD_HEIGHT } from "../src/config.js";
import { Inventory } from "../src/inventory/Inventory.js";
import { EntityManager, rayAABB } from "../src/entities/EntityManager.js";
import { Mob } from "../src/entities/Mob.js";
import {
  findPassiveSpawn,
  findHostileSpawn,
} from "../src/entities/spawning.js";
import { MOB_TYPES, MOB_IDS } from "../src/entities/EntityTypes.js";
import { getItem } from "../src/items/ItemRegistry.js";

const STONE = blockByName("stone").id,
  GRASS = blockByName("grass_block").id;
const lcg =
  (seed = 1) =>
  () =>
    (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

/** Mundo plano: piedra hasta groundY (hierba arriba), aire con luz plena encima. */
function flat({
  range = 4,
  groundY = SEA_LEVEL + 1,
  biome = BIOME.PLAINS,
  light = 0xf0,
} = {}) {
  const w = new World();
  for (let cz = -range; cz <= range; cz++)
    for (let cx = -range; cx <= range; cx++) {
      const c = w.ensureChunk(cx, cz);
      c.state = "lit";
      c.biomes.fill(biome);
      c.heights.fill(groundY);
      for (let z = 0; z < 16; z++)
        for (let x = 0; x < 16; x++) {
          for (let y = 0; y <= groundY; y++)
            c.blocks[(y << 8) | (z << 4) | x] = y === groundY ? GRASS : STONE;
          for (let y = groundY + 1; y < WORLD_HEIGHT; y++)
            c.light[(y << 8) | (z << 4) | x] = light;
        }
    }
  return { w, g: groundY };
}
const player = (over = {}) => ({
  x: 0,
  y: 100,
  z: 0,
  alive: true,
  creative: false,
  ...over,
});
const ctxFor = (w, P, over = {}) => ({
  world: w,
  rng: lcg(7),
  player: P,
  hostiles: true,
  daylight: 1,
  ...over,
});
const run = (m, ctx, seconds, dt = 0.05) => {
  for (let t = 0; t < seconds; t += dt) m.update(dt, ctx);
};

test("criaturas: datos coherentes (botín existe, pacíficas con bioma, hostiles con capa)", () => {
  assert.deepEqual(MOB_IDS.sort(), [
    "espectro_raiz",
    "espora",
    "lanudo",
    "pico",
    "tejedor",
    "trufero",
    "zorro_cuarzo",
  ]);
  for (const t of Object.values(MOB_TYPES)) {
    for (const d of t.drops)
      assert.ok(getItem(d.id), `botín inexistente: ${d.id}`);
    if (t.kind === "passive") assert.ok(Object.keys(t.weights).length > 0);
    else assert.ok(t.spawn.layers.length > 0);
  }
});

test("rayo contra caja: acierta, falla y respeta el alcance", () => {
  const box = [
    { x: -1, y: 0, z: 4 },
    { x: 1, y: 2, z: 6 },
  ];
  assert.ok(
    Math.abs(
      rayAABB({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, ...box, 10) - 4,
    ) < 1e-9,
  );
  assert.equal(
    rayAABB({ x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, ...box, 10),
    null,
  );
  assert.equal(
    rayAABB({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, ...box, 3),
    null,
  );
});

test("IA pacífica: merodea sin hundirse ni salir volando", () => {
  const { w, g } = flat();
  const m = new Mob(1, "lanudo", 0.5, g + 1, 0.5, lcg(3));
  run(m, ctxFor(w, player({ x: 60, z: 60 })), 40);
  assert.ok(Math.hypot(m.pos.x - 0.5, m.pos.z - 0.5) > 0.5, "se movió");
  assert.ok(Math.abs(m.pos.y - (g + 1)) < 0.1, `sobre el suelo (${m.pos.y})`);
});

test("IA pacífica: sube escalones de un bloque y no cae por precipicios", () => {
  const { w, g } = flat();
  // Escalón de 1 bloque en x = 4
  for (let z = -6; z <= 6; z++) w.setBlock(4, g + 1, z, STONE);
  const m = new Mob(1, "trufero", 0.5, g + 1, 0.5, lcg(3));
  m.hurt(1, { x: -5, z: 0.5 }); // huye hacia +x
  m.invuln = 0;
  run(m, ctxFor(w, player({ x: -40, z: 0 })), 3);
  assert.ok(m.pos.x > 5, `cruzó el escalón (x=${m.pos.x.toFixed(2)})`);

  // Foso de 8 de profundidad desde x = 6
  const { w: w2, g: g2 } = flat();
  for (let x = 6; x <= 20; x++)
    for (let z = -8; z <= 8; z++)
      for (let y = g2 - 8; y <= g2; y++) w2.setBlock(x, y, z, 0);
  const n = new Mob(2, "lanudo", 0.5, g2 + 1, 0.5, lcg(5));
  n.state = "wander";
  n.heading = -Math.PI / 2;
  n.timer = 1e6; // hacia +x
  const c2 = ctxFor(w2, player({ x: -40, z: 0 }));
  run(n, c2, 15);
  assert.ok(n.pos.x < 6.5, `se detuvo ante el borde (x=${n.pos.x.toFixed(2)})`);
  assert.ok(n.pos.y > g2 - 1, "no cayó");
});

test("IA pacífica: el zorro de cuarzo huye del jugador, el lanudo no", () => {
  const { w, g } = flat();
  const zorro = new Mob(1, "zorro_cuarzo", 0.5, g + 1, 0.5, lcg(1));
  const lanudo = new Mob(2, "lanudo", 0.5, g + 1, 0.5, lcg(1));
  const P = player({ x: -4, z: 0.5, y: g + 1 });
  run(zorro, ctxFor(w, P), 2);
  assert.equal(zorro.state, "flee");
  assert.ok(zorro.pos.x > 3, "se alejó");
  run(lanudo, ctxFor(w, P), 0.2);
  assert.notEqual(lanudo.state, "flee");
});

test("combate: daño, retroceso, muerte y botín", () => {
  const { w, g } = flat();
  const em = new EntityManager(w, () => 0);
  const m = em.spawnMob("lanudo", 0.5, g + 1, 0.5);
  assert.equal(em.damageMob(m, 3, { x: -2, z: 0.5 }), false);
  assert.equal(m.health, 5);
  assert.ok(m.vel.x > 0, "retrocede alejándose del golpe");
  assert.equal(
    em.damageMob(m, 3, { x: -2, z: 0.5 }),
    false,
    "invulnerable un instante",
  );
  m.invuln = 0;
  assert.equal(em.damageMob(m, 9, { x: -2, z: 0.5 }), true);
  assert.equal(m.dead, true);
  const ids = em.items.map((i) => i.first.id).sort();
  assert.deepEqual(ids, ["carne_cruda", "wool_white"]);
  // No se mata dos veces ni se duplica el botín
  m.invuln = 0;
  assert.equal(em.damageMob(m, 9), false);
  assert.equal(em.items.length, 2);
  // El cadáver desaparece tras la animación
  const ctx = {
    player: player({ x: 50, z: 50 }),
    daylight: 1,
    hostiles: false,
    inventory: new Inventory(),
  };
  for (let t = 0; t < 1; t += 0.05) em.update(0.05, ctx);
  assert.ok(!em.mobs.includes(m), "el cadáver desaparece");
});

test("botín: la probabilidad y los rangos se respetan", () => {
  const { w, g } = flat();
  const lo = new EntityManager(w, () => 0.99);
  const z = lo.spawnMob("zorro_cuarzo", 0, g + 1, 0);
  lo.damageMob(z, 99, null);
  assert.equal(lo.items.length, 0, "azar alto: el fragmento (60 %) no cae");
  const hi = new EntityManager(w, () => 0);
  const t = hi.spawnMob("trufero", 0, g + 1, 0);
  hi.damageMob(t, 99, null);
  assert.equal(hi.items[0].first.count, 1);
  const e = new EntityManager(w, () => 0.9999);
  const t2 = e.spawnMob("trufero", 0, g + 1, 0);
  e.damageMob(t2, 99, null);
  assert.equal(e.items[0].first.count, 3, "máximo del rango");
});

test("IA hostil: el tejedor persigue y ataca con enfriamiento", () => {
  const { w, g } = flat();
  const m = new Mob(1, "tejedor", 0.5, g + 1, 0.5, lcg(2));
  const hits = [];
  let now = 0;
  const P = player({ x: 6.5, z: 0.5, y: g + 1 });
  const ctx = ctxFor(w, P, { damagePlayer: (a, s) => hits.push([a, s, now]) });
  for (; now < 6; now += 0.05) m.update(0.05, ctx);
  assert.ok(hits.length >= 3, `llegó a atacar varias veces (${hits.length})`);
  assert.deepEqual(hits[0].slice(0, 2), [3, "mob"]);
  for (let i = 1; i < hits.length; i++) {
    assert.ok(
      hits[i][2] - hits[i - 1][2] >= 0.95,
      "el enfriamiento de 1 s se respeta",
    );
  }
  // Sin objetivo válido no ataca
  for (const bad of [{ creative: true }, { alive: false }]) {
    const n = new Mob(2, "tejedor", 0.5, g + 1, 0.5, lcg(2));
    const h = [];
    run(
      n,
      ctxFor(w, player({ x: 2, z: 0.5, y: g + 1, ...bad }), {
        damagePlayer: () => h.push(1),
      }),
      3,
    );
    assert.equal(h.length, 0);
  }
  // Con hostiles desactivados tampoco
  const q = new Mob(3, "tejedor", 0.5, g + 1, 0.5, lcg(2));
  const h2 = [];
  run(q, ctxFor(w, P, { hostiles: false, damagePlayer: () => h2.push(1) }), 4);
  assert.equal(h2.length, 0);
});

test("IA hostil: el espectro agota al jugador al golpear", () => {
  const { w, g } = flat();
  const m = new Mob(1, "espectro_raiz", 0.5, g + 1, 0.5, lcg(2));
  let exh = 0,
    dmg = 0;
  run(
    m,
    ctxFor(w, player({ x: 4.5, z: 0.5, y: g + 1 }), {
      damagePlayer: (a) => {
        dmg += a;
      },
      addExhaustion: (x) => {
        exh += x;
      },
    }),
    6,
  );
  assert.ok(dmg >= 2 && exh >= 3);
});

test("IA hostil: la espora estalla con daño según la distancia y se cancela si te alejas", () => {
  const { w, g } = flat();
  const m = new Mob(1, "espora", 0.5, g + 1, 0.5, lcg(2));
  const events = [],
    hits = [];
  const P = player({ x: 2.5, z: 0.5, y: g + 1 });
  const ctx = ctxFor(w, P, {
    damagePlayer: (a, s) => hits.push([a, s]),
    onEvent: (e) => events.push(e),
  });
  for (let t = 0; t < 4 && !m.remove; t += 0.05) m.update(0.05, ctx);
  m.update(0.05, ctx); // un fotograma de más no debe repetir la explosión
  assert.equal(m.remove, true, "estalló y desaparece");
  assert.equal(hits.length, 1);
  assert.equal(hits[0][1], "spore");
  assert.ok(hits[0][0] >= 1 && hits[0][0] <= 10);
  assert.equal(events[0].type, "burst");

  // Cancelación: se acerca, pero el jugador se aleja antes de que termine la mecha
  const n = new Mob(2, "espora", 0.5, g + 1, 0.5, lcg(2));
  const hits2 = [];
  const P2 = player({ x: 2.0, z: 0.5, y: g + 1 });
  const ctx2 = ctxFor(w, P2, { damagePlayer: () => hits2.push(1) });
  run(n, ctx2, 0.8);
  assert.ok(n.fuse > 0, "mecha encendida");
  P2.x = 30; // se aleja
  run(n, ctx2, 3);
  assert.equal(hits2.length, 0);
  assert.equal(n.remove, false);
  assert.ok(n.fuse < 0.5);
});

test("aparición pacífica: hierba, luz, bioma y de noche no", () => {
  const { w } = flat();
  const rng = lcg(11);
  const found = new Set();
  for (let i = 0; i < 300; i++) {
    const s = findPassiveSpawn(w, 0, 0, rng, 1);
    if (s) {
      found.add(s.typeId);
      assert.ok(
        ["lanudo", "trufero", "pico"].includes(s.typeId),
        "tipos de llanura",
      );
    }
  }
  assert.ok(found.size >= 2, `varios tipos (${[...found]})`);
  assert.equal(
    findPassiveSpawn(w, 0, 0, lcg(1), 0.2) ?? null,
    null,
    "de noche no (poca luz)",
  );
  const { w: d } = flat({ biome: BIOME.DESERT });
  let any = false;
  for (let i = 0; i < 100; i++)
    if (findPassiveSpawn(d, 0, 0, lcg(i), 1)) any = true;
  assert.equal(any, false, "sin fauna en el desierto");
  const { w: t } = flat({ biome: BIOME.TAIGA });
  const types = new Set();
  for (let i = 0; i < 300; i++) {
    const s = findPassiveSpawn(t, 0, 0, lcg(i + 1), 1);
    if (s) types.add(s.typeId);
  }
  assert.deepEqual([...types], ["zorro_cuarzo"]);
});

test("aparición hostil: cuevas oscuras por capa, lejos del jugador y no a plena luz", () => {
  const { w, g } = flat({ range: 4, groundY: SEA_LEVEL + 1, light: 0xf0 });
  // Caverna grande en la capa Mares Huecos (y 44–50): sin luz
  for (let x = -60; x <= 60; x++)
    for (let z = -60; z <= 60; z++) {
      if (!w.isLoadedAt(x, z)) continue;
      for (let y = 44; y <= 50; y++) w.setBlock(x, y, z, 0);
    }
  for (const c of w.chunks.values())
    for (let y = 44; y <= 50; y++)
      for (let i = 0; i < 256; i++) c.light[(y << 8) | i] = 0;
  const P = player({ x: 0, y: 45, z: 0 });
  const rng = lcg(5),
    seen = new Set();
  for (let i = 0; i < 400; i++) {
    const s = findHostileSpawn(w, P, rng, 1);
    if (!s) continue;
    seen.add(s.typeId);
    assert.ok(
      Math.hypot(s.x - P.x, (s.y - P.y) * 1.5, s.z - P.z) >= 16,
      "lejos del jugador",
    );
    assert.ok(
      MOB_TYPES[s.typeId].spawn.layers.includes("mares") || s.y > SEA_LEVEL - 1,
      "tipo apto para la capa",
    );
    assert.ok(
      (s.y >= 44 && s.y <= 51) || s.y === g + 1,
      "en la caverna o en superficie",
    );
  }
  assert.ok(seen.size >= 2, `varios hostiles (${[...seen]})`);
  // Todo iluminado: nadie aparece bajo tierra
  for (const c of w.chunks.values())
    for (let y = 44; y <= 50; y++)
      for (let i = 0; i < 256; i++) c.light[(y << 8) | i] = 0xff;
  for (let i = 0; i < 300; i++) {
    const s = findHostileSpawn(w, P, lcg(i + 9), 1);
    assert.ok(!s || s.y > 60, "sin cuevas luminosas");
  }
});

test("aparición hostil: en superficie solo la espora y solo de noche", () => {
  const { w } = flat();
  const P = player({ x: 0, y: SEA_LEVEL + 2, z: 0 });
  const day = new Set(),
    night = new Set();
  for (let i = 0; i < 600; i++) {
    const a = findHostileSpawn(w, P, lcg(i + 1), 1);
    if (a) day.add(a.typeId);
    const b = findHostileSpawn(w, P, lcg(i + 1), 0.2);
    if (b) night.add(b.typeId);
  }
  assert.equal(day.size, 0, "de día no hay hostiles en superficie");
  assert.deepEqual([...night], ["espora"]);
});

test("gestor: aparición automática respeta los límites", () => {
  const { w } = flat({ range: 5 });
  const em = new EntityManager(w, lcg(21));
  const P = player({ x: 0, y: SEA_LEVEL + 2, z: 0 });
  const inv = new Inventory();
  for (let t = 0; t < 60; t += 0.1)
    em.update(0.1, { player: P, daylight: 1, hostiles: true, inventory: inv });
  const c = em.counts(P);
  assert.ok(c.passive >= 4 && c.passive <= 14 + 2, `fauna ${c.passive}`);
  assert.equal(c.hostile, 0, "de día y en superficie no aparecen hostiles");
  // Con el jugador muerto no aparece nada nuevo
  const before = em.mobs.length;
  for (let t = 0; t < 10; t += 0.1)
    em.update(0.1, {
      player: { ...P, alive: false },
      daylight: 1,
      hostiles: true,
      inventory: inv,
    });
  assert.equal(em.mobs.length, before);
});

test("gestor: los hostiles se desvanecen con hostiles desactivados, a plena luz y muy lejos", () => {
  const { w, g } = flat();
  const em = new EntityManager(w, lcg(4));
  const inv = new Inventory();
  const P = player({ x: 30, y: g + 1, z: 0 });
  const run1 = (ctx, secs) => {
    for (let t = 0; t < secs; t += 0.1)
      em.update(0.1, { player: P, inventory: inv, ...ctx });
  };
  em.spawnMob("tejedor", 80, g + 1, 0); // lejos y a la luz, sin objetivo
  run1({ hostiles: true, daylight: 1 }, 8);
  assert.equal(
    em.mobs.filter((m) => m.hostile).length,
    0,
    "a plena luz se desvanece",
  );
  em.spawnMob("espora", 0, g + 1, 0);
  run1({ hostiles: false, daylight: 1 }, 0.2);
  assert.equal(em.mobs.filter((m) => m.hostile).length, 0, "modo pacífico");
  const far = em.spawnMob("lanudo", 500, g + 1, 0);
  run1({ hostiles: true, daylight: 1 }, 0.2);
  assert.ok(!em.mobs.includes(far), "más allá del radio de simulación");
});

test("objetos sueltos: caen, esperan, se recogen y se fusionan", () => {
  const { w, g } = flat();
  const em = new EntityManager(w, () => 0.5);
  const inv = new Inventory();
  const P = player({ x: 10, y: g + 1, z: 0 });
  const it = em.spawnItem({ id: "stone", count: 5 }, 0.5, g + 3, 0.5, {
    vx: 0,
    vy: 0,
    vz: 0,
  });
  const step = (s) => {
    for (let t = 0; t < s; t += 0.05)
      em.update(0.05, {
        player: P,
        daylight: 1,
        hostiles: false,
        inventory: inv,
      });
  };
  step(1.5);
  assert.ok(Math.abs(it.pos.y - (g + 1)) < 0.05, `aterrizó (${it.pos.y})`);
  assert.equal(inv.count("stone"), 0, "lejos: no se recoge");
  // Dos pilas cercanas se fusionan
  const b = em.spawnItem({ id: "stone", count: 7 }, 0.6, g + 1, 0.5, {
    vx: 0,
    vy: 0,
    vz: 0,
  });
  step(1);
  assert.equal(em.items.length, 1);
  assert.equal(em.items[0].first.count, 12);
  // Imán + recogida
  P.x = 2.5;
  P.z = 0.5;
  step(3);
  assert.equal(inv.count("stone"), 12);
  assert.equal(em.items.length, 0);
  void b;
});

test("objetos sueltos: respetan el retardo, el inventario lleno y las herramientas", () => {
  const { w, g } = flat();
  const em = new EntityManager(w, () => 0.5);
  const inv = new Inventory();
  const P = player({ x: 0.5, y: g + 1, z: 0.5 });
  const mk = (stack) =>
    em.spawnItem(stack, 0.5, g + 1, 0.5, { vx: 0, vy: 0, vz: 0 });
  mk({ id: "dirt", count: 1 });
  em.update(0.05, { player: P, daylight: 1, hostiles: false, inventory: inv });
  assert.equal(inv.count("dirt"), 0, "retardo de recogida");
  for (let t = 0; t < 1; t += 0.05)
    em.update(0.05, {
      player: P,
      daylight: 1,
      hostiles: false,
      inventory: inv,
    });
  assert.equal(inv.count("dirt"), 1);
  // Inventario lleno: el objeto se queda
  for (let i = 0; i < 36; i++) inv.add("stone", 64);
  mk({ id: "sand", count: 3 });
  for (let t = 0; t < 2; t += 0.05)
    em.update(0.05, {
      player: P,
      daylight: 1,
      hostiles: false,
      inventory: inv,
    });
  assert.equal(inv.count("sand"), 0);
  assert.equal(em.items.length, 1);
  // Las herramientas conservan su durabilidad
  const inv2 = new Inventory();
  mk({ id: "pico_hierro", count: 1, dur: 77 });
  for (let t = 0; t < 2; t += 0.05)
    em.update(0.05, {
      player: P,
      daylight: 1,
      hostiles: false,
      inventory: inv2,
    });
  assert.equal(inv2.slots.find((s) => s?.id === "pico_hierro").dur, 77);
});

test("mochila: se recoge completa o por partes y nunca caduca", () => {
  const { w, g } = flat();
  const em = new EntityManager(w, () => 0.5);
  const bag = em.spawnBag(
    [
      { id: "stone", count: 64 },
      { id: "dirt", count: 10 },
      { id: "pico_piedra", count: 1, dur: 50 },
    ],
    0.5,
    g + 1,
    0.5,
  );
  const P = player({ x: 0.5, y: g + 1, z: 0.5 });
  const inv = new Inventory();
  for (let i = 0; i < 35; i++) inv.add("sand", 64); // queda 1 casilla libre
  const step = (s) => {
    for (let t = 0; t < s; t += 0.1)
      em.update(0.1, {
        player: P,
        daylight: 1,
        hostiles: false,
        inventory: inv,
      });
  };
  step(3);
  assert.equal(em.items.length, 1, "la mochila sigue ahí con lo que no cupo");
  assert.ok(bag.stacks.length >= 1);
  assert.equal(inv.count("stone") + inv.count("dirt"), 64, "cupo una casilla");
  // Hace sitio y recoge el resto
  for (let i = 0; i < 35; i++) inv.slots[i] = null;
  step(2);
  assert.equal(em.items.length, 0);
  assert.equal(inv.count("stone"), 64);
  assert.equal(inv.count("dirt"), 10);
  assert.equal(inv.slots.find((s) => s?.id === "pico_piedra").dur, 50);
  // No caduca
  const b2 = em.spawnBag([{ id: "dirt", count: 1 }], 100, g + 1, 100);
  for (let t = 0; t < 400; t += 5) b2.update(5, w);
  assert.equal(b2.remove, false);
});

test("guardado de entidades: solo pacíficas cercanas, objetos y mochilas", () => {
  const { w, g } = flat();
  const em = new EntityManager(w, lcg(1));
  em.spawnMob("lanudo", 3, g + 1, 3);
  em.spawnMob("tejedor", 5, g + 1, 5);
  em.spawnMob("pico", 400, g + 1, 0); // fuera del radio
  em.spawnItem({ id: "dirt", count: 2 }, 1, g + 1, 1);
  em.spawnBag([{ id: "stone", count: 9 }], 2, g + 1, 2);
  const data = JSON.parse(JSON.stringify(em.toJSON({ x: 0, z: 0 })));
  assert.deepEqual(
    data.mobs.map((m) => m.type),
    ["lanudo"],
  );
  assert.equal(data.items.length, 2);
  const em2 = new EntityManager(w, lcg(2));
  em2.restore(data);
  assert.equal(em2.mobs.length, 1);
  assert.equal(em2.mobs[0].typeId, "lanudo");
  assert.equal(em2.items.length, 2);
  assert.equal(em2.items.find((i) => i.kind === "bag").first.count, 9);
});

test("herramientas: el daño crece con el tipo y el nivel", () => {
  assert.equal(getItem("espada_madera").tool.damage, 4);
  assert.equal(getItem("espada_hierro").tool.damage, 6);
  assert.ok(
    getItem("hacha_piedra").tool.damage < getItem("espada_piedra").tool.damage,
  );
  assert.ok(getItem("pico_madera").tool.damage > 1);
});
