// Pulso por capa y Latido mayor. Lógica pura y determinista.
// Ver docs/CARACTERISTICAS.md (P2) y docs/DECISIONES.md (D3).

export const PULSE_PERIODS = {
  altos: 90,
  raices: 60,
  mares: 45,
  corazon: 30,
};

export const PULSE_WINDOW = 4;
export const LATIDO_DAYS = 3;
export const LATIDO_DURATION = { explorador: 120, prospector: 60 };
export const PULSE_BONUS = { speed: 1.25, extraLootChance: 0.2 };

/** Periodo del Pulso de una capa (segundos). */
export function pulsePeriod(layer, ending = false) {
  const base = PULSE_PERIODS[layer] ?? PULSE_PERIODS.altos;
  return ending ? Math.max(12, Math.round(base * 0.75)) : base;
}

/**
 * Fase del Pulso en `time` para la capa dada. Determinista: solo depende del
 * tiempo y la capa. `inWindow` es true durante los primeros 4 s de cada ciclo.
 */
export function pulsePhase(time, layer, ending = false) {
  const period = pulsePeriod(layer, ending);
  const t = Number.isFinite(time) ? time : 0;
  const phase = ((t % period) + period) % period;
  const inWindow = phase < PULSE_WINDOW;
  return {
    layer,
    period,
    phase,
    inWindow,
    remaining: inWindow ? PULSE_WINDOW - phase : 0,
    toNext: inWindow ? 0 : period - phase,
  };
}

export function inPulseWindow(time, layer, ending = false) {
  return pulsePhase(time, layer, ending).inWindow;
}

/** Multiplicador de velocidad (acción) dentro de la ventana de Pulso. */
export function pulseSpeedMultiplier(time, layer, ending = false) {
  return inPulseWindow(time, layer, ending) ? PULSE_BONUS.speed : 1;
}

/** Duración del Latido mayor según el modo (aviso largo/corto). */
export function latidoDuration(mode, ending = false) {
  const base = LATIDO_DURATION[mode] ?? LATIDO_DURATION.explorador;
  return ending ? Math.round(base * 1.5) : base;
}

/** ¿Sigue activo el Latido mayor en `time` (tiempo absoluto del mundo)? */
export function latidoActive(story, time) {
  return Number(story?.latidoUntil) > (Number(time) || 0);
}

/** ¿Es hoy un día de Latido mayor? Cada 3 días de juego (cada 2 tras el final). */
export function isLatidoDay(day, ending = false) {
  const d = Math.floor(Number(day) || 0);
  const every = ending ? 2 : LATIDO_DAYS;
  return d >= every && d % every === 0;
}

/**
 * ¿Toca disparar el Latido mayor en este día? Se apoya en `story.lastLatidoDay`
 * para que ocurra una sola vez por día aunque se recargue o se duerma.
 */
export function latidoDue(story, day) {
  const ending = !!story?.flags?.ending;
  if (!isLatidoDay(day, ending)) return false;
  return Math.floor(Number(story?.lastLatidoDay) || 0) < day;
}

/** Tiempo absoluto máximo que puede durar un Latido (sanea `latidoUntil`). */
export const MAX_LATIDO_UNTIL = 1e7;

/** Tirada de objeto extra al romper dentro de la ventana de Pulso. */
export function rollPulseExtraLoot(rnd = Math.random) {
  return rnd() < PULSE_BONUS.extraLootChance;
}
