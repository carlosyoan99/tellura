// Gestor de entidades: criaturas, objetos en el suelo y mochilas. Lógica pura (sin Three.js).
import { Mob } from "./Mob.js";
import { ItemEntity, PICKUP_DELAY } from "./ItemEntity.js";
import { MOB_TYPES, CAPS } from "./EntityTypes.js";
import {
  findPassiveSpawn,
  findHostileSpawn,
  findNeutralSpawn,
  effectiveLight,
} from "./spawning.js";
import { stackMax } from "../inventory/Inventory.js";
import { fertilizeNearestVein } from "../gameplay/veins.js";

const MAX_ITEMS = 120;
const SIM_RADIUS = 96;

/** Cupo de hostiles según modo; durante el Latido mayor se agitan. */
export function hostileCap(mode, latidoActive = false, ending = false) {
  const base = mode === "prospector" ? CAPS.hostileProspector : CAPS.hostile;
  if (!latidoActive) return base;
  const extra = mode === "prospector" ? 2 : 1;
  return base + extra + (ending ? 1 : 0);
}

/** Rayo contra una AABB (método de las losas). Devuelve la distancia o null. */
export function rayAABB(o, d, min, max, maxDist) {
  let t0 = 0,
    t1 = maxDist;
  for (const ax of ["x", "y", "z"]) {
    if (Math.abs(d[ax]) < 1e-9) {
      if (o[ax] < min[ax] || o[ax] > max[ax]) return null;
      continue;
    }
    let a = (min[ax] - o[ax]) / d[ax],
      b = (max[ax] - o[ax]) / d[ax];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  return t0;
}

export class EntityManager {
  constructor(world, rng = Math.random) {
    this.world = world;
    this.rng = rng;
    this.mobs = [];
    this.items = [];
    this.nextId = 1;
    this.spawnTimer = 0;
    this.warmup = 12; // al empezar, la fauna aparece más deprisa
  }

  clear() {
    this.mobs.length = 0;
    this.items.length = 0;
    this.spawnTimer = 0;
    this.warmup = 12;
  }

  // ------------------------------------------------------------------ altas
  spawnMob(typeId, x, y, z, opts = {}) {
    const m = new Mob(this.nextId++, typeId, x, y, z, this.rng);
    if (opts.yaw !== undefined) m.yaw = m.heading = opts.yaw;
    if (opts.health !== undefined)
      m.health = Math.max(1, Math.min(m.type.health, opts.health));
    this.mobs.push(m);
    return m;
  }

  spawnItem(stack, x, y, z, opts = {}) {
    if (!stack || stack.count < 1) return null;
    const e = new ItemEntity(this.nextId++, [{ ...stack }], x, y, z, {
      vx: opts.vx ?? (this.rng() - 0.5) * 2.2,
      vy: opts.vy ?? 3.2,
      vz: opts.vz ?? (this.rng() - 0.5) * 2.2,
      delay: opts.delay,
      age: opts.age,
    });
    this.items.push(e);
    this._capItems();
    return e;
  }

  spawnBag(stacks, x, y, z) {
    const list = stacks.filter((s) => s && s.count > 0).map((s) => ({ ...s }));
    if (!list.length) return null;
    const e = new ItemEntity(this.nextId++, list, x, y, z, {
      bag: true,
      delay: 1.5,
      vy: 2,
    });
    this.items.push(e);
    return e;
  }

  _capItems() {
    let loose = this.items.filter((i) => i.kind === "item");
    while (loose.length > MAX_ITEMS) {
      const old = loose.shift();
      this.items.splice(this.items.indexOf(old), 1);
    }
  }

  // ------------------------------------------------------------------ combate
  /** Criatura más cercana alcanzada por el rayo, o null. */
  raycast(origin, dir, maxDist) {
    let best = null;
    for (const m of this.mobs) {
      if (m.dead) continue;
      const hw = m.width / 2;
      const t = rayAABB(
        origin,
        dir,
        { x: m.pos.x - hw, y: m.pos.y, z: m.pos.z - hw },
        { x: m.pos.x + hw, y: m.pos.y + m.height, z: m.pos.z + hw },
        maxDist,
      );
      if (t !== null && (!best || t < best.distance))
        best = { mob: m, distance: t };
    }
    return best;
  }

  /** Golpea a una criatura; si muere, suelta su botín. Devuelve true si murió. */
  damageMob(mob, amount, from, knockback = 6) {
    const died = mob.hurt(amount, from, knockback);
    if (died) {
      // La espora al morir fertiliza la veta más cercana (crece un bloque)
      if (mob.type.fertilize)
        mob.fertilized = fertilizeNearestVein(this.world, mob.pos, 8);
      this._dropLoot(mob);
    }
    return died;
  }

  _dropLoot(mob) {
    for (const d of mob.type.drops) {
      if (this.rng() >= d.chance) continue;
      const n = d.min + Math.floor(this.rng() * (d.max - d.min + 1));
      if (n > 0)
        this.spawnItem(
          { id: d.id, count: n },
          mob.pos.x,
          mob.pos.y + mob.height * 0.5,
          mob.pos.z,
        );
    }
  }

  // ------------------------------------------------------------------ simulación
  /**
   * ctx: { player:{x,y,z,alive,creative}, daylight, hostiles, inventory, damagePlayer, addExhaustion, onEvent }
   */
  update(dt, ctx) {
    const full = {
      world: this.world,
      rng: this.rng,
      dropItem: (stack, x, y, z) => this.spawnItem(stack, x, y, z),
      ...ctx,
    };
    const P = ctx.player;

    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      if (this.world.isLoadedAt(Math.floor(m.pos.x), Math.floor(m.pos.z)))
        m.update(dt, full);
      if (m.remove || this._shouldDespawn(m, dt, full)) this.mobs.splice(i, 1);
    }

    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (this.world.isLoadedAt(Math.floor(it.pos.x), Math.floor(it.pos.z)))
        it.update(dt, this.world);
      if (!it.remove && P?.alive && ctx.inventory)
        this._tryPickup(it, P, ctx.inventory, dt, ctx.onPickup);
      if (it.remove) this.items.splice(i, 1);
    }
    this._mergeItems();

    if (P?.alive) this._spawnTick(dt, full);
  }

  _shouldDespawn(m, dt, ctx) {
    const P = ctx.player;
    if (!P) return false;
    const d = Math.hypot(m.pos.x - P.x, m.pos.z - P.z);
    if (d > SIM_RADIUS) return true;
    if (m.surrendered) return false;
    if (!m.hostile) return false;
    if (m.guardian) return false;
    if (!ctx.hostiles) return true;
    m.farTimer = d > 64 ? m.farTimer + dt : 0;
    if (m.farTimer > 10) return true;
    // En superficie a plena luz, los hostiles que no persiguen se desvanecen
    if (m.state !== "chase" && m.state !== "fuse") {
      const l = effectiveLight(
        this.world,
        Math.floor(m.pos.x),
        Math.floor(m.pos.y),
        Math.floor(m.pos.z),
        ctx.daylight ?? 1,
      );
      m.litTimer = l >= 12 ? m.litTimer + dt : 0;
      if (m.litTimer > 6) return true;
    }
    return false;
  }

  _tryPickup(it, P, inv, dt, onPickup) {
    if (it.delay > 0) return;
    const dx = P.x - it.pos.x,
      dy = P.y + 0.9 - it.pos.y,
      dz = P.z - it.pos.z;
    const d = Math.hypot(dx, dy, dz);
    const first = it.stacks[0];
    if (d > 3.2 || !first) return;
    if (d < 1.4) {
      for (const s of it.stacks) {
        if (s.count <= 0) continue;
        const left = inv.add(s.id, s.count, s.dur);
        const taken = s.count - left;
        if (taken > 0) onPickup?.(s.id, taken);
        s.count = left;
      }
      it.stacks = it.stacks.filter((s) => s.count > 0);
      if (!it.stacks.length) it.remove = true;
    } else if (it.kind === "item" && inv.canFit(first.id, first.count)) {
      // Imán: los objetos cercanos se acercan si caben en el inventario
      const k = (7 * dt) / Math.max(d, 0.5);
      it.vel.x += dx * k * 3;
      it.vel.y += dy * k * 3;
      it.vel.z += dz * k * 3;
    }
  }

  _mergeItems() {
    const list = this.items;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (
        a.remove ||
        a.kind !== "item" ||
        a.first.dur !== undefined ||
        a.age < 0.5
      )
        continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (
          b.remove ||
          b.kind !== "item" ||
          b.first.id !== a.first.id ||
          b.first.dur !== undefined
        )
          continue;
        if (
          Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y, a.pos.z - b.pos.z) >
          0.9
        )
          continue;
        const room = stackMax(a.first.id) - a.first.count;
        if (room <= 0) break;
        const n = Math.min(room, b.first.count);
        a.first.count += n;
        b.first.count -= n;
        if (b.first.count <= 0) b.remove = true;
      }
    }
  }

  // ------------------------------------------------------------------ aparición
  counts(player) {
    let passive = 0,
      neutral = 0,
      hostile = 0;
    for (const m of this.mobs) {
      if (m.dead) continue;
      if (
        player &&
        Math.hypot(m.pos.x - player.x, m.pos.z - player.z) > SIM_RADIUS
      )
        continue;
      if (m.hostile) hostile++;
      else if (m.neutral) neutral++;
      else passive++;
    }
    return { passive, neutral, hostile, items: this.items.length };
  }

  _spawnTick(dt, ctx) {
    this.spawnTimer -= dt;
    this.warmup = Math.max(0, this.warmup - dt);
    if (this.spawnTimer > 0) return;
    this.spawnTimer = this.warmup > 0 ? 0.25 : 1.0;
    const P = ctx.player,
      c = this.counts(P);
    const daylight = ctx.daylight ?? 1;
    const rd = Number(ctx.renderDistance) || 6;
    const loadFactor = rd >= 10 ? 0.45 : rd >= 8 ? 0.7 : 1;
    const surfaceFactor = ctx.surface ? 0.75 : 1;

    const passiveCap = Math.max(
      2,
      Math.floor(CAPS.passive * loadFactor * surfaceFactor),
    );
    if (
      c.passive < passiveCap &&
      (this.warmup > 0 || this.rng() < 0.5 * loadFactor)
    ) {
      const s = findPassiveSpawn(this.world, P.x, P.z, this.rng, daylight);
      if (s) {
        const pack = 1 + Math.floor(this.rng() * 2);
        for (let k = 0; k < pack && c.passive + k < passiveCap; k++) {
          this.spawnMob(
            s.typeId,
            s.x + (this.rng() - 0.5) * 3,
            s.y,
            s.z + (this.rng() - 0.5) * 3,
          );
        }
      }
    }
    const cap = hostileCap(ctx.latido, !!ctx.latidoActive, !!ctx.ending);
    const spawnChance = ctx.latidoActive ? 0.9 : 0.7;
    if (ctx.hostiles && c.hostile < cap && this.rng() < spawnChance) {
      const s = findHostileSpawn(this.world, P, this.rng, daylight);
      if (s) this.spawnMob(s.typeId, s.x, s.y, s.z);
    }
    if (c.neutral < CAPS.neutral && this.rng() < 0.35) {
      const s = findNeutralSpawn(this.world, P, this.rng, daylight);
      if (s) this.spawnMob(s.typeId, s.x, s.y, s.z);
    }
  }

  // ------------------------------------------------------------------ guardado
  /** Criaturas pacíficas cercanas, objetos y mochilas. Los hostiles reaparecen solos; los guardianes se guardan. */
  toJSON(player) {
    const near = (e) =>
      !player ||
      Math.hypot(e.pos.x - player.x, e.pos.z - player.z) <= SIM_RADIUS;
    const mobs = this.mobs
      .filter((m) => (!m.hostile || m.guardian) && !m.dead && near(m))
      .map((m) => ({
        type: m.typeId,
        x: m.pos.x,
        y: m.pos.y,
        z: m.pos.z,
        yaw: m.yaw,
        health: m.health,
        surrendered: !!m.surrendered,
      }));
    const items = this.items.filter(near).map((i) => ({
      kind: i.kind,
      x: i.pos.x,
      y: i.pos.y,
      z: i.pos.z,
      age: i.age,
      stacks: i.stacks.map((s) => ({ ...s })),
    }));
    return { mobs, items };
  }

  /** `data` ya validado por persistence/serialize.js. */
  restore(data) {
    this.clear();
    this.warmup = 3;
    for (const m of data?.mobs ?? []) {
      const mob = this.spawnMob(m.type, m.x, m.y, m.z, {
        yaw: m.yaw,
        health: m.health,
      });
      if (mob && m.surrendered) {
        mob.surrendered = true;
        mob.state = "surrendered";
        mob.health = 0;
      }
    }
    for (const i of data?.items ?? []) {
      if (i.kind === "bag") {
        const b = this.spawnBag(i.stacks, i.x, i.y, i.z);
        if (b) b.delay = 0;
      } else {
        const e = this.spawnItem(i.stacks[0], i.x, i.y, i.z, {
          vx: 0,
          vy: 0,
          vz: 0,
          delay: 0,
          age: i.age,
        });
        if (e) e.delay = PICKUP_DELAY * 0.5;
      }
    }
  }
}

export { MOB_TYPES };
