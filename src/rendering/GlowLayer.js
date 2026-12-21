// Halos aditivos alrededor de bloques que emiten luz (antorcha, farol, lumita,
// lava, Faro). Sin assets externos: textura radial procedural y sprites en pool.
import * as THREE from "three";
import { collectGlowSources } from "./lightSources.js";

export function createGlowTexture(size = 64) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.16, "rgba(255,255,255,0.68)");
  g.addColorStop(0.45, "rgba(255,255,255,0.18)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const phaseOf = (x, y, z) => {
  const h = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
  return ((h >>> 0) % 1000) / 1000;
};

export class GlowLayer {
  constructor(scene, max = 48) {
    this.scene = scene;
    this.max = max;
    this.texture = createGlowTexture();
    this.group = new THREE.Group();
    scene.add(this.group);
    this.sprites = [];
    this._scan = 0;
    this._last = new THREE.Vector3(1e9, 1e9, 1e9);
    for (let i = 0; i < max; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.texture,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true,
        fog: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      sp.renderOrder = 3;
      sp.userData = null;
      this.group.add(sp);
      this.sprites.push(sp);
    }
  }

  _hideFrom(i) {
    for (let k = i; k < this.sprites.length; k++) {
      this.sprites[k].visible = false;
      this.sprites[k].userData = null;
    }
  }

  _assign(sources, camPos) {
    let i = 0;
    for (; i < sources.length && i < this.sprites.length; i++) {
      const src = sources[i];
      const sp = this.sprites[i];
      const st = src.style;
      const bx = src.x + 0.5;
      const by = src.y + st.offsetY;
      const bz = src.z + 0.5;
      // Desplaza el halo ligeramente hacia la cámara para que no quede
      // enterrado dentro del propio bloque emisor.
      const dx = camPos.x - bx;
      const dy = camPos.y - by;
      const dz = camPos.z - bz;
      const len = Math.hypot(dx, dy, dz) || 1;
      const push = Math.min(0.68, len * 0.55);
      sp.position.set(
        bx + (dx / len) * push,
        by + (dy / len) * push,
        bz + (dz / len) * push,
      );
      sp.material.color.setRGB(st.color[0], st.color[1], st.color[2]);
      sp.material.opacity = st.intensity * 0.7;
      const size = st.radius * 2;
      sp.scale.set(size, size, 1);
      sp.visible = true;
      sp.userData = {
        size,
        intensity: st.intensity,
        flicker: st.flicker,
        pulse: st.pulse,
        phase: phaseOf(src.x, src.y, src.z),
      };
    }
    this._hideFrom(i);
  }

  /** Reescanea fuentes cercanas si toca o si la cámara se movió lo suficiente. */
  sync(world, camPos, dt, time) {
    this._scan -= dt;
    const moved = camPos.distanceToSquared(this._last) > 16;
    const reduced =
      typeof document !== "undefined" &&
      document.body?.classList?.contains("reduced-motion");
    if (world && (this._scan <= 0 || moved)) {
      this._scan = reduced ? 0.8 : 0.45;
      this._last.copy(camPos);
      const sources = collectGlowSources(world, camPos, {
        radius: 20,
        vertical: 10,
        max: reduced ? Math.min(this.max, 18) : this.max,
      });
      this._assign(sources, camPos);
    } else if (!world) {
      this._hideFrom(0);
    }
    this.update(time);
  }

  update(time) {
    for (const sp of this.sprites) {
      if (!sp.visible || !sp.userData) continue;
      const u = sp.userData;
      const slow = 0.5 + 0.5 * Math.sin(time * u.pulse + u.phase * 6.283);
      const fast = 0.5 + 0.5 * Math.sin(time * u.pulse * 2.7 + u.phase * 21.3);
      const flick = 1 - u.flicker + u.flicker * (0.35 * slow + 0.65 * fast);
      sp.material.opacity = u.intensity * flick;
      const s = u.size * (1 + 0.035 * slow);
      sp.scale.set(s, s, 1);
    }
  }

  dispose() {
    for (const sp of this.sprites) {
      this.group.remove(sp);
      sp.material.dispose();
    }
    this.sprites.length = 0;
    this.scene.remove(this.group);
    this.texture.dispose();
  }
}
