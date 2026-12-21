// Dibuja criaturas, objetos sueltos y mochilas con Three.js.
// Criaturas: geometría fusionada por grupo animado, shader con luz de sol/luna,
// luz de bloque y portátil, borde (rim), resplandor emisivo y niebla coherente
// con el terreno. Objetos y mochilas: sprites de icono y cajas teñidas.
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

const SHADE_L = (() => {
  const lx = 0.32,
    ly = 0.82,
    lz = 0.48;
  const len = Math.hypot(lx, ly, lz);
  return [lx / len, ly / len, lz / len];
})();

function faceShade(nx, ny, nz) {
  const d = Math.max(0, nx * SHADE_L[0] + ny * SHADE_L[1] + nz * SHADE_L[2]);
  return 0.72 + 0.28 * d;
}

/** Caja con colores por vértice (sombreado suave) para objetos y mochilas. */
const boxCache = new Map();
const geo = (w, h, d) => {
  const k = `${w}|${h}|${d}`;
  let g = boxCache.get(k);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    const normals = g.attributes.normal;
    const colors = new Float32Array(normals.count * 3);
    for (let i = 0; i < normals.count; i++) {
      const shade = faceShade(
        normals.getX(i),
        normals.getY(i),
        normals.getZ(i),
      );
      colors[i * 3] = Math.min(1, shade * 0.99);
      colors[i * 3 + 1] = Math.min(1, shade);
      colors[i * 3 + 2] = Math.min(1, shade * 1.03 + (1 - shade) * 0.08);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    boxCache.set(k, g);
  }
  return g;
};

// ---------- Shader de criaturas ----------
const MOB_VERT = /* glsl */ `
  attribute vec3 aColor;
  varying vec3 vColor;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vFogDepth;
  void main() {
    vColor = aColor;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vec4 mv = viewMatrix * wp;
    vFogDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const MOB_FRAG = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunStrength;
  uniform vec3 uMoonColor;
  uniform float uMoonStrength;
  uniform float uDay;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uTime;
  uniform float uPhase;
  uniform float uLight;
  uniform float uWarm;
  uniform float uHurt;
  uniform float uFuse;
  uniform float uEmit;
  uniform float uAlpha;
  varying vec3 vColor;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vFogDepth;

  void main() {
    vec3 base = vColor;
    vec3 N = normalize(vNormal);
    vec3 sunDir = normalize(uSunDir);
    float pulse = 0.82 + 0.18 * sin(uTime * 3.2 + uPhase);
    vec3 col;

    if (uEmit > 0.5) {
      float br = pulse + uFuse * 0.5 + uHurt * 0.4;
      col = base * br;
      col.r += uHurt * 0.35;
      col.g *= 1.0 - uHurt * 0.15;
      col.b *= 1.0 - uHurt * 0.15;
    } else {
      float lit = uLight + uFuse * 0.25;
      vec3 tint = mix(vec3(1.0), vec3(1.18, 1.02, 0.80), uWarm);
      col = base * lit * tint;

      // Luz direccional del sol y de la luna sobre las normales.
      float sunNdl = max(dot(N, sunDir), 0.0);
      float moonNdl = max(dot(N, -sunDir), 0.0);
      col += base * uSunColor * uSunStrength * sunNdl * 0.28 *
        (0.35 + 0.65 * lit);
      col += base * uMoonColor * uMoonStrength * moonNdl * 0.14 *
        (0.2 + 0.8 * (1.0 - uDay)) * lit;

      // Borde luminoso para separar la silueta de la oscuridad.
      vec3 V = normalize(cameraPosition - vWorldPos);
      float rim = pow(1.0 - max(dot(N, V), 0.0), 2.6);
      vec3 rimTint = uSunColor * uSunStrength * 0.5 +
        uMoonColor * uMoonStrength * 0.35 +
        vec3(0.16, 0.2, 0.28);
      col += base * rimTint * rim * 0.5 * (0.25 + 0.75 * lit);

      // Destello rojizo al recibir un golpe.
      vec3 hurtCol = vec3(1.0, 0.24, 0.18) * (0.45 + 0.55 * lit);
      col = mix(col, hurtCol, clamp(uHurt, 0.0, 1.0) * 0.45);
    }

    // La escena se pinta en espacio lineal directo: codificamos el color de
    // la criatura para que mantenga su viveza y la niebla case con el terreno.
    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
    float fogF = smoothstep(uFogNear, uFogFar, vFogDepth);
    col = mix(col, uFogColor, fogF);
    gl_FragColor = vec4(col, uAlpha);
  }
`;

