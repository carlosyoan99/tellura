// Mezcla de ambiente por capa, música reactiva escasa y selección de voces
// cercanas. Lógica pura (sin Web Audio ni DOM) para probar y compartir.
export const AMBIENCE_CHANNELS = [
  "wind",
  "birds",
  "drip",
  "hum",
  "pulse",
  "water",
];

/** Objetivo base de cada canal por capa (0..1). */
export const LAYER_AMBIENCE = {
  altos: { wind: 0.55, birds: 0.5, drip: 0, hum: 0.04, pulse: 0, water: 0 },
  raices: { wind: 0.28, birds: 0, drip: 0.5, hum: 0.18, pulse: 0.12, water: 0 },
  mares: {
    wind: 0.12,
    birds: 0,
    drip: 0.62,
    hum: 0.32,
    pulse: 0.28,
    water: 0.45,
  },
  corazon: {
    wind: 0.05,
    birds: 0,
    drip: 0.2,
    hum: 0.6,
    pulse: 0.55,
    water: 0.1,
  },
};

/** Frecuencias graves del zumbido y ritmo del pulso por capa. */
export const LAYER_HUM = {
  altos: 65.4,
  raices: 55,
  mares: 49,
  corazon: 41.2,
};
export const LAYER_PULSE_RATE = {
  altos: 0.8,
  raices: 0.62,
  mares: 0.5,
  corazon: 0.38,
};

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

function zeroMix() {
  const out = {};
  for (const ch of AMBIENCE_CHANNELS) out[ch] = 0;
  return out;
}

const BIOME_AMBIENCE = {
  ocean: { water: 0.35, wind: 0.1, birds: -0.15 },
  beach: { water: 0.25, wind: 0.1, birds: -0.05 },
  plains: { wind: 0.08, birds: 0.1 },
  forest: { birds: 0.12, wind: -0.08, drip: 0.04 },
  birch_forest: { birds: 0.1, wind: -0.06 },
  taiga: { wind: 0.12, birds: -0.05, drip: 0.04 },
  jungle: { birds: 0.12, drip: 0.12, hum: 0.05, wind: -0.1 },
  desert: { wind: 0.18, birds: -0.25, drip: -0.08 },
  savanna: { wind: 0.1, birds: 0.04 },
  swamp: { water: 0.12, drip: 0.18, birds: -0.08, hum: 0.06 },
  mountains: { wind: 0.2, birds: -0.1 },
  snowy_tundra: { wind: 0.22, birds: -0.2, drip: -0.05 },
  river: { water: 0.3, birds: 0.04 },
};

/** Objetivos de ambiente para el estado actual del jugador y el mundo. */
export function ambienceTargets(state = {}) {
  const base = Object.hasOwn(LAYER_AMBIENCE, state.layer)
    ? LAYER_AMBIENCE[state.layer]
    : LAYER_AMBIENCE.altos;
  const t = zeroMix();
  if (!state.active || state.dead) return t;
  for (const ch of AMBIENCE_CHANNELS) t[ch] = clamp01(base[ch]);

  const biome = typeof state.biome === "string" ? state.biome : "";
  const mod = BIOME_AMBIENCE[biome];
  if (mod)
    for (const [ch, delta] of Object.entries(mod))
      t[ch] = clamp01((t[ch] ?? 0) + delta);

  if (state.cave) {
    t.wind *= 0.18;
    t.birds = 0;
    t.drip = clamp01(t.drip + 0.18);
    t.hum = clamp01(t.hum + 0.12);
    t.pulse = clamp01(t.pulse + 0.06);
  }
  if (state.night) {
    t.birds = 0;
    t.wind = clamp01(t.wind * 1.15);
    t.pulse = clamp01(t.pulse + 0.05);
  }
  const threat = clamp01(state.threat);
  if (threat > 0) {
    t.hum = clamp01(t.hum + threat * 0.16);
    t.pulse = clamp01(t.pulse + threat * 0.18);
    t.birds *= 1 - threat * 0.5;
  }
  if (state.underwater) {
    t.wind *= 0.25;
    t.birds = 0;
    t.drip *= 0.4;
    t.hum = clamp01(t.hum * 1.25 + 0.08);
    t.water = Math.max(t.water, 0.65);
  }
  if (state.listening) {
    t.wind *= 0.55;
    t.birds *= 0.4;
    t.drip = clamp01(t.drip * 1.2 + 0.05);
    t.hum = clamp01(t.hum + 0.15);
    // El Latido se vuelve lo más presente al escuchar.
    t.pulse = clamp01(Math.max(t.pulse + 0.4, 0.55));
  }
  for (const ch of AMBIENCE_CHANNELS) t[ch] = clamp01(t[ch]);
  return t;
}

