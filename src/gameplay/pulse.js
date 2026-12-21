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
export function pulsePeriod(layer) {
  return PULSE_PERIODS[layer] ?? PULSE_PERIODS.altos;
}

/**
 * Fase del Pulso en `time` para la capa dada. Determinista: solo depende del
 * tiempo y la capa. `inWindow` es true durante los primeros 4 s de cada ciclo.
 */
export function pulsePhase(time, layer) {
  const period = pulsePeriod(layer);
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

export function inPulseWindow(time, layer) {
  return pulsePhase(time, layer).inWindow;
}

/** Multiplicador de velocidad (acción) dentro de la ventana de Pulso. */
export function pulseSpeedMultiplier(time, layer) {
  return inPulseWindow(time, layer) ? PULSE_BONUS.speed : 1;
}

/** Duración del Latido mayor según el modo (aviso largo/corto). */
export function latidoDuration(mode) {
  return LATIDO_DURATION[mode] ?? LATIDO_DURATION.explorador;
}

/** ¿Sigue activo el Latido mayor en `time` (tiempo absoluto del mundo)? */
export function latidoActive(story, time) {
  return Number(story?.latidoUntil) > (Number(time) || 0);
}

/** ¿Es hoy un día de Latido mayor? Cada 3 días de juego, desde el día 3. */
export function isLatidoDay(day) {
  const d = Math.floor(Number(day) || 0);
  return d >= LATIDO_DAYS && d % LATIDO_DAYS === 0;
}

/**
 * ¿Toca disparar el Latido mayor en este día? Se apoya en `story.lastLatidoDay`
 * para que ocurra una sola vez por día aunque se recargue o se duerma.
 */
export function latidoDue(story, day) {
  if (!isLatidoDay(day)) return false;
  return Math.floor(Number(story?.lastLatidoDay) || 0) < day;
}

/** Tiempo absoluto máximo que puede durar un Latido (sanea `latidoUntil`). */
export const MAX_LATIDO_UNTIL = 1e7;

/** Tirada de objeto extra al romper dentro de la ventana de Pulso. */
export function rollPulseExtraLoot(rnd = Math.random) {
  return rnd() < PULSE_BONUS.extraLootChance;
}
