import test from "node:test";
import assert from "node:assert/strict";

import "../src/blocks/blocks.js";
import {
  TASKS,
  TASK_BY_ID,
  MILESTONES,
  DAILY_REWARD,
  WEEKLY_REWARD,
  weekOf,
  dailyKey,
  weeklyKey,
  occurrenceKey,
  selectTasks,
  updateJournal,
  syncJournal,
  evaluateMilestones,
  taskProgress,
  taskReward,
  bestiaryView,
  knownCreatureCount,
} from "../src/story/Journal.js";
import {
  createStory,
  sanitizeStory,
  serializeStory,
} from "../src/story/Story.js";
import { EventDirector, eventRoll } from "../src/story/EventDirector.js";
import { MOB_IDS } from "../src/entities/EntityTypes.js";

function findSeed(taskId, day = 1, kind = "daily") {
  for (let seed = 0; seed < 20000; seed++) {
    const story = createStory();
    story.days = day;
    const sel = selectTasks(story, seed);
    const pool = kind === "weekly" ? sel.weekly : sel.daily;
    if (pool.some((t) => t.id === taskId)) return seed;
  }
  throw new Error(`No hay semilla para ${taskId}`);
}

function runEvents(seed, events) {
  const story = createStory();
  const done = [];
  const milestones = [];
  for (const evt of events) {
    const res = updateJournal(story, evt, seed);
    done.push(...res.completed);
    milestones.push(...res.milestones);
  }
  return { story, done, milestones };
}

test("diario: catálogo de 15 encargos, 16 hitos y bestiario de 11 criaturas", () => {
  assert.equal(TASKS.length, 15);
  assert.equal(MILESTONES.length, 16);
  assert.equal(MOB_IDS.length, 11);
  assert.equal(bestiaryView(createStory()).length, 11);
  assert.equal(knownCreatureCount(createStory()), 0);
  // Todos los encargos dan Polvo de Veta y ninguno exige combate.
  for (const t of TASKS) {
    assert.ok(t.parts.length > 0);
    assert.ok(t.name.length > 0);
    assert.ok(t.desc.length > 0);
    assert.equal(
      taskReward(createStory(), t),
      t.kind === "daily" ? DAILY_REWARD : WEEKLY_REWARD,
    );
  }
  assert.equal(new Set(TASKS.map((t) => t.id)).size, TASKS.length);
  assert.equal(new Set(MILESTONES.map((m) => m.id)).size, MILESTONES.length);
});

test("diario: 3 encargos diarios y 1 semanal deterministas por semilla y día", () => {
  const mk = (day) => {
    const s = createStory();
    s.days = day;
    return s;
  };
  const a = selectTasks(mk(1), 42);
  const b = selectTasks(mk(1), 42);
  const ids = (sel) => sel.tasks.map((t) => t.id);
  assert.deepEqual(ids(a), ids(b));
  assert.equal(a.daily.length, 3);
  assert.equal(a.weekly.length, 1);
  assert.equal(new Set(ids(a)).size, 4);
  assert.equal(a.week, 1);
  assert.equal(weekOf(1), 1);
  assert.equal(weekOf(7), 1);
  assert.equal(weekOf(8), 2);
  assert.equal(weekOf(14), 2);
  assert.equal(weekOf(15), 3);
  assert.equal(dailyKey("x", 3), "x@d3");
  assert.equal(weeklyKey("x", 8), "x@w2");
  assert.equal(
    occurrenceKey(TASK_BY_ID.muestra_mineral, 3),
    "muestra_mineral@d3",
  );
  assert.equal(occurrenceKey(TASK_BY_ID.cartografia, 8), "cartografia@w2");
  // El semanal se mantiene toda la semana; el diario cambia con el día.
  const week = [1, 2, 3, 4, 5, 6, 7].map(
    (d) => selectTasks(mk(d), 42).weekly[0].id,
  );
  assert.equal(new Set(week).size, 1);
  let changed = false;
  for (let seed = 0; seed < 60 && !changed; seed++) {
    const d1 = selectTasks(mk(1), seed)
      .daily.map((t) => t.id)
      .join();
    const d2 = selectTasks(mk(2), seed)
      .daily.map((t) => t.id)
      .join();
    if (d1 !== d2) changed = true;
  }
  assert.ok(changed, "los diarios rotan con el día");
  let other = false;
  for (let seed = 1; seed < 60 && !other; seed++) {
    const base = selectTasks(mk(1), 42)
      .daily.map((t) => t.id)
      .join();
    const alt = selectTasks(mk(1), seed)
      .daily.map((t) => t.id)
      .join();
    if (base !== alt) other = true;
  }
  assert.ok(other, "otra semilla cambia los encargos");
  // Los encargos reservados a 0.4 no se ofrecen en 0.3.
  for (let seed = 0; seed < 200; seed++)
    for (let day = 1; day <= 30; day++) {
      const sel = selectTasks(mk(day), seed);
      assert.ok(!ids(sel).includes("ofrenda_al_altar"));
      assert.ok(!ids(sel).includes("vigilia"));
    }
  // Todos los ofrecidos cumplen su condición de disponibilidad.
  for (let seed = 0; seed < 100; seed++) {
    const s = mk(4);
    for (const t of selectTasks(s, seed).tasks)
      assert.ok(
        !t.available || t.available(s),
        `${t.id} debería estar disponible`,
      );
  }
});

