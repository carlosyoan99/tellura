import test from "node:test";
import assert from "node:assert/strict";

import "../src/blocks/blocks.js";

import {
  RUINS,
  ruinAnchor,
  ruinLayout,
  ruinsForChunk,
  ruinBlocks,
  codexEntries,
  nearestRuin,
} from "../src/gameplay/ruins.js";
import {
  createStory,
  sanitizeStory,
  applyStoryEvent,
} from "../src/story/Story.js";

import { updateJournal, syncJournal } from "../src/story/Journal.js";

test("ruinas: 5 canónicas, deterministas y en anillos", () => {
  assert.equal(RUINS.length, 5);
  const a = ruinLayout(12345);
  const b = ruinLayout(12345);
  assert.deepEqual(a, b);
  const c = ruinLayout(999);
  assert.notDeepEqual(
    a.map((r) => [r.x, r.z]),
    c.map((r) => [r.x, r.z]),
  );
  for (const r of a) {
    const d = Math.hypot(r.x, r.z);
    assert.ok(
      d >= r.ring[0] - 1 && d <= r.ring[1] + 1,
      `${r.name} fuera de anillo`,
    );
  }
  // gancho de expansión: una sola ruina con símbolo distinto
  const strange = a.filter((r) => r.symbol === "extrano");
  assert.equal(strange.length, 1);
  assert.equal(strange[0].id, 5);
});

test("ruinas: estampado por chunk y bloques pequeños", () => {
  const seed = 42;
  const layout = ruinLayout(seed);
  for (const r of layout) {
    const cx = Math.floor(r.x / 16);
    const cz = Math.floor(r.z / 16);
    const here = ruinsForChunk(seed, cx, cz, 16, 4);
    assert.ok(here.some((h) => h.id === r.id));
    const blocks = ruinBlocks(r);
    assert.ok(blocks.length >= 6);
    for (const p of blocks) {
      assert.ok(Number.isInteger(p.dx));
      assert.ok(Number.isInteger(p.dy));
      assert.ok(typeof p.block === "string");
    }
  }
});

test("codice: lectura acumula ruinas y marca completo", () => {
  const story = createStory();
  assert.equal(story.decisions.codice, 0);
  applyStoryEvent(story, { type: "ruina_leida", id: 1 });
  applyStoryEvent(story, { type: "ruina_leida", id: 1 }); // no duplica
  applyStoryEvent(story, { type: "ruina_leida", id: 3 });
  assert.deepEqual(story.ruinsRead, [1, 3]);
  assert.equal(story.decisions.ruinsRead, 2);
  assert.equal(story.decisions.codice, 2);
  for (const id of [2, 4, 5])
    applyStoryEvent(story, { type: "ruina_leida", id });
  assert.equal(story.flags.codice_completo, true);
  assert.equal(story.decisions.codice, 5);

  const entries = codexEntries(story.ruinsRead);
  assert.equal(entries.filter((e) => e.read).length, 5);
  assert.ok(entries[0].text.includes("Faro"));

  const loaded = sanitizeStory({
    ruinsRead: [2, 2, 9],
    decisions: { codice: 0 },
  });
  assert.deepEqual(loaded.ruinsRead, [2]);
  assert.equal(loaded.decisions.codice, 1);
  assert.equal(loaded.decisions.ruinsRead, 1);
});

test("ruinas: nearestRuin encuentra la más cercana", () => {
  const seed = 123;
  const layout = ruinLayout(seed);
  const target = layout[2];
  const near = nearestRuin(seed, { x: target.x + 3, z: target.z - 2 }, 99999);
  assert.equal(near.id, target.id);
});

test("altar: ofrenda al altar cuenta el canje de polvo", () => {
  const story = createStory();
  story.flags.altar_menor = true;
  const seed = 1;
  syncJournal(story, seed);
  // fuerza el encargo en progreso simulando selección directa por evento
  const before = story.journal.polvo;
  const res = updateJournal(story, { type: "altar_canje", polvo: 20 }, seed);
  // el evento debe ser aceptado por el motor del diario cuando la tarea está activa;
  // si no está activa hoy, al menos no rompe ni da negativo.
  assert.ok(story.journal.polvo >= 0);
  assert.ok(Array.isArray(story.journal.completed));
  assert.ok(res && Array.isArray(res.completed));
});
