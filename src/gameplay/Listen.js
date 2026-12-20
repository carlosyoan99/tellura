// Escuchar (Q): máquina de estados pura, coste y percepción de vetas/criaturas.
// Sin DOM ni Three.js para poder probarla y usarla desde el juego.
import { nearVeins } from "./veins.js";

export const LISTEN_MAX_SECONDS = 15;
export const LISTEN_COOLDOWN_SECONDS = 5;
export const LISTEN_RANGE = 24;
export const LISTEN_MAX_POINTS = 200;
export const LISTEN_SPEED_MULT = 0.5;
export const LISTEN_HUNGER_MULT = 2;

export class ListenMachine {
  constructor() {
    this.reset();
  }

  reset() {
    this.active = false;
    this.elapsed = 0;
    this.cooldown = 0;
    this.totalSeconds = 0;
    this.sessions = 0;
    this.lastSeconds = 0;
  }

  get speedMultiplier() {
    return this.active ? LISTEN_SPEED_MULT : 1;
  }

  get hungerMultiplier() {
    return this.active ? LISTEN_HUNGER_MULT : 1;
  }

  get remaining() {
    return Math.max(0, LISTEN_MAX_SECONDS - this.elapsed);
  }

  /** Cancela la escucha sin activar pausa (muerte, inventario, pausa). */
  cancel() {
    this.active = false;
    this.elapsed = 0;
    this.cooldown = 0;
  }

  /**
   * Avanza un paso. `held` = Q mantenida; `pressed` = flanco de pulsación (para
   * el modo alternar); `toggle` = opción de accesibilidad.
   * Devuelve { started, stopped, expired, seconds, layer? }.
   */
  update(dt, { held = false, pressed = false, toggle = false } = {}) {
    const step = Math.max(0, Number.isFinite(dt) ? dt : 0);
    const evt = { started: false, stopped: false, expired: false, seconds: 0 };
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - step);
    if (this.active) {
      this.elapsed = Math.min(LISTEN_MAX_SECONDS, this.elapsed + step);
      this.totalSeconds += step;
      const release = toggle ? pressed : !held;
      const expired = this.elapsed >= LISTEN_MAX_SECONDS;
      if (release || expired) {
        this.active = false;
        this.cooldown = LISTEN_COOLDOWN_SECONDS;
        this.lastSeconds = this.elapsed;
        this.sessions++;
        evt.stopped = true;
        evt.expired = expired;
        evt.seconds = this.elapsed;
        this.elapsed = 0;
      }
    } else if (this.cooldown <= 0 && (toggle ? pressed : held)) {
      this.active = true;
      this.elapsed = 0;
      evt.started = true;
    }
    return evt;
  }
}

/**
 * Puntos de percepción de Escuchar: vetas a ≤ radio (más brillo cuanto más
 * cerca) y criaturas cercanas como vibraciones. Ordenados por distancia y
 * limitados a `max` (200 por contrato). No comprueba oclusión: atravesar la
 * roca es intencional.
 * opts: { radius, max, mobs: [{ typeId, pos, dead }] }
 */
export function collectListenPoints(world, pos, opts = {}) {
  const radius = opts.radius ?? LISTEN_RANGE;
  const max = Math.max(0, Math.floor(opts.max ?? LISTEN_MAX_POINTS));
  const out = [];
  if (max === 0) return out;
  for (const v of nearVeins(world, pos.x, pos.y, pos.z, radius, max)) {
    out.push({
      kind: "vein",
      x: v.x + 0.5,
      y: v.y + 0.5,
      z: v.z + 0.5,
      dist: v.dist,
      strength: Math.max(0.15, 1 - v.dist / radius),
    });
    if (out.length >= max) break;
  }
  const mobs = opts.mobs ?? [];
  for (const m of mobs) {
    if (!m || m.dead || !m.pos) continue;
    const dx = m.pos.x - pos.x,
      dy = m.pos.y + 0.9 - (pos.y + 1.6),
      dz = m.pos.z - pos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > radius) continue;
    out.push({
      kind: "mob",
      typeId: m.typeId ?? "",
      x: m.pos.x,
      y: m.pos.y + 0.9,
      z: m.pos.z,
      dist,
      strength: Math.max(0.2, 1 - dist / radius),
    });
  }
  out.sort((a, b) => a.dist - b.dist);
  return out.length > max ? out.slice(0, max) : out;
}