/** Seguimiento suave de los niveles de ambiente (exponencial, dt-independiente). */
export class AmbienceMix {
  constructor() {
    this.values = zeroMix();
  }

  reset() {
    this.values = zeroMix();
    return this.snapshot();
  }

  snap(targets, dt, rate = 1.4) {
    const d = Math.max(0, Number(dt) || 0);
    const r = Math.max(0, Number(rate) || 0);
    const k = d <= 0 || r <= 0 ? 0 : 1 - Math.exp(-r * d);
    for (const ch of AMBIENCE_CHANNELS) {
      const target = clamp01(targets?.[ch]);
      const v = this.values[ch];
      let next = v + (target - v) * k;
      if (Math.abs(target - next) < 1e-7) next = target;
      this.values[ch] = clamp01(next);
    }
    return this.snapshot();
  }

  snapshot() {
    return { ...this.values };
  }
}

/** Fundamental tonal de cada capa para la música reactiva. */
export const LAYER_ROOTS = {
  altos: 196,
  raices: 174.61,
  mares: 146.83,
  corazon: 110,
};

export function layerRoot(layer) {
  return Object.hasOwn(LAYER_ROOTS, layer)
    ? LAYER_ROOTS[layer]
    : LAYER_ROOTS.altos;
}

export const MUSIC_MIN_GAP = 24;
export const MUSIC_COOLDOWNS = {
  alba: 150,
  noche: 150,
  faro_eco: 30,
  peligro: 90,
};
export const MUSIC_CUE_NAMES = Object.keys(MUSIC_COOLDOWNS);

const M = (f0, f1, dur, gain, opts = {}) => ({
  kind: "tone",
  wave: opts.wave ?? "sine",
  f0,
  f1,
  dur,
  gain,
  attack: opts.attack ?? 0.02,
  ...(opts.delay ? { delay: opts.delay } : {}),
});

const MN = (f0, f1, dur, gain, opts = {}) => ({
  kind: "noise",
  filter: opts.filter ?? "lowpass",
  f0,
  f1,
  q: opts.q ?? 0.5,
  dur,
  gain,
  attack: opts.attack ?? 0.05,
  ...(opts.delay ? { delay: opts.delay } : {}),
});

/**
 * Receta de un aviso musical escaso y reactivo, afinado a la capa actual.
 * Nunca es música continua: son motivos breves disparados por el mundo.
 */
export function musicRecipe(cue, layer = "altos") {
  const root = layerRoot(layer);
  if (cue === "alba") {
    return {
      gain: 0.26,
      layers: [
        M(root * 2, root * 2, 1.4, 0.55, { attack: 0.08 }),
        M(root * 3, root * 3, 1.4, 0.34, { attack: 0.1, delay: 0.22 }),
        M(root * 4, root * 4, 1.6, 0.24, { attack: 0.12, delay: 0.46 }),
      ],
    };
  }
  if (cue === "noche") {
    return {
      gain: 0.2,
      layers: [
        M(root, root * 0.985, 3.2, 0.5, { attack: 0.6 }),
        M(root * 1.5, root * 1.5, 3, 0.26, { attack: 0.8, delay: 0.5 }),
        MN(180, 120, 2.6, 0.12, { q: 0.4, attack: 0.8 }),
      ],
    };
  }
  if (cue === "faro_eco") {
    return {
      gain: 0.25,
      layers: [
        M(root * 2, root * 2, 0.9, 0.6, { attack: 0.02 }),
        M(root * 3, root * 3, 0.9, 0.35, { attack: 0.02, delay: 0.24 }),
        M(root * 4, root * 4, 1.2, 0.28, { attack: 0.03, delay: 0.48 }),
        M(root * 4, root * 4, 1.4, 0.16, { attack: 0.05, delay: 0.95 }),
      ],
    };
  }
  if (cue === "peligro") {
    return {
      gain: 0.22,
      layers: [
        M(root * 0.5, root * 0.44, 0.9, 0.6, {
          wave: "triangle",
          attack: 0.05,
        }),
        M(root * 0.5, root * 0.44, 0.9, 0.42, {
          wave: "triangle",
          attack: 0.05,
          delay: 0.55,
        }),
        MN(220, 90, 1.2, 0.2, { q: 0.6 }),
      ],
    };
  }
  return null;
}

