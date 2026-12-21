// Diseño de sonido procedural de Tellura: recetas de síntesis, materiales,
// voces de criaturas, mezcla espacial y traducción de eventos del bus.
// Lógica pura (sin Web Audio ni DOM), compartida por el motor y las pruebas.
import { MOB_TYPES } from "../entities/EntityTypes.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const clamp01 = (v) => clamp(Number(v) || 0, 0, 1);
const hz = (v) => clamp(Number(v) || 440, 20, 12000);

/** Materiales de bloque con sonido declarado en `blocks.js`. */
export const BLOCK_MATERIALS = [
  "stone",
  "dirt",
  "grass",
  "sand",
  "snow",
  "wood",
  "glass",
  "liquid",
  "wool",
];

/** Perfil tímbrico de cada material (frecuencia central, duración y proporción tono/ruido). */
export const MATERIAL_PROFILES = {
  stone: { freq: 560, q: 1.2, dur: 0.11, tone: 0.4, noise: 0.85 },
  dirt: { freq: 270, q: 0.8, dur: 0.13, tone: 0.22, noise: 0.9 },
  grass: { freq: 1700, q: 0.7, dur: 0.1, tone: 0.12, noise: 0.9 },
  sand: { freq: 2300, q: 0.6, dur: 0.12, tone: 0.08, noise: 1 },
  snow: { freq: 1350, q: 0.5, dur: 0.14, tone: 0.08, noise: 0.85 },
  wood: { freq: 350, q: 2.4, dur: 0.12, tone: 0.58, noise: 0.45 },
  glass: { freq: 2500, q: 3.6, dur: 0.16, tone: 0.62, noise: 0.3 },
  liquid: { freq: 430, q: 1.1, dur: 0.18, tone: 0.28, noise: 0.72 },
  wool: { freq: 190, q: 0.6, dur: 0.1, tone: 0.12, noise: 0.78 },
};

export function materialProfile(material) {
  return Object.hasOwn(MATERIAL_PROFILES, material)
    ? MATERIAL_PROFILES[material]
    : MATERIAL_PROFILES.stone;
}

const T = (f0, f1, dur, gain, opts = {}) => ({
  kind: "tone",
  wave: "sine",
  f0,
  f1,
  dur,
  gain,
  attack: opts.attack ?? 0.004,
  ...(opts.delay ? { delay: opts.delay } : {}),
  ...(opts.wave ? { wave: opts.wave } : {}),
});

const N = (f0, f1, dur, gain, opts = {}) => ({
  kind: "noise",
  filter: opts.filter ?? "bandpass",
  f0,
  f1,
  q: opts.q ?? 0.9,
  dur,
  gain,
  attack: opts.attack ?? 0.003,
  ...(opts.delay ? { delay: opts.delay } : {}),
});

/**
 * Receta de un bloque según material y acción (`step`, `place`, `break`).
 * Los pasos son cortos y suaves; colocar es sordo; romper tiene más cuerpo.
 */
export function blockRecipe(kind, material) {
  const p = materialProfile(material);
  const layers = [];
  if (kind === "step") {
    layers.push(
      N(p.freq, p.freq * 0.8, p.dur * 0.9, 0.78, { q: p.q, attack: 0.002 }),
    );
    if (p.tone > 0.2)
      layers.push(
        T(p.freq * 0.42, p.freq * 0.32, p.dur * 0.75, p.tone * 0.6, {
          wave: "triangle",
          attack: 0.003,
        }),
      );
    return { gain: 0.22, layers };
  }
  if (kind === "place") {
    layers.push(
      N(p.freq * 1.1, p.freq * 0.55, p.dur * 1.15, 0.85, {
        filter: "lowpass",
        q: p.q,
        attack: 0.002,
      }),
    );
    if (p.tone > 0.15)
      layers.push(
        T(p.freq * 0.55, p.freq * 0.34, p.dur * 1.05, p.tone * 0.8, {
          wave: "triangle",
          attack: 0.002,
        }),
      );
    return { gain: 0.36, layers };
  }
  // break
  layers.push(
    N(p.freq * 1.15, p.freq * 0.5, p.dur * 1.9, 0.9, {
      q: p.q,
      attack: 0.001,
    }),
  );
  layers.push(
    T(p.freq * 0.5, p.freq * 0.22, p.dur * 1.4, p.tone * 0.85, {
      wave: "triangle",
      attack: 0.002,
    }),
  );
  return { gain: 0.48, layers };
}

