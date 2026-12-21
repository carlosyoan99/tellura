import test from "node:test";
import assert from "node:assert/strict";

import { EventBus } from "../src/story/EventBus.js";
import {
  DaysClock,
  dayFraction,
  isNight,
  nextDawn,
} from "../src/story/DaysClock.js";
import {
  createStory,
  sanitizeStory,
  serializeStory,
  applyStoryEvent,
  computeEpilogue,
} from "../src/story/Story.js";
import { EventDirector, eventRoll } from "../src/story/EventDirector.js";
import { DAY_LENGTH } from "../src/config.js";

test("bus de eventos: suscripción, baja y eventos globales", () => {
  const bus = new EventBus();
  const got = [];
  const all = [];
  const off = bus.on("bloque_roto", (e) => got.push(e));
  bus.on("*", (e) => all.push(e.type));
  bus.emit("bloque_roto", { name: "stone" });
  off();
  bus.emit("bloque_roto", { name: "dirt" });
  assert.equal(got.length, 1);
  assert.equal(got[0].name, "stone");
  assert.deepEqual(all, ["bloque_roto", "bloque_roto"]);
});

test("reloj de días: cuenta amaneceres reales e ignora saltos (tecla T)", () => {
  const clock = new DaysClock(1);
  const dl = 1200;
  clock.reset(1, dl * 0.9);
  assert.equal(clock.update(1, dl * 0.9 + 1, dl), false);
  // Cruza el amanecer de forma continua
  assert.equal(clock.update(1, dl * 0.9 + 2, dl), false);
  clock.prevTime = dl - 0.01;
  assert.equal(clock.update(0.02, dl + 0.01, dl), true);
  assert.equal(clock.days, 2);
  // Salto de la tecla T: no suma día
  assert.equal(clock.update(0.016, dl * 3.25, dl), false);
  assert.equal(clock.days, 2);
  // Tras el salto, el tiempo sigue normalmente
  assert.equal(clock.update(0.016, dl * 3.25 + 0.016, dl), false);
  assert.equal(clock.days, 2);
});

test("reloj de días: dormir avanza el día explícitamente", () => {
  const clock = new DaysClock(3);
  clock.reset(3, 100);
  clock.sleepAdvance(1205, 1);
  assert.equal(clock.days, 4);
});

test("día/noche: fracción, noche y siguiente amanecer", () => {
  assert.equal(dayFraction(DAY_LENGTH * 0.25, DAY_LENGTH), 0.25);
  assert.equal(isNight(DAY_LENGTH * 0.25, DAY_LENGTH), false);
  assert.equal(isNight(DAY_LENGTH * 0.75, DAY_LENGTH), true);
  assert.equal(nextDawn(DAY_LENGTH * 0.75, DAY_LENGTH), DAY_LENGTH);
  assert.equal(nextDawn(DAY_LENGTH * 1.2, DAY_LENGTH), DAY_LENGTH * 2);
});

test("story: creación, eventos de estadísticas y decisiones", () => {
  const s = createStory("prospector");
  assert.equal(s.days, 1);
  assert.equal(s.decisions.latido, "prospector");
  applyStoryEvent(s, {
    type: "bloque_roto",
    name: "veta_cobre",
    ore: true,
    underground: true,
    lit: false,
  });
  applyStoryEvent(s, {
    type: "bloque_roto",
    name: "stone",
    underground: true,
    lit: true,
  });
  applyStoryEvent(s, {
    type: "bloque_colocado",
    name: "torch",
    underground: true,
  });
  applyStoryEvent(s, { type: "criatura_vista", mob: "fanal" });
  applyStoryEvent(s, { type: "criatura_muerta", mob: "fanal" });
  applyStoryEvent(s, { type: "capa_vista", layer: "raices" });
  applyStoryEvent(s, { type: "bioma_visto", biome: 3 });
  applyStoryEvent(s, { type: "escuchar", layer: "raices", seconds: 4 });
  applyStoryEvent(s, { type: "faro_encendido" });
  applyStoryEvent(s, { type: "faro_comodidades", count: 5 });
  applyStoryEvent(s, { type: "encuentro", id: "trufo" });
  assert.equal(s.stats.bloquesRotos.veta_cobre, 1);
  assert.equal(s.stats.minerales, 1);
  assert.equal(s.stats.cavernaSinLuz, 1);
  assert.equal(s.stats.antorchas, 1);
  assert.equal(s.stats.criaturas.fanal, 2);
  assert.deepEqual(s.stats.capasVistas, ["raices"]);
  assert.deepEqual(s.stats.biomasVistos, [3]);
  assert.equal(s.stats.escuchaSegundos, 4);
  assert.equal(s.decisions.listen.raices, 4);
  assert.equal(s.decisions.faros.comforts, 5);
  assert.equal(s.decisions.hogar, 5);
  assert.equal(s.flags.primer_faro, true);
  assert.equal(s.flags.faro_completo, true);
  assert.deepEqual(s.decisions.vinculo, ["trufo"]);
});

