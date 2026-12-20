// Cielo dinámico: domo con gradiente, sol/luna con halo, estrellas titilantes y
// nubes procedurales en dos capas con deriva y luz de atardecer.
// El ciclo día/noche se controla con `time` (0..DAY_LENGTH).
import * as THREE from "three";
import { DAY_LENGTH } from "../config.js";
import { clamp, smoothstep, lerp, mulberry32 } from "../core/MathUtils.js";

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
  g.addColorStop(0.22, "rgba(255,255,255,0.62)");
  g.addColorStop(0.5, "rgba(255,255,255,0.16)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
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
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uSunDir;
  uniform vec3 uSunGlow;
  varying vec3 vDir;
  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.6, h));
    col = mix(uBottom, col, smoothstep(-0.14, 0.02, h));
    float sd = max(dot(dir, normalize(uSunDir)), 0.0);
    col += uSunGlow * (pow(sd, 10.0) * 0.45 + pow(sd, 42.0) * 0.35);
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

// Nubes procedurales proyectadas en un plano a la altura del techo de nubes.
// Dos capas (cuerpo y jirones) con iluminación direccional hacia el sol.
const CLOUD_FRAG = /* glsl */ `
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

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float fbm4(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.03 + vec2(13.7, 7.1);
      a *= 0.5;
    }
    return v;
  }
  float fbm3(vec2 p) {
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.07 + vec2(9.2, 4.6);
      a *= 0.5;
    }
    return v;
  }
  float density(vec2 p) {
    float base = fbm4(p * 0.0062) * 0.74 + fbm3(p * 0.014 + vec2(4.1, 8.3)) * 0.26;
    // Realza cúmulos suaves sin perder el look procedural.
    return smoothstep(0.18, 0.92, base);
  }

  void main() {
    vec3 dir = normalize(vDir);
    if (dir.y <= 0.0) {
      gl_FragColor = vec4(0.0);
      return;
    }
    float height = max(uCloudY - uCamPos.y, 8.0);
    vec2 sunXZ = normalize(uSunDir.xz + vec2(0.0001));

    // Capa principal
    float t1 = height / max(dir.y, 0.035);
    vec2 p1 = uCamPos.xz + dir.xz * t1;
    vec2 wind1 = vec2(uTime * 0.36, uTime * 0.15);
    float d1 = density(p1 + wind1);
    float s1 = vnoise((p1 + wind1 + sunXZ * 28.0) * 0.011);
    float lit1 = clamp(0.46 + (d1 - s1 * 0.68) * 2.4, 0.0, 1.0);
    float a1 = smoothstep(uCover - 0.02, uCover + 0.24, d1);

    // Capa alta de jirones, más rápida y fina
    float t2 = (height + 26.0) / max(dir.y, 0.035);
    vec2 p2 = uCamPos.xz + dir.xz * t2;
    vec2 wind2 = vec2(-uTime * 0.52 + 37.0, uTime * 0.22 - 11.0);
    float d2 = fbm3((p2 + wind2) * 0.0092);
    float a2 = smoothstep(uCover + 0.1, uCover + 0.36, d2) * 0.62;

    vec3 c1 = mix(uShadeColor, uLitColor, lit1);
    vec3 c2 = mix(uShadeColor, uLitColor, clamp(lit1 * 0.62 + 0.28, 0.0, 1.0));
    float w2 = a2 / max(a1 + a2, 0.001);
    vec3 col = mix(c1, c2, w2);

    // Borde plateado hacia el sol y brillo interno suave.
    float sunFacing = pow(max(dot(dir, normalize(uSunDir)), 0.0), 5.0);
    col += uWarmColor * sunFacing * (0.26 + 0.34 * lit1);
    col += uLitColor * smoothstep(0.55, 0.95, d1) * 0.05;

    float alpha = clamp(max(a1, a1 * 0.85 + a2), 0.0, 1.0);
    alpha *= smoothstep(0.0, 0.08, dir.y);
    alpha *= mix(1.0, 0.52, smoothstep(0.3, 0.03, dir.y));
    // A mucha distancia las nubes se funden con el horizonte
    col = mix(col, uHorizonColor, smoothstep(0.22, 0.0, dir.y) * 0.6);
    gl_FragColor = vec4(col, alpha);
  }
`;

