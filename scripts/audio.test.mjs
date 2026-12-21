import test from "node:test";
import assert from "node:assert/strict";

import "../src/blocks/blocks.js";
import {
  BLOCK_MATERIALS,
  MATERIAL_PROFILES,
  SFX,
  BIRD_CALLS,
  DRIP_RECIPE,
  blockRecipe,
  materialProfile,
  getRecipe,
  mobRecipe,
  voicePitch,
  spatialMix,
  soundForEvent,
  cooldownFor,
} from "../src/audio/Synth.js";
import {
  AMBIENCE_CHANNELS,
  LAYER_AMBIENCE,
  LAYER_HUM,
  LAYER_PULSE_RATE,
  LAYER_ROOTS,
  MUSIC_CUE_NAMES,
  MUSIC_MIN_GAP,
  AmbienceMix,
  MusicDirector,
  ambienceTargets,
  layerRoot,
  musicRecipe,
  pickVocalMob,
} from "../src/audio/Mix.js";
import { MOB_IDS } from "../src/entities/EntityTypes.js";
import { AudioEngine } from "../src/audio/AudioEngine.js";

function assertRecipe(recipe, label) {
  assert.ok(recipe, `${label}: receta existente`);
  assert.ok(recipe.gain > 0 && recipe.gain <= 1, `${label}: ganancia`);
  assert.ok(
    Array.isArray(recipe.layers) && recipe.layers.length,
    `${label}: capas`,
  );
  for (const l of recipe.layers) {
    assert.ok(l.dur > 0 && l.dur < 5, `${label}: duración`);
    assert.ok(l.gain > 0 && l.gain <= 1.5, `${label}: ganancia de capa`);
    assert.ok(l.f0 >= 20 && l.f0 <= 12000, `${label}: f0`);
    assert.ok(l.f1 >= 20 && l.f1 <= 12000, `${label}: f1`);
    assert.ok(l.attack >= 0 && l.attack <= l.dur, `${label}: ataque`);
    if (l.kind === "noise") assert.ok(l.filter);
    if (l.kind === "tone") assert.ok(l.wave);
    if (l.delay !== undefined) assert.ok(l.delay >= 0 && l.delay < 5);
  }
}

test("audio: recetas procedurales válidas para bloques, SFX, criaturas y ambiente", () => {
  assert.equal(BLOCK_MATERIALS.length, 9);
  for (const m of BLOCK_MATERIALS) {
    assert.ok(MATERIAL_PROFILES[m], `perfil ${m}`);
    assert.equal(materialProfile(m), MATERIAL_PROFILES[m]);
    for (const kind of ["step", "place", "break"])
      assertRecipe(getRecipe(kind, { material: m }), `${kind}:${m}`);
  }
  assert.deepEqual(
    getRecipe("step", { material: "material_inexistente" }),
    getRecipe("step", { material: "stone" }),
  );
  assert.ok(Object.keys(SFX).length >= 20);
  for (const [name, recipe] of Object.entries(SFX)) assertRecipe(recipe, name);
  assert.equal(getRecipe("sonido_inexistente"), null);
  assert.equal(getRecipe("__proto__"), null);
  assert.deepEqual(
    getRecipe("step", { material: "__proto__" }),
    blockRecipe("step", "stone"),
  );
  assert.equal(cooldownFor("pickup"), 0.045);
  assert.equal(cooldownFor("desconocido"), 0.02);

  assert.equal(MOB_IDS.length, 11);
  for (const id of MOB_IDS) {
    const pitch = voicePitch(id);
    assert.ok(pitch >= 0.82 && pitch <= 1.28);
    assert.equal(pitch, voicePitch(id));
    const call = mobRecipe(id, "call");
    const hurt = mobRecipe(id, "hurt");
    const die = mobRecipe(id, "die");
    assertRecipe(call, `${id}:call`);
    assertRecipe(hurt, `${id}:hurt`);
    assertRecipe(die, `${id}:die`);
    assert.ok(die.layers.length > call.layers.length);
    assert.equal(
      getRecipe("mob", { typeId: id }).layers.length,
      call.layers.length,
    );
  }
  for (const b of BIRD_CALLS) assertRecipe(b, "bird");
  assertRecipe(DRIP_RECIPE, "drip");
});

