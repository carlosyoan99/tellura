// Reloj de días de juego: solo avanza al cruzar un amanecer real.
// Los saltos de hora (tecla T, carga de partida) no cuentan como días.
export class DaysClock {
  constructor(days = 1) {
    this.days = Math.max(1, Math.floor(days) || 1);
    this.prevTime = null;
  }

  reset(days = this.days, time = null) {
    this.days = Math.max(1, Math.floor(days) || 1);
    this.prevTime = time;
  }

  /**
   * Avanza con el tiempo del mundo. Devuelve true si se cruzó un amanecer.
   * dayLength: duración en segundos de un día completo (el amanecer está en
   * los múltiplos de dayLength).
   */
  update(dt, time, dayLength) {
    if (!(dayLength > 0)) return false;
    if (this.prevTime === null) {
      this.prevTime = time;
      return false;
    }
    const expected = this.prevTime + dt;
    const jumped = Math.abs(time - expected) > 0.75;
    let dawn = false;
    if (!jumped) {
      const a = Math.floor(this.prevTime / dayLength);
      const b = Math.floor(time / dayLength);
      if (b > a) {
        dawn = true;
        this.days += b - a;
      }
    }
    this.prevTime = time;
    return dawn;
  }

  /** Avance explícito al dormir: suma `days` días y fija la nueva referencia. */
  sleepAdvance(time, days = 1) {
    this.days += Math.max(1, days | 0);
    this.prevTime = time;
  }
}

/** Fracción del día 0..1 (0 amanecer, 0.25 mediodía, 0.5 anochecer, 0.75 medianoche). */
export function dayFraction(time, dayLength) {
  return (((time / dayLength) % 1) + 1) % 1;
}

export function isNight(time, dayLength) {
  const f = dayFraction(time, dayLength);
  return f >= 0.5;
}

/** Siguiente amanecer (múltiplo de dayLength) a partir de `time`. */
export function nextDawn(time, dayLength) {
  const n = Math.floor(Math.max(0, time) / dayLength) + 1;
  return n * dayLength;
}
