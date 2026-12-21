// Materiales Three.js para los chunks (ShaderMaterial) y textura del atlas.
import * as THREE from "three";

export function createAtlasTexture(atlasCanvas) {
  const tex = new THREE.CanvasTexture(atlasCanvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const VERT = /* glsl */ `
  attribute vec3 aLight;
  attribute vec3 aTint;
  attribute vec3 aNormal;
  attribute vec4 aTile;
  varying vec2 vUv;
  varying vec4 vTile;
  varying vec3 vLight;
  varying vec3 vTint;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vFogDepth;
  uniform float uTime;
  uniform float uWave;
  void main() {
    vUv = uv;
    vTile = aTile;
    vLight = aLight;
    vTint = aTint;
    vNormal = aNormal;
    vec3 pos = position;
    if (uWave > 0.0) {
      pos.y += sin(pos.x * 0.8 + pos.z * 0.65 + uTime * 1.9) * 0.035;
    }
    vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vFogDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uDay;
  uniform float uTime;
  uniform vec3 uSkyColor;
  uniform vec3 uFogColor;
  uniform vec3 uSunFogColor;
  uniform float uSunFogStrength;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunStrength;
  uniform vec3 uMoonColor;
  uniform float uMoonStrength;
  uniform vec3 uNightAmbient;
  uniform float uAlphaTest;
  uniform float uOpacity;
  uniform float uWaterTint;
  uniform float uHeld;
  uniform vec3 uHeldPos;
  varying vec2 vUv;
  varying vec4 vTile;
  varying vec3 vLight;
  varying vec3 vTint;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vFogDepth;

  void main() {
    // vUv = coords locales de repetición (greedy meshing). vTile = rect atlas.
    vec2 local = fract(vUv);
    vec2 atlasUv = mix(vTile.xy, vTile.zw, local);
    vec4 tex = texture2D(uAtlas, atlasUv);
    if (tex.a < uAlphaTest) discard;

    float sky = clamp(vLight.x, 0.0, 1.0);
    float blk = clamp(vLight.y, 0.0, 1.0);
    float shade = vLight.z;
    vec3 N = normalize(vNormal);
    vec3 sunDir = normalize(uSunDir);

    float skyCurve = pow(sky, 1.4) * uDay;
    float blkCurve = pow(blk, 0.95);

    // Luz de bloque: parpadeo sutil y tono que pasa de ámbar profundo a
    // blanco cálido según la intensidad (antorcha vs. farol/lava cercana).
    float flick =
      0.94 +
      0.06 * sin(uTime * 6.1 + vWorldPos.x * 2.1 + vWorldPos.z * 1.7 + vWorldPos.y * 1.3);
    vec3 blockCol = vec3(1.0, 0.68 + 0.14 * blk, 0.38 + 0.14 * blk);
    vec3 lightCol =
      uSkyColor * skyCurve + blockCol * blkCurve * flick * 0.94;

    // Sol/moon direccionales sobre las normales del voxel: dan volumen a las
    // caras y tiñen amanecer/atardecer sin perder el aspecto de bloques.
    float sunNdl = max(dot(N, sunDir), 0.0);
    float moonNdl = max(dot(N, -sunDir), 0.0);
    vec3 direct =
      uSunColor * uSunStrength * sunNdl * sky * 0.34 +
      uMoonColor * uMoonStrength * moonNdl * sky * 0.14;
    lightCol += direct;

    // Ambiente mínimo: la oscuridad sigue siendo peligrosa, pero no negra
    // plana; de noche toma un matiz azulado frío.
    vec3 ambient =
      vec3(0.026, 0.032, 0.05) +
      uNightAmbient * 0.22 * (1.0 - uDay) +
      uSkyColor * 0.014;
    lightCol = max(lightCol, ambient);

    // Luz portátil (antorcha/farol en mano): halo cálido con parpadeo orgánico.
    if (uHeld > 0.0) {
      float d = length(vWorldPos - uHeldPos);
      float att = clamp(1.0 - d / 8.2, 0.0, 1.0);
      att = att * att * (3.0 - 2.0 * att);
      float heldFlick =
        0.9 + 0.07 * sin(uTime * 8.6 + sin(uTime * 5.1)) + 0.03 * sin(uTime * 19.0);
      lightCol += vec3(1.0, 0.72, 0.38) * att * uHeld * heldFlick * 0.96;
    }

    vec3 col = tex.rgb * vTint;
    if (uWaterTint > 0.5) {
      // Agua: tinte profundo, cáusticas procedurales y destello solar.
      float c1 = sin(vWorldPos.x * 1.6 + uTime * 1.1) *
        sin(vWorldPos.z * 1.3 - uTime * 0.9);
      float c2 = sin((vWorldPos.x + vWorldPos.z) * 0.9 + uTime * 1.7);
      float caustic = smoothstep(0.35, 1.35, c1 + c2 * 0.5);
      vec3 deep = vec3(0.07, 0.28, 0.62);
      col = mix(col, deep, 0.38);
      col += vec3(0.16, 0.34, 0.4) * caustic * (0.18 + 0.22 * skyCurve);
    }
    vec3 lit = col * lightCol * shade;

    if (uWaterTint > 0.5) {
      vec3 V = normalize(cameraPosition - vWorldPos);
      vec3 H = normalize(sunDir + V);
      float spec = pow(max(dot(N, H), 0.0), 64.0);
      lit += uSunColor * uSunStrength * spec * 0.55 * sky;
      lit += uMoonColor * uMoonStrength * spec * 0.22 * sky;
    }

    // Niebla: se tiñe hacia el sol en el horizonte (atardecer/amanecer).
    vec3 viewDir = normalize(vWorldPos - cameraPosition);
    float sunFog =
      pow(max(dot(viewDir, sunDir), 0.0), 5.0) * uSunFogStrength;
    vec3 fogCol = mix(uFogColor, uSunFogColor, sunFog);
    float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
    lit = mix(lit, fogCol, fogFactor);

    gl_FragColor = vec4(lit, tex.a * uOpacity);
  }
`;

export function createChunkMaterials(atlasTexture) {
  const shared = {
    uAtlas: { value: atlasTexture },
    uDay: { value: 1.0 },
    uTime: { value: 0.0 },
    uSkyColor: { value: new THREE.Color(1, 1, 1) },
    uFogColor: { value: new THREE.Color(0.7, 0.82, 1.0) },
    uSunFogColor: { value: new THREE.Color(0.7, 0.82, 1.0) },
    uSunFogStrength: { value: 0.12 },
    uFogNear: { value: 60.0 },
    uFogFar: { value: 110.0 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color(1, 0.95, 0.82) },
    uSunStrength: { value: 1.0 },
    uMoonColor: { value: new THREE.Color(0.56, 0.66, 1.0) },
    uMoonStrength: { value: 0.0 },
    uNightAmbient: { value: new THREE.Color(0.23, 0.28, 0.47) },
    uHeld: { value: 0.0 },
    uHeldPos: { value: new THREE.Vector3() },
  };

  const solid = new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uAlphaTest: { value: 0.5 },
      uOpacity: { value: 1.0 },
      uWave: { value: 0.0 },
      uWaterTint: { value: 0.0 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.FrontSide,
    transparent: false,
    depthTest: true,
    depthWrite: true,
  });

  const water = new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uAlphaTest: { value: 0.02 },
      uOpacity: { value: 0.72 },
      uWave: { value: 1.0 },
      uWaterTint: { value: 1.0 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.DoubleSide,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });

  return { solid, water };
}