test("audio: eventos del bus traducidos a sonidos (sin tocar la lógica)", () => {
  const breakEvt = soundForEvent({
    type: "bloque_roto",
    name: "stone",
    sound: "wood",
    x: 1,
    y: 2,
    z: 3,
  });
  assert.equal(breakEvt.sound, "break");
  assert.equal(breakEvt.opts.material, "wood");
  assert.deepEqual(breakEvt.opts.pos, { x: 1, y: 2, z: 3 });
  assert.equal(
    soundForEvent({ type: "bloque_roto", name: "stone" }).opts.material,
    "stone",
  );
  assert.equal(
    soundForEvent({ type: "bloque_colocado", sound: "glass" }).opts.material,
    "glass",
  );
  assert.equal(soundForEvent({ type: "objeto_recogido" }).sound, "pickup");
  assert.equal(soundForEvent({ type: "receta" }).sound, "craft");
  assert.equal(
    soundForEvent({ type: "faro_encendido", x: 4, y: 5, z: 6 }).sound,
    "faro_lit",
  );
  assert.deepEqual(
    soundForEvent({ type: "faro_encendido", x: 4, y: 5, z: 6 }).opts.pos,
    { x: 4, y: 5, z: 6 },
  );
  assert.equal(soundForEvent({ type: "faro_apagado" }).sound, "faro_off");
  assert.equal(soundForEvent({ type: "cuerda_anclada" }).sound, "rope");
  assert.equal(soundForEvent({ type: "cuerda_agotada" }).sound, "rope_snap");
  assert.equal(soundForEvent({ type: "cuerda_soltada" }).sound, "rope_snap");
  assert.equal(soundForEvent({ type: "cama_usada" }).sound, "bed");
  assert.equal(soundForEvent({ type: "dormir" }).sound, "sleep");
  assert.equal(
    soundForEvent({ type: "escuchar_inicio" }).sound,
    "listen_start",
  );
  assert.equal(soundForEvent({ type: "escuchar" }).sound, "listen_stop");
  const bloom = soundForEvent({
    type: "veta_fertilizada",
    vein: { x: 10, y: 20, z: 30 },
  });
  assert.equal(bloom.sound, "bloom");
  assert.deepEqual(bloom.opts.pos, { x: 10, y: 20, z: 30 });
  assert.equal(
    soundForEvent({ type: "criatura_vista", mob: "lanudo", nueva: true }).sound,
    "discover",
  );
  assert.equal(
    soundForEvent({ type: "criatura_vista", mob: "lanudo", nueva: false }),
    null,
  );
  assert.equal(soundForEvent({ type: "guion" }).sound, "signal");
  assert.equal(soundForEvent({ type: "encuentro" }).sound, "signal");
  // Eventos periódicos o sin sonido propio no deben disparar nada.
  for (const type of [
    "faro_comodidades",
    "capa_vista",
    "bioma_visto",
    "amanecer",
    "criatura_muerta",
    "veta_vista",
  ])
    assert.equal(soundForEvent({ type }), null, type);
  assert.equal(soundForEvent(null), null);
  assert.equal(soundForEvent("bloque_roto"), null);
});

