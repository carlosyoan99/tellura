import test from "node:test";
import assert from "node:assert/strict";

import {
  PULSE_PERIODS,
  PULSE_WINDOW,
  PULSE_BONUS,
  LATIDO_DURATION,
  pulsePeriod,
  pulsePhase,
  inPulseWindow,
  pulseSpeedMultiplier,
  isLatidoDay,
  latidoDue,
  latidoDuration,
  latidoActive,
  rollPulseExtraLoot,
} from "../src/gameplay/pulse.js";
import { hostileCap } from "../src/entities/EntityManager.js";
import {
  createStory,
  sanitizeStory,
  serializeStory,
  applyStoryEvent,
} from "../src/story/Story.js";

test("pulso: periodos por capa y ventana exacta de 4 s", () => {
  assert.deepEqual(PULSE_PERIODS, {
    altos: 90,
    raices: 60,
    mares: 45,
    corazon: 30,
  });
  assert.equal(PULSE_WINDOW, 4);
  assert.equal(pulsePeriod("altos"), 90);
  assert.equal(pulsePeriod("raices"), 60);
  assert.equal(pulsePeriod("mares"), 45);
  assert.equal(pulsePeriod("corazon"), 30);
  assert.equal(pulsePeriod("desconocida"), 90);

  for (const layer of Object.keys(PULSE_PERIODS)) {
    const period = PULSE_PERIODS[layer];
    assert.equal(pulsePhase(0, layer).inWindow, true);
    assert.equal(pulsePhase(PULSE_WINDOW - 0.01, layer).inWindow, true);
    assert.equal(pulsePhase(PULSE_WINDOW, layer).inWindow, false);
    assert.equal(pulsePhase(period - 0.01, layer).inWindow, false);
    assert.equal(pulsePhase(period, layer).inWindow, true);
    assert.equal(pulsePhase(period * 3 + 1.5, layer).phase, 1.5);
  }
});

test("pulso: fase pura, determinista y normalizada con tiempos raros", () => {
  const a = pulsePhase(140.25, "mares");
  const b = pulsePhase(140.25, "mares");
  assert.deepEqual(a, b);
  assert.equal(a.period, 45);
  assert.equal(a.inWindow, false);
  assert.equal(a.remaining, 0);
  assert.ok(a.toNext > 0 && a.toNext <= a.period);
  assert.equal(pulsePhase(-1, "altos").phase, 89);
  assert.equal(pulsePhase(Number.NaN, "altos").inWindow, true);
  assert.equal(inPulseWindow(2.5, "corazon"), true);
  assert.equal(inPulseWindow(5, "corazon"), false);
});

test("pulso: bonus de velocidad y objeto extra solo dentro de la ventana", () => {
  assert.equal(PULSE_BONUS.speed, 1.25);
  assert.equal(PULSE_BONUS.extraLootChance, 0.2);
  assert.equal(pulseSpeedMultiplier(1, "altos"), 1.25);
  assert.equal(pulseSpeedMultiplier(5, "altos"), 1);
  assert.equal(pulseSpeedMultiplier(91, "altos"), 1.25);
  assert.equal(
    rollPulseExtraLoot(() => 0.19),
    true,
  );
  assert.equal(
    rollPulseExtraLoot(() => 0.2),
    false,
  );
  assert.equal(
    rollPulseExtraLoot(() => 0.9),
    false,
  );
});

test("latido mayor: cada 3 días y una vez por día", () => {
  assert.equal(isLatidoDay(1), false);
  assert.equal(isLatidoDay(2), false);
  assert.equal(isLatidoDay(3), true);
  assert.equal(isLatidoDay(4), false);
  assert.equal(isLatidoDay(6), true);
  assert.equal(isLatidoDay(9), true);
  const story = createStory();
  assert.equal(story.lastLatidoDay, 0);
  assert.equal(latidoDue(story, 2), false);
  assert.equal(latidoDue(story, 3), true);
  story.lastLatidoDay = 3;
  assert.equal(latidoDue(story, 3), false);
  assert.equal(latidoDue(story, 4), false);
  assert.equal(latidoDue(story, 6), true);
});

test("latido mayor: duración por modo, actividad y cupo agitado", () => {
  assert.deepEqual(LATIDO_DURATION, { explorador: 120, prospector: 60 });
  assert.equal(latidoDuration("explorador"), 120);
  assert.equal(latidoDuration("prospector"), 60);
  assert.equal(latidoDuration("otro"), 120);
  const s = createStory();
  s.latidoUntil = 250;
  assert.equal(latidoActive(s, 249.9), true);
  assert.equal(latidoActive(s, 250), false);
  assert.equal(latidoActive(createStory(), 0), false);
  assert.equal(hostileCap("explorador", false), 10);
  assert.equal(hostileCap("explorador", true), 11);
  assert.equal(hostileCap("prospector", false), 14);
  assert.equal(hostileCap("prospector", true), 16);
});

test("latido mayor: gancho de bandera temporal y guardado", () => {
  const s = createStory();
  s.latidoUntil = 999.5;
  s.flags.latido_mayor = true;
  const round = sanitizeStory(serializeStory(s));
  assert.equal(round.latidoUntil, 999.5);
  assert.equal(round.flags.latido_mayor, true);
  assert.equal(sanitizeStory({ latidoUntil: -5 }).latidoUntil, 0);
  assert.equal(sanitizeStory({ latidoUntil: "x" }).latidoUntil, 0);
  // taskReward usa la bandera temporal mientras el Latido está activo.
  s.flags.latido_mayor = false;
  s.flags.veta_viva = true;
  const round2 = sanitizeStory(serializeStory(s));
  assert.equal(round2.flags.veta_viva, true);
  assert.equal(round2.flags.latido_mayor, false);
});

test("pulso: evento, bandera y guardado aditivo", () => {
  const s = createStory();
  applyStoryEvent(s, { type: "pulso", layer: "altos" });
  assert.equal(s.flags.pulso_visto, true);
  s.lastLatidoDay = 6;
  s.flags.celebracion = 6;
  s.flags.cd_evento = 11;
  const round = sanitizeStory(serializeStory(s));
  assert.equal(round.flags.pulso_visto, true);
  assert.equal(round.lastLatidoDay, 6);
  // Los números del Director sobreviven a la recarga.
  assert.equal(round.flags.celebracion, 6);
  assert.equal(round.flags.cd_evento, 11);
  assert.deepEqual(round, s);
  // Un mundo antiguo sin los campos nuevos se sanea sin perder nada.
  const old = sanitizeStory({ days: 4, flags: { ok: true } });
  assert.equal(old.lastLatidoDay, 0);
  assert.equal(old.flags.ok, true);
});
