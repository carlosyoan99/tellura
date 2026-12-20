// Dibuja los pulsos de Escuchar como puntos aditivos sin prueba de profundidad.
import * as THREE from "three";
import { LISTEN_MAX_POINTS } from "../gameplay/Listen.js";

const VEIN = new THREE.Color("#e8b04a");
const MOB = new THREE.Color("#b27cff");

export class ListenRenderer {
  constructor(scene) {
    this.count = 0;
    this.geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(LISTEN_MAX_POINTS * 3);
    this.colors = new Float32Array(LISTEN_MAX_POINTS * 3);
    this.geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(this.positions, 3).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    this.geometry.setAttribute(
      "color",
      new THREE.BufferAttribute(this.colors, 3).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    this.geometry.setDrawRange(0, 0);
    this.material = new THREE.PointsMaterial({
      size: 0.42,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
    this.points.visible = false;
    scene.add(this.points);
  }

  /** points: resultado de collectListenPoints. */
  update(points, time = 0) {
    const n = Math.min(points.length, LISTEN_MAX_POINTS);
    this.count = n;
    if (n === 0) {
      this.points.visible = false;
      return;
    }
    const pos = this.positions,
      col = this.colors;
    for (let i = 0; i < n; i++) {
      const p = points[i];
      pos[i * 3] = p.x;
      pos[i * 3 + 1] = p.y;
      pos[i * 3 + 2] = p.z;
      const base = p.kind === "mob" ? MOB : VEIN;
      const pulse =
        (0.55 + 0.45 * Math.sin(time * 5 - p.dist * 0.35 + i * 0.15)) *
        (0.45 + 0.55 * p.strength);
      col[i * 3] = base.r * pulse;
      col[i * 3 + 1] = base.g * pulse;
      col[i * 3 + 2] = base.b * pulse;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
    this.geometry.setDrawRange(0, n);
    this.material.size = 0.34 + 0.1 * (0.5 + 0.5 * Math.sin(time * 4));
    this.points.visible = true;
  }

  hide() {
    if (this.points.visible) this.points.visible = false;
    this.count = 0;
  }
}
