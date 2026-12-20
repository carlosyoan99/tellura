// Físicas de entidades: AABB contra voxels, gravedad, agua y suelo.
import { GRAVITY, WORLD_HEIGHT, TERMINAL_VELOCITY } from "../config.js";
import { getBlock } from "../blocks/BlockRegistry.js";
import { clamp } from "../core/MathUtils.js";
import { liquidInfo, liquidSurfaceHeight } from "../gameplay/fluids.js";

/** Colisión de una AABB (min/max) contra bloques sólidos del mundo. */
export function collidesAt(world, minX, minY, minZ, maxX, maxY, maxZ) {
  const x0 = Math.floor(minX),
    x1 = Math.floor(maxX - 1e-7);
  const y0 = Math.floor(minY),
    y1 = Math.floor(maxY - 1e-7);
  const z0 = Math.floor(minZ),
    z1 = Math.floor(maxZ - 1e-7);
  for (let y = y0; y <= y1; y++) {
    if (y < 0) return true;
    if (y >= WORLD_HEIGHT) continue;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const id = world.getBlock(x, y, z);
        if (id === 0) continue;
        const def = getBlock(id);
        if (def.collision) return true;
      }
    }
  }
  return false;
}

/** ¿Está la AABB dentro de un líquido del tipo indicado (o cualquiera)? */
export function liquidAt(
  world,
  minX,
  minY,
  minZ,
  maxX,
  maxY,
  maxZ,
  kind = null,
) {
  const x0 = Math.floor(minX),
    x1 = Math.floor(maxX - 1e-7);
  const y0 = Math.floor(minY),
    y1 = Math.floor(maxY - 1e-7);
  const z0 = Math.floor(minZ),
    z1 = Math.floor(maxZ - 1e-7);
  for (let y = y0; y <= y1; y++) {
    if (y < 0 || y >= WORLD_HEIGHT) continue;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const id = world.getBlock(x, y, z);
        if (id === 0) continue;
        const info = liquidInfo(id);
        if (!info) continue;
        if (kind && info.kind !== kind) continue;
        // Altura real de la superficie (los niveles fluyen más bajos)
        const surfaceY = y + liquidSurfaceHeight(info);
        if (minY < surfaceY && maxY > y) return info.kind;
      }
    }
  }
  return null;
}

/**
 * Mueve una entidad con AABB y resuelve colisiones eje a eje.
 * entity: { pos:{x,y,z} pies, vel:{x,y,z}, width, height, onGround, inWater, inLava, submerged }
 */