test("story: saneado de datos corruptos sin perder el mundo", () => {
  const bad = {
    days: "x",
    flags: { ok: true, nope: "sí" },
    faros: [{ x: 1, y: 2, z: 3 }, { x: "mal" }, null],
    ropes: [{ x: 0, y: 5, z: 0, uses: 999, maxUses: 20 }, { z: 4 }],
    stats: {
      bloquesRotos: { stone: 3, mal: -2, otro: "7" },
      criaturas: { lanudo: 2 },
      capasVistas: ["raices", "inventada", "raices"],
      biomasVistos: [3, 99, "x"],
    },
    decisions: {
      listen: { raices: 2 },
      latido: "otro",
      faros: { lit: 99 },
      hogar: 99,
    },
  };
  const s = sanitizeStory(bad, "explorador");
  assert.equal(s.days, 1);
  assert.equal(s.flags.ok, true);
  assert.equal(s.flags.nope, "sí" === "sí" ? true : false);
  assert.equal(s.faros.length, 1);
  assert.equal(s.ropes.length, 1);
  assert.equal(s.ropes[0].uses, 20);
  assert.equal(s.stats.bloquesRotos.stone, 3);
  assert.equal(s.stats.bloquesRotos.otro, 7);
  assert.equal(s.stats.bloquesRotos.mal, undefined);
  assert.deepEqual(s.stats.capasVistas, ["raices"]);
  assert.deepEqual(s.stats.biomasVistos, [3]);
  assert.equal(s.decisions.latido, "explorador");
  assert.equal(s.decisions.hogar, 5);
  assert.equal(s.decisions.faros.lit, 1);
  // serializar y volver a sanear conserva el estado
  const round = sanitizeStory(serializeStory(s));
  assert.deepEqual(round, s);
});

test("story: epílogo puro y orden de desempate", () => {
  assert.equal(computeEpilogue({}), "ultima-prospectora");
  assert.equal(
    computeEpilogue({ hogar: 5, faros: { lit: 2 }, vinculo: ["a"] }),
    "farera",
  );
  assert.equal(
    computeEpilogue({
      hogar: 5,
      faros: { lit: 2 },
      listen: { altos: 80 },
      ruinsRead: 3,
    }),
    "farera",
  );
  assert.equal(
    computeEpilogue({ listen: { altos: 80 }, ruinsRead: 3 }),
    "escucha",
  );
  assert.equal(computeEpilogue({ vinculo: ["a", "b", "c"] }), "sembradora");
});

test("director: determinismo, guion de primera noche y un evento a la vez", () => {
  const roll1 = eventRoll(123, 4, "trufo");
  const roll2 = eventRoll(123, 4, "trufo");
  assert.equal(roll1, roll2);
  assert.ok(roll1 >= 0 && roll1 < 1);
  assert.notEqual(roll1, eventRoll(124, 4, "trufo"));

  const mk = () => {
    const story = createStory();
    const director = new EventDirector(99);
    return { story, director };
  };
  const snap = (over = {}) => ({
    seed: 99,
    day: 1,
    time: DAY_LENGTH * 0.5,
    dayLength: DAY_LENGTH,
    timeFrac: 0.5,
    night: false,
    layer: "altos",
    biome: 2,
    light: 12,
    ...over,
  });

  // Anochecer: dispara aviso una sola vez y queda activo (no dispara otro)
  const a = mk();
  const first = a.director.update(0.1, snap({ timeFrac: 0.5 }), a.story);
  assert.equal(first.length, 1);
  assert.equal(first[0].id, "primera_noche_aviso");
  assert.ok(a.story.flags.primera_noche_aviso);
  const blocked = a.director.update(
    0.1,
    snap({ night: true, light: 3 }),
    a.story,
  );
  assert.equal(blocked.length, 0, "solo un evento activo a la vez");
  // Tras agotarse, entra la oscuridad
  let later = [];
  for (let t = 0; t < 7.5; t += 0.5)
    later.push(
      ...a.director.update(0.5, snap({ night: true, light: 3 }), a.story),
    );
  assert.equal(later.length, 1);
  assert.equal(later[0].id, "primera_noche_oscuridad");
  // No se repite (ni al momento ni cuando se agota su ventana activa)
  for (let t = 0; t < 12; t += 1)
    assert.equal(
      a.director.update(1, snap({ night: true, light: 3 }), a.story).length,
      0,
    );

  // Mismo mundo y mismo día ⇒ mismas decisiones
  const b = mk();
  const c = mk();
  const s = snap({ night: true, layer: "altos" });
  const rb = b.director.update(0.1, s, b.story);
  const rc = c.director.update(0.1, s, c.story);
  assert.deepEqual(
    rb.map((e) => e.id),
    rc.map((e) => e.id),
  );
});