test("diario: los encargos avanzan con eventos del bus y pagan una sola vez", () => {
  const cases = [
    [
      "muestra_mineral",
      Array.from({ length: 16 }, () => ({ type: "bloque_roto", ore: true })),
    ],
    [
      "lena_y_lumbre",
      [
        ...Array.from({ length: 4 }, () => ({
          type: "bloque_roto",
          name: "log_oak",
        })),
        { type: "receta", id: "palo", count: 4 },
        { type: "receta", id: "palo", count: 4 },
      ],
    ],
    [
      "cosecha_serena",
      Array.from({ length: 6 }, () => ({
        type: "objeto_recogido",
        id: "manzana",
        count: 1,
      })),
    ],
    [
      "sendero_de_luz",
      Array.from({ length: 8 }, () => ({
        type: "bloque_colocado",
        name: "torch",
        underground: true,
      })),
    ],
    [
      "observacion_natural",
      [
        { type: "criatura_vista", mob: "lanudo" },
        { type: "criatura_vista", mob: "lanudo" },
        { type: "criatura_vista", mob: "pico" },
        { type: "criatura_vista", mob: "fanal" },
      ],
    ],
    ["descenso_sereno", [{ type: "capa_vista", layer: "raices" }]],
    [
      "escucha_atenta",
      [
        { type: "escuchar", seconds: 4 },
        { type: "escuchar", seconds: 6 },
      ],
    ],
    ["manos_habiles", [{ type: "receta", id: "pico_piedra", count: 1 }]],
    [
      "hogar_calido",
      [
        { type: "bloque_colocado", name: "furnace" },
        { type: "bloque_colocado", name: "chest" },
      ],
    ],
    ["cartografia", [2, 3, 4].map((biome) => ({ type: "bioma_visto", biome }))],
    [
      "expedicion_vertical",
      [{ type: "capa_vista", layer: "mares", nueva: true }],
    ],
    ["gran_obra", [{ type: "faro_comodidades", count: 1 }]],
    [
      "bestiario_semanal",
      [{ type: "criatura_vista", mob: "lanudo", nueva: true }],
    ],
  ];
  for (const [id, events] of cases) {
    const task = TASK_BY_ID[id];
    const seed = findSeed(id, 1, task.kind);
    const { story, done } = runEvents(seed, events);
    assert.ok(
      done.some((c) => c.id === id),
      `${id} debería completarse`,
    );
    assert.ok(
      story.journal.completed.includes(occurrenceKey(task, 1)),
      `${id} queda sellado en completed`,
    );
    const polvo = story.journal.polvo;
    const expected = done.reduce((a, c) => a + c.reward, 0);
    assert.equal(polvo, expected);
    // Repetir el último evento no vuelve a pagar.
    const again = updateJournal(story, events[events.length - 1], seed);
    assert.equal(again.completed.length, 0);
    assert.equal(story.journal.polvo, polvo);
  }
});

test("diario: progreso parcial visible y objetivo multi-parte", () => {
  const seed = findSeed("lena_y_lumbre");
  const story = createStory();
  updateJournal(story, { type: "bloque_roto", name: "log_oak" }, seed);
  updateJournal(story, { type: "bloque_roto", name: "log_birch" }, seed);
  const parts = taskProgress(story, TASK_BY_ID.lena_y_lumbre, 1);
  assert.deepEqual(
    parts.map((p) => [p.key, p.value, p.goal, p.done]),
    [
      ["troncos", 2, 4, false],
      ["palos", 0, 8, false],
    ],
  );
  assert.equal(story.journal.polvo, 0);
});