export function moveWithCollision(world, entity, dt) {
  const { pos, vel, width, height } = entity;
  const hw = width / 2;
  const prevOnGround = entity.onGround;
  entity.onGround = false;
  entity.collidedHorizontally = false;

  // Sub-pasos para evitar atravesar bloques a alta velocidad
  const maxStep = 0.25;
  const total = Math.max(
    Math.abs(vel.x * dt),
    Math.abs(vel.y * dt),
    Math.abs(vel.z * dt),
  );
  const steps = Math.max(1, Math.ceil(total / maxStep));
  const sdt = dt / steps;

  for (let s = 0; s < steps; s++) {
    // --- Eje X ---
    if (vel.x !== 0) {
      const nx = pos.x + vel.x * sdt;
      const minX = nx - hw,
        maxX = nx + hw;
      if (
        collidesAt(
          world,
          minX,
          pos.y,
          pos.z - hw,
          maxX,
          pos.y + height,
          pos.z + hw,
        )
      ) {
        // Ajustar al borde del bloque
        if (vel.x > 0) pos.x = Math.floor(maxX) - hw - 1e-4;
        else pos.x = Math.floor(minX) + 1 + hw + 1e-4;
        // Si seguimos colisionando (caso raro), revertir
        if (
          collidesAt(
            world,
            pos.x - hw,
            pos.y,
            pos.z - hw,
            pos.x + hw,
            pos.y + height,
            pos.z + hw,
          )
        )
          pos.x = nx - vel.x * sdt;
        vel.x = 0;
        entity.collidedHorizontally = true;
      } else pos.x = nx;
    }
    // --- Eje Z ---
    if (vel.z !== 0) {
      const nz = pos.z + vel.z * sdt;
      const minZ = nz - hw,
        maxZ = nz + hw;
      if (
        collidesAt(
          world,
          pos.x - hw,
          pos.y,
          minZ,
          pos.x + hw,
          pos.y + height,
          maxZ,
        )
      ) {
        if (vel.z > 0) pos.z = Math.floor(maxZ) - hw - 1e-4;
        else pos.z = Math.floor(minZ) + 1 + hw + 1e-4;
        if (
          collidesAt(
            world,
            pos.x - hw,
            pos.y,
            pos.z - hw,
            pos.x + hw,
            pos.y + height,
            pos.z + hw,
          )
        )
          pos.z = nz - vel.z * sdt;
        vel.z = 0;
        entity.collidedHorizontally = true;
      } else pos.z = nz;
    }
    // --- Eje Y ---
    if (vel.y !== 0) {
      const ny = pos.y + vel.y * sdt;
      if (
        collidesAt(
          world,
          pos.x - hw,
          ny,
          pos.z - hw,
          pos.x + hw,
          ny + height,
          pos.z + hw,
        )
      ) {
        if (vel.y > 0) {
          pos.y = Math.floor(ny + height) - height - 1e-4;
        } else {
          // Aterrizaje: apoyar los pies sobre el bloque
          pos.y = Math.floor(ny) + 1 + 1e-4;
          entity.onGround = true;
          // Si el ajuste deja penetración, subir un poco
          if (
            collidesAt(
              world,
              pos.x - hw,
              pos.y,
              pos.z - hw,
              pos.x + hw,
              pos.y + height,
              pos.z + hw,
            )
          )
            pos.y += 0.02;
        }
        entity.landingVelocity = vel.y;
        vel.y = 0;
      } else pos.y = ny;
    }
  }

  // Detección de suelo (por si no hubo movimiento vertical este frame)
  if (!entity.onGround && vel.y <= 0) {
    const eps = 0.02;
    if (
      collidesAt(
        world,
        pos.x - hw,
        pos.y - eps,
        pos.z - hw,
        pos.x + hw,
        pos.y,
        pos.z + hw,
      )
    )
      entity.onGround = true;
  }
  if (entity.onGround && !prevOnGround) entity.justLanded = true;
  return entity;
}

/** Aplica gravedad y arrastre en líquidos. */
export function applyGravityAndFluids(world, entity, dt) {
  const { pos, vel, width, height } = entity;
  const hw = width / 2;
  const feetLiquid = liquidAt(
    world,
    pos.x - hw,
    pos.y + 0.05,
    pos.z - hw,
    pos.x + hw,
    pos.y + 0.5,
    pos.z + hw,
  );
  const bodyLiquid = liquidAt(
    world,
    pos.x - hw,
    pos.y,
    pos.z - hw,
    pos.x + hw,
    pos.y + height,
    pos.z + hw,
  );
  const eyeLiquid = liquidAt(
    world,
    pos.x - 0.1,
    pos.y + height - 0.15,
    pos.z - 0.1,
    pos.x + 0.1,
    pos.y + height + 0.05,
    pos.z + 0.1,
  );
  entity.inWater = bodyLiquid === "water" || feetLiquid === "water";
  entity.inLava = bodyLiquid === "lava" || feetLiquid === "lava";
  entity.submerged = eyeLiquid === "water";

  if (entity.inWater || entity.inLava) {
    // Flotabilidad y arrastre
    const g = entity.inWater ? GRAVITY * 0.28 : GRAVITY * 0.5;
    vel.y -= g * dt;
    const drag = Math.pow(entity.inWater ? 0.02 : 0.2, dt);
    vel.x *= drag;
    vel.z *= drag;
    vel.y *= entity.inWater ? Math.pow(0.15, dt) : Math.pow(0.3, dt);
    if (vel.y < -4.5) vel.y = -4.5;
    entity.onGround = false;
  } else {
    vel.y -= GRAVITY * dt;
    if (vel.y < -TERMINAL_VELOCITY) vel.y = -TERMINAL_VELOCITY;
  }
}

export function entityAABB(entity) {
  const hw = entity.width / 2;
  return {
    minX: entity.pos.x - hw,
    minY: entity.pos.y,
    minZ: entity.pos.z - hw,
    maxX: entity.pos.x + hw,
    maxY: entity.pos.y + entity.height,
    maxZ: entity.pos.z + hw,
  };
}

export { clamp };
