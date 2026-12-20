import test from "node:test";
import assert from "node:assert/strict";

import { Chunk } from "../src/world/Chunk.js";
import "../src/blocks/blocks.js";
import { blockByName } from "../src/blocks/BlockRegistry.js";
import { WORLD_HEIGHT } from "../src/config.js";
import {
  GLOW_STYLES,
  DEFAULT_GLOW_STYLE,
  glowStyleFor,
  collectGlowSources,
} from "../src/rendering/lightSources.js";

function fakeWorld() {
  const chunks = new Map();
  const add = (cx, cz) => {
    const c = new Chunk(cx, cz);
    c.state = "generated";
    chunks.set(`${cx},${cz}`, c);
    return c;
  };
  const c0 = add(0, 0);
  const c1 = add(1, 0);
  const cm1 = add(-1, 0);
  const getChunkAt = (cx, cz) => chunks.get(`${cx},${cz}`);
  const set = (wx, wy, wz, name) => {
    const cx = Math.floor(wx / 16),
      cz = Math.floor(wz / 16);
    const c = getChunkAt(cx, cz);
    assert.ok(c, "chunk de prueba existe");
    c.blocks[
      (wy << 8) | ((((wz % 16) + 16) % 16) << 4) | (((wx % 16) + 16) % 16)
    ] = blockByName(name).id;
  };
  return { c0, c1, cm1, getChunkAt, set };
}

test("halos de luz: estilos conocido y por defecto", () => {
  assert.equal(glowStyleFor(null), null);
  assert.equal(glowStyleFor(blockByName("stone")), null);
  assert.equal(
    glowStyleFor(blockByName("torch")),
    GLOW_STYLES.torch,
    "antorcha usa su estilo cálido",
  );
  assert.ok(
    GLOW_STYLES.veta_lumita.color[2] > GLOW_STYLES.veta_lumita.color[0],
  );
  assert.deepEqual(
    glowStyleFor({ name: "emisor_raro", light: 9 }),
    DEFAULT_GLOW_STYLE,
    "un bloque emisor nuevo recibe un halo por defecto",
  );
});

test("halos de luz: recoge emisores cercanos, ordena y respeta límites", () => {
  const w = fakeWorld();
  w.set(2, 10, 2, "torch");
  w.set(-3, 9, 1, "veta_lumita");
  w.set(5, 11, 4, "lava");
  w.set(0, 10, 0, "stone"); // no emite
  w.set(0, 30, 0, "torch"); // fuera del rango vertical
  w.set(18, 10, 0, "farol_de_cristal"); // en el chunk vecino

  const center = { x: 1.5, y: 10.5, z: 1.5 };
  const got = collectGlowSources(w, center, {
    radius: 18,
    vertical: 4,
    max: 16,
  });
  const names = got.map((s) => s.name);
  assert.ok(names.includes("torch"));
  assert.ok(names.includes("veta_lumita"));
  assert.ok(names.includes("lava"));
  assert.ok(names.includes("farol_de_cristal"));
  assert.ok(!names.includes("stone"));
  assert.equal(got.length, 4, "ignora bloques no emisores y fuera de rango");
  for (let i = 1; i < got.length; i++)
    assert.ok(
      got[i - 1].d2 <= got[i].d2,
      "ordenadas de más cercana a más lejana",
    );
  for (const s of got) assert.equal(s.style, glowStyleFor(blockByName(s.name)));

  const capped = collectGlowSources(w, center, {
    radius: 18,
    vertical: 4,
    max: 2,
  });
  assert.equal(capped.length, 2);
  assert.equal(capped[0].name, got[0].name);
  assert.equal(capped[1].name, got[1].name);

  const none = collectGlowSources(w, { x: 100, y: 0, z: 100 }, { radius: 2 });
  assert.deepEqual(none, []);
  // Rango vertical fuera del mundo no revienta.
  assert.deepEqual(collectGlowSources(w, { x: 0, y: -20, z: 0 }), []);
  assert.deepEqual(
    collectGlowSources(w, { x: 0, y: WORLD_HEIGHT + 50, z: 0 }),
    [],
  );
});