const STAR_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  varying float vTwinkle;
  void main() {
    vTwinkle = 0.55 + 0.45 * sin(uTime * 1.7 + aPhase * 12.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (0.85 + 0.35 * vTwinkle);
  }
`;

const STAR_FRAG = /* glsl */ `
  uniform float uOpacity;
  varying float vTwinkle;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float d = length(q);
    float core = smoothstep(0.5, 0.04, d);
    float a = core * uOpacity * (0.45 + 0.55 * vTwinkle);
    gl_FragColor = vec4(vec3(0.86, 0.92, 1.0) * a, a);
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
        uZenith: { value: C("#4a7fe0") },
        uHorizon: { value: C("#c4e0ff") },
        uBottom: { value: C("#1b2a4a") },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunGlow: { value: new THREE.Color(0, 0, 0) },
      },
      vertexShader: DOME_VERT,
      fragmentShader: DOME_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(450, 24, 16),
      this.domeMat,
    );
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.group.add(this.dome);

    // --- Sol y luna (disco + halo) ---
    this.sun = new THREE.Mesh(
      new THREE.CircleGeometry(24, 24),
      new THREE.MeshBasicMaterial({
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
      new THREE.PlaneGeometry(170, 170),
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
      new THREE.CircleGeometry(19, 20),
      new THREE.MeshBasicMaterial({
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
      new THREE.PlaneGeometry(100, 100),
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
    const STAR_COUNT = 650;
    const starPos = new Float32Array(STAR_COUNT * 3);
    const starSize = new Float32Array(STAR_COUNT);
    const starPhase = new Float32Array(STAR_COUNT);
    const rnd = mulberry32(4242);
    for (let i = 0; i < STAR_COUNT; i++) {
      const u = rnd() * 2 - 1;
      const t = rnd() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      starPos[i * 3] = Math.cos(t) * r * 420;
      starPos[i * 3 + 1] = Math.abs(u) * 420;
      starPos[i * 3 + 2] = Math.sin(t) * r * 420;
      starSize[i] = 1.1 + rnd() * rnd() * 2.4;
      starPhase[i] = rnd();
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute("aSize", new THREE.BufferAttribute(starSize, 1));
    starGeo.setAttribute("aPhase", new THREE.BufferAttribute(starPhase, 1));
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

    // --- Nubes procedurales (dos capas en shader) ---
    this.cloudMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCover: { value: 0.5 },
        uCloudY: { value: 112 },
        uCamPos: { value: new THREE.Vector3() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uLitColor: { value: new THREE.Color("#ffffff") },
        uShadeColor: { value: new THREE.Color("#9db4d6") },
        uWarmColor: { value: new THREE.Color(0, 0, 0) },
        uHorizonColor: { value: new THREE.Color("#c4e0ff") },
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
    this.dayT = 0;
    this.sunset = 0;
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.fogColor = new THREE.Color();
    this.zenith = new THREE.Color();
    this.horizon = new THREE.Color();
    this.lightColor = new THREE.Color(1, 1, 1);
    this._underwater = false;

    // Paletas
    this._dayZ = C("#3a72dc");
    this._dayH = C("#b6dcff");
    this._nightZ = C("#040714");
    this._nightH = C("#0a1226");
    this._sunsetH = C("#ff9552");
    this._sunsetZ = C("#4a4890");
    this._dayLight = C("#fffaf0");
    this._nightLight = C("#7288d8");
    this._sunsetLight = C("#ffb066");
    this._dayLit = C("#fffaf2");
    this._nightLit = C("#3a466c");
    this._sunsetLit = C("#ffc08e");
    this._dayShade = C("#8fa6ce");
    this._nightShade = C("#111a2e");
    this._sunsetShade = C("#6a4f84");
  }

  /** Avanza el tiempo y actualiza uniformes del cielo. */
  update(cameraPos, time) {
    this.time = time;
    this._underwater = false;
    const frac = (time / DAY_LENGTH) % 1;
    const angle = frac * Math.PI * 2; // 0 = amanecer, PI/2 = mediodía
    const elev = Math.sin(angle);
    const dayT = smoothstep(clamp((elev + 0.12) / 0.35, 0, 1));
    this.dayT = dayT;
    this.daylight = lerp(0.2, 1.0, dayT);

    // Dirección del sol (sale por +X, se pone por -X)
    this.sunDir.set(Math.cos(angle), Math.sin(angle), 0.28).normalize();

    // Colores del cielo y del atardecer
    const sunset = Math.exp(-Math.pow(elev / 0.22, 2));
    this.sunset = sunset;
    this.zenith.copy(this._nightZ).lerp(this._dayZ, dayT);
    this.zenith.lerp(this._sunsetZ, sunset * 0.45 * (1 - dayT * 0.3));
    this.horizon.copy(this._nightH).lerp(this._dayH, dayT);
    this.horizon.lerp(this._sunsetH, sunset * 0.75);
    this.fogColor.copy(this.horizon).lerp(this.zenith, 0.25);

    // Color de la luz del cielo que reciben los chunks
    this.lightColor.copy(this._nightLight).lerp(this._dayLight, dayT);
    this.lightColor.lerp(this._sunsetLight, sunset * (1 - dayT * 0.25));

    // Domo
    const du = this.domeMat.uniforms;
    du.uZenith.value.copy(this.zenith);
    du.uHorizon.value.copy(this.horizon);
    du.uBottom.value.copy(this.horizon).multiplyScalar(0.35);
    du.uSunDir.value.copy(this.sunDir);
    du.uSunGlow.value
      .copy(this._sunsetLight)
      .multiplyScalar(sunset * 0.85 + 0.12);

    // Posiciones relativas a la cámara
    this.dome.position.copy(cameraPos);
    const sunDist = 380;
    this.sun.position.copy(cameraPos).addScaledVector(this.sunDir, sunDist);
    this.sun.lookAt(cameraPos);
    const sunVis = elev > -0.2;
    this.sun.visible = sunVis;
    this.sun.material.opacity = clamp((elev + 0.15) / 0.2, 0, 1);
    this.sun.material.color.copy(C("#ffd27a")).lerp(C("#ff8442"), sunset);
    this.sunHalo.position.copy(this.sun.position);
    this.sunHalo.lookAt(cameraPos);
    this.sunHalo.visible = sunVis;
    this.sunHalo.material.opacity =
      clamp((elev + 0.25) / 0.35, 0, 1) * (0.55 + 0.4 * sunset);
    this.sunHalo.material.color
      .copy(C("#ffe8b0"))
      .lerp(C("#ff8a4c"), sunset * 0.8);

    this.moon.position.copy(cameraPos).addScaledVector(this.sunDir, -sunDist);
    this.moon.lookAt(cameraPos);
    const moonVis = elev < 0.2;
    this.moon.visible = moonVis;
    this.moon.material.opacity = clamp((-elev + 0.15) / 0.2, 0, 1);
    this.moonHalo.position.copy(this.moon.position);
    this.moonHalo.lookAt(cameraPos);
    this.moonHalo.visible = moonVis;
    this.moonHalo.material.opacity = clamp((-elev + 0.2) / 0.3, 0, 1) * 0.55;

    this.stars.position.copy(cameraPos);
    this.starMat.uniforms.uTime.value = time;
    this.starMat.uniforms.uOpacity.value = clamp(1 - dayT * 1.55, 0, 1);
    this.stars.rotation.y = angle * 0.15;
    this.stars.visible = this.starMat.uniforms.uOpacity.value > 0.01;

    // Nubes procedurales
    this.cloudMesh.position.copy(cameraPos);
    const cu = this.cloudMat.uniforms;
    const cover =
      0.5 +
      0.055 * Math.sin(time * 0.008) +
      0.03 * Math.sin(time * 0.021 + 1.2);
    cu.uTime.value = time;
    cu.uCover.value = clamp(cover, 0.42, 0.6);
    cu.uCloudY.value = this.cloudBase;
    cu.uCamPos.value.copy(cameraPos);
    cu.uSunDir.value.copy(this.sunDir);
    cu.uHorizonColor.value.copy(this.horizon);
    const warm = new THREE.Color()
      .copy(this._sunsetLight)
      .multiplyScalar(sunset * 1.15);
    cu.uWarmColor.value.copy(warm);
    cu.uLitColor.value
      .copy(this._nightLit)
      .lerp(this._dayLit, dayT)
      .lerp(this._sunsetLit, sunset * 0.8);
    cu.uShadeColor.value
      .copy(this._nightShade)
      .lerp(this._dayShade, dayT)
      .lerp(this._sunsetShade, sunset * 0.65);
    this.cloudMesh.visible = true;
  }

  /** Las nubes siguen al nivel de nubes del mundo actual. */
  setCloudHeight(y) {
    this.cloudBase = y;
    this.cloudMat.uniforms.uCloudY.value = y;
  }

  setUnderwaterColor(fogColor) {
    this._underwater = true;
    const du = this.domeMat.uniforms;
    du.uZenith.value.copy(fogColor);
    du.uHorizon.value.copy(fogColor);
    du.uBottom.value.copy(fogColor);
    du.uSunGlow.value.setRGB(0, 0, 0);
    this.fogColor.copy(fogColor);
    this.sun.visible = false;
    this.sunHalo.visible = false;
    this.moon.visible = false;
    this.moonHalo.visible = false;
    this.stars.visible = false;
    this.cloudMesh.visible = false;
  }
}