test("audio: mezcla espacial con paneo estéreo y atenuación por distancia", () => {
  const listener = { x: 0, y: 0, z: 0 };
  assert.deepEqual(spatialMix({ listener }), { gain: 1, pan: 0, distance: 0 });
  const center = spatialMix({ listener, source: { x: 0, y: 0, z: -2 } });
  assert.equal(center.gain, 1);
  assert.equal(center.pan, 0);
  const right = spatialMix({ listener, source: { x: 5, y: 0, z: 0 } });
  const left = spatialMix({ listener, source: { x: -5, y: 0, z: 0 } });
  assert.ok(right.pan > 0.7, `derecha pan=${right.pan}`);
  assert.ok(left.pan < -0.7, `izquierda pan=${left.pan}`);
  assert.ok(Math.abs(right.pan + left.pan) < 1e-9);
  // Girar 90° a la izquierda pone el este a la izquierda y el norte (−Z) a la derecha.
  const turnedEast = spatialMix({
    listener,
    source: { x: 5, y: 0, z: 0 },
    yaw: Math.PI / 2,
  });
  const turnedNorth = spatialMix({
    listener,
    source: { x: 0, y: 0, z: -5 },
    yaw: Math.PI / 2,
  });
  assert.ok(Math.abs(turnedEast.pan) < 1e-6);
  assert.ok(turnedNorth.pan > 0.7, `norte pan=${turnedNorth.pan}`);

  // Atenuación monótona más allá de la distancia de referencia y corte máximo.
  let prev = 1;
  for (const d of [3.5, 6, 10, 16, 24, 31]) {
    const mix = spatialMix({ listener, source: { x: d, y: 0, z: 0 } });
    assert.ok(mix.gain <= prev + 1e-9, `d=${d}`);
    assert.ok(mix.gain >= 0 && mix.gain <= 1);
    prev = mix.gain;
  }
  assert.ok(spatialMix({ listener, source: { x: 10, y: 0, z: 0 } }).gain < 0.8);
  assert.equal(spatialMix({ listener, source: { x: 32, y: 0, z: 0 } }).gain, 0);
  assert.equal(
    spatialMix({ listener, source: { x: 100, y: 50, z: -100 } }).gain,
    0,
  );
  // Detrás el paneo se anula; la altura no rompe la mezcla.
  const behind = spatialMix({ listener, source: { x: 0, y: 10, z: 8 } });
  assert.ok(Math.abs(behind.pan) < 1e-6);
  assert.ok(behind.distance > 12);
});

test("audio: ambiente por capa, noche, agua y Escuchar", () => {
  for (const layer of Object.keys(LAYER_AMBIENCE)) {
    for (const ch of AMBIENCE_CHANNELS)
      assert.ok(
        LAYER_AMBIENCE[layer][ch] >= 0 && LAYER_AMBIENCE[layer][ch] <= 1,
      );
    assert.ok(LAYER_HUM[layer] > 0);
    assert.ok(LAYER_PULSE_RATE[layer] > 0);
    assert.ok(LAYER_ROOTS[layer] > 0);
    assert.ok(layerRoot(layer) > 0);
  }
  const day = ambienceTargets({ active: true, layer: "altos", night: false });
  assert.ok(day.wind > 0.4 && day.birds > 0.4);
  const night = ambienceTargets({ active: true, layer: "altos", night: true });
  assert.equal(night.birds, 0);
  assert.ok(night.wind >= day.wind);
  for (const state of [
    { active: false, layer: "mares" },
    { active: true, dead: true, layer: "corazon" },
  ]) {
    const t = ambienceTargets(state);
    for (const ch of AMBIENCE_CHANNELS) assert.equal(t[ch], 0);
  }
  const cave = ambienceTargets({ active: true, layer: "mares", night: true });
  assert.ok(cave.drip > 0.5 && cave.hum > 0.2 && cave.water > 0.4);
  assert.equal(cave.birds, 0);
  const under = ambienceTargets({
    active: true,
    layer: "altos",
    night: false,
    underwater: true,
  });
  assert.equal(under.birds, 0);
  assert.ok(under.water >= 0.65);
  assert.ok(under.wind < day.wind);
  const listening = ambienceTargets({
    active: true,
    layer: "raices",
    night: true,
    listening: true,
  });
  const quiet = ambienceTargets({ active: true, layer: "raices", night: true });
  assert.ok(listening.pulse >= 0.55 && listening.pulse > quiet.pulse);
  assert.ok(listening.wind < quiet.wind);
  assert.ok(listening.hum > quiet.hum);
  assert.equal(
    ambienceTargets({ active: true, layer: "capa_rara" }).wind,
    LAYER_AMBIENCE.altos.wind,
  );
});