/** Efectos de una sola vez (sin archivos: cada uno es una receta de síntesis). */
export const SFX = {
  jump: {
    gain: 0.26,
    layers: [T(320, 540, 0.14, 0.8, { wave: "triangle", attack: 0.004 })],
  },
  hurt: {
    gain: 0.42,
    layers: [
      T(190, 85, 0.24, 0.85, { wave: "sawtooth", attack: 0.003 }),
      N(360, 180, 0.18, 0.35, { filter: "lowpass" }),
    ],
  },
  death: {
    gain: 0.44,
    layers: [
      T(160, 42, 0.9, 0.75, { wave: "triangle", attack: 0.01 }),
      T(110, 55, 1.1, 0.45, { wave: "sine", attack: 0.02, delay: 0.12 }),
      N(220, 90, 0.7, 0.3, { filter: "lowpass", attack: 0.02 }),
    ],
  },
  eat: {
    gain: 0.3,
    layers: [
      N(1300, 700, 0.09, 0.8, { q: 1.3, attack: 0.002 }),
      N(950, 520, 0.1, 0.6, { q: 1.1, attack: 0.002, delay: 0.11 }),
      T(240, 180, 0.1, 0.25, { wave: "triangle", delay: 0.04 }),
    ],
  },
  pickup: {
    gain: 0.2,
    layers: [
      T(720, 1040, 0.09, 0.75, { wave: "sine" }),
      T(1080, 1440, 0.1, 0.45, { wave: "sine", delay: 0.055 }),
    ],
  },
  craft: {
    gain: 0.28,
    layers: [
      T(440, 660, 0.14, 0.65, { wave: "triangle" }),
      T(660, 990, 0.16, 0.45, { wave: "sine", delay: 0.1 }),
      N(1800, 900, 0.06, 0.2, { q: 1.4 }),
    ],
  },
  ui_open: {
    gain: 0.16,
    layers: [T(460, 620, 0.09, 0.8, { wave: "triangle" })],
  },
  ui_close: {
    gain: 0.14,
    layers: [T(560, 380, 0.09, 0.8, { wave: "triangle" })],
  },
  journal_done: {
    gain: 0.24,
    layers: [
      T(660, 660, 0.18, 0.6, { wave: "sine" }),
      T(880, 880, 0.2, 0.5, { wave: "sine", delay: 0.11 }),
      T(1320, 1320, 0.34, 0.42, { wave: "sine", delay: 0.22 }),
    ],
  },
  faro_build: {
    gain: 0.27,
    layers: [
      T(330, 330, 0.26, 0.55, { wave: "triangle" }),
      T(495, 495, 0.28, 0.42, { wave: "sine", delay: 0.1 }),
    ],
  },
  faro_lit: {
    gain: 0.3,
    layers: [
      T(392, 392, 0.5, 0.55, { wave: "sine", attack: 0.015 }),
      T(587, 587, 0.55, 0.42, { wave: "sine", delay: 0.12 }),
      T(784, 784, 0.7, 0.34, { wave: "sine", delay: 0.24 }),
      T(784, 784, 0.9, 0.18, { wave: "sine", delay: 0.62 }),
    ],
  },
  faro_off: {
    gain: 0.22,
    layers: [T(300, 110, 0.42, 0.7, { wave: "triangle", attack: 0.02 })],
  },
  rope: {
    gain: 0.28,
    layers: [
      T(240, 140, 0.14, 0.6, { wave: "triangle" }),
      N(900, 420, 0.16, 0.55, { q: 1.6 }),
    ],
  },
  rope_snap: {
    gain: 0.34,
    layers: [
      N(2100, 600, 0.12, 0.7, { filter: "highpass", q: 0.7 }),
      T(260, 90, 0.22, 0.6, { wave: "sawtooth" }),
    ],
  },
  listen_start: {
    gain: 0.22,
    layers: [
      T(220, 330, 0.42, 0.55, { wave: "sine", attack: 0.08 }),
      T(440, 660, 0.34, 0.22, { wave: "sine", attack: 0.08, delay: 0.05 }),
    ],
  },
  listen_stop: {
    gain: 0.18,
    layers: [T(330, 200, 0.34, 0.6, { wave: "sine", attack: 0.02 })],
  },
  burst: {
    gain: 0.5,
    layers: [
      N(900, 120, 0.48, 0.95, { filter: "lowpass", q: 0.6, attack: 0.002 }),
      T(110, 38, 0.44, 0.75, { wave: "sawtooth", attack: 0.002 }),
    ],
  },
  bloom: {
    gain: 0.22,
    layers: [
      T(523, 784, 0.36, 0.55, { wave: "sine", attack: 0.03 }),
      T(784, 1046, 0.42, 0.35, { wave: "sine", attack: 0.03, delay: 0.09 }),
    ],
  },
  signal: {
    gain: 0.2,
    layers: [
      T(392, 392, 0.3, 0.55, { wave: "sine", attack: 0.02 }),
      T(588, 588, 0.45, 0.3, { wave: "sine", delay: 0.14 }),
    ],
  },
  discover: {
    gain: 0.22,
    layers: [
      T(587, 587, 0.22, 0.5, { wave: "triangle" }),
      T(740, 740, 0.26, 0.42, { wave: "triangle", delay: 0.09 }),
      T(880, 880, 0.36, 0.35, { wave: "sine", delay: 0.18 }),
    ],
  },
  sleep: {
    gain: 0.24,
    layers: [
      N(650, 220, 0.75, 0.55, { filter: "lowpass", q: 0.5, attack: 0.12 }),
      T(240, 120, 0.8, 0.35, { wave: "sine", attack: 0.1 }),
    ],
  },
  bed: {
    gain: 0.2,
    layers: [
      N(900, 300, 0.18, 0.5, { filter: "lowpass", q: 0.7 }),
      T(220, 150, 0.16, 0.35, { wave: "triangle" }),
    ],
  },
};

