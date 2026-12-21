// Criatura con IA propia. Lógica pura: no depende de Three.js ni del DOM.
import {
  moveWithCollision,
  applyGravityAndFluids,
} from "../physics/Physics.js";
import { getBlock } from "../blocks/BlockRegistry.js";
import { JUMP_SPEED } from "../config.js";
import { MOB_TYPES } from "./EntityTypes.js";
import { hasNearbyLight } from "../gameplay/light.js";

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
    this.home = { x, y, z };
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
    this.attackAnim = 0;
    this.leapCd = 0;
    this.fuse = 0;
    this.provoked = false;
    this.deathTimer = 0;
    this.dead = false; // muerto: anima la caída y luego desaparece
    this.surrendered = false;
    this.remove = false;
    this.litTimer = 0;
    this.farTimer = 0;
    this.stuckTimer = 0;
    this.sidestep = 0;
    this.sidestepDir = 1;
    this.age = 0;
    this._leapPending = 0;
    this._leapHit = false;
    this._leapDropped = false;
    this._retreat = 0;
    this.shed = false;
    this.lit = false;
    this._lastX = x;
    this._lastZ = z;
    // Variante visual determinista (tamaño/tinte) para fauna más viva.
    this.variant = Math.floor(rng() * 4);
    this.scale = 0.9 + rng() * 0.2;
  }

  get hostile() {
    return this.type.kind === "hostile" || this.type.kind === "guardian";
  }

  get neutral() {
    return this.type.kind === "neutral";
  }

  get guardian() {
    return this.type.kind === "guardian";
  }

  /** Aplica daño; devuelve true si la criatura muere (o se rinde, para guardianes). */
  hurt(amount, from, knockback = 6) {
    if (this.dead || this.surrendered || this.invuln > 0) return false;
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
      // Atacar a una espora la provoca aunque estés lejos
      if (this.hostile) this.provoked = true;
    }
    if (this.type.kind !== "hostile" && this.type.kind !== "guardian")
      this.fleeTimer = 4.5;
    if (this.health <= 0) {
      if (this.guardian) {
        this.health = 0;
        this.surrendered = true;
        this.state = "surrendered";
        this._stop();
        return true; // señala "derrotado" para entregar semilla
      }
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
    this.attackAnim = Math.max(0, (this.attackAnim || 0) - dt);
    this.leapCd = Math.max(0, this.leapCd - dt);
    this._leapPending = Math.max(0, this._leapPending - dt);

    if (this.dead) {
      this.deathTimer -= dt;
      this._stop();
      this._physics(dt, w, false);
      if (this.deathTimer <= 0) this.remove = true;
      return;
    }
    if (this.surrendered) {
      this._stop();
      this.state = "surrendered";
      this._physics(dt, w, false);
      return;
    }

    if (this.hostile) this._hostileAI(dt, ctx);
    else if (this.neutral) this._neutralAI(dt, ctx);
    else this._passiveAI(dt, ctx);
    this._physics(dt, w, true);

    // Tejedor: si esquivas su salto, suelta un hilo recogible (una vez por salto)
    if (
      this.type.dodgeDrop &&
      this._leapPending <= 0 &&
      !this._leapHit &&
      !this._leapDropped &&
      this._leapOpen
    ) {
      this._leapOpen = false;
      const P = ctx.player;
      const flat = P
        ? Math.hypot(P.x - this.pos.x, P.z - this.pos.z)
        : Infinity;
      const reach =
        (this.type.attack?.reach ?? 1.5) + (P?.radius ?? 0.3) + 0.25;
      if (!P || !P.alive || flat > reach) {
        this._leapDropped = true;
        this._dropItem(
          ctx,
          { id: this.type.dodgeDrop, count: 1 },
          this.pos.x,
          this.pos.y + 0.35,
          this.pos.z,
        );
      }
    }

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

  _dropItem(ctx, stack, x, y, z) {
    if (ctx.dropItem) ctx.dropItem(stack, x, y, z);
    else if (ctx.spawnItem) ctx.spawnItem(stack, x, y, z);
  }

  _physics(dt, w, steer) {
    if (this.type.float) {
      // Criaturas flotantes (Fanal): sin gravedad; la IA fija la altura
      this.vel.y *= Math.max(0, 1 - 4 * dt);
    } else {
      applyGravityAndFluids(w, this, dt);
      if (this.type.glide && this.vel.y < -2) this.vel.y = -2;
    }
    if (steer && this.kbTimer <= 0) {
      const k = Math.min(1, (this.onGround ? 14 : 3) * dt);
      this.vel.x += (this.wishX - this.vel.x) * k;
      this.vel.z += (this.wishZ - this.vel.z) * k;
    }
    if (steer && this.wantMove && !this.type.float) {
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

  _neutralAI(dt, ctx) {
    const t = this.type,
      P = ctx.player;
    this.fleeTimer = Math.max(0, this.fleeTimer - dt);
    if (this.fleeTimer > 0) {
      this.state = "flee";
      const from = this.fleeFrom ?? P ?? { x: this.pos.x - 1, z: this.pos.z };
      this._goTo(
        this.pos.x + (this.pos.x - from.x),
        this.pos.z + (this.pos.z - from.z),
        t.fleeSpeed ?? t.speed,
        dt,
        ctx,
        true,
      );
      if (t.float) this.vel.y = 0.8;
      this._trackStuck(dt);
      return;
    }
    if (t.id === "fanal") {
      this._fanalAI(dt, ctx);
      return;
    }
    // Cangrejo lacustre: merodea despacio por el agua
    this.timer -= dt;
    if (this.timer <= 0) {
      if (this.state === "wander" || ctx.rng() < 0.5) {
        this.state = "idle";
        this.timer = 2 + ctx.rng() * 3;
      } else {
        this.state = "wander";
        this.timer = 3 + ctx.rng() * 4;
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
        true,
      );
      if (!ok) {
        this.heading += Math.PI * 0.6;
        this.timer = Math.min(this.timer, 1);
      }
      this._trackStuck(dt);
    } else this._stop();
  }

  _fanalAI(dt, ctx) {
    const t = this.type,
      P = ctx.player,
      w = ctx.world;
    const flat =
      P && P.alive ? Math.hypot(P.x - this.pos.x, P.z - this.pos.z) : Infinity;
    // Se enciende si Runa lleva luz cerca o si hay antorchas a ≤ 3 bloques
    const lit =
      (P && P.alive && flat <= 8 && (ctx.playerLight || ctx.heldLight > 0)) ||
      hasNearbyLight(w, this.pos, 3);
    this.lit = !!lit;
    if (lit && t.guide) {
      this.state = "guide";
      if (!this.shed && P && P.alive) {
        this.shed = true;
        this._dropItem(
          ctx,
          { id: "luz_fanal", count: 1 },
          this.pos.x,
          this.pos.y + 0.5,
          this.pos.z,
        );
      }
      if (P && P.alive && flat > 2.2)
        this._goTo(P.x, P.z, t.speed, dt, ctx, true);
      else this._stop();
      const ty = P && P.alive ? P.y + 1.1 : this.home.y;
      this.vel.y = Math.max(-1.5, Math.min(1.5, (ty - this.pos.y) * 1.2));
      this._trackStuck(dt);
      return;
    }
    // Flota alrededor de su cueva con vaivén lento
    this.state = "float";
    const hx = this.home.x + Math.sin(this.age * 0.4 + this.id) * 2.2;
    const hz = this.home.z + Math.cos(this.age * 0.33 + this.id * 1.7) * 2.2;
    if (Math.hypot(hx - this.pos.x, hz - this.pos.z) > 0.35)
      this._goTo(hx, hz, t.speed, dt, ctx, true);
    else this._stop();
    const hy = this.home.y + 0.4 + Math.sin(this.age * 1.4) * 0.18;
    this.vel.y = Math.max(-1, Math.min(1, (hy - this.pos.y) * 2.5));
  }

  _playerHasLight(ctx, P) {
    if (ctx.playerLight !== undefined) return !!ctx.playerLight;
    if (ctx.heldLight > 0) return true;
    if (!P) return false;
    return hasNearbyLight(ctx.world, P, 6);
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
    const lit = t.lightAttracted
      ? valid && this._playerHasLight(ctx, P)
      : false;

    // Espectro de raíz: sin luz se marcha y deja de perseguir
    if (t.lightAttracted && valid && !lit) {
      if (
        this.state === "chase" ||
        this.state === "fuse" ||
        this.state === "retreat"
      ) {
        this.state = "retreat";
        this.fuse = 0;
        this._retreat = Math.max(this._retreat, 2.8);
      }
      if (this.state === "retreat") {
        this._retreat -= dt;
        let ax = -dx,
          az = -dz;
        if (Math.hypot(ax, az) < 0.01) {
          ax = Math.cos(this.age);
          az = Math.sin(this.age);
        }
        this._goTo(this.pos.x + ax, this.pos.z + az, t.speed, dt, ctx, true);
        this._trackStuck(dt);
        if (this._retreat <= 0) {
          this.state = "idle";
          this.timer = 1;
        }
        return;
      }
    } else if (this.state === "retreat") {
      this.state = "idle";
      this._retreat = 0;
    }

    const agitated = !!(ctx.latidoActive && ctx.latido === "prospector");
    const aggroRange = t.aggro * (agitated ? 1.2 : 1);
    const chaseSpeed = t.speed * (agitated ? 1.2 : 1);
    const aggro = t.lightAttracted
      ? lit && dist <= t.aggro
      : dist <= aggroRange || this.provoked;
    const chasing = this.state === "chase" || this.state === "fuse";
    if (!valid || dist > t.lose || (!chasing && !aggro)) {
      // Sin objetivo: merodea despacio
      if (chasing) {
        this.state = "idle";
        this.fuse = 0;
        this.timer = 1;
      }
      if (!valid || dist > t.lose) this.provoked = false;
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

    this._goTo(P.x, P.z, chaseSpeed, dt, ctx, true);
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
      this._leapPending = 0.8;
      this._leapOpen = true;
      this._leapHit = false;
      this._leapDropped = false;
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
      this.attackAnim = 0.28;
      if (this._leapPending > 0) this._leapHit = true;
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
