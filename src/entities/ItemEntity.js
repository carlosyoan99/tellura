// Objeto suelto en el suelo (o mochila con varios objetos). Lógica pura.
import {
  moveWithCollision,
  applyGravityAndFluids,
} from "../physics/Physics.js";

export const ITEM_LIFETIME = 300; // segundos (las mochilas no caducan)
export const PICKUP_DELAY = 0.6;

export class ItemEntity {
  /** stacks: lista de pilas { id, count, dur? }. bag: mochila de la muerte. */
  constructor(id, stacks, x, y, z, opts = {}) {
    this.id = id;
    this.kind = opts.bag ? "bag" : "item";
    this.stacks = stacks;
    this.pos = { x, y, z };
    this.vel = { x: opts.vx ?? 0, y: opts.vy ?? 0, z: opts.vz ?? 0 };
    this.width = this.kind === "bag" ? 0.5 : 0.25;
    this.height = this.kind === "bag" ? 0.5 : 0.25;
    this.age = opts.age ?? 0;
    this.delay = opts.delay ?? PICKUP_DELAY;
    this.onGround = false;
    this.inWater = false;
    this.inLava = false;
    this.remove = false;
  }

  get first() {
    return this.stacks[0] ?? null;
  }

  update(dt, world) {
    this.age += dt;
    this.delay = Math.max(0, this.delay - dt);
    if (this.kind === "item" && this.age > ITEM_LIFETIME) {
      this.remove = true;
      return;
    }
    if (this.pos.y < -10) {
      this.remove = true;
      return;
    }
    applyGravityAndFluids(world, this, dt);
    // Flotan en el agua y en la lava (la mochila nunca se hunde)
    if (this.inWater || this.inLava)
      this.vel.y = Math.min(this.vel.y + 45 * dt, 1.6);
    moveWithCollision(world, this, dt);
    if (this.onGround) {
      const f = Math.pow(0.0005, dt);
      this.vel.x *= f;
      this.vel.z *= f;
    }
  }
}
