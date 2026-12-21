// Escuchar (Q): máquina de estados pura, coste y percepción de vetas/criaturas.
// Sin DOM ni Three.js para poder probarla y usarla desde el juego.
import { nearVeins } from "./veins.js";

export const LISTEN_MAX_SECONDS = 15;
export const LISTEN_COOLDOWN_SECONDS = 5;
export const LISTEN_RANGE = 24;
export const LISTEN_MAX_POINTS = 200;
export const LISTEN_SPEED_MULT = 0.5;
export const LISTEN_HUNGER_MULT = 2;

// Ajustes de percepción (solo lectura de posiciones; no afectan al combate ni a IA).
const MOB_PERCEPTION_CENTER_Y = 0.9;
const PLAYER_EYE_Y = 1.6;

function clampNonNegativeNumber(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function makeListenEvent() {
  return { started: false, stopped: false, expired: false, seconds: 0 };
}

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
   * Devuelve { started, stopped, expired, seconds }.
   */
  update(dt, { held = false, pressed = false, toggle = false } = {}) {
    const step = clampNonNegativeNumber(dt);
    const evt = makeListenEvent();

    // El reposo se consume siempre, incluso si no se está escuchando.
    if (this.cooldown > 0) {
      this.cooldown = Math.max(0, this.cooldown - step);
    }

    if (this.active) {
      this._advanceActive(step, { pressed, held, toggle }, evt);
    } else {
      this._maybeStart({ held, pressed, toggle }, evt);
    }

    return evt;
  }

  _advanceActive(step, { pressed, held, toggle }, evt) {
    this.elapsed = Math.min(LISTEN_MAX_SECONDS, this.elapsed + step);
    this.totalSeconds += step;

    const releaseRequested = toggle ? !!pressed : !held;
    const expired = this.elapsed >= LISTEN_MAX_SECONDS;
    if (!releaseRequested && !expired) return;

    this._stop(evt, { expired });
  }

  _maybeStart({ held, pressed, toggle }, evt) {
    if (this.cooldown > 0) return;

    const startRequested = toggle ? !!pressed : !!held;
    if (!startRequested) return;

    this.active = true;
    this.elapsed = 0;
    evt.started = true;
  }

  _stop(evt, { expired }) {
    const seconds = this.elapsed;
    this.active = false;
    this.cooldown = LISTEN_COOLDOWN_SECONDS;
    this.lastSeconds = seconds;
    this.sessions++;
    this.elapsed = 0;

    evt.stopped = true;
    evt.expired = !!expired;
    evt.seconds = seconds;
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
  const radius = clampRange(opts.radius, LISTEN_RANGE);
  const max = clampMaxPoints(opts.max, LISTEN_MAX_POINTS);
  const out = [];
  if (max === 0 || !pos || !world) return out;

  const origin = normalizePoint(pos);
  if (!origin) return out;

  appendVeinPoints(out, world, origin, radius, max);
  appendMobPoints(out, origin, radius, opts.mobs);

  out.sort((a, b) => a.dist - b.dist);
  return out.length > max ? out.slice(0, max) : out;
}

function clampRange(value, fallback) {
  if (value === undefined || value === null) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

function clampMaxPoints(value, fallback) {
  if (value === undefined || value === null) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.floor(n));
}

function normalizePoint(pos) {
  const x = Number(pos.x);
  const y = Number(pos.y);
  const z = Number(pos.z);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
    return null;
  }
  return { x, y, z };
}

function appendVeinPoints(out, world, origin, radius, max) {
  const veins = nearVeins(world, origin.x, origin.y, origin.z, radius, max);
  if (!Array.isArray(veins)) return;

  for (const v of veins) {
    if (out.length >= max) break;
    if (!v) continue;
    out.push({
      kind: "vein",
      x: v.x + 0.5,
      y: v.y + 0.5,
      z: v.z + 0.5,
      dist: v.dist,
      strength: veinStrength(v.dist, radius),
    });
  }
}

function appendMobPoints(out, origin, radius, mobs) {
  const list = Array.isArray(mobs) ? mobs : [];
  for (const mob of list) {
    if (!mob || mob.dead || !mob.pos) continue;
    const pos = normalizePoint(mob.pos);
    if (!pos) continue;

    const dx = pos.x - origin.x;
    const dy = pos.y + MOB_PERCEPTION_CENTER_Y - (origin.y + PLAYER_EYE_Y);
    const dz = pos.z - origin.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > radius) continue;

    out.push({
      kind: "mob",
      typeId: mob.typeId ?? "",
      x: pos.x,
      y: pos.y + MOB_PERCEPTION_CENTER_Y,
      z: pos.z,
      dist,
      strength: mobStrength(dist, radius),
    });
  }
}

function veinStrength(dist, radius) {
  if (!(radius > 0)) return 1;
  return Math.max(0.15, 1 - dist / radius);
}

function mobStrength(dist, radius) {
  if (!(radius > 0)) return 1;
  return Math.max(0.2, 1 - dist / radius);
}