// ---------- Geometrías fusionadas por modelo ----------
const mobGeoCache = new Map();

function buildGroupGeometry(parts, origin) {
  const pos = [],
    norm = [],
    col = [],
    idx = [];
  let base = 0;
  for (const p of parts) {
    const g = new THREE.BoxGeometry(p.s[0], p.s[1], p.s[2]);
    const gp = g.attributes.position;
    const gn = g.attributes.normal;
    const c = new THREE.Color(p.c);
    const ox = p.p[0] - origin[0],
      oy = p.p[1] - origin[1],
      oz = p.p[2] - origin[2];
    for (let i = 0; i < gp.count; i++) {
      pos.push(gp.getX(i) + ox, gp.getY(i) + oy, gp.getZ(i) + oz);
      const nx = gn.getX(i),
        ny = gn.getY(i),
        nz = gn.getZ(i);
      norm.push(nx, ny, nz);
      const shade = faceShade(nx, ny, nz);
      col.push(c.r * shade, c.g * shade, c.b * shade);
    }
    const gi = g.index;
    for (let i = 0; i < gi.count; i++) idx.push(gi.getX(i) + base);
    base += gp.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  out.setAttribute("aColor", new THREE.Float32BufferAttribute(col, 3));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}

/** Agrupa las partes del modelo por animación+pivote+emisivo. */
function modelGroups(model) {
  const map = new Map();
  for (const p of model.parts) {
    const anim = p.a || null;
    const pv = anim
      ? (p.pivot ??
        (anim.startsWith("leg") ? [p.p[0], p.p[1] + p.s[1] / 2, p.p[2]] : p.p))
      : null;
    const emit = !!p.e;
    const key = anim
      ? `${anim}|${pv.join(",")}|${emit ? 1 : 0}`
      : `static|${emit ? 1 : 0}`;
    let g = map.get(key);
    if (!g) {
      g = { key, emit, pivot: pv, anim, parts: [] };
      map.set(key, g);
    }
    g.parts.push(p);
  }
  return [...map.values()];
}

const modelGroupCache = new Map();
function groupsFor(typeId, model) {
  let groups = modelGroupCache.get(typeId);
  if (!groups) {
    groups = modelGroups(model);
    modelGroupCache.set(typeId, groups);
  }
  return groups;
}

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

function buildMob(typeId, atmo, glowTex, shadowTex, shadowGeo) {
  const model = MODELS[typeId] || MODELS.lanudo;
  const alpha = model.alpha ?? 1;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const anim = {};

  // Uniformes compartidos por todas las partes de esta criatura.
  const shared = {
    ...atmo,
    uTime: { value: 0 },
    uPhase: { value: 0 },
    uLight: { value: 1 },
    uWarm: { value: 0 },
    uHurt: { value: 0 },
    uFuse: { value: 0 },
  };
  const mats = [];
  const matCache = new Map();
  const materialFor = (emit) => {
    const k = emit ? 1 : 0;
    let m = matCache.get(k);
    if (!m) {
      m = new THREE.ShaderMaterial({
        uniforms: {
          ...shared,
          uEmit: { value: emit ? 1 : 0 },
          uAlpha: { value: alpha },
        },
        vertexShader: MOB_VERT,
        fragmentShader: MOB_FRAG,
        transparent: alpha < 1,
        depthWrite: true,
        depthTest: true,
        side: THREE.FrontSide,
      });
      matCache.set(k, m);
      mats.push(m);
    }
    return m;
  };

  for (const grp of groupsFor(typeId, model)) {
    const key = `${typeId}|${grp.key}`;
    let g = mobGeoCache.get(key);
    if (!g) {
      g = buildGroupGeometry(grp.parts, grp.pivot ?? [0, 0, 0]);
      mobGeoCache.set(key, g);
    }
    const mesh = new THREE.Mesh(g, materialFor(grp.emit));
    if (grp.anim) {
      const pivot = new THREE.Group();
      pivot.position.set(grp.pivot[0], grp.pivot[1], grp.pivot[2]);
      pivot.add(mesh);
      body.add(pivot);
      (anim[grp.anim] ??= []).push(pivot);
    } else {
      body.add(mesh);
    }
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
    uniforms: shared,
    model,
    shadow,
    shadowMat,
    glow,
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
    // Atmósfera compartida por todos los materiales de criaturas.
    this.atmo = {
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(1, 0.96, 0.86) },
      uSunStrength: { value: 1 },
      uMoonColor: { value: new THREE.Color(0.56, 0.66, 1) },
      uMoonStrength: { value: 0 },
      uDay: { value: 1 },
      uFogColor: { value: new THREE.Color(0.62, 0.78, 0.96) },
      uFogNear: { value: 60 },
      uFogFar: { value: 110 },
    };
  }

  _syncAtmo(env) {
    const s = env.sky;
    const at = this.atmo;
    if (s) {
      at.uSunDir.value.copy(s.sunDir);
      at.uSunColor.value.copy(s.sunColor);
      at.uSunStrength.value = s.sunStrength;
      at.uMoonColor.value.copy(s.moonColor);
      at.uMoonStrength.value = s.moonStrength;
      at.uDay.value = s.daylight;
      at.uFogColor.value.copy(s.fogColor);
    }
    if (env.fogNear != null) at.uFogNear.value = env.fogNear;
    if (env.fogFar != null) at.uFogFar.value = env.fogFar;
  }

  _make(e) {
    let rig;
    if (e.kind === "mob")
      rig = buildMob(
        e.typeId,
        this.atmo,
        this.glowTex,
        this.shadowTex,
        this.shadowGeo,
      );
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

  /** manager: EntityManager; env: { world, daylight, camera, heldLight, dt, sky, fogNear, fogFar } */
  sync(manager, env) {
    this._syncAtmo(env);
    this._frame = (this._frame || 0) + 1;
    const seen = new Set();
    const cam = env.camera.position;
    const maxD2 = 90 * 90;
    const farD2 = 45 * 45;
    const syncOne = (e) => {
      seen.add(e.id);
      const rig = this.rigs.get(e.id) ?? this._make(e);
      const dx = e.pos.x - cam.x;
      const dz = e.pos.z - cam.z;
      const d2 = dx * dx + dz * dz;
      const visible = d2 < maxD2;
      rig.root.visible = visible;
      if (rig.shadow) rig.shadow.visible = false;
      if (!visible) return;
      rig.root.position.set(e.pos.x, e.pos.y, e.pos.z);
      const far = d2 > farD2;
      if (far && (this._frame + (e.id | 0)) % 3 !== 0) return; // LOD: animar lejos cada 3 frames
      if (e.kind === "mob") this._animMob(e, rig, env, far);
      else this._animItem(e, rig);
    };
    for (const e of manager.mobs) syncOne(e);
    for (const e of manager.items) syncOne(e);
    for (const [id, rig] of [...this.rigs]) {
      if (!seen.has(id)) this._drop(id, rig);
    }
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

  _animMob(m, rig, env, far = false) {
    const model = rig.model,
      a = rig.anim,
      t = m.age;
    const dt = env.dt ?? 0.016;
    rig.root.rotation.y = m.yaw;
    const speed = Math.hypot(m.vel.x, m.vel.z);
    const k = Math.min(1, speed / 1.2);
    const swing = Math.sin(m.walkPhase) * 0.78 * k;
    const attack = clamp01(m.attackAnim ?? 0);
    const hunting =
      m.state === "chase" || m.state === "fuse" || m.state === "guide";

    for (const p of a.legA ?? []) p.rotation.x = swing;
    for (const p of a.legB ?? []) p.rotation.x = -swing;
    for (const p of a.sweepA ?? []) p.rotation.y = swing * 0.6 - attack * 0.35;
    for (const p of a.sweepB ?? []) p.rotation.y = -swing * 0.6 + attack * 0.35;
    for (const p of a.tail ?? []) {
      p.rotation.y = Math.sin(t * 5 + (m.id % 5)) * 0.35 * (0.6 + k * 0.6);
      p.rotation.x = -0.08 * k;
    }

    // Cabeza: pastorea en reposo, mira al jugador si persigue o guía.
    let headYaw = Math.sin(t * 0.8 + (m.id % 6)) * 0.22;
    let headPitch = Math.sin(t * 1.3 + (m.id % 5) * 0.7) * 0.08;
    const cam = env.camera?.position;
    if (hunting && cam) {
      const dx = cam.x - m.pos.x,
        dz = cam.z - m.pos.z;
      const want = Math.atan2(-dx, -dz);
      let dAng = (want - m.yaw) % (Math.PI * 2);
      if (dAng > Math.PI) dAng -= Math.PI * 2;
      if (dAng < -Math.PI) dAng += Math.PI * 2;
      headYaw = Math.max(-0.75, Math.min(0.75, dAng)) * 0.85;
      const dy = cam.y - (m.pos.y + m.height * 0.7);
      const flat = Math.hypot(dx, dz) || 1;
      headPitch = Math.max(-0.4, Math.min(0.5, Math.atan2(dy, flat))) * 0.7;
    } else if (
      m.type.kind === "passive" &&
      speed < 0.25 &&
      m.state === "idle"
    ) {
      const g = Math.max(0, Math.sin(t * 0.55 + (m.id % 9) * 1.3));
      headPitch = -0.62 * g * g;
      headYaw = Math.sin(t * 0.6 + m.id) * 0.3;
    } else if (m.state === "flee") {
      headPitch = 0.12 + Math.sin(t * 7) * 0.03;
      headYaw = Math.sin(t * 5.5) * 0.08;
    }
    for (const p of a.head ?? []) {
      p.rotation.x = headPitch + Math.sin(m.walkPhase * 2) * 0.04 * k;
      p.rotation.y = headYaw;
    }

    const flap = m.onGround
      ? Math.sin(t * 2) * 0.05
      : 0.5 + Math.sin(t * 22) * 0.5;
    for (const p of a.wingL ?? []) p.rotation.z = -0.15 - flap;
    for (const p of a.wingR ?? []) p.rotation.z = 0.15 + flap;
    const reach = hunting ? 0.22 : 0;
    for (const p of a.armA ?? [])
      p.rotation.x = -1.05 - reach + Math.sin(t * 2.2) * 0.25 - attack * 0.25;
    for (const p of a.armB ?? [])
      p.rotation.x =
        -1.05 - reach + Math.sin(t * 2.2 + 1.3) * 0.25 - attack * 0.25;
    for (const p of a.wisp ?? []) {
      p.rotation.y = Math.sin(t * 3) * 0.4;
      p.rotation.x = Math.sin(t * 2.1 + 0.7) * 0.12;
    }

    // Aterrizaje: pequeña compresión y estiramiento.
    if (rig.prevGround && !m.onGround) rig.land = Math.max(rig.land, 0.08);
    else if (!rig.prevGround && m.onGround) rig.land = 0.28;
    rig.prevGround = m.onGround;
    rig.land = Math.max(0, rig.land - dt * 1.3);

    // Respiración/levitación y balanceo al caminar.
    const idle = Math.sin(t * 1.8 + (m.id % 7) * 0.4) * 0.012;
    const bob = Math.abs(Math.sin(m.walkPhase)) * 0.05 * k;
    const hover = m.type.glow
      ? Math.sin(t * 1.6) * 0.14
      : m.typeId === "espectro_raiz"
        ? Math.sin(t * 2) * 0.06
        : !m.onGround && m.type.glide
          ? Math.sin(t * 7) * 0.03
          : 0;
    const sway = Math.sin(t * 0.9 + m.id * 0.7) * 0.018 * (1 - k * 0.7);
    rig.body.position.y = idle + bob + hover;
    const hurtAmt = m.hurtTimer > 0 ? Math.min(1, m.hurtTimer / 0.25) : 0;
    rig.body.position.x = hurtAmt > 0 ? Math.sin(t * 58) * 0.035 * hurtAmt : 0;
    rig.body.position.z = -attack * 0.16;
    rig.body.rotation.x =
      -0.09 * k - attack * 0.24 + (rig.land > 0 ? rig.land * 0.4 : 0);
    rig.body.rotation.z =
      Math.sin(t * 1.1 + m.id) * 0.012 * (1 - k * 0.5) +
      (hurtAmt > 0 ? Math.sin(t * 47) * 0.05 * hurtAmt : 0);
    rig.body.rotation.y = (model.glow ? Math.sin(t * 0.8) * 0.18 : 0) + sway;

    // Escala: respiración, aterrizaje y pulsos propios.
    const breathe = 1 + Math.sin(t * 2.0 + m.id) * 0.014;
    let s = breathe * (m.scale || 1);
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
    const lkey = `${wx},${wy},${wz},${env.daylight.toFixed(2)}`;
    let light;
    let blockLum;
    if (rig._lkey === lkey && rig._light != null) {
      light = rig._light;
      blockLum = rig._blockLum;
    } else {
      light = effectiveLight(env.world, wx, wy, wz, env.daylight);
      try {
        blockLum = clamp01((env.world.getLight(wx, wy, wz) & 15) / 15);
      } catch {
        blockLum = 0;
      }
      rig._lkey = lkey;
      rig._light = light;
      rig._blockLum = blockLum;
    }
    let lit = light / 15;
    let warm = clamp01(blockLum * 1.1 - Math.max(0, lit - blockLum) * 0.6);
    const held = clamp01(env.heldLight);
    if (held > 0) {
      const c = env.camera.position;
      const d = Math.hypot(
        m.pos.x - c.x,
        m.pos.y + m.height / 2 - c.y,
        m.pos.z - c.z,
      );
      const near = Math.max(0, 1 - d / 9);
      const glowNear = near * near * held;
      lit = Math.max(lit, glowNear);
      warm = Math.max(warm, glowNear * 0.9);
    }
    const biolum = Number(model.biolum) || 0;
    const b = model.glow ? 1 : Math.max(biolum, 0.22 + 0.78 * lit);
    const fusePulse =
      model.swell && m.fuse > 0
        ? 0.35 * (0.5 + 0.5 * Math.sin(m.fuse * 24))
        : 0;

    const U = rig.uniforms;
    U.uTime.value = t;
    U.uPhase.value = (m.id % 7) * 0.9;
    U.uLight.value = b;
    U.uWarm.value = warm;
    U.uHurt.value = hurtAmt;
    U.uFuse.value = fusePulse;

    // Sombra de contacto bajo la criatura (se desplaza un poco alejándose
    // del sol cuando está en el aire).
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
        const sun = env.sky?.sunDir;
        const off = Math.min(1, air * 0.12);
        rig.shadow.position.set(
          m.pos.x - (sun ? sun.x * off : 0),
          gy + 0.025,
          m.pos.z - (sun ? sun.z * off : 0),
        );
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
