// Director de eventos: decide qué ocurre con una instantánea del mundo.
// Lógica pura (sin DOM ni Three.js), determinista por (semilla, día, id).
import { dayFraction, isNight } from "./DaysClock.js";

/** Hash determinista de (semilla, día, id) → [0,1). */
export function eventRoll(seed, day, id) {
  let h =
    (Math.imul(seed | 0, 374761393) ^ Math.imul(day | 0, 668265263)) >>> 0;
  const s = String(id);
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 2654435761) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const hasFaro = (story) => (story?.faros?.length ?? 0) > 0;

/**
 * Tabla de eventos. Cada evento declara sus condiciones sobre la instantánea:
 * snap = { seed, day, time, timeFrac, night, layer, biome, light, flag, flags }
 */
export const DIRECTOR_EVENTS = [
  {
    id: "primera_noche_aviso",
    type: "guion",
    once: true,
    active: 6,
    when: (s, story) =>
      s.day === 1 && s.timeFrac >= 0.48 && !story.flags.noche_uno,
    text: "Cae el día. Las sombras se alargan sobre los Altos.",
  },
  {
    id: "primera_noche_oscuridad",
    type: "guion",
    once: true,
    active: 8,
    when: (s, story) => s.day === 1 && s.night && s.light <= 6,
    text: "La noche de Tellura respira. Escucha el Latido (Q).",
  },
  {
    id: "primera_noche_faro",
    type: "guion",
    once: true,
    active: 8,
    when: (s, story) => !!story.flags.primer_faro,
    text: "El Faro devuelve el eco: las vetas cercanas laten una vez.",
  },
  {
    id: "pista_escuchar",
    type: "guion",
    once: true,
    active: 5,
    when: (s, story) => !!story.flags.veta_vista && !story.flags.escuchado,
    text: "Mantén Q para Escuchar: las vetas te llaman a través de la roca.",
  },
  {
    id: "trufo",
    type: "encuentro",
    active: 0,
    once: false,
    perDay: true,
    cooldownDays: 1,
    chance: 0.55,
    when: (s, story) =>
      s.night && s.day >= 1 && hasFaro(story) && s.layer === "altos",
    text: "Un trufero solitario se acerca al Faro.",
  },
  {
    id: "zorro_guia",
    type: "encuentro",
    active: 0,
    once: false,
    perDay: true,
    cooldownDays: 1,
    chance: 0.4,
    when: (s) => !s.night && s.layer === "altos",
    text: "Un zorro de cuarzo observa y huye sin prisa.",
  },
  // --- Eventos raros del mundo (deterministas por semilla/día) ---
  {
    id: "estrella_fugaz",
    type: "mundo",
    active: 0,
    once: false,
    cooldownDays: 6,
    chance: 0.16,
    when: (s) => s.day >= 3 && s.night && s.layer === "altos",
    text: "Una estrella fugaz cruza el cielo de Tellura.",
  },
  {
    id: "susurro_raices",
    type: "mundo",
    active: 0,
    once: false,
    cooldownDays: 5,
    chance: 0.18,
    when: (s) => s.day >= 3 && s.layer === "raices",
    text: "Las raíces murmuran bajo tus pies; el Latido responde una vez.",
  },
  {
    id: "fuego_fatuo_mares",
    type: "mundo",
    active: 0,
    once: false,
    cooldownDays: 6,
    chance: 0.17,
    when: (s) => s.day >= 3 && s.layer === "mares",
    text: "Una luz pálida cruza los Mares Huecos y se apaga al acercarte.",
  },
  {
    id: "corazon_eco",
    type: "mundo",
    active: 0,
    once: false,
    cooldownDays: 5,
    chance: 0.2,
    when: (s) => s.day >= 3 && s.layer === "corazon",
    text: "El Corazón late más despacio, como si te escuchara.",
  },
];

export class EventDirector {
  constructor(seed = 0) {
    this.seed = seed | 0;
    this.active = null;
  }

  setSeed(seed) {
    this.seed = seed | 0;
    this.active = null;
  }

  reset() {
    this.active = null;
  }

  /**
   * Avanza el director. Devuelve la lista de eventos disparados en este paso
   * (como máximo uno nuevo; nunca mientras haya otro activo).
   */
  update(dt, snap, story) {
    const out = [];
    if (!story) return out;
    if (this.active) {
      this.active.remaining -= dt;
      if (this.active.remaining > 0) return out;
      this.active = null;
    }
    const time = Number.isFinite(snap.time) ? snap.time : 0;
    const dayLength = snap.dayLength || 1;
    const s = {
      ...snap,
      seed: this.seed,
      day: snap.day ?? story.days ?? 1,
      time,
      timeFrac: snap.timeFrac ?? dayFraction(time, dayLength),
      night: snap.night ?? isNight(time, dayLength),
      flags: story.flags,
    };
    if (s.day < 1) s.day = 1;
    for (const ev of DIRECTOR_EVENTS) {
      if (!ev.when(s, story)) continue;
      if (ev.once && story.flags[ev.id]) continue;
      if (ev.perDay && story.flags[ev.id] === s.day) continue;
      const cdKey = `cd_${ev.id}`;
      if (
        ev.cooldownDays &&
        Number.isFinite(story.flags[cdKey]) &&
        story.flags[cdKey] > s.day
      )
        continue;
      if (ev.chance !== undefined) {
        const roll = eventRoll(this.seed, s.day, ev.id);
        if (roll >= ev.chance) continue;
      }
      if (ev.once) story.flags[ev.id] = true;
      else if (ev.perDay) story.flags[ev.id] = s.day;
      if (ev.cooldownDays) story.flags[cdKey] = s.day + ev.cooldownDays;
      if (ev.active > 0)
        this.active = { id: ev.id, remaining: ev.active, data: ev };
      out.push({
        id: ev.id,
        type: ev.type,
        text: ev.text,
        day: s.day,
        seed: this.seed,
      });
      break; // como máximo un evento nuevo a la vez
    }
    return out;
  }
}
