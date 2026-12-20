// Partículas simples (cubos pequeños) para feedback de rotura/colocación/golpe.
// Sin assets externos: color por material/bloque.
import * as THREE from "three";

const MAT_COLORS = {
  grass: 0x6aa84f,
  dirt: 0x7a5635,
  stone: 0x8a8a8a,
  sand: 0xd8c88a,
  snow: 0xeef3f7,
  wood: 0x8a623d,
  glass: 0x9fd7ff,
  liquid: 0x4a90d9,
  wool: 0xe8e2d8,
  leaf: 0x5f9a45,
};

function colorFor(def) {
  if (!def) return 0xc8b89a;
  if (def.name?.includes("leaves")) return MAT_COLORS.leaf;
  if (def.name?.includes("water")) return MAT_COLORS.liquid;
  if (def.name?.includes("lava")) return 0xff7a2a;
  if (def.name?.includes("veta_lumita")) return 0xa86cff;
  return MAT_COLORS[def.sound] ?? 0xc8b89a;
}

export class Particles {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.geo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    this.max = 220;
  }

  burst({ x, y, z, color = 0xc8b89a, count = 10, spread = 0.5, up = 1.8 }) {
    const n = Math.max(0, Math.min(24, count | 0));
    for (let i = 0; i < n; i++) {
      if (this.items.length >= this.max) {
        const old = this.items.shift();
        this.scene.remove(old.mesh);
        old.mesh.material.dispose();
      }
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.position.set(
        x + (Math.random() - 0.5) * spread,
        y + (Math.random() - 0.5) * spread,
        z + (Math.random() - 0.5) * spread,
      );
      this.scene.add(mesh);
      this.items.push({
        mesh,
        vel: {
          x: (Math.random() - 0.5) * 2.2,
          y: Math.random() * up + 0.4,
          z: (Math.random() - 0.5) * 2.2,
        },
        life: 0.6 + Math.random() * 0.45,
        maxLife: 0,
      });
      this.items[this.items.length - 1].maxLife =
        this.items[this.items.length - 1].life;
    }
  }

  blockBurst(pos, def, kind = "break") {
    const color = colorFor(def);
    const count = kind === "place" ? 6 : 12;
    this.burst({
      x: pos.x + 0.5,
      y: pos.y + 0.5,
      z: pos.z + 0.5,
      color,
      count,
      spread: kind === "place" ? 0.7 : 0.9,
      up: kind === "place" ? 1.2 : 2.2,
    });
  }

  hitBurst(pos, color = 0xd86a5a) {
    this.burst({
      x: pos.x,
      y: pos.y + 0.8,
      z: pos.z,
      color,
      count: 6,
      spread: 0.4,
      up: 1.4,
    });
  }

  clear() {
    for (const p of this.items) {
      this.scene.remove(p.mesh);
      p.mesh.material.dispose();
    }
    this.items.length = 0;
  }

  update(dt) {
    const g = 8.5;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.items.splice(i, 1);
        continue;
      }
      p.vel.y -= g * dt;
      p.mesh.position.x += p.vel.x * dt;
      p.mesh.position.y += p.vel.y * dt;
      p.mesh.position.z += p.vel.z * dt;
      p.mesh.rotation.x += p.vel.z * dt * 2;
      p.mesh.rotation.y += p.vel.x * dt * 2;
      const t = p.life / p.maxLife;
      p.mesh.material.opacity = Math.max(0, t);
      p.mesh.scale.setScalar(0.7 + t * 0.4);
    }
  }
}
