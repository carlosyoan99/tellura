import test from "node:test";
import assert from "node:assert/strict";

import "../src/blocks/blocks.js";
import { blockByName } from "../src/blocks/BlockRegistry.js";
import { World } from "../src/world/World.js";
import { Survival } from "../src/survival/Survival.js";
import {
  ListenMachine,
  collectListenPoints,
  LISTEN_MAX_SECONDS,
  LISTEN_COOLDOWN_SECONDS,
  LISTEN_RANGE,
  LISTEN_MAX_POINTS,
  LISTEN_SPEED_MULT,
  LISTEN_HUNGER_MULT,
} from "../src/gameplay/Listen.js";
import { computeChunkVeins } from "../src/gameplay/veins.js";

function flatWorld(range = 1) {
  const w = new World();
  for (let cz = -range; cz <= range; cz++)
    for (let cx = -range; cx <= range; cx++)
      w.ensureChunk(cx, cz).state = "generated";
  return w;
}

test("Escuchar: mantener Q, máximo 15 s y 5 s de reposo", () => {
  const m = new ListenMachine();
  assert.equal(m.speedMultiplier, 1);
  assert.equal(m.hungerMultiplier, 1);
  let e = m.update(0.1, { held: true });
  assert.equal(e.started, true);
  assert.equal(m.active, true);
  assert.equal(m.speedMultiplier, LISTEN_SPEED_MULT);
  assert.equal(m.hungerMultiplier, LISTEN_HUNGER_MULT);
  // Mantener durante 15 s: al llegar al tope se apaga solo
  let stopped = null;
  for (let i = 0; i < 160 && !stopped; i++) {
    e = m.update(0.1, { held: true });
    if (e.stopped) stopped = e;
  }
  assert.ok(stopped);
  assert.equal(stopped.expired, true);
  assert.ok(Math.abs(stopped.seconds - LISTEN_MAX_SECONDS) < 1e-9);
  assert.equal(m.active, false);
  assert.equal(m.speedMultiplier, 1);
  // En reposo no se puede iniciar
  e = m.update(0.1, { held: true });
  assert.equal(e.started, false);
  assert.equal(m.active, false);
  assert.ok(m.cooldown > 0);
  // A los 5 s ya se puede volver a escuchar
  for (let t = 0; t < 51; t++) m.update(0.1, { held: false });
  assert.equal(m.cooldown, 0);
  e = m.update(0.05, { held: true });
  assert.equal(e.started, true);
  // Soltar antes del máximo no marca expirado
  e = m.update(0.5, { held: false });
  assert.equal(e.stopped, true);
  assert.equal(e.expired, false);
  assert.ok(Math.abs(e.seconds - 0.5) < 1e-9);
  assert.equal(STOP_CHECK(m), true);
  // No se puede reiniciar durante el reposo
  assert.equal(m.update(0.1, { held: true }).started, false);
});

function STOP_CHECK(m) {
  return m.cooldown === LISTEN_COOLDOWN_SECONDS && !m.active;
}

test("Escuchar: modo alternar (accesibilidad) con flanco de pulsación", () => {
  const m = new ListenMachine();
  // Mantener sin flanco no inicia en modo alternar
  assert.equal(
    m.update(0.1, { held: true, pressed: false, toggle: true }).started,
    false,
  );
  let e = m.update(0.1, { held: false, pressed: true, toggle: true });
  assert.equal(e.started, true);
  // Sigue activo aunque no se mantenga Q
  e = m.update(1, { held: false, pressed: false, toggle: true });
  assert.equal(e.stopped, false);
  assert.equal(m.active, true);
  assert.ok(Math.abs(m.remaining - (LISTEN_MAX_SECONDS - 1)) < 1e-9);
  // Segundo flanco lo detiene y activa reposo
  e = m.update(0.1, { held: false, pressed: true, toggle: true });
  assert.equal(e.stopped, true);
  assert.ok(Math.abs(e.seconds - 1.1) < 1e-9);
  assert.equal(m.active, false);
  assert.equal(m.cooldown, LISTEN_COOLDOWN_SECONDS);
  // Cancelar (muerte/inventario) lo apaga sin reposo
  m.update(6, { toggle: true });
  e = m.update(0.1, { held: true, toggle: false });
  assert.equal(e.started, true);
  m.cancel();
  assert.equal(m.active, false);
  assert.equal(m.cooldown, 0);
});