test("director: trufero solo de noche, cerca de un Faro y con probabilidad determinista", () => {
  const story = createStory();
  story.flags.primera_noche_aviso = true;
  story.faros.push({ x: 0, y: 80, z: 0 });
  const director = new EventDirector(42);
  const base = {
    day: 2,
    time: DAY_LENGTH * 1.75,
    dayLength: DAY_LENGTH,
    timeFrac: 0.75,
    night: true,
    layer: "altos",
    biome: 2,
    light: 4,
  };
  let fired = null;
  for (let attempt = 0; attempt < 40 && !fired; attempt++) {
    const st = createStory();
    st.flags = { ...story.flags };
    st.faros = [...story.faros];
    const d = new EventDirector(attempt);
    const out = d.update(0.1, base, st);
    if (out.length && out[0].id === "trufo") fired = out[0];
  }
  assert.ok(fired, "con alguna semilla aparece Trufo de noche junto al Faro");
  // De día no aparece
  const st2 = createStory();
  st2.flags = { ...story.flags };
  st2.faros = [...story.faros];
  const d2 = new EventDirector(42);
  const day = {
    ...base,
    time: DAY_LENGTH * 1.25,
    timeFrac: 0.25,
    night: false,
    light: 14,
  };
  let anyTrufo = false;
  for (let k = 0; k < 20; k++) {
    d2.setSeed(k);
    const out = d2.update(0.1, day, createStory());
    if (out.some((e) => e.id === "trufo")) anyTrufo = true;
  }
  assert.equal(anyTrufo, false);
});

test("director: eventos raros deterministas con enfriamiento", () => {
  const mkStory = () => {
    const s = createStory();
    s.flags.primera_noche_aviso = true;
    s.flags.primera_noche_oscuridad = true;
    s.flags.pista_escuchar = true;
    return s;
  };
  const base = {
    day: 5,
    time: DAY_LENGTH * 4.75,
    dayLength: DAY_LENGTH,
    timeFrac: 0.75,
    night: true,
    layer: "altos",
    biome: 2,
    light: 4,
  };
  let fired = null;
  for (let seed = 0; seed < 200 && !fired; seed++) {
    const st = mkStory();
    const out = new EventDirector(seed).update(0.1, base, st);
    if (out.some((e) => e.id === "estrella_fugaz")) fired = { seed, st, out };
  }
  assert.ok(fired, "con alguna semilla aparece una estrella fugaz");
  assert.equal(fired.out[0].type, "mundo");
  // Mismo mundo/día ⇒ mismo resultado.
  const stA = mkStory();
  const stB = mkStory();
  const a = new EventDirector(fired.seed).update(0.1, base, stA);
  const b = new EventDirector(fired.seed).update(0.1, base, stB);
  assert.deepEqual(
    a.map((e) => e.id),
    b.map((e) => e.id),
  );
  assert.ok(stA.flags.cd_estrella_fugaz >= base.day + 6);
  // En enfriamiento no vuelve a salir.
  const next = new EventDirector(fired.seed).update(
    0.1,
    { ...base, day: base.day + 1 },
    fired.st,
  );
  assert.ok(!next.some((e) => e.id === "estrella_fugaz"));
  // Antes del día 3 no hay eventos raros.
  const early = mkStory();
  const outEarly = new EventDirector(fired.seed).update(
    0.1,
    { ...base, day: 2 },
    early,
  );
  assert.ok(!outEarly.some((e) => e.type === "mundo"));
  // Capas profundas tienen sus propios ecos raros.
  for (const layer of ["raices", "mares", "corazon"]) {
    let any = false;
    for (let seed = 0; seed < 100 && !any; seed++) {
      const st = mkStory();
      const out = new EventDirector(seed).update(
        0.1,
        { ...base, layer, night: false },
        st,
      );
      if (out.some((e) => e.type === "mundo" && e.id !== "estrella_fugaz"))
        any = true;
    }
    assert.ok(any, `evento raro en ${layer}`);
  }
});
