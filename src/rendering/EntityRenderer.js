// Dibuja criaturas, objetos sueltos y mochilas con Three.js (cajas con geometría compartida).
import * as THREE from "three";
import { MODELS } from "../entities/EntityModels.js";
import { effectiveLight } from "../entities/spawning.js";
import { getIcon } from "../items/ItemIcons.js";

const geoCache = new Map();
const geo = (w, h, d) => {
  const k = `${w}|${h}|${d}`;
  let g = geoCache.get(k);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    geoCache.set(k, g);
  }
  return g;
};

const iconMats = new Map();
function iconMaterial(id) {
  let m = iconMats.get(id);
  if (!m) {
    const tex = new THREE.CanvasTexture(getIcon(id));
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    m = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.4,
    });
    iconMats.set(id, m);
  }
  return m;
}

function buildMob(typeId) {
  const model = MODELS[typeId];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const anim = {};
  const mats = [];
  for (const p of model.parts) {
    const mat = new THREE.MeshBasicMaterial({
      color: p.c,
      transparent: !!model.alpha,
      opacity: model.alpha ?? 1,
    });
    mat.userData.base = new THREE.Color(p.c);
    mats.push(mat);
    const mesh = new THREE.Mesh(geo(...p.s), mat);
    const pv =
      p.pivot ??
      (p.a && p.a.startsWith("leg")
        ? [p.p[0], p.p[1] + p.s[1] / 2, p.p[2]]
        : p.p);
    const pivot = new THREE.Group();
    pivot.position.set(pv[0], pv[1], pv[2]);
    mesh.position.set(p.p[0] - pv[0], p.p[1] - pv[1], p.p[2] - pv[2]);
    pivot.add(mesh);
    body.add(pivot);
    if (p.a) (anim[p.a] ??= []).push(pivot);
  }
  return { root, body, anim, mats, model, lastLight: -1 };
}

function buildBag() {
  const root = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: "#8a5a32" });
  const strap = new THREE.MeshBasicMaterial({ color: "#7a5cc0" });
  const a = new THREE.Mesh(geo(0.5, 0.45, 0.35), mat);
  a.position.y = 0.25;
  const b = new THREE.Mesh(geo(0.52, 0.08, 0.37), strap);
  b.position.y = 0.38;
  const c = new THREE.Mesh(geo(0.18, 0.12, 0.38), strap);
  c.position.y = 0.2;
  root.add(a, b, c);
  return { root, mats: [mat, strap] };
}

function buildItem(id) {
  const root = new THREE.Group();
  const m = new THREE.Mesh(geo(0.32, 0.32, 0.32), iconMaterial(id));
  m.position.y = 0.2;
  root.add(m);
  return { root, mesh: m, mats: [] };
}

