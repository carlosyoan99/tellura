import test from "node:test";
import assert from "node:assert/strict";

import { sanitizeSettings } from "../src/core/Settings.js";

test("settings: sanea valores corruptos y acota rangos", () => {
  const d = sanitizeSettings(null);
  assert.equal(d.renderDistance, 6);
  assert.equal(d.volume, 0.7);
  assert.equal(d.music, true);
  assert.equal(d.latido, "explorador");
  assert.equal(d.worldHeight, 192);

  const bad = sanitizeSettings({
    renderDistance: 99,
    fov: -5,
    sensitivity: 99,
    volume: 4,
    music: "no",
    antialias: 1,
    showFps: "yes",
    listenToggle: 0,
    worldHeight: 7,
    latido: "__proto__",
    hostiles: "nope",
    extra: "ignore",
  });
  assert.equal(bad.renderDistance, 10);
  assert.equal(bad.fov, 50);
  assert.equal(bad.sensitivity, 0.01);
  assert.equal(bad.volume, 1);
  assert.equal(bad.music, true);
  assert.equal(bad.antialias, true);
  assert.equal(bad.showFps, false);
  assert.equal(bad.listenToggle, false);
  assert.equal(bad.worldHeight, 192);
  assert.equal(bad.latido, "explorador");
  assert.equal(bad.hostiles, true);
  assert.equal(Object.hasOwn(bad, "extra"), false);

  const ok = sanitizeSettings({
    volume: 0,
    worldHeight: 128,
    latido: "prospector",
    hostiles: false,
    music: false,
  });
  assert.equal(ok.volume, 0);
  assert.equal(ok.worldHeight, 128);
  assert.equal(ok.latido, "prospector");
  assert.equal(ok.hostiles, false);
  assert.equal(ok.music, false);
});
