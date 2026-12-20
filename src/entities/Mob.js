// Criatura con IA propia. Lógica pura: no depende de Three.js ni del DOM.
import {
  moveWithCollision,
  applyGravityAndFluids,
} from "../physics/Physics.js";
import { getBlock } from "../blocks/BlockRegistry.js";
import { JUMP_SPEED } from "../config.js";
import { MOB_TYPES } from "./EntityTypes.js";

const TAU = Math.PI * 2;
const angleDiff = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
const solidAt = (w, x, y, z) => {
  const id = w.getBlock(Math.floor(x), Math.floor(y), Math.floor(z));
  return id !== 0 && getBlock(id).collision;
};

/** Bloques de caída bajo (x, z) a partir de la altura y (0 = hay suelo justo debajo). */
export function dropDepth(world, x, y, z, max = 6) {
  for (let d = 0; d <= max; d++)
    if (solidAt(world, x, y - 0.05 - d, z)) return d;
  return max + 1;
}

export class Mob {
  constructor(id, typeId, x, y, z, rng = Math.random) {
    const t = MOB_TYPES[typeId];
    if (!t) throw new Error(`Criatura desconocida: ${typeId}`);
    this.id = id;
    this.kind = "mob";
    this.typeId = typeId;
    this.type = t;
    this.pos = { x, y, z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.width = t.width;
    this.height = t.height;
    this.yaw = rng() * TAU;
    this.heading = this.yaw;
    this.health = t.health;
    this.state = "idle";
    this.timer = 1 + rng() * 3;
    this.wishX = 0;
    this.wishZ = 0;
    this.wantMove = false;
    this.onGround = false;
    this.inWater = false;
    this.inLava = false;
    this.collidedHorizontally = false;
    this.walkPhase = 0;
    this.hurtTimer = 0;
    this.invuln = 0;
    this.kbTimer = 0;
    this.fleeTimer = 0;
    this.fleeFrom = null;
    this.attackCd = 0;
    this.leapCd = 0;
    this.fuse = 0;
    this.deathTimer = 0;
    this.dead = false; // muerto: anima la caída y luego desaparece
    this.remove = false;
    this.litTimer = 0;
    this.farTimer = 0;
    this.stuckTimer = 0;
    this.sidestep = 0;
    this.sidestepDir = 1;
    this.age = 0;
    this._lastX = x;
    this._lastZ = z;
  }

  get hostile() {
    return this.type.kind === "hostile";
  }

  /** Aplica daño; devuelve true si la criatura muere. */
  hurt(amount, from, knockback = 6) {
    if (this.dead || this.invuln > 0) return false;
    this.health -= amount;
    this.invuln = 0.35;
    this.hurtTimer = 0.4;
    this.kbTimer = 0.28;
    if (from) {
      const dx = this.pos.x - from.x,
        dz = this.pos.z - from.z;
      const d = Math.hypot(dx, dz) || 1;
      this.vel.x = (dx / d) * knockback;
      this.vel.z = (dz / d) * knockback;
      this.vel.y = Math.max(this.vel.y, 4.2);
      this.fleeFrom = { x: from.x, z: from.z };
    }
    if (this.type.kind === "passive") this.fleeTimer = 4.5;
    if (this.health <= 0) {
      this.dead = true;
      this.deathTimer = 0.6;
      return true;
    }
    return false;
  }

  _face(dx, dz, dt, rate = 10) {
    this.heading = Math.atan2(-dx, -dz);
    this.yaw += angleDiff(this.yaw, this.heading) * Math.min(1, rate * dt);
  }

  _wish(dx, dz, speed) {
    const d = Math.hypot(dx, dz);
    if (d < 1e-4) {
      this.wishX = this.wishZ = 0;
      this.wantMove = false;
      return;
    }
    this.wishX = (dx / d) * speed;
    this.wishZ = (dz / d) * speed;
    this.wantMove = true;
  }

  _stop() {
    this.wishX = this.wishZ = 0;
    this.wantMove = false;
  }

  update(dt, ctx) {
    if (this.remove) return; // ya estalló o desapareció
    const w = ctx.world;
    this.age += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.kbTimer = Math.max(0, this.kbTimer - dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.leapCd = Math.max(0, this.leapCd - dt);

    if (this.dead) {
      this.deathTimer -= dt;
      this._stop();
      this._physics(dt, w, false);
      if (this.deathTimer <= 0) this.remove = true;
      return;
    }

    if (this.hostile) this._hostileAI(dt, ctx);
    else this._passiveAI(dt, ctx);
    this._physics(dt, w, true);

    if (this.inLava) {
      this._lavaT = (this._lavaT ?? 0) + dt;
      if (this._lavaT >= 0.5) {
        this._lavaT = 0;
        this.hurt(4, null);
      }
    }
    // Fase de animación de las patas, proporcional a lo recorrido
    const moved = Math.hypot(
      this.pos.x - this._lastX,
      this.pos.z - this._lastZ,
    );
    this._lastX = this.pos.x;
    this._lastZ = this.pos.z;
    this.walkPhase += moved * 4.2;
  }

  _physics(dt, w, steer) {
    applyGravityAndFluids(w, this, dt);
    if (this.type.glide && this.vel.y < -2) this.vel.y = -2;
    if (steer && this.kbTimer <= 0) {
      const k = Math.min(1, (this.onGround ? 14 : 3) * dt);
      this.vel.x += (this.wishX - this.vel.x) * k;
      this.vel.z += (this.wishZ - this.vel.z) * k;
    }
    if (steer && this.wantMove) {
      if (this.collidedHorizontally && this.onGround)
        this.vel.y = JUMP_SPEED * 0.88; // sube escalones
      if (this.inWater) this.vel.y = Math.max(this.vel.y, 2.4); // nada
    }
    moveWithCollision(w, this, dt);
  }

  /** Avanza hacia (tx, tz); se detiene ante un precipicio salvo que `brave`. */
  _goTo(tx, tz, speed, dt, ctx, brave = false) {
    let dx = tx - this.pos.x,
      dz = tz - this.pos.z;
    if (this.sidestep > 0) {
      // rodeo cuando algo bloquea el camino
      const a = Math.atan2(dz, dx) + this.sidestepDir * 1.2;
      dx = Math.cos(a);
      dz = Math.sin(a);
    }
    const d = Math.hypot(dx, dz) || 1;
    const lx = this.pos.x + (dx / d) * 0.8,
      lz = this.pos.z + (dz / d) * 0.8;
    if (
      !brave &&
      this.onGround &&
      dropDepth(ctx.world, lx, this.pos.y, lz) > 3
    ) {
      this._stop();
      return false;
    }
    this._face(dx, dz, dt);
    this._wish(dx, dz, speed);
    return true;
  }

  _trackStuck(dt) {
    if (this.sidestep > 0) {
      this.sidestep -= dt;
      return;
    }
    this.stuckTimer += dt;
    if (this.stuckTimer >= 0.6) {
      const moved = Math.hypot(
        this.pos.x - (this._chkX ?? 1e9),
        this.pos.z - (this._chkZ ?? 1e9),
      );
      if (this.wantMove && moved < 0.12) {
        this.sidestep = 0.9;
        this.sidestepDir = this.sidestepDir > 0 ? -1 : 1;
      }
      this._chkX = this.pos.x;
      this._chkZ = this.pos.z;
      this.stuckTimer = 0;
    }
  }

  _passiveAI(dt, ctx) {
    const t = this.type,
      P = ctx.player;
    this.fleeTimer = Math.max(0, this.fleeTimer - dt);
    const near =
      P &&
      P.alive &&
      Math.hypot(P.x - this.pos.x, P.z - this.pos.z) < (t.shy ?? 0);
    if (this.fleeTimer > 0 || near) {
      this.state = "flee";
      const from = this.fleeTimer > 0 && this.fleeFrom ? this.fleeFrom : P;
      this._goTo(
        this.pos.x + (this.pos.x - from.x),
        this.pos.z + (this.pos.z - from.z),
        t.fleeSpeed,
        dt,
        ctx,
      );
      this._trackStuck(dt);
      return;
    }
    this.timer -= dt;
    if (this.timer <= 0) {
      if (this.state === "wander" || ctx.rng() < 0.45) {
        this.state = "idle";
        this.timer = 2 + ctx.rng() * 4;
      } else {
        this.state = "wander";
        this.timer = 3 + ctx.rng() * 3;
        this.heading = ctx.rng() * TAU;
      }
    }
    if (this.state === "wander") {
      const ok = this._goTo(
        this.pos.x - Math.sin(this.heading),
        this.pos.z - Math.cos(this.heading),
        t.speed,
        dt,
        ctx,
      );
      if (!ok) {
        this.heading += Math.PI * (0.5 + ctx.rng() * 0.5);
        this.timer = Math.min(this.timer, 1);
      }
      this._trackStuck(dt);
    } else this._stop();
  }

  _hostileAI(dt, ctx) {
    const t = this.type,
      P = ctx.player;
    const valid = P && P.alive && !P.creative && ctx.hostiles;
    const dx = valid ? P.x - this.pos.x : 0,
      dz = valid ? P.z - this.pos.z : 0,
      dy = valid ? P.y + 0.9 - (this.pos.y + this.height / 2) : 0;
    const dist = Math.hypot(dx, dy * 1.5, dz),
      flat = Math.hypot(dx, dz);

    if (
      !valid ||
      dist > t.lose ||
      (this.state !== "chase" && this.state !== "fuse" && dist > t.aggro)
    ) {
      // Sin objetivo: merodea despacio
      if (this.state === "chase" || this.state === "fuse") {
        this.state = "idle";
        this.fuse = 0;
        this.timer = 1;
      }
      this.timer -= dt;
      if (this.timer <= 0) {
        if (this.state === "wander") {
          this.state = "idle";
          this.timer = 2 + ctx.rng() * 3;
        } else {
          this.state = "wander";
          this.timer = 2 + ctx.rng() * 3;
          this.heading = ctx.rng() * TAU;
        }
      }
      if (this.state === "wander") {
        if (
          !this._goTo(
            this.pos.x - Math.sin(this.heading),
            this.pos.z - Math.cos(this.heading),
            t.speed * 0.5,
            dt,
            ctx,
          )
        )
          this.heading += Math.PI * 0.7;
      } else this._stop();
      return;
    }

    // Persecución
    if (this.state !== "fuse") this.state = "chase";

    if (t.fuse) {
      const f = t.fuse;
      if (flat < f.trigger && Math.abs(dy) < 2.5) {
        this.state = "fuse";
        this.fuse += dt;
      } else if (flat > f.cancel) {
        this.fuse = Math.max(0, this.fuse - dt * 1.5);
        if (this.fuse === 0) this.state = "chase";
      } else this.fuse = Math.max(0, this.fuse - dt * 0.5);
      if (this.fuse >= f.time) {
        this._explode(ctx, flat);
        return;
      }
      if (this.state === "fuse") {
        this._face(dx, dz, dt);
        this._wish(dx, dz, t.speed * 0.25);
        return;
      }
    }

    this._goTo(P.x, P.z, t.speed, dt, ctx, true);
    this._trackStuck(dt);

    if (
      t.leap &&
      this.onGround &&
      this.leapCd <= 0 &&
      flat > t.leap.min &&
      flat < t.leap.max &&
      Math.abs(dy) < 2
    ) {
      this.leapCd = t.leap.cooldown;
      this.vel.x = (dx / flat) * t.leap.speed;
      this.vel.z = (dz / flat) * t.leap.speed;
      this.vel.y = t.leap.up;
      this.kbTimer = 0.45; // en el aire no se corrige el rumbo
    }
    if (
      t.attack &&
      flat <= t.attack.reach + (P.radius ?? 0.3) &&
      Math.abs(dy) < 1.7 &&
      this.attackCd <= 0
    ) {
      this.attackCd = t.attack.cooldown;
      ctx.damagePlayer?.(t.attack.damage, "mob", this.pos);
      if (t.attack.exhaustion) ctx.addExhaustion?.(t.attack.exhaustion);
    }
  }

  _explode(ctx, flat) {
    const f = this.type.fuse;
    if (flat < f.radius)
      ctx.damagePlayer?.(
        Math.max(1, Math.round(f.damage * (1 - flat / f.radius))),
        "spore",
        this.pos,
      );
    ctx.onEvent?.({
      type: "burst",
      x: this.pos.x,
      y: this.pos.y + 0.5,
      z: this.pos.z,
    });
    this.exploded = true;
    this.remove = true; // estalla: no deja botín
  }
}
