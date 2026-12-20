// Vida, hambre, saturación, aire y muerte. Lógica pura: no depende del DOM ni de Three.js.
export const MAX_HEALTH = 20;
export const MAX_FOOD = 20;
export const MAX_AIR = 10; // segundos

export const DEATH_MESSAGES = {
  fall: "Caíste desde demasiado alto.",
  lava: "La lava te devoró.",
  drown: "Te quedaste sin aire.",
  starve: "Moriste de hambre.",
  mob: "Una criatura acabó contigo.",
  spore: "Una espora estalló a tu lado.",
  darkness: "La penumbra te consumió.",
  generic: "Has muerto.",
};

/** La penumbra es más agresiva cuanto más profundo es el mundo. */
export const DARKNESS_BY_LAYER = {
  altos: 0.7,
  raices: 1,
  mares: 1.4,
  corazon: 1.9,
};

export function darknessRate(layerId) {
  return DARKNESS_BY_LAYER[layerId] ?? 1;
}

export class Survival {
  /** opts: { isCreative(): bool, onHurt(), onDeath(source) } */
  constructor(opts = {}) {
    this.isCreative = opts.isCreative ?? (() => false);
    this.onHurt = opts.onHurt ?? (() => {});
    this.onDeath = opts.onDeath ?? (() => {});
    this.reset();
  }

  reset() {
    this.health = MAX_HEALTH;
    this.food = MAX_FOOD;
    this.saturation = 5;
    this.exhaustion = 0;
    this.air = MAX_AIR;
    this.regenTimer = 0;
    this.starveTimer = 0;
    this.drownTimer = 0;
    this.darkTimer = 0;
    this.invuln = 0;
    this.dead = false;
    this._lastX = undefined;
    this._lastZ = undefined;
  }

  /** Daño con 0,5 s de invulnerabilidad (salvo caída, ahogo y hambre). Devuelve true si se aplicó. */
  damage(amount, source = "generic") {
    if (this.dead || this.isCreative() || !(amount > 0)) return false;
    const periodic =
      source === "fall" ||
      source === "drown" ||
      source === "starve" ||
      source === "darkness";
    if (this.invuln > 0 && !periodic) return false;
    this.health = Math.max(0, this.health - amount);
    this.invuln = 0.5;
    this.addExhaustion(0.1);
    this.onHurt(source);
    if (this.health <= 0) {
      this.dead = true;
      this.onDeath(source);
    }
    return true;
  }

  heal(amount) {
    if (this.dead) return;
    this.health = Math.min(MAX_HEALTH, this.health + amount);
  }

  /** El cansancio se convierte en pérdida de saturación y, después, de hambre. */
  addExhaustion(x) {
    if (this.dead || this.isCreative()) return;
    this.exhaustion += x;
    while (this.exhaustion >= 4) {
      this.exhaustion -= 4;
      if (this.saturation > 0)
        this.saturation = Math.max(0, this.saturation - 1);
      else this.food = Math.max(0, this.food - 1);
    }
  }

  /** Come un alimento; false si ya está lleno. */
  eat({ hunger, sat }) {
    if (this.dead || this.food >= MAX_FOOD) return false;
    this.food = Math.min(MAX_FOOD, this.food + hunger);
    this.saturation = Math.min(this.food, this.saturation + sat);
    return true;
  }

  /** c: { x, z, sprinting, submerged, inWater } del jugador en este fotograma. */
  update(dt, c) {
    if (this.dead) return;
    this.invuln = Math.max(0, this.invuln - dt);

    // Cansancio por desplazamiento (ignora teletransportes)
    const mul = Math.max(1, c.exhaustionMul ?? 1);
    if (this._lastX !== undefined) {
      const d = Math.hypot(c.x - this._lastX, c.z - this._lastZ);
      if (d < 5)
        this.addExhaustion(
          d * (c.sprinting ? 0.1 : c.inWater ? 0.015 : 0) * mul,
        );
    }
    this._lastX = c.x;
    this._lastZ = c.z;
    // Escuchar (Q) multiplica el coste del hambre, incluso de pie
    if (mul > 1) this.addExhaustion(dt * 0.02 * (mul - 1));

    // Aire
    if (c.submerged) {
      this.air = Math.max(0, this.air - dt);
      if (this.air === 0) {
        this.drownTimer += dt;
        if (this.drownTimer >= 1) {
          this.drownTimer = 0;
          this.damage(2, "drown");
        }
      }
    } else {
      this.drownTimer = 0;
      this.air = Math.min(MAX_AIR, this.air + dt * 6);
    }

    // Penumbra: la oscuridad prolongada daña si no hay luz.
    const light = Number(c.light);
    const dark = Number.isFinite(light) && light <= 1;
    const dim = Number.isFinite(light) && light > 1 && light <= 3;
    const darkMul = Math.max(0.1, Math.min(4, Number(c.darkMul) || 1));
    if (dark) {
      this.darkTimer += dt * darkMul;
      if (this.darkTimer >= 4) {
        this.darkTimer = 0;
        this.damage(1, "darkness");
      }
    } else if (dim) {
      this.darkTimer += dt * 0.45 * darkMul;
      if (this.darkTimer >= 8) {
        this.darkTimer = 0;
        this.damage(1, "darkness");
      }
    } else {
      this.darkTimer = Math.max(0, this.darkTimer - dt * 2);
    }

    // Regeneración y hambre
    if (!dark && !dim && this.food >= 18 && this.health < MAX_HEALTH) {
      this.starveTimer = 0;
      this.regenTimer += dt;
      if (this.regenTimer >= 4) {
        this.regenTimer = 0;
        this.heal(1);
        this.addExhaustion(3);
      }
    } else if (this.food <= 0) {
      this.regenTimer = 0;
      this.starveTimer += dt;
      if (this.starveTimer >= 4) {
        this.starveTimer = 0;
        if (this.health > 1) this.damage(1, "starve"); // el hambre nunca mata del todo
      }
    } else {
      this.regenTimer = 0;
      this.starveTimer = 0;
    }
  }

  toJSON() {
    return {
      health: this.health,
      food: this.food,
      saturation: this.saturation,
      exhaustion: this.exhaustion,
      air: this.air,
    };
  }

  restore(d = {}) {
    this.reset();
    const num = (v, lo, hi, def) =>
      Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def;
    this.health = num(d.health, 1, MAX_HEALTH, MAX_HEALTH);
    this.food = num(d.food, 0, MAX_FOOD, MAX_FOOD);
    this.saturation = num(d.saturation, 0, MAX_FOOD, 5);
    this.exhaustion = num(d.exhaustion, 0, 3.99, 0);
    this.air = num(d.air, 0, MAX_AIR, MAX_AIR);
  }
}