/** Voces de criaturas según su carácter (pacífica, neutral, hostil). */
const VOICE_KINDS = {
  passive: {
    wave: "triangle",
    f0: 640,
    f1: 860,
    dur: 0.16,
    gain: 0.62,
    filter: "bandpass",
    nf: 1100,
    noise: 0.12,
  },
  neutral: {
    wave: "sine",
    f0: 880,
    f1: 1320,
    dur: 0.22,
    gain: 0.58,
    filter: "bandpass",
    nf: 1700,
    noise: 0.05,
  },
  hostile: {
    wave: "sawtooth",
    f0: 155,
    f1: 92,
    dur: 0.24,
    gain: 0.72,
    filter: "lowpass",
    nf: 420,
    noise: 0.38,
  },
};

/** Tono base de cada criatura (estable por id, sin azar). */
export function voicePitch(typeId) {
  const s = String(typeId ?? "");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return 0.82 + ((h % 1000) / 1000) * 0.46;
}

/**
 * Receta de voz de criatura: `call` (llamada de ambiente), `hurt` o `die`.
 */
export function mobRecipe(typeId, mode = "call") {
  const t = Object.hasOwn(MOB_TYPES, typeId)
    ? MOB_TYPES[typeId]
    : MOB_TYPES.lanudo;
  const base = Object.hasOwn(VOICE_KINDS, t.kind)
    ? VOICE_KINDS[t.kind]
    : VOICE_KINDS.passive;
  const p = voicePitch(typeId);
  const shape =
    mode === "hurt"
      ? { f: 1.22, stretch: 0.75, gain: 1.12 }
      : mode === "die"
        ? { f: 0.82, stretch: 1.75, gain: 1.2 }
        : { f: 1, stretch: 1, gain: 1 };
  const dur = base.dur * shape.stretch;
  const f0 = base.f0 * p * shape.f;
  const f1 = base.f1 * p * shape.f;
  const layers = [
    T(f0, f1, dur, base.gain, {
      wave: base.wave,
      attack: mode === "die" ? 0.006 : 0.004,
    }),
  ];
  if (base.noise > 0)
    layers.push(
      N(base.nf * p, base.nf * p * 0.65, dur * 0.85, base.noise, {
        filter: base.filter,
        q: 1.1,
        delay: 0.01,
      }),
    );
  if (mode === "die")
    layers.push(
      T(120 * p, 52 * p, dur * 1.5, 0.45, {
        wave: "triangle",
        attack: 0.01,
        delay: 0.04,
      }),
    );
  return { gain: 0.42 * shape.gain, layers };
}