test("audio: mezcla de ambiente suavizada, acotada y reversible", () => {
  const mix = new AmbienceMix();
  for (const ch of AMBIENCE_CHANNELS) assert.equal(mix.values[ch], 0);
  const target = {
    wind: 0.5,
    birds: 0.4,
    drip: 0,
    hum: 0.2,
    pulse: 0.3,
    water: 0.1,
  };
  assert.deepEqual(mix.snap(target, 0), mix.reset());
  let prev = 0;
  for (let i = 0; i < 12; i++) {
    const v = mix.snap(target, 0.1, 2).wind;
    assert.ok(v >= prev && v <= 0.5 + 1e-9);
    prev = v;
  }
  assert.ok(prev > 0.4, `converge: ${prev}`);
  const converged = mix.snap(target, 10, 2);
  for (const ch of AMBIENCE_CHANNELS)
    assert.ok(Math.abs(converged[ch] - target[ch]) < 1e-4, ch);
  assert.deepEqual(mix.snap(target, 0.1, 0), converged);
  const clamped = mix.snap({ wind: 5, birds: -3, drip: Infinity }, 10, 2);
  assert.equal(clamped.wind, 1);
  assert.equal(clamped.birds, 0);
  assert.equal(clamped.drip, 1);
  const zeros = { wind: 0, birds: 0, drip: 0, hum: 0, pulse: 0, water: 0 };
  assert.deepEqual(mix.reset(), zeros, "reset devuelve ceros");
  assert.equal(mix.values.wind, 0);
});

test("audio: música reactiva escasa con enfriamientos y capas", () => {
  assert.ok(MUSIC_CUE_NAMES.length >= 4);
  for (const cue of MUSIC_CUE_NAMES) {
    for (const layer of Object.keys(LAYER_AMBIENCE))
      assertRecipe(musicRecipe(cue, layer), `${cue}:${layer}`);
  }
  assert.equal(musicRecipe("desconocida"), null);
  const alto = musicRecipe("alba", "altos").layers[0].f0;
  const corazon = musicRecipe("alba", "corazon").layers[0].f0;
  assert.ok(Math.abs(alto - LAYER_ROOTS.altos * 2) < 0.01);
  assert.ok(corazon < alto);

  const md = new MusicDirector();
  const base = {
    enabled: true,
    active: true,
    alive: true,
    layer: "altos",
    night: false,
    danger: false,
  };
  assert.deepEqual(md.update(0.1, base), []);
  assert.deepEqual(md.update(0.1, base), []);
  const dusk = md.update(0.1, { ...base, night: true });
  assert.equal(dusk.length, 1);
  assert.equal(dusk[0].name, "noche");
  // Durante la ventana de separación mínima no suena nada más.
  assert.deepEqual(md.update(0.1, { ...base, night: false }), []);
  // Pasado el enfriamiento de "noche" (150 s), un nuevo anochecer vuelve a sonar.
  for (let i = 0; i < 16; i++) md.update(10, base);
  const dusk2 = md.update(0.1, { ...base, night: true });
  assert.equal(dusk2.length, 1);
  assert.equal(dusk2[0].name, "noche");

  // Peligro con su propio enfriamiento y separación global.
  const dg = new MusicDirector();
  dg.update(0.1, base);
  assert.equal(dg.update(0.1, base).length, 0);
  dg.update(MUSIC_MIN_GAP + 1, base);
  const danger = dg.update(0.1, { ...base, danger: true, health: 5 });
  assert.equal(danger.length, 1);
  assert.equal(danger[0].name, "peligro");
  assert.equal(dg.update(0.1, { ...base, danger: true }).length, 0);
  dg.update(100, base);
  assert.equal(dg.update(0.1, { ...base, danger: true }).length, 1);

  // Aviso de Faro: se encola y suena con la capa actual; nunca con música apagada.
  const fm = new MusicDirector();
  fm.update(0.1, base);
  fm.notify("faro");
  const faro = fm.update(0.1, { ...base, layer: "mares" });
  assert.equal(faro.length, 1);
  assert.equal(faro[0].name, "faro_eco");
  assert.ok(
    Math.abs(faro[0].recipe.layers[0].f0 - LAYER_ROOTS.mares * 2) < 0.01,
  );
  // Música apagada, pausa o muerte: sin motivos, y los avisos pendientes se descartan.
  const off = new MusicDirector();
  off.update(0.1, { ...base, enabled: false });
  assert.deepEqual(
    off.update(0.1, { ...base, enabled: false, night: true }),
    [],
  );
  assert.deepEqual(
    off.update(0.1, { ...base, enabled: true, night: true }),
    [],
  );
  off.notify("faro");
  off.update(0.1, { ...base, active: false });
  assert.deepEqual(off.update(0.1, base), []);
  const dead = new MusicDirector();
  dead.update(0.1, base);
  dead.notify("faro");
  assert.deepEqual(dead.update(0.1, { ...base, alive: false }), []);
  assert.deepEqual(
    dead.update(0.1, { ...base, alive: false, night: true }),
    [],
  );
  // Al volver a la vida no hay motivo retroactivo por el cambio de noche.
  assert.deepEqual(dead.update(0.1, { ...base, night: true }), []);
});

