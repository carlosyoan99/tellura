// Cielo dinámico: domo con gradiente atmosférico, sol/luna procedurales con
// halo, estrellas con temperatura de color y nubes procedurales en dos capas
// a partir de una textura de ruido tileable.
// El ciclo día/noche se controla con `time` (0..DAY_LENGTH).
import * as THREE from "three";
import { DAY_LENGTH } from "../config.js";
import { mulberry32 } from "../core/MathUtils.js";
import { skyState } from "./atmosphere.js";
import { generateCloudNoise } from "./cloudNoise.js";

const C = (hex) => new THREE.Color(hex);

// Textura radial procedural para halos (sol, luna). Sin assets externos.
function glowTexture(size = 64) {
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
  g.addColorStop(0.16, "rgba(255,255,255,0.72)");
  g.addColorStop(0.42, "rgba(255,255,255,0.2)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Disco solar procedural: núcleo brillante con borde suave y leve corona.
function sunTexture(size = 128) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const r = size / 2;
  const g = ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.52, "rgba(255,255,255,1)");
  g.addColorStop(0.78, "rgba(255,250,235,0.94)");
  g.addColorStop(0.9, "rgba(255,240,210,0.5)");
  g.addColorStop(1, "rgba(255,235,200,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Disco lunar procedural: cráteres y mares deterministas con borde suave.
function moonTexture(size = 128) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const r = size / 2;
  const cx = r,
    cy = r;
  const rng = mulberry32(7731);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#f2f4ff";
  ctx.fillRect(0, 0, size, size);
  // Mares (manchas amplias y suaves)
  for (let i = 0; i < 6; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * r * 0.5;
    const rad = r * (0.18 + rng() * 0.24);
    const g = ctx.createRadialGradient(
      cx + Math.cos(a) * d,
      cy + Math.sin(a) * d,
      0,
      cx + Math.cos(a) * d,
      cy + Math.sin(a) * d,
      rad,
    );
    g.addColorStop(0, "rgba(150,164,200,0.34)");
    g.addColorStop(1, "rgba(150,164,200,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  // Cráteres pequeños
  for (let i = 0; i < 18; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * r * 0.76;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    const rr = r * (0.03 + rng() * 0.075);
    ctx.fillStyle = `rgba(120,136,176,${0.16 + rng() * 0.2})`;
    ctx.beginPath();
    ctx.arc(x, y, rr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.beginPath();
    ctx.arc(x - rr * 0.28, y - rr * 0.28, rr * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  // Oscurecimiento del limbo
  const limb = ctx.createRadialGradient(cx, cy, r * 0.35, cx, cy, r * 0.92);
  limb.addColorStop(0, "rgba(255,255,255,0)");
  limb.addColorStop(0.75, "rgba(190,205,240,0.28)");
  limb.addColorStop(1, "rgba(120,140,190,0.7)");
  ctx.fillStyle = limb;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();
  // Borde suave (alpha)
  ctx.globalCompositeOperation = "destination-in";
  const edge = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r * 0.98);
  edge.addColorStop(0, "rgba(0,0,0,1)");
  edge.addColorStop(0.85, "rgba(0,0,0,0.9)");
  edge.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const DOME_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const DOME_FRAG = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uSunDir;
  uniform vec3 uSunGlow;
  uniform vec3 uTwilight;
  varying vec3 vDir;
  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.2, h));
    col = mix(col, uZenith, smoothstep(0.16, 0.72, h));
    col = mix(uBottom, col, smoothstep(-0.12, 0.015, h));

    // Dispersión cálida alrededor del sol y banda de horizonte
    vec3 sd = normalize(uSunDir);
    float sdot = max(dot(dir, sd), 0.0);
    float band = exp(-pow(max(h, 0.0) / 0.16, 2.0));
    col += uSunGlow * (
      pow(sdot, 8.0) * 0.2 +
      pow(sdot, 44.0) * 0.32 +
      band * pow(sdot, 3.0) * 0.28
    );

    // Cinturón de Venus: rosado opuesto al sol cerca del horizonte
    vec2 dxz = normalize(dir.xz + vec2(1e-5));
    vec2 sxz = normalize(-sd.xz + vec2(1e-5));
    float opp = max(dot(dxz, sxz), 0.0);
    col += uTwilight * band * (0.22 + 0.78 * opp * opp) * 0.34;

    // Dither suave para evitar bandas de gradiente
    float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    col += dither / 255.0;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const CLOUD_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Nubes procedurales a partir de una textura de ruido tileable (4 canales).
// Proyección en plano de nubes, dos capas con deriva, sombreado direccional
// hacia el sol, bordes plateados y fusión con el horizonte.
const CLOUD_FRAG = /* glsl */ `
  uniform sampler2D uNoise;
  uniform float uTime;
  uniform float uCover;
  uniform float uCloudY;
  uniform vec3 uCamPos;
  uniform vec3 uSunDir;
  uniform vec3 uLitColor;
  uniform vec3 uShadeColor;
  uniform vec3 uWarmColor;
  uniform vec3 uHorizonColor;
  varying vec3 vDir;

  void main() {
    vec3 dir = normalize(vDir);
    if (dir.y <= 0.0) {
      gl_FragColor = vec4(0.0);
      return;
    }
    float height = max(uCloudY - uCamPos.y, 10.0);
    float denom = max(dir.y, 0.028);
    float dist1 = min(height / denom, 2600.0);
    vec2 p1 = uCamPos.xz + dir.xz * dist1;
    vec2 sunXZ = normalize(uSunDir.xz + vec2(1e-4, 0.0));

    // Capa principal: forma base + volumen - erosión por detalle
    vec2 wind1 = vec2(uTime * 0.00030, uTime * 0.00013);
    vec4 n1 = texture2D(uNoise, p1 * (1.0 / 1500.0) + wind1);
    vec4 n2 = texture2D(uNoise, p1 * (1.0 / 460.0) + wind1 * 2.3 + vec2(0.37, 0.71));
    float base = n1.r;
    float puff = n1.a;
    float d1 = base * 0.76 + puff * 0.24 - (n2.g - 0.5) * 0.34;

    // Sombreado: densidad hacia el sol para dar volumen y sombra propia
    vec2 pLight = p1 + sunXZ * 210.0;
    float towardSun = texture2D(uNoise, pLight * (1.0 / 1500.0) + wind1).r;
    float lit1 = clamp(0.56 + (base - towardSun) * 3.4 + (puff - 0.5) * 0.9, 0.0, 1.0);

    float a1 = smoothstep(uCover - 0.04, uCover + 0.18, d1);

    // Capa alta de jirones, más fina y rápida
    float dist2 = min((height + 36.0) / denom, 3000.0);
    vec2 p2 = uCamPos.xz + dir.xz * dist2;
    vec2 wind2 = vec2(-uTime * 0.00046 + 0.21, uTime * 0.00021 - 0.13);
    vec4 n3 = texture2D(uNoise, p2 * (1.0 / 920.0) + wind2);
    float d2 = n3.b * 0.78 + n3.g * 0.22;
    float a2 = smoothstep(uCover + 0.08, uCover + 0.32, d2) * 0.55;

    // Color: luz/sombra + borde plateado hacia el sol
    float ndl = max(dot(dir, normalize(uSunDir)), 0.0);
    float silver = pow(ndl, 4.0) * (1.0 - a1 * 0.5);
    vec3 c1 = mix(uShadeColor, uLitColor, lit1);
    c1 += uWarmColor * silver * 0.4;
    c1 += uLitColor * smoothstep(0.55, 0.95, d1) * 0.05;
    c1 = mix(c1, uHorizonColor, smoothstep(0.2, 0.02, dir.y) * 0.72);

    vec3 c2 = mix(uShadeColor, uLitColor, 0.68 + 0.32 * n3.r);
    c2 += uWarmColor * ndl * 0.22;
    c2 = mix(c2, uHorizonColor, smoothstep(0.24, 0.02, dir.y) * 0.8);

    // Composición: jirones detrás, cúmulos delante
    float alpha = a1 + a2 * (1.0 - a1);
    vec3 col = alpha > 1e-4
      ? (c1 * a1 + c2 * a2 * (1.0 - a1)) / alpha
      : c1;

    alpha *= smoothstep(0.0, 0.075, dir.y);
    alpha *= mix(1.0, 0.62, smoothstep(0.28, 0.03, dir.y));

    float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    gl_FragColor = vec4(col + dither / 255.0, clamp(alpha, 0.0, 1.0));
  }
`;

const STAR_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  varying float vTwinkle;
  varying vec3 vColor;
  varying float vHorizon;
  void main() {
    vTwinkle = 0.55 + 0.45 * sin(uTime * 1.7 + aPhase * 12.0);
    vColor = aColor;
    vec3 dir = normalize(position);
    vHorizon = smoothstep(0.01, 0.17, dir.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (0.85 + 0.35 * vTwinkle);
  }
`;

const STAR_FRAG = /* glsl */ `
  uniform float uOpacity;
  varying float vTwinkle;
  varying vec3 vColor;
  varying float vHorizon;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float d = length(q);
    float core = smoothstep(0.5, 0.04, d);
    float a = core * uOpacity * vHorizon * (0.42 + 0.58 * vTwinkle);
    gl_FragColor = vec4(vColor * a, a);
  }
`;

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    const glowTex = glowTexture();

    // --- Domo ---
    this.domeMat = new THREE.ShaderMaterial({
      uniforms: {
        uZenith: { value: C("#2b63d6") },
        uMid: { value: C("#6fa8ee") },
        uHorizon: { value: C("#bfe2ff") },
        uBottom: { value: C("#203a5c") },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunGlow: { value: new THREE.Color(0, 0, 0) },
        uTwilight: { value: new THREE.Color(0, 0, 0) },
      },
      vertexShader: DOME_VERT,
      fragmentShader: DOME_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(450, 32, 20),
      this.domeMat,
    );
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.group.add(this.dome);

    // --- Sol y luna (disco procedural + halo) ---
    this.sun = new THREE.Mesh(
      new THREE.CircleGeometry(24, 32),
      new THREE.MeshBasicMaterial({
        map: sunTexture(),
        color: "#fff6c8",
        depthWrite: false,
        fog: false,
        transparent: true,
      }),
    );
    this.sun.renderOrder = -8;
    this.sun.frustumCulled = false;
    this.group.add(this.sun);

    this.sunHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(190, 190),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: "#ffe2a0",
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    this.sunHalo.renderOrder = -8.2;
    this.sunHalo.frustumCulled = false;
    this.group.add(this.sunHalo);

    this.moon = new THREE.Mesh(
      new THREE.CircleGeometry(19, 32),
      new THREE.MeshBasicMaterial({
        map: moonTexture(),
        color: "#e6ecff",
        depthWrite: false,
        fog: false,
        transparent: true,
      }),
    );
    this.moon.renderOrder = -8;
    this.moon.frustumCulled = false;
    this.group.add(this.moon);

    this.moonHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 110),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: "#a9c2ff",
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    this.moonHalo.renderOrder = -8.2;
    this.moonHalo.frustumCulled = false;
    this.group.add(this.moonHalo);

    // --- Estrellas ---
    const starGeo = new THREE.BufferGeometry();
    const STAR_COUNT = 900;
    const starPos = new Float32Array(STAR_COUNT * 3);
    const starSize = new Float32Array(STAR_COUNT);
    const starPhase = new Float32Array(STAR_COUNT);
    const starColor = new Float32Array(STAR_COUNT * 3);
    const rnd = mulberry32(4242);
    const STAR_TINTS = [
      [0.86, 0.92, 1.0],
      [1.0, 0.93, 0.82],
      [0.72, 0.84, 1.0],
      [0.96, 0.88, 1.0],
    ];
    for (let i = 0; i < STAR_COUNT; i++) {
      const u = rnd() * 2 - 1;
      const t = rnd() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      starPos[i * 3] = Math.cos(t) * r * 420;
      starPos[i * 3 + 1] = Math.abs(u) * 420;
      starPos[i * 3 + 2] = Math.sin(t) * r * 420;
      const bright = rnd();
      starSize[i] = 1.0 + bright * bright * bright * 2.9;
      starPhase[i] = rnd();
      const tint =
        rnd() < 0.78
          ? STAR_TINTS[0]
          : STAR_TINTS[1 + Math.floor(rnd() * (STAR_TINTS.length - 1))];
      const k = 0.55 + rnd() * 0.45;
      starColor[i * 3] = tint[0] * k;
      starColor[i * 3 + 1] = tint[1] * k;
      starColor[i * 3 + 2] = tint[2] * k;
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute("aSize", new THREE.BufferAttribute(starSize, 1));
    starGeo.setAttribute("aPhase", new THREE.BufferAttribute(starPhase, 1));
    starGeo.setAttribute("aColor", new THREE.BufferAttribute(starColor, 3));
    this.starMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.stars.renderOrder = -9;
    this.stars.frustumCulled = false;
    this.group.add(this.stars);

    // --- Clima (lluvia/nieve) partículas simples ---
    this.weatherGroup = new THREE.Group();
    this.group.add(this.weatherGroup);
    this._weatherKind = "clear";
    this._weatherGeo = null;
    this._weatherMat = null;
    this._weatherPoints = null;
    this._weatherPos = null;
    this._weatherVel = null;
    this._weatherCount = 0;
    this._lastWeatherTime = 0;

    // --- Nubes procedurales (textura de ruido tileable + shader de dos capas) ---
    const noiseData = generateCloudNoise(256);
    const noiseTex = new THREE.DataTexture(
      noiseData,
      256,
      256,
      THREE.RGBAFormat,
    );
    noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
    noiseTex.magFilter = THREE.LinearFilter;
    noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
    noiseTex.generateMipmaps = true;
    noiseTex.colorSpace = THREE.NoColorSpace;
    noiseTex.needsUpdate = true;
    this.cloudNoise = noiseTex;

    this.cloudMat = new THREE.ShaderMaterial({
      uniforms: {
        uNoise: { value: noiseTex },
        uTime: { value: 0 },
        uCover: { value: 0.5 },
        uCloudY: { value: 112 },
        uCamPos: { value: new THREE.Vector3() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uLitColor: { value: new THREE.Color("#fffaf2") },
        uShadeColor: { value: new THREE.Color("#8ea8d4") },
        uWarmColor: { value: new THREE.Color("#fff2dc") },
        uHorizonColor: { value: new THREE.Color("#bfe2ff") },
      },
      vertexShader: CLOUD_VERT,
      fragmentShader: CLOUD_FRAG,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: false,
      blending: THREE.NormalBlending,
    });
    this.cloudMesh = new THREE.Mesh(
      new THREE.SphereGeometry(438, 32, 20),
      this.cloudMat,
    );
    this.cloudMesh.renderOrder = -7;
    this.cloudMesh.frustumCulled = false;
    this.group.add(this.cloudMesh);
    this.clouds = this.cloudMesh;
    this.cloudBase = 112;

    // Estado
    this.time = 0;
    this.daylight = 1;
    this.dayT = 1;
    this.sunset = 0;
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.fogColor = new THREE.Color();
    this.zenith = new THREE.Color();
    this.horizon = new THREE.Color();
    this.mid = new THREE.Color();
    this.lightColor = new THREE.Color(1, 1, 1);
    this.sunColor = new THREE.Color("#fff3cf");
    this.sunStrength = 1;
    this.moonColor = new THREE.Color("#8ea8ff");
    this.moonStrength = 0;
    this.sunFogColor = new THREE.Color("#cfe4ff");
    this.sunFogStrength = 0.12;
    this.nightAmbient = new THREE.Color("#3a486e");
    this._haloColor = new THREE.Color();
    this._sunHaloBase = new THREE.Color("#ffe8b0");
    this._underwater = false;
    this._state = skyState(0, DAY_LENGTH);
    this.ending = false;
    this.weather = "clear";
    this.weatherStrength = 0;
    this.lightning = 0;
    this._lightningCd = 8;
    // Colores cacheados para el final (evita allocs por frame).
    this._endZenith = new THREE.Color("#7a5a8a");
    this._endHorizon = new THREE.Color("#f0b07a");
    this._endMid = new THREE.Color("#c98ab0");
    this._endFog = new THREE.Color("#d8a0a8");
    this._endLight = new THREE.Color("#ffd8c0");
    this._endSun = new THREE.Color("#ffccaa");
    this._endSunFog = new THREE.Color("#f0b090");
    this._snowFog = new THREE.Color("#d7deea");
    this._snowHorizon = new THREE.Color("#cfd8ea");

    // Cache de cálculo caro (skyState + clima por día) para reducir trabajo por frame.
    this._lastSkyCalc = -Infinity;
    this._lastDay = -1;
    this._prefTick = 0;
    this._prefReduced = false;
    this._prefNoFlash = false;
    this._weatherStep = 0;
  }

  _refreshPrefs() {
    if (typeof document === "undefined") {
      this._prefReduced = false;
      this._prefNoFlash = false;
      return;
    }
    const cl = document.body?.classList;
    this._prefReduced = !!cl?.contains("reduced-motion");
    this._prefNoFlash = !!(
      cl?.contains("photosensitive") || cl?.contains("reduced-motion")
    );
  }

  /** Avanza el tiempo y actualiza uniformes del cielo. */
  update(cameraPos, time) {
    this.time = time;
    this._underwater = false;

    // Preferencias (DOM) refrescadas de forma barata.
    if (this._prefTick++ % 60 === 0) this._refreshPrefs();

    // Clima determinista suave (sin assets), cacheado por día.
    const day = Math.floor(time / DAY_LENGTH);
    if (day !== this._lastDay) {
      this._lastDay = day;
      const wr = (((Math.sin(day * 127.1 + 311.7) * 43758.5453) % 1) + 1) % 1;
      this.weather =
        wr < 0.18 ? "rain" : wr < 0.3 ? "fog" : wr < 0.38 ? "snow" : "clear";
      this.weatherStrength =
        this.weather === "clear"
          ? 0
          : 0.6 + 0.4 * ((((Math.sin(day * 91.7) * 10000) % 1) + 1) % 1);
      if (this.weather !== "rain") this._lightningCd = 8;
    }

    // skyState() mezcla muchas cadenas de color: se recalcula a paso grueso.
    // Se recalcula también ante relámpago/ending para conservar la animación.
    const forceState =
      this.ending ||
      this.lightning > 0.01 ||
      Math.abs(time - this._lastSkyCalc) >= 0.5 ||
      this._lastSkyCalc === -Infinity;
    if (forceState) {
      this._state = skyState(time, DAY_LENGTH);
      this._lastSkyCalc = time;
    }
    const st = this._state;
    this.dayT = st.dayT;
    this.daylight = st.daylight;
    this.sunset = st.sunset;

    // Base desde el estado cacheado (sin recomputar skyState cada frame).
    this.sunDir.set(st.sunDir[0], st.sunDir[1], st.sunDir[2]);
    this.zenith.set(st.zenith);
    this.horizon.set(st.horizon);
    this.mid.set(st.mid);
    this.fogColor.set(st.fog);
    this.lightColor.set(st.lightColor);
    this.sunColor.set(st.sunColor);
    this.sunStrength = st.sunStrength;
    this.moonColor.set(st.moonColor);
    this.moonStrength = st.moonStrength;
    this.sunFogColor.set(st.sunFogColor);
    this.sunFogStrength = st.sunFogStrength;
    this.nightAmbient.set(st.nightAmbient);

    const noFlash = this._prefNoFlash;
    if (!this.ending && this.weather === "rain" && !noFlash) {
      this._lightningCd -= 0.016;
      if (this._lightningCd <= 0 && Math.random() < 0.01) {
        this.lightning = 1;
        this._lightningCd = 8 + Math.random() * 10;
      }
    } else {
      this.lightning = Math.max(0, this.lightning - 0.05);
      if (this.weather !== "rain") this._lightningCd = 8;
    }
    this.lightning = Math.max(0, this.lightning - 0.02);
    if (this.lightning > 0.01) {
      const l = this.lightning * 0.35;
      this.fogColor.lerp(this._snowFog, l);
      this.horizon.lerp(this._snowFog, l);
      this.lightColor.lerp(this._snowFog, l);
      this.sunStrength += l * 0.4;
    }

    if (!this.ending && this.weather !== "clear") {
      const k = 0.15 * (this.weatherStrength || 0);
      if (this.weather === "rain") {
        this.fogColor.lerp(this.mid, 0.25 + k);
        this.horizon.lerp(this.mid, 0.2 + k);
        this.sunStrength *= 0.7;
      } else if (this.weather === "fog") {
        this.fogColor.lerp(this.horizon, 0.35 + k);
        this.horizon.lerp(this.zenith, 0.1);
        this.sunStrength *= 0.85;
      } else if (this.weather === "snow") {
        this.fogColor.lerp(this._snowFog, 0.25 + k);
        this.horizon.lerp(this._snowHorizon, 0.25 + k);
        this.sunStrength *= 0.8;
      }
    }

    if (this.ending) {
      // Final canónico: cielo cálido y violeta permanente.
      this.zenith.lerp(this._endZenith, 0.65);
      this.horizon.lerp(this._endHorizon, 0.7);
      this.mid.lerp(this._endMid, 0.65);
      this.fogColor.lerp(this._endFog, 0.6);
      this.lightColor.lerp(this._endLight, 0.55);
      this.sunColor.lerp(this._endSun, 0.5);
      this.sunFogColor.lerp(this._endSunFog, 0.6);
    }

    // Domo
    const du = this.domeMat.uniforms;
    du.uZenith.value.copy(this.zenith);
    du.uMid.value.copy(this.mid);
    du.uHorizon.value.copy(this.horizon);
    du.uBottom.value.set(st.bottom);
    du.uSunDir.value.copy(this.sunDir);
    du.uSunGlow.value.set(st.sunGlow).multiplyScalar(st.sunGlowStrength);
    du.uTwilight.value.set(st.twilightGlow);

    // Posiciones relativas a la cámara
    this.dome.position.copy(cameraPos);
    const sunDist = 380;
    this.sun.position.copy(cameraPos).addScaledVector(this.sunDir, sunDist);
    this.sun.lookAt(cameraPos);
    this.sun.visible = st.sunVisible;
    this.sun.material.opacity = st.sunOpacity;
    this.sun.material.color.set(st.sunDisc);
    this.sunHalo.position.copy(this.sun.position);
    this.sunHalo.lookAt(cameraPos);
    this.sunHalo.visible = st.sunVisible;
    this.sunHalo.material.opacity = st.sunHaloOpacity;
    this.sunHalo.material.color
      .copy(this._sunHaloBase)
      .lerp(this._haloColor.set(st.sunFogColor), st.sunset * 0.8);

    this.moon.position.copy(cameraPos).addScaledVector(this.sunDir, -sunDist);
    this.moon.lookAt(cameraPos);
    this.moon.visible = st.moonVisible;
    // Fase lunar simple (8 días) para clima/noches más vivas.
    const phase = ((day % 8) + 8) % 8;
    const fullness = 1 - Math.abs(phase - 4) / 4; // 0 nueva, 1 llena
    this.moon.material.opacity = st.moonOpacity * (0.35 + 0.65 * fullness);
    this.moon.material.color.set(st.moonDisc);
    this.moon.scale.setScalar(0.75 + 0.25 * fullness);
    this.moonHalo.position.copy(this.moon.position);
    this.moonHalo.lookAt(cameraPos);
    this.moonHalo.visible = st.moonVisible;
    this.moonHalo.material.opacity =
      st.moonHaloOpacity * (0.3 + 0.7 * fullness);

    this.stars.position.copy(cameraPos);
    this.starMat.uniforms.uTime.value = time;
    this.starMat.uniforms.uOpacity.value = st.starsOpacity;
    this.stars.rotation.y = st.angle * 0.15;
    this.stars.visible = st.starsOpacity > 0.01;

    // Nubes procedurales
    this.cloudMesh.position.copy(cameraPos);
    const cu = this.cloudMat.uniforms;
    cu.uTime.value = time;
    cu.uCover.value = st.cloudCover;
    cu.uCloudY.value = this.cloudBase;
    cu.uCamPos.value.copy(cameraPos);
    cu.uSunDir.value.copy(this.sunDir);
    cu.uHorizonColor.value.copy(this.horizon);
    cu.uWarmColor.value.set(st.cloudWarm);
    cu.uLitColor.value.set(st.cloudLit);
    cu.uShadeColor.value.set(st.cloudShade);
    this.cloudMesh.visible = true;

    this._updateWeather(cameraPos, time);
  }

  /** Las nubes siguen al nivel de nubes del mundo actual. */
  setCloudHeight(y) {
    this.cloudBase = y;
    this.cloudMat.uniforms.uCloudY.value = y;
  }

  _ensureWeather(kind) {
    if (this._weatherKind === kind && this._weatherPoints) return;
    this._weatherKind = kind;
    if (this._weatherPoints) {
      this.weatherGroup.remove(this._weatherPoints);
      this._weatherGeo?.dispose?.();
      this._weatherMat?.dispose?.();
      this._weatherPoints = null;
    }
    if (kind === "clear" || kind === "fog") {
      this._weatherCount = 0;
      return;
    }
    const count = kind === "rain" ? 450 : 260;
    this._weatherCount = count;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 48;
      pos[i * 3 + 1] = Math.random() * 28;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 48;
      vel[i] =
        kind === "rain" ? 10 + Math.random() * 8 : 1.2 + Math.random() * 1.2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: kind === "rain" ? 0x9bb7d6 : 0xf2f6ff,
      size: kind === "rain" ? 0.08 : 0.12,
      transparent: true,
      opacity: kind === "rain" ? 0.55 : 0.75,
      depthWrite: false,
      fog: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this._weatherGeo = geo;
    this._weatherMat = mat;
    this._weatherPos = pos;
    this._weatherVel = vel;
    this._weatherPoints = points;
    this.weatherGroup.add(points);
  }

  _updateWeather(cameraPos, time) {
    const kind = this._underwater ? "clear" : this.weather || "clear";
    this._ensureWeather(kind);
    this._lastWeatherTime = time;
    if (!this._weatherPoints || !this._weatherPos) return;
    const reduce = this._prefReduced;
    const speedMul = kind === "rain" ? 1 : 0.35;
    const pos = this._weatherPos;
    const vel = this._weatherVel;
    const count = this._weatherCount;
    const fall = 0.016 * speedMul * (reduce ? 0.4 : 2.2);
    // Deriva por frame (2 trigonométricas totales) con ligera variación por partícula.
    const wind = kind === "rain" ? 0.01 : 0.003;
    const wx = reduce ? 0 : Math.sin(time * 0.5) * wind;
    const wz = reduce ? 0 : Math.cos(time * 0.4) * wind * 0.5;
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      let y = pos[i3 + 1] - vel[i] * fall;
      if (y < -2) {
        y = 24 + Math.random() * 4;
        pos[i3] = (Math.random() - 0.5) * 48;
        pos[i3 + 2] = (Math.random() - 0.5) * 48;
      } else if (!reduce) {
        // Variación barata para evitar deriva en bloque (sin trig por partícula).
        const f = 0.75 + (i % 7) * 0.08;
        pos[i3] += wx * f;
        pos[i3 + 2] += wz * (1.45 - f);
      }
      pos[i3 + 1] = y;
    }
    this._weatherGeo.attributes.position.needsUpdate = true;
    this.weatherGroup.position.set(cameraPos.x, cameraPos.y, cameraPos.z);
  }

  setUnderwaterColor(fogColor) {
    this._underwater = true;
    const du = this.domeMat.uniforms;
    du.uZenith.value.copy(fogColor);
    du.uMid.value.copy(fogColor);
    du.uHorizon.value.copy(fogColor);
    du.uBottom.value.copy(fogColor);
    du.uSunGlow.value.setRGB(0, 0, 0);
    du.uTwilight.value.setRGB(0, 0, 0);
    this.fogColor.copy(fogColor);
    this.sun.visible = false;
    this.sunHalo.visible = false;
    this.moon.visible = false;
    this.moonHalo.visible = false;
    this.stars.visible = false;
    this.cloudMesh.visible = false;
  }
}
