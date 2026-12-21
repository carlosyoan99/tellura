import test from "node:test";
import assert from "node:assert/strict";

import "../src/blocks/blocks.js";
import { createStory, sanitizeStory } from "../src/story/Story.js";
import {
  ACHIEVEMENTS,
  evaluateAchievements,
  achievementView,
} from "../src/story/achievements.js";

test("logros: catálogo estable y sin duplicados", () => {
  assert.ok(ACHIEVEMENTS.length >= 8);
  assert.equal(
    new Set(ACHIEVEMENTS.map((a) => a.id)).size,
    ACHIEVEMENTS.length,
  );
  for (const a of ACHIEVEMENTS) {
    assert.ok(a.name);
    assert.ok(a.desc);
    assert.equal(typeof a.check, "function");
  }
});

test("logros: se desbloquean una sola vez y persisten en story", () => {
  const story = createStory();
  story.decisions.faros.lit = 1;
  story.flags.faro = true;
  const a = evaluateAchievements(story);
  assert.ok(a.some((x) => x.id === "primer_faro"));
  const again = evaluateAchievements(story);
  assert.equal(
    again.some((x) => x.id === "primer_faro"),
    false,
  );
  assert.equal(
    story.achievements.filter((x) => x.id === "primer_faro").length,
    1,
  );

  const loaded = sanitizeStory(story);
  assert.equal(
    loaded.achievements.some((x) => x.id === "primer_faro"),
    true,
  );
});

test("logros: final y códice se reflejan en la vista", () => {
  const story = createStory();
  story.ruinsRead = [1, 2, 3, 4, 5];
  story.flags.codice_completo = true;
  story.flags.ending = true;
  evaluateAchievements(story);
  const view = achievementView(story);
  assert.equal(view.find((a) => a.id === "codice_completo").unlocked, true);
  assert.equal(view.find((a) => a.id === "corazon_recuerda").unlocked, true);
});