test("audio: AudioEngine sintetiza, actualiza y se libera con un AudioContext simulado", () => {
  const param = (v = 0) => ({
    value: v,
    setValueAtTime(x) {
      this.value = x;
    },
    linearRampToValueAtTime(x) {
      this.value = x;
    },
    exponentialRampToValueAtTime(x) {
      this.value = x;
    },
    setTargetAtTime(x) {
      this.value = x;
    },
  });
  const node = (extra = {}) => ({
    connect() {},
    disconnect() {},
    ...extra,
  });
  class FakeAudioContext {
    constructor() {
      this.currentTime = 0;
      this.sampleRate = 8000;
      this.state = "running";
      this.destination = node();
    }
    createGain() {
      return node({ gain: param(1) });
    }
    createBuffer(channels, length, sampleRate) {
      return {
        duration: length / sampleRate,
        getChannelData: () => new Float32Array(length),
      };
    }
    createBufferSource() {
      return node({ buffer: null, loop: false, start() {}, stop() {} });
    }
    createBiquadFilter() {
      return node({
        type: "lowpass",
        frequency: param(350),
        Q: param(1),
      });
    }
    createOscillator() {
      return node({
        type: "sine",
        frequency: param(440),
        start() {},
        stop() {},
      });
    }
    createStereoPanner() {
      return node({ pan: param(0) });
    }
    createDynamicsCompressor() {
      return node({
        threshold: param(-24),
        knee: param(30),
        ratio: param(12),
      });
    }
    resume() {
      this.state = "running";
      return Promise.resolve();
    }
    close() {
      this.state = "closed";
      return Promise.resolve();
    }
  }
  const listeners = new Set();
  const fakeWindow = {
    AudioContext: FakeAudioContext,
    addEventListener(type, fn) {
      listeners.add(`${type}:${fn.name}`);
    },
    removeEventListener(type, fn) {
      listeners.delete(`${type}:${fn.name}`);
    },
  };
  const prevWindow = globalThis.window;
  globalThis.window = fakeWindow;
  try {
    const data = { volume: 0.7, music: true };
    const settings = {
      get: (k) => data[k],
      set: (k, v) => {
        data[k] = v;
      },
    };
    const engine = new AudioEngine(settings);
    assert.equal(engine.ready, false);
    assert.equal(engine.play("jump"), false, "sin contexto no suena");
    assert.equal(engine.unlock(), true);
    assert.equal(engine.ready, true);
    assert.equal(listeners.size, 3);
    engine.setListener({ x: 1, y: 2, z: 3 }, 0.5);
    assert.equal(engine.play("jump"), true);
    assert.equal(engine.play("jump"), false, "respeta enfriamiento");
    assert.equal(engine.playStep("wood"), true);
    assert.equal(
      engine.playBlock("break", "glass", { x: 4, y: 2, z: 3 }),
      true,
    );
    assert.equal(
      engine.playBlock("break", "glass", { x: 100, y: 2, z: 3 }),
      false,
    );
    assert.equal(engine.playMob("lanudo", "call", { x: 5, y: 2, z: 3 }), true);
    assert.equal(
      engine.handleEvent({
        type: "bloque_colocado",
        sound: "dirt",
        x: 2,
        y: 2,
        z: 2,
      }),
      true,
    );
    const playingState = {
      active: true,
      layer: "mares",
      night: false,
      health: 20,
      mobs: [
        { id: 1, typeId: "lanudo", pos: { x: 5, y: 2, z: 3 }, dead: false },
      ],
    };
    engine.update(0.1, playingState);
    engine.notify("faro");
    engine.update(0.1, playingState);
    engine.update(0.1, { ...playingState, active: false });
    settings.set("music", false);
    settings.set("volume", 0);
    engine.applySettings();
    engine.update(0.1, playingState);
    engine.reset();
    assert.equal(engine.ambience.values.wind, 0);
    engine.dispose();
    assert.equal(engine.ready, false);
    assert.equal(listeners.size, 0);
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

test("audio: audio no disponible no rompe el juego", () => {
  const prevWindow = globalThis.window;
  globalThis.window = {};
  try {
    const engine = new AudioEngine({ get: () => 0.7 });
    assert.equal(engine.unlock(), false);
    assert.equal(engine.play("jump"), false);
    engine.update(1, { active: true, layer: "altos" });
    engine.reset();
    engine.dispose();
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

test("audio: selección determinista de criaturas cercanas para voces de ambiente", () => {
  const listener = { x: 0, y: 0, z: 0 };
  const mob = (id, typeId, x, z, dead = false) => ({
    id,
    typeId,
    pos: { x, y: 0, z },
    dead,
  });
  assert.equal(pickVocalMob([], listener, 0), null);
  assert.equal(pickVocalMob(null, listener, 0), null);
  const far = mob(9, "lanudo", 40, 0);
  assert.equal(pickVocalMob([far], listener, 0), null);
  const dead = mob(8, "lanudo", 1, 0, true);
  assert.equal(pickVocalMob([dead], listener, 0), null);
  const near = [
    mob(1, "lanudo", 6, 0),
    mob(2, "pico", 2, 0),
    mob(3, "fanal", 4, 0),
  ];
  assert.equal(pickVocalMob(near, listener, 0).id, 2);
  assert.equal(pickVocalMob(near, listener, 1).id, 3);
  assert.equal(pickVocalMob(near, listener, 2).id, 1);
  assert.equal(pickVocalMob(near, listener, 3).id, 2);
  assert.equal(
    pickVocalMob(near, listener, -1).id,
    3,
    "cursor negativo es estable",
  );
  // Empate de distancia: ordena por id.
  const tie = [mob("b", "lanudo", 3, 0), mob("a", "pico", 0, 3)];
  assert.equal(pickVocalMob(tie, listener, 0).id, "a");
  // Ignora criaturas sin posición o sin tipo.
  assert.equal(
    pickVocalMob([{ id: 1, typeId: "lanudo" }, {}], listener, 0),
    null,
  );
});

test("audio: ambiente varía por bioma, cueva y tensión", () => {
  const plains = ambienceTargets({
    active: true,
    layer: "altos",
    biome: "plains",
    night: false,
  });
  const desert = ambienceTargets({
    active: true,
    layer: "altos",
    biome: "desert",
    night: false,
  });
  const swamp = ambienceTargets({
    active: true,
    layer: "altos",
    biome: "swamp",
    night: false,
  });
  const cave = ambienceTargets({
    active: true,
    layer: "raices",
    biome: "forest",
    cave: true,
    night: false,
  });
  const tense = ambienceTargets({
    active: true,
    layer: "altos",
    biome: "plains",
    threat: 1,
  });
  assert.ok(desert.wind > plains.wind, "desierto más ventoso");
  assert.ok(desert.birds < plains.birds, "desierto con menos aves");
  assert.ok(swamp.drip > plains.drip, "pantano con más goteo");
  assert.equal(cave.birds, 0, "cueva sin aves");
  assert.ok(cave.drip > LAYER_AMBIENCE.raices.drip, "cueva refuerza goteo");
  assert.ok(cave.wind < LAYER_AMBIENCE.raices.wind, "cueva amortigua viento");
  assert.ok(tense.hum > plains.hum, "tensión sube zumbido");
  assert.ok(tense.pulse > plains.pulse, "tensión sube pulso");
});