test("diario: hitos permanentes, recompensas e idempotencia", () => {
  const story = createStory();
  story.stats.biomasVistos = [1, 2, 3, 4, 5, 6];
  story.stats.capasVistas = ["altos", "raices", "mares", "corazon"];
  for (const id of MOB_IDS.slice(0, 8)) story.stats.criaturas[id] = 1;
  story.flags.faro_completo = true;
  story.flags.veta_viva = true;
  story.stats.cavernaSinLuz = 50;
  story.ruinsRead = [1, 2, 3, 4, 5];

  const first = evaluateMilestones(story);
  assert.equal(first.length, 8);
  assert.equal(story.journal.milestones.length, 8);
  assert.equal(story.journal.polvo, 350);
  assert.ok(story.journal.unlocks.includes("receta_cosmetica"));
  assert.ok(story.journal.unlocks.includes("estandarte"));
  assert.ok(story.journal.unlocks.includes("receta_yunque_de_vetas"));
  const again = evaluateMilestones(story);
  assert.equal(again.length, 0);
  assert.equal(story.journal.polvo, 350);

  // syncJournal también los evalúa y persiste una sola vez.
  const s2 = createStory();
  s2.stats.biomasVistos = [1, 2, 3, 4, 5, 6];
  s2.stats.capasVistas = ["altos", "raices", "mares", "corazon"];
  const res = syncJournal(s2, 7);
  assert.ok(res.milestones.some((m) => m.id === "cartografo"));
  assert.equal(s2.journal.polvo, 200);
  assert.equal(syncJournal(s2, 7).milestones.length, 0);
  assert.equal(s2.journal.polvo, 200);
});

test("diario: guardado aditivo, saneado y compatibilidad con mundos antiguos", () => {
  const old = {
    days: 3,
    stats: { criaturas: { lanudo: 2 } },
    decisions: { latido: "explorador" },
    journal: { polvo: "12x" },
  };
  const s = sanitizeStory(old);
  assert.equal(s.journal.polvo, 0);
  assert.deepEqual(s.journal.progress, {});
  assert.deepEqual(s.journal.milestones, []);
  assert.deepEqual(s.journal.unlocks, []);

  const bad = createStory();
  bad.journal.polvo = 37;
  bad.journal.completed = ["a@d1", 7, "x"];
  bad.journal.progress = { "a@d1:x": 4, mal: -2, otro: "3" };
  bad.journal.milestones = ["cartografo", "cartografo", 9];
  bad.journal.unlocks = ["estandarte", "estandarte", 5];
  const clean = sanitizeStory(JSON.parse(JSON.stringify(bad)));
  assert.equal(clean.journal.polvo, 37);
  assert.deepEqual(clean.journal.completed, ["a@d1", "x"]);
  assert.deepEqual(clean.journal.progress, { "a@d1:x": 4, otro: 3 });
  assert.deepEqual(clean.journal.milestones, ["cartografo"]);
  assert.deepEqual(clean.journal.unlocks, ["estandarte"]);
  const round = sanitizeStory(serializeStory(clean));
  assert.deepEqual(round, clean);

  const b = bestiaryView(clean);
  assert.ok(b.find((x) => x.id === "lanudo").seen === false);
  clean.stats.criaturas.lanudo = 3;
  assert.equal(knownCreatureCount(clean), 1);
});

test("diario: el cambio de día no penaliza ni borra Polvo", () => {
  const story = createStory();
  story.journal.polvo = 90;
  syncJournal(story, 5);
  const before = story.journal.polvo;
  story.days = 2;
  syncJournal(story, 5);
  assert.equal(story.journal.polvo, before);
  assert.equal(story.journal.week, 1);
  story.days = 8;
  syncJournal(story, 5);
  assert.equal(story.journal.polvo, before);
  assert.equal(story.journal.week, 2);
  assert.equal(story.journal.dailySeed, 8);
});

test("diario: semilla y día cambian selección con eventRoll consistente", () => {
  const story = createStory();
  const sel = selectTasks(story, 99);
  for (const t of sel.daily) {
    const roll = eventRoll(99, 1, `daily:${t.id}`);
    assert.ok(roll >= 0 && roll < 1);
  }
  assert.ok(Array.isArray(new EventDirector(99).update(0, {}, null)));
});