export class EntityRenderer {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.rigs = new Map();
  }

  _make(e) {
    let rig;
    if (e.kind === "mob") rig = buildMob(e.typeId);
    else if (e.kind === "bag") rig = buildBag();
    else rig = buildItem(e.first.id);
    rig.kind = e.kind;
    this.group.add(rig.root);
    this.rigs.set(e.id, rig);
    return rig;
  }

  _drop(id, rig) {
    this.group.remove(rig.root);
    for (const m of rig.mats) m.dispose();
    this.rigs.delete(id);
  }

  /** manager: EntityManager; env: { world, daylight, camera } */
  sync(manager, env) {
    const seen = new Set();
    const cam = env.camera.position;
    const all = [...manager.mobs, ...manager.items];
    for (const e of all) {
      seen.add(e.id);
      const rig = this.rigs.get(e.id) ?? this._make(e);
      const dx = e.pos.x - cam.x,
        dz = e.pos.z - cam.z;
      rig.root.visible = dx * dx + dz * dz < 90 * 90;
      if (!rig.root.visible) continue;
      rig.root.position.set(e.pos.x, e.pos.y, e.pos.z);
      if (e.kind === "mob") this._animMob(e, rig, env);
      else this._animItem(e, rig);
    }
    for (const [id, rig] of [...this.rigs])
      if (!seen.has(id)) this._drop(id, rig);
  }

  _animItem(e, rig) {
    const t = e.age;
    rig.root.rotation.y = t * 2;
    rig.root.position.y = e.pos.y + 0.08 + Math.sin(t * 3 + e.id) * 0.05;
    if (
      rig.kind === "item" &&
      e.first &&
      rig.mesh.material !== iconMaterial(e.first.id)
    )
      rig.mesh.material = iconMaterial(e.first.id);
  }

  _animMob(m, rig, env) {
    const model = rig.model,
      a = rig.anim,
      t = m.age;
    rig.root.rotation.y = m.yaw;
    const speed = Math.hypot(m.vel.x, m.vel.z);
    const k = Math.min(1, speed / 1.2);
    const swing = Math.sin(m.walkPhase) * 0.75 * k;
    for (const p of a.legA ?? []) p.rotation.x = swing;
    for (const p of a.legB ?? []) p.rotation.x = -swing;
    for (const p of a.sweepA ?? []) p.rotation.y = swing * 0.6;
    for (const p of a.sweepB ?? []) p.rotation.y = -swing * 0.6;
    for (const p of a.tail ?? []) p.rotation.y = Math.sin(t * 5) * 0.35;
    const flap = m.onGround
      ? Math.sin(t * 2) * 0.05
      : 0.5 + Math.sin(t * 22) * 0.5;
    for (const p of a.wingL ?? []) p.rotation.z = -0.15 - flap;
    for (const p of a.wingR ?? []) p.rotation.z = 0.15 + flap;
    for (const p of a.armA ?? [])
      p.rotation.x = -1.05 + Math.sin(t * 2.2) * 0.25;
    for (const p of a.armB ?? [])
      p.rotation.x = -1.05 + Math.sin(t * 2.2 + 1.3) * 0.25;
    for (const p of a.wisp ?? []) p.rotation.y = Math.sin(t * 3) * 0.4;

    // Respiración/levitación suave para dar vida incluso en reposo.
    const idle = Math.sin(t * 1.8 + (m.id % 7) * 0.4) * 0.012;
    rig.body.position.y =
      idle +
      (m.type.id === "fanal"
        ? Math.sin(t * 1.6) * 0.13
        : m.type.id === "espectro_raiz"
          ? Math.sin(t * 2) * 0.06
          : 0);
    rig.body.rotation.z = Math.sin(t * 1.1 + m.id) * 0.01 * (1 - k * 0.5);

    if (m.type.id === "fanal") {
      const glow = 0.86 + 0.14 * Math.sin(t * 2.4);
      rig.body.scale.setScalar(glow);
    }
    // La espora se hincha al encender la mecha
    if (model.swell) {
      const f = m.type.fuse ? m.fuse / m.type.fuse.time : 0;
      const s = 1 + f * 0.4 + (f > 0 ? Math.sin(t * 45) * 0.04 : 0);
      rig.body.scale.set(s, s, s);
    }
    // Caída al morir
    rig.root.rotation.z = m.dead
      ? Math.min(1, 1 - m.deathTimer / 0.6) * (Math.PI / 2)
      : 0;
    // Luz: oscurece según la luz del lugar; tinte rojo al ser golpeada
    const light = effectiveLight(
      env.world,
      Math.floor(m.pos.x),
      Math.floor(m.pos.y + m.height / 2),
      Math.floor(m.pos.z),
      env.daylight,
    );
    let lit = light / 15;
    const held = Math.max(0, Math.min(1, Number(env.heldLight) || 0));
    if (held > 0) {
      const cam = env.camera.position;
      const d = Math.hypot(
        m.pos.x - cam.x,
        m.pos.y + m.height / 2 - cam.y,
        m.pos.z - cam.z,
      );
      const near = Math.max(0, 1 - d / 8);
      lit = Math.max(lit, near * near * held);
    }
    const biolum = Number(model.biolum) || 0;
    const b = model.glow ? 1 : Math.max(biolum, 0.22 + 0.78 * lit);
    const hurt = m.hurtTimer > 0 ? Math.min(1, m.hurtTimer / 0.25) : 0;
    const fusePulse =
      model.swell && m.fuse > 0 && Math.sin(m.fuse * 24) > 0 ? 0.35 : 0;
    const key =
      Math.round(b * 30) +
      (hurt > 0 ? 1000 : 0) +
      (fusePulse ? 2000 : 0) +
      (m.dead ? 4000 : 0);
    if (key !== rig.lastLight || hurt > 0 || fusePulse > 0) {
      rig.lastLight = key;
      for (const mat of rig.mats) {
        const base = mat.userData.base;
        const br = b + fusePulse * 0.25;
        mat.color.setRGB(
          Math.min(1.4, base.r * br + (1 - base.r * b) * hurt * 0.7),
          base.g * br * (1 - hurt * 0.65),
          base.b * br * (1 - hurt * 0.65),
        );
      }
    }
  }
  dispose() {
    for (const [id, rig] of [...this.rigs]) this._drop(id, rig);
  }
}
