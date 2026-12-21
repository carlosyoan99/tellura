// Controlador del jugador en primera persona (supervivencia).
import {
  WALK_SPEED,
  SPRINT_SPEED,
  SNEAK_SPEED,
  SWIM_SPEED,
  JUMP_SPEED,
} from "../config.js";
import { clamp } from "../core/MathUtils.js";
import {
  applyGravityAndFluids,
  moveWithCollision,
} from "../physics/Physics.js";
import { getBlock } from "../blocks/BlockRegistry.js";
import { blockByName } from "../blocks/BlockRegistry.js";

export class Player {
  constructor(game) {
    this.game = game;
    this.pos = { x: 0.5, y: 80, z: 0.5 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.width = 0.6;
    this.height = 1.8;
    this.eye = 1.62;
    this.onGround = false;
    this.inWater = false;
    this.inLava = false;
    this.submerged = false;
    this.sneaking = false;
    this.sprinting = false;
    this.fallPeak = 80;
    this.stepDistance = 0;
    this.wasMoving = false;
    this.fovCurrent = 72;
    this.dead = false;
    this.lastHurtTime = 0;
    // Reutilizados para evitar allocaciones por frame en lookDir/eyePos.
    this._lookDir = { x: 0, y: 0, z: -1 };
    this._eyePos = { x: 0.5, y: 0, z: 0.5 };
  }

  setPosition(x, y, z) {
    this.pos.x = x;
    this.pos.y = y;
    this.pos.z = z;
    this.vel.x = 0;
    this.vel.y = 0;
    this.vel.z = 0;
    this.fallPeak = y;
    this.onGround = false;
  }

  /** Actualiza movimiento, cámara y daño por caída. */
  update(dt, input, world) {
    if (this.dead) {
      this.game.renderer.camera.position.set(
        this.pos.x,
        this.pos.y + this.eye,
        this.pos.z,
      );
      return;
    }
    if (input.locked) {
      const sens = this.game.settings.get("sensitivity");
      const { dx, dy } = input.consumeMouse();
      this.yaw -= dx * sens;
      this.pitch = clamp(
        this.pitch - dy * sens,
        -Math.PI / 2 + 0.01,
        Math.PI / 2 - 0.01,
      );
    } else {
      input.consumeMouse();
    }

    const forward =
      (input.down("KeyW") || input.down("ArrowUp") ? 1 : 0) -
      (input.down("KeyS") || input.down("ArrowDown") ? 1 : 0);
    const strafe =
      (input.down("KeyD") || input.down("ArrowRight") ? 1 : 0) -
      (input.down("KeyA") || input.down("ArrowLeft") ? 1 : 0);
    const sneakKey =
      input.down("ControlLeft") ||
      input.down("ControlRight") ||
      input.down("KeyC");
    this.sneaking = sneakKey && !this.inWater;
    const survival = this.game.survival;
    const canSprint = survival ? survival.food > 6 : true;
    this.sprinting =
      (input.down("ShiftLeft") || input.down("ShiftRight")) &&
      forward > 0 &&
      !this.sneaking &&
      canSprint &&
      !this.inWater;

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let wx = -sin * forward + cos * strafe;
    let wz = -cos * forward - sin * strafe;
    const wlen = Math.hypot(wx, wz);
    if (wlen > 0) {
      const invLen = 1 / wlen;
      wx *= invLen;
      wz *= invLen;
    }

    const baseSpeed = this.inWater
      ? input.down("ControlLeft")
        ? SWIM_SPEED * 0.7
        : SWIM_SPEED
      : this.sneaking
        ? SNEAK_SPEED
        : this.sprinting
          ? SPRINT_SPEED
          : WALK_SPEED;
    const speed = baseSpeed * (this.game.listen?.speedMultiplier ?? 1);

    if (this.inWater) {
      const accel = Math.min(1, dt * 8);
      this.vel.x += (wx * speed - this.vel.x) * accel;
      this.vel.z += (wz * speed - this.vel.z) * accel;
      if (input.down("Space")) {
        this.vel.y = Math.min(3.2, this.vel.y + 26 * dt);
      }
    } else {
      // Un poco más de frenado en suelo sin entrada para respuesta más nítida.
      const accel = this.onGround ? (wlen > 0 ? 16 : 22) : 3.2;
      const k = Math.min(1, dt * accel);
      this.vel.x += (wx * speed - this.vel.x) * k;
      this.vel.z += (wz * speed - this.vel.z) * k;
      if (input.down("Space") && this.onGround) {
        this.vel.y = JUMP_SPEED;
        this.onGround = false;
        this.fallPeak = this.pos.y;
        this.game.audio?.play("jump");
        this.game.survival?.addExhaustion(
          (this.sprinting ? 0.2 : 0.05) *
            (this.game.listen?.hungerMultiplier ?? 1),
        );
      }
    }

    applyGravityAndFluids(world, this, dt);
    if (this.flying) {
      // Modo vuelo (depuración): sin gravedad ni daño
      const fs = input.down("ShiftLeft") ? 22 : 11;
      const up = (input.down("Space") ? 1 : 0) - (sneakKey ? 1 : 0);
      const k = Math.min(1, dt * 8);
      this.vel.x += (wx * fs - this.vel.x) * k;
      this.vel.z += (wz * fs - this.vel.z) * k;
      this.vel.y += (up * fs * 0.7 - this.vel.y) * k;
      this.inLava = false;
      this.fallPeak = this.pos.y;
    }
    moveWithCollision(world, this, dt);

    // Altura de ojos según agacharse
    const targetEye = this.sneaking ? 1.42 : 1.62;
    this.eye += (targetEye - this.eye) * Math.min(1, dt * 14);

    // Daño por caída / lava
    if (this.inWater) {
      this.fallPeak = this.pos.y;
    } else if (this.onGround) {
      const fall = this.fallPeak - this.pos.y;
      if (fall > 3.0) {
        const dmg = Math.ceil(fall - 3.0);
        this.game.survival?.damage(dmg, "fall");
      }
      this.fallPeak = this.pos.y;
    } else {
      this.fallPeak = Math.max(this.fallPeak, this.pos.y);
    }
    if (this.inLava) {
      this._lavaTimer = (this._lavaTimer ?? 0) + dt;
      if (this._lavaTimer > 0.5) {
        this._lavaTimer = 0;
        this.game.survival?.damage(4, "lava");
      }
    } else this._lavaTimer = 0;

    // Pasos
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const moving = horizSpeed > 0.6 && this.onGround;
    if (moving) {
      this.stepDistance += horizSpeed * dt;
      const stepLen = this.sprinting ? 2.0 : 1.8;
      if (this.stepDistance >= stepLen) {
        // Conserva el sobrante para mantener cadencia estable.
        this.stepDistance -= stepLen;
        const below = world.getBlock(
          Math.floor(this.pos.x),
          Math.floor(this.pos.y - 0.1),
          Math.floor(this.pos.z),
        );
        const def = below ? getBlock(below) : null;
        this.game.audio?.playStep(def?.sound ?? "stone");
      }
    } else if (this.onGround) {
      // Conserva parte de la fase para no "pisar" al instante al reanudar.
      this.stepDistance = Math.min(this.stepDistance, 1.2);
    }

    // FOV dinámico al correr
    const baseFov = this.game.settings.get("fov");
    const targetFov = baseFov + (this.sprinting ? 6 : this.submerged ? -4 : 0);
    if (Math.abs(targetFov - this.fovCurrent) > 0.05) {
      this.fovCurrent += (targetFov - this.fovCurrent) * Math.min(1, dt * 8);
      this.game.renderer.setFov(this.fovCurrent);
    }
  }

  /** Dirección de la mirada (vector unitario). */
  lookDir(out = this._lookDir) {
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    out.x = -sy * cp;
    out.y = sp;
    out.z = -cy * cp;
    return out;
  }

  eyePos(out = this._eyePos) {
    out.x = this.pos.x;
    out.y = this.pos.y + this.eye;
    out.z = this.pos.z;
    return out;
  }

  syncCamera() {
    const cam = this.game.renderer.camera;
    cam.position.set(this.pos.x, this.pos.y + this.eye, this.pos.z);
    cam.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }
}

export { blockByName };