/** Llamadas de pájaro (ambiente diurno de Altos). */
export const BIRD_CALLS = [
  {
    gain: 0.16,
    layers: [
      T(2300, 3100, 0.07, 0.7, { wave: "sine", attack: 0.008 }),
      T(2600, 2000, 0.08, 0.5, { wave: "sine", attack: 0.006, delay: 0.1 }),
    ],
  },
  {
    gain: 0.14,
    layers: [
      T(1900, 2400, 0.06, 0.6, { wave: "sine", attack: 0.006 }),
      T(2100, 2700, 0.06, 0.55, { wave: "sine", attack: 0.006, delay: 0.09 }),
      T(2300, 1800, 0.09, 0.45, { wave: "sine", attack: 0.006, delay: 0.18 }),
    ],
  },
  {
    gain: 0.13,
    layers: [
      T(2800, 2200, 0.12, 0.55, { wave: "sine", attack: 0.01 }),
      T(2400, 1900, 0.1, 0.35, { wave: "sine", attack: 0.01, delay: 0.16 }),
    ],
  },
];

/** Goteo de cueva. */
export const DRIP_RECIPE = {
  gain: 0.2,
  layers: [
    T(1500, 640, 0.13, 0.8, { wave: "sine", attack: 0.002 }),
    N(2200, 900, 0.04, 0.25, { filter: "highpass", q: 0.8, attack: 0.001 }),
    T(1100, 470, 0.2, 0.22, { wave: "sine", attack: 0.006, delay: 0.15 }),
  ],
};

/** Tiempos mínimos entre repeticiones (segundos) para evitar saturación. */
export const SOUND_COOLDOWNS = {
  step: 0,
  pickup: 0.045,
  break: 0.03,
  place: 0.03,
  hurt: 0.08,
  signal: 0.6,
  discover: 0.4,
  ui_open: 0.05,
  ui_close: 0.05,
  craft: 0.08,
  bloom: 0.2,
  mob: 0.12,
  weather: 1.6,
};

export function cooldownFor(name) {
  return SOUND_COOLDOWNS[name] ?? 0.02;
}

/** Obtiene la receta para un nombre del motor (`step`/`place`/`break`/`mob` o SFX). */
export function getRecipe(name, opts = {}) {
  if (name === "step" || name === "place" || name === "break")
    return blockRecipe(name, opts.material);
  if (name === "mob") return mobRecipe(opts.typeId, opts.mode ?? "call");
  if (name === "weather") {
    const kind = opts.kind || "rain";
    if (kind === "snow")
      return {
        gain: 0.18,
        bus: "ambient",
        layers: [
          {
            type: "noise",
            dur: 0.7,
            gain: 0.16,
            lp: 1800,
            hp: 500,
            attack: 0.2,
            release: 0.35,
          },
        ],
      };
    if (kind === "fog")
      return {
        gain: 0.12,
        bus: "ambient",
        layers: [
          {
            type: "noise",
            dur: 0.9,
            gain: 0.1,
            lp: 900,
            hp: 120,
            attack: 0.3,
            release: 0.5,
          },
        ],
      };
    return {
      gain: 0.28,
      bus: "ambient",
      layers: [
        {
          type: "noise",
          dur: 0.35,
          gain: 0.28,
          lp: 5200,
          hp: 900,
          attack: 0.02,
          release: 0.18,
        },
        {
          type: "noise",
          dur: 0.25,
          gain: 0.12,
          lp: 2200,
          hp: 300,
          attack: 0.01,
          release: 0.2,
          delay: 0.05,
        },
      ],
    };
  }
  return Object.hasOwn(SFX, name) ? SFX[name] : null;
}