test("Escuchar: el hambre x2 pasa por Survival.addExhaustion", () => {
  const normal = new Survival();
  const listen = new Survival();
  // De pie: escuchar consume un poco de cansancio aunque no te muevas
  normal.update(1, { x: 0, z: 0, sprinting: false, inWater: false });
  listen.update(1, {
    x: 0,
    z: 0,
    sprinting: false,
    inWater: false,
    exhaustionMul: LISTEN_HUNGER_MULT,
  });
  assert.equal(normal.exhaustion, 0);
  assert.ok(listen.exhaustion > 0);
  // Corriendo: el cansancio por desplazamiento se duplica
  const a = new Survival();
  const b = new Survival();
  a.update(1, { x: 0, z: 0, sprinting: true, inWater: false });
  b.update(1, {
    x: 0,
    z: 0,
    sprinting: true,
    inWater: false,
    exhaustionMul: 2,
  });
  a.update(1, { x: 4.9, z: 0, sprinting: true, inWater: false });
  b.update(1, {
    x: 4.9,
    z: 0,
    sprinting: true,
    inWater: false,
    exhaustionMul: 2,
  });
  const move = 4.9 * 0.1; // cansancio por recorrer 4,9 bloques corriendo
  assert.ok(Math.abs(a.exhaustion - move) < 1e-9);
  assert.ok(Math.abs(b.exhaustion - (move * 2 + 0.04)) < 1e-9);
});

test("Escuchar: vetas a 20 bloques tras roca se ven, a 30 no", () => {
  const w = flatWorld(2);
  const stone = blockByName("stone").id;
  const cobre = blockByName("veta_cobre").id;
  // Muro de roca macizo alrededor del jugador (no debe ocultar la percepción)
  for (let y = 20; y <= 24; y++)
    for (let z = -30; z <= 30; z++)
      for (let x = -30; x <= 30; x++)
        if (x !== 0 || z !== 0) w.setBlock(x, y, z, stone);
  w.setBlock(20, 22, 0, cobre);
  for (const chunk of w.chunks.values())
    chunk.veins = computeChunkVeins(chunk.blocks);
  const pos = { x: 0.5, y: 22, z: 0.5 };
  const points = collectListenPoints(w, pos);
  assert.equal(points.length, 1);
  assert.equal(points[0].kind, "vein");
  assert.equal(points[0].x, 20.5);
  assert.ok(points[0].strength > 0 && points[0].strength < 1);
  // La misma veta a 30 bloques queda fuera del radio 24
  w.setBlock(20, 22, 0, stone);
  w.setBlock(30, 22, 0, cobre);
  for (const chunk of w.chunks.values())
    chunk.veins = computeChunkVeins(chunk.blocks);
  assert.equal(collectListenPoints(w, pos).length, 0);
  assert.equal(LISTEN_RANGE, 24);
});

test("Escuchar: criaturas cercanas, orden por distancia y tope de 200 puntos", () => {
  const w = flatWorld(1);
  const coal = blockByName("coal_ore").id;
  // Muchas vetas: 15x15 = 225 bloques de veta dentro del chunk 0,0
  for (let z = 1; z < 14; z++)
    for (let x = 1; x < 14; x++)
      for (let k = 0; k < 2; k++) w.setBlock(x, 20 + k, z, coal);
  const c = w.getChunkAt(0, 0);
  c.veins = computeChunkVeins(c.blocks);
  assert.ok(c.veins.length / 3 > LISTEN_MAX_POINTS);
  const pos = { x: 7.5, y: 20, z: 7.5 };
  const points = collectListenPoints(w, pos, {
    mobs: [
      { typeId: "espora", pos: { x: 9, y: 20, z: 7 }, dead: false },
      { typeId: "muerto", pos: { x: 8, y: 20, z: 7 }, dead: true },
      { typeId: "lejos", pos: { x: 90, y: 20, z: 7 }, dead: false },
    ],
  });
  assert.equal(points.length, LISTEN_MAX_POINTS);
  const mobs = points.filter((p) => p.kind === "mob");
  assert.equal(mobs.length, 1);
  assert.equal(mobs[0].typeId, "espora");
  // Orden por distancia
  for (let i = 1; i < points.length; i++)
    assert.ok(points[i].dist >= points[i - 1].dist);
  // Límite explícito menor
  assert.equal(collectListenPoints(w, pos, { max: 5 }).length, 5);
  assert.equal(collectListenPoints(w, pos, { max: 0 }).length, 0);
});
