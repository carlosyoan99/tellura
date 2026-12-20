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
  varying vec2 vUv;
  varying vec3 vLight;
  varying vec3 vTint;
  varying vec3 vWorldPos;
  varying float vFogDepth;
  uniform float uTime;
  uniform float uWave;
  void main() {
    vUv = uv;
    vLight = aLight;
    vTint = aTint;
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
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uAlphaTest;
  uniform float uOpacity;
  uniform float uWaterTint;
  uniform float uHeld;
  uniform vec3 uHeldPos;
  varying vec2 vUv;
  varying vec3 vLight;
  varying vec3 vTint;
  varying vec3 vWorldPos;
  varying float vFogDepth;

  void main() {
    vec4 tex = texture2D(uAtlas, vUv);
    if (tex.a < uAlphaTest) discard;

    float sky = clamp(vLight.x, 0.0, 1.0);
    float blk = clamp(vLight.y, 0.0, 1.0);
    float shade = vLight.z;

    float skyCurve = pow(sky, 1.45) * uDay;
    float blkCurve = pow(blk, 1.1);

    vec3 dayCol = vec3(1.0, 0.985, 0.94);
    vec3 nightCol = vec3(0.42, 0.54, 0.86);
    vec3 skyCol = mix(nightCol, dayCol, clamp(uDay, 0.0, 1.0));
    vec3 blkCol = vec3(1.0, 0.78, 0.48);

    vec3 lightCol = skyCol * skyCurve + blkCol * blkCurve * 0.92;
    // Ambiente mínimo: la oscuridad sigue siendo peligrosa, pero no negra plana.
    lightCol = max(lightCol, vec3(0.028, 0.03, 0.04));

    // Luz portátil (antorcha/farol en mano): halo cálido con parpadeo suave.
    if (uHeld > 0.0) {
      float d = length(vWorldPos - uHeldPos);
      float att = clamp(1.0 - d / 7.5, 0.0, 1.0);
      att *= att;
      float flick = 0.88 + 0.12 * sin(uTime * 9.0 + sin(uTime * 5.3));
      lightCol += vec3(1.0, 0.74, 0.42) * att * uHeld * flick;
    }

    vec3 col = tex.rgb * vTint;
    if (uWaterTint > 0.5) col = mix(col, vec3(0.12, 0.36, 0.75), 0.45);
    vec3 lit = col * lightCol * shade;

    float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
    lit = mix(lit, uFogColor, fogFactor);

    gl_FragColor = vec4(lit, tex.a * uOpacity);
  }
`;

export function createChunkMaterials(atlasTexture) {
  const shared = {
    uAtlas: { value: atlasTexture },
    uDay: { value: 1.0 },
    uTime: { value: 0.0 },
    uFogColor: { value: new THREE.Color(0.7, 0.82, 1.0) },
    uFogNear: { value: 60.0 },
    uFogFar: { value: 110.0 },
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
      uOpacity: { value: 0.68 },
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