/**
 * Director musical: motivos breves con enfriamiento por tipo y separación
 * mínima global. No suena si la música está apagada, el mundo en pausa o Runa
 * ha muerto; estar en peligro o encender un Faro puede pedir un motivo.
 */
export class MusicDirector {
  constructor() {
    this.prev = null;
    this.sinceCue = Infinity;
    this.cooldowns = {};
    this.pending = [];
  }

  notify(kind) {
    if (
      (kind === "faro" || kind === "peligro") &&
      this.pending.length < 4 &&
      !this.pending.includes(kind)
    )
      this.pending.push(kind);
  }

  _fire(out, name, layer) {
    if (this.sinceCue < MUSIC_MIN_GAP) return false;
    if ((this.cooldowns[name] ?? 0) > 0) return false;
    const recipe = musicRecipe(name, layer);
    if (!recipe) return false;
    out.push({ name, recipe });
    this.sinceCue = 0;
    this.cooldowns[name] = MUSIC_COOLDOWNS[name] ?? 60;
    return true;
  }

  update(dt, state = {}) {
    const d = Math.max(0, Number(dt) || 0);
    this.sinceCue += d;
    for (const key of Object.keys(this.cooldowns))
      this.cooldowns[key] = Math.max(0, this.cooldowns[key] - d);
    const out = [];
    const night = !!state.night;
    const alive = state.alive !== false;
    const enabled = state.enabled !== false;
    const active = state.active !== false;
    if (!this.prev) this.prev = { night, alive };
    const wasNight = this.prev.night;
    if (enabled && active && alive) {
      const layer = state.layer ?? "altos";
      if (night !== wasNight) {
        if (!night) this._fire(out, "alba", layer);
        else this._fire(out, "noche", layer);
      }
      if (state.danger) this._fire(out, "peligro", layer);
      const pending = this.pending;
      this.pending = [];
      for (const kind of pending) {
        if (kind === "faro") this._fire(out, "faro_eco", layer);
        else if (kind === "peligro" || state.danger)
          this._fire(out, "peligro", layer);
      }
    } else {
      this.pending = [];
    }
    this.prev.night = night;
    this.prev.alive = alive;
    return out;
  }
}

/**
 * Elige de forma determinista una criatura cercana para una llamada de
 * ambiente (entre las 5 más próximas, rota con `cursor`).
 */
export function pickVocalMob(mobs, listener, cursor = 0, range = 18) {
  if (!Array.isArray(mobs) || !mobs.length) return null;
  const lx = Number(listener?.x) || 0;
  const ly = Number(listener?.y) || 0;
  const lz = Number(listener?.z) || 0;
  const maxR = Math.max(1, Number(range) || 18);
  const near = [];
  for (const m of mobs) {
    if (!m || m.dead || !m.pos || !m.typeId) continue;
    const dist = Math.hypot(m.pos.x - lx, m.pos.y - ly, m.pos.z - lz);
    if (dist <= 0.5 || dist > maxR) continue;
    near.push({ mob: m, dist });
  }
  if (!near.length) return null;
  near.sort(
    (a, b) =>
      a.dist - b.dist ||
      String(a.mob.id ?? "").localeCompare(String(b.mob.id ?? "")),
  );
  const pool = near.slice(0, 5);
  const idx = Math.abs(Math.floor(Number(cursor) || 0)) % pool.length;
  return pool[idx].mob;
}