/**
 * Mezcla espacial 2D (paneo estéreo + atenuación por distancia) relativa a la
 * orientación de Runa. `yaw = 0` mira hacia −Z; la derecha es +X.
 * Devuelve { gain (0..1), pan (-1..1), distance }.
 */
export function spatialMix({
  listener,
  source,
  yaw = 0,
  refDistance = 3.5,
  maxDistance = 32,
  rolloff = 1.6,
  stereoWidth = 0.85,
} = {}) {
  if (!source) return { gain: 1, pan: 0, distance: 0 };
  const sx = Number(source.x),
    sy = Number(source.y),
    sz = Number(source.z);
  if (!Number.isFinite(sx) || !Number.isFinite(sz))
    return { gain: 1, pan: 0, distance: 0 };
  const lx = Number.isFinite(Number(listener?.x)) ? Number(listener.x) : 0;
  const ly = Number.isFinite(Number(listener?.y)) ? Number(listener.y) : 0;
  const lz = Number.isFinite(Number(listener?.z)) ? Number(listener.z) : 0;
  const dx = sx - lx,
    dy = (Number.isFinite(sy) ? sy : ly) - ly,
    dz = sz - lz;
  const dist = Math.hypot(dx, dy, dz);
  const maxD = Math.max(0.001, Number(maxDistance) || 32);
  if (dist >= maxD) return { gain: 0, pan: 0, distance: dist };
  const refD = clamp(Number(refDistance) || 3.5, 0.001, maxD);
  let gain = 1;
  if (dist > refD) {
    const t = (dist - refD) / Math.max(0.001, maxD - refD);
    gain = Math.pow(Math.max(0, 1 - t), Math.max(0.1, Number(rolloff) || 1.6));
  }
  const safe = Math.max(dist, 0.001);
  const lateral = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / safe;
  const near = Math.min(1, dist / refD);
  const pan = clamp(lateral * (Number(stereoWidth) || 0.85) * near, -1, 1);
  return { gain: clamp01(gain), pan, distance: dist };
}

function posOf(e) {
  if (
    !e ||
    !Number.isFinite(Number(e.x)) ||
    !Number.isFinite(Number(e.y)) ||
    !Number.isFinite(Number(e.z))
  )
    return null;
  return { x: Number(e.x), y: Number(e.y), z: Number(e.z) };
}

/**
 * Traduce un evento del bus a un sonido del motor (o null si no suena).
 * El audio nunca altera la lógica del juego: es solo percepción.
 */
export function soundForEvent(evt) {
  if (!evt || typeof evt !== "object") return null;
  const pos = posOf(evt);
  switch (evt.type) {
    case "bloque_roto":
      return {
        sound: "break",
        opts: { material: evt.sound ?? "stone", pos },
      };
    case "bloque_colocado":
      return {
        sound: "place",
        opts: { material: evt.sound ?? "stone", pos },
      };
    case "objeto_recogido":
      return { sound: "pickup", opts: {} };
    case "receta":
      return { sound: "craft", opts: {} };
    case "faro_construido":
      return { sound: "faro_build", opts: { pos } };
    case "faro_encendido":
      return { sound: "faro_lit", opts: { pos } };
    case "faro_apagado":
      return { sound: "faro_off", opts: { pos } };
    case "cuerda_anclada":
      return { sound: "rope", opts: { pos } };
    case "cuerda_agotada":
    case "cuerda_soltada":
      return { sound: "rope_snap", opts: { pos } };
    case "cama_usada":
      return { sound: "bed", opts: { pos } };
    case "dormir":
      return { sound: "sleep", opts: {} };
    case "escuchar_inicio":
      return { sound: "listen_start", opts: {} };
    case "escuchar":
      return { sound: "listen_stop", opts: {} };
    case "veta_fertilizada":
      return { sound: "bloom", opts: { pos: posOf(evt.vein) } };
    case "latido_mayor":
      return { sound: "faro_lit", opts: {} };
    case "criatura_vista":
      return evt.nueva ? { sound: "discover", opts: {} } : null;
    case "director:event":
    case "guion":
    case "encuentro":
      return { sound: "signal", opts: {} };
    default:
      return null;
  }
}

export { hz as clampHz };
