// Dibuja criaturas, objetos sueltos y mochilas con Three.js (cajas con geometría
// compartida, sombreado horneado por caras, partes emisivas, halos y sombras).
import * as THREE from "three";
import { MODELS } from "../entities/EntityModels.js";
import { effectiveLight } from "../entities/spawning.js";
import { getBlock } from "../blocks/BlockRegistry.js";
import { getIcon } from "../items/ItemIcons.js";
import { createGlowTexture } from "./GlowLayer.js";

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

function createShadowTexture(size = 64) {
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
  g.addColorStop(0, "rgba(0,0,0,0.85)");
  g.addColorStop(0.45, "rgba(0,0,0,0.42)");
  g.addColorStop(0.8, "rgba(0,0,0,0.1)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const geoCache = new Map();
/** Caja con colores por vértice según la normal (luz superior/frontal suave). */
const geo = (w, h, d) => {
  const k = `${w}|${h}|${d}`;
  let g = geoCache.get(k);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    const normals = g.attributes.normal;
    const colors = new Float32Array(normals.count * 3);
    const lx = 0.32,
      ly = 0.82,
      lz = 0.48;
    const llen = Math.hypot(lx, ly, lz);
    for (let i = 0; i < normals.count; i++) {
      const nx = normals.getX(i),
        ny = normals.getY(i),
        nz = normals.getZ(i);
      const d0 = Math.max(0, (nx * lx + ny * ly + nz * lz) / llen);
      const shade = 0.52 + 0.48 * d0;
      colors[i * 3] = Math.min(1, shade * 0.99);
      colors[i * 3 + 1] = Math.min(1, shade);
      colors[i * 3 + 2] = Math.min(1, shade * 1.03 + (1 - shade) * 0.08);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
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

function buildMob(typeId, glowTex, shadowTex, shadowGeo) {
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
      vertexColors: !p.e,
    });
    mat.userData.base = new THREE.Color(p.c);
    mat.userData.emit = !!p.e;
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
  // Halo suave para criaturas que brillan (Fanal).
  let glow = null;
  if (model.glow) {
    const gm = new THREE.SpriteMaterial({
      map: glowTex,
      color: "#a8ecff",
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      fog: false,
    });
    glow = new THREE.Sprite(gm);
    glow.position.set(0, 0.55, 0);
    glow.scale.set(1.8, 1.8, 1);
    glow.renderOrder = 3;
    root.add(glow);
  }
  // Sombra de contacto (se coloca en el suelo bajo la criatura).
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    fog: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.renderOrder = 1;
  shadow.visible = false;
  return {
    root,
    body,
    anim,
    mats,
    model,
    shadow,
    shadowMat,
    glow,
    lastLight: -1,
    lastEmit: -999,
    land: 0,
    prevGround: true,
  };
}

function buildBag() {
  const root = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: "#8a5a32",
    vertexColors: true,
  });
  const strap = new THREE.MeshBasicMaterial({
    color: "#7a5cc0",
    vertexColors: true,
  });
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
    this.glowTex = createGlowTexture();
    this.shadowTex = createShadowTexture();
    this.shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  }

  _make(e) {
    let rig;
    if (e.kind === "mob")
      rig = buildMob(e.typeId, this.glowTex, this.shadowTex, this.shadowGeo);
    else if (e.kind === "bag") rig = buildBag();
    else rig = buildItem(e.first.id);
    rig.kind = e.kind;
    this.group.add(rig.root);
    if (rig.shadow) this.group.add(rig.shadow);
    this.rigs.set(e.id, rig);
    return rig;
  }

  _drop(id, rig) {
    this.group.remove(rig.root);
    if (rig.shadow) {
      this.group.remove(rig.shadow);
      rig.shadowMat.dispose();
    }
    if (rig.glow) rig.glow.material.dispose();
    for (const m of rig.mats) m.dispose();
    this.rigs.delete(id);
  }

  /** manager: EntityManager; env: { world, daylight, camera, heldLight, dt } */
  sync(manager, env) {
    const seen = new Set();
    const cam = env.camera.position;
    const all = [...manager.mobs, ...manager.items];
    for (const e of all) {
      seen.add(e.id);
      const rig = this.rigs.get(e.id) ?? this._make(e);
      const dx = e.pos.x - cam.x,
        dz = e.pos.z - cam.z;
      const visible = dx * dx + dz * dz < 90 * 90;
      rig.root.visible = visible;
      if (rig.shadow) rig.shadow.visible = false;
      if (!visible) continue;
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
    const dt = env.dt ?? 0.016;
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
    for (const p of a.wisp ?? []) {
      p.rotation.y = Math.sin(t * 3) * 0.4;
      p.rotation.x = Math.sin(t * 2.1 + 0.7) * 0.12;
    }

    // Aterrizaje: pequeña compresión y estiramiento.
    if (rig.prevGround && !m.onGround) rig.land = Math.max(rig.land, 0.08);
    else if (!rig.prevGround && m.onGround) rig.land = 0.22;
    rig.prevGround = m.onGround;
    rig.land = Math.max(0, rig.land - dt * 1.3);

    // Respiración/levitación y balanceo al caminar.
    const idle = Math.sin(t * 1.8 + (m.id % 7) * 0.4) * 0.012;
    const bob = Math.abs(Math.sin(m.walkPhase)) * 0.045 * k;
    const hover =
      m.type.id === "fanal"
        ? Math.sin(t * 1.6) * 0.14
        : m.type.id === "espectro_raiz"
          ? Math.sin(t * 2) * 0.06
          : !m.onGround && m.type.glide
            ? Math.sin(t * 7) * 0.03
            : 0;
    const sway = Math.sin(t * 0.9 + m.id * 0.7) * 0.018 * (1 - k * 0.7);
    rig.body.position.y = idle + bob + hover;
    const hurtAmt = m.hurtTimer > 0 ? Math.min(1, m.hurtTimer / 0.25) : 0;
    rig.body.position.x = hurtAmt > 0 ? Math.sin(t * 58) * 0.035 * hurtAmt : 0;
    rig.body.rotation.x = -0.09 * k + (rig.land > 0 ? rig.land * 0.4 : 0);
    rig.body.rotation.z =
      Math.sin(t * 1.1 + m.id) * 0.012 * (1 - k * 0.5) +
      (hurtAmt > 0 ? Math.sin(t * 47) * 0.05 * hurtAmt : 0);
    rig.body.rotation.y = (model.glow ? Math.sin(t * 0.8) * 0.18 : 0) + sway;

    // Escala: respiración, aterrizaje y pulsos propios.
    const breathe = 1 + Math.sin(t * 2.0 + m.id) * 0.014;
    let s = breathe;
    if (model.glow) s *= 0.88 + 0.12 * Math.sin(t * 2.4);
    if (model.swell) {
      const f = m.type.fuse ? m.fuse / m.type.fuse.time : 0;
      s *= 1 + f * 0.4 + (f > 0 ? Math.sin(t * 45) * 0.04 : 0);
    }
    const sxz = s * (1 + rig.land * 0.45);
    const sy = s * (1 - rig.land * 0.55);
    rig.body.scale.set(sxz, sy, sxz);

    if (rig.glow) {
      const gp = 0.5 + 0.5 * Math.sin(t * 2.4);
      rig.glow.material.opacity = 0.42 + 0.16 * gp;
      const gs = 1.75 + 0.28 * gp;
      rig.glow.scale.set(gs, gs, 1);
    }

    // Caída al morir
    rig.root.rotation.z = m.dead
      ? Math.min(1, 1 - m.deathTimer / 0.6) * (Math.PI / 2)
      : 0;

    // Luz: oscurece según la luz del lugar; tinte cálido de antorcha/lava;
    // tinte rojo al ser golpeada.
    const wx = Math.floor(m.pos.x),
      wy = Math.floor(m.pos.y + m.height / 2),
      wz = Math.floor(m.pos.z);
    const light = effectiveLight(env.world, wx, wy, wz, env.daylight);
    let lit = light / 15;
    let blockLum = 0;
    try {
      blockLum = clamp01((env.world.getLight(wx, wy, wz) & 15) / 15);
    } catch {
      blockLum = 0;
    }
    let warm = clamp01(blockLum * 1.1 - Math.max(0, lit - blockLum) * 0.6);
    const held = clamp01(env.heldLight);
    if (held > 0) {
      const cam = env.camera.position;
      const d = Math.hypot(
        m.pos.x - cam.x,
        m.pos.y + m.height / 2 - cam.y,
        m.pos.z - cam.z,
      );
      const near = Math.max(0, 1 - d / 9);
      const glowNear = near * near * held;
      lit = Math.max(lit, glowNear);
      warm = Math.max(warm, glowNear * 0.9);
    }
    const biolum = Number(model.biolum) || 0;
    const b = model.glow ? 1 : Math.max(biolum, 0.22 + 0.78 * lit);
    const hurt = hurtAmt;
    const fusePulse =
      model.swell && m.fuse > 0 && Math.sin(m.fuse * 24) > 0 ? 0.35 : 0;
    const emitTick = Math.round(Math.sin(t * 3.2 + (m.id % 5) * 1.1) * 10);
    const key =
      Math.round(b * 60) +
      Math.round(warm * 30) * 1000 +
      (hurt > 0 ? 10000000 : 0) +
      (fusePulse > 0 ? 20000000 : 0) +
      (m.dead ? 40000000 : 0);
    if (
      key !== rig.lastLight ||
      emitTick !== rig.lastEmit ||
      hurt > 0 ||
      fusePulse > 0
    ) {
      rig.lastLight = key;
      rig.lastEmit = emitTick;
      for (const mat of rig.mats) {
        const base = mat.userData.base;
        if (mat.userData.emit) {
          const pulse = 0.82 + 0.18 * Math.sin(t * 3.2 + (m.id % 5) * 1.1);
          const br = pulse + fusePulse * 0.5 + hurt * 0.4;
          mat.color.setRGB(
            Math.min(1.5, base.r * br + hurt * 0.35),
            base.g * br * (1 - hurt * 0.15),
            base.b * br * (1 - hurt * 0.15),
          );
          continue;
        }
        const br = b + fusePulse * 0.25;
        const tr = 1 + warm * 0.16;
        const tg = 1 + warm * 0.02;
        const tb = 1 - warm * 0.18;
        mat.color.setRGB(
          Math.min(1.4, base.r * br * tr + (1 - base.r) * hurt * 0.7),
          base.g * br * tg * (1 - hurt * 0.65),
          base.b * br * tb * (1 - hurt * 0.65),
        );
      }
    }

    // Sombra de contacto bajo la criatura.
    if (rig.shadow) {
      const world = env.world;
      let gy = m.pos.y;
      if (world) {
        const fx = Math.floor(m.pos.x),
          fz = Math.floor(m.pos.z);
        const startY = Math.floor(m.pos.y + 0.05);
        for (let y = startY; y >= Math.max(0, startY - 6); y--) {
          const id = world.getBlock(fx, y, fz);
          if (id && getBlock(id).collision) {
            gy = y + 1;
            break;
          }
        }
      }
      const air = Math.max(0, m.pos.y - gy);
      const show = !m.inWater && !m.type.glow;
      rig.shadow.visible = show;
      if (show) {
        const width = Math.max(0.5, (m.width || 0.7) * 1.7);
        const sc = width * Math.max(0.55, 1 - air * 0.12);
        rig.shadow.position.set(m.pos.x, gy + 0.025, m.pos.z);
        rig.shadow.scale.set(sc, 1, sc * 0.92);
        rig.shadowMat.opacity =
          0.3 * Math.max(0, 1 - air * 0.22) * (0.4 + 0.6 * b);
      }
    }
  }

  dispose() {
    for (const [id, rig] of [...this.rigs]) this._drop(id, rig);
    this.glowTex.dispose();
    this.shadowTex.dispose();
    this.shadowGeo.dispose();
  }
}
