// Cielo dinámico: domo con gradiente, sol, luna, estrellas y nubes cúbicas.
// El ciclo día/noche se controla con `time` (0..DAY_LENGTH).
import * as THREE from "three";
import { DAY_LENGTH } from "../config.js";
import { clamp, smoothstep, lerp, mulberry32 } from "../core/MathUtils.js";

const C = (hex) => new THREE.Color(hex);

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    // --- Domo ---
    this.domeMat = new THREE.ShaderMaterial({
      uniforms: {
        uZenith: { value: C("#4a7fe0") },
        uHorizon: { value: C("#c4e0ff") },
        uBottom: { value: C("#1b2a4a") },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uBottom;
        varying vec3 vDir;
        void main() {
          float h = normalize(vDir).y;
          vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.55, h));
          col = mix(uBottom, col, smoothstep(-0.12, 0.02, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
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

    // --- Sol y luna ---
    this.sun = new THREE.Mesh(
      new THREE.CircleGeometry(26, 24),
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

    this.moon = new THREE.Mesh(
      new THREE.CircleGeometry(20, 20),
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

    // --- Estrellas ---
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(600 * 3);
    const rnd = mulberry32(4242);
    for (let i = 0; i < 600; i++) {
      const u = rnd() * 2 - 1;
      const t = rnd() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      starPos[i * 3] = Math.cos(t) * r * 420;
      starPos[i * 3 + 1] = Math.abs(u) * 420;
      starPos[i * 3 + 2] = Math.sin(t) * r * 420;
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: "#ffffff",
      size: 2.0,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.stars.renderOrder = -9;
    this.stars.frustumCulled = false;
    this.group.add(this.stars);

    // --- Nubes cúbicas (InstancedMesh) ---
    const CELL = 12;
    const GRID = 34;
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.cloudMat = new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      fog: false,
    });
    const matrices = [];
    const tmp = new THREE.Object3D();
    // Niebla de nubes determinista en rejilla 34x34 celdas
    const cloudNoise = (cx, cz) => {
      const a = Math.sin(cx * 0.37 + 1.3) * Math.cos(cz * 0.31 - 0.7);
      const b = Math.sin((cx + cz) * 0.19 + 2.1) * 0.6;
      const c2 = Math.sin(cx * 0.11 - cz * 0.13 + 0.4) * 0.7;
      return a + b + c2;
    };
    const place = (x, y, z, sx, sy, sz) => {
      tmp.position.set(x, y, z);
      tmp.scale.set(sx, sy, sz);
      tmp.rotation.set(0, 0, 0);
      tmp.updateMatrix();
      matrices.push(tmp.matrix.clone());
    };
    for (let gz = 0; gz < GRID; gz++) {
      for (let gx = 0; gx < GRID; gx++) {
        const n = cloudNoise(gx, gz);
        if (n <= 0.35) continue;
        const x = (gx - GRID / 2) * CELL;
        const z = (gz - GRID / 2) * CELL;
        const puff = 1 + Math.max(0, n - 0.35) * 0.55;
        // cuerpo principal
        place(x, 0, z, CELL * puff, 3.2, CELL * puff);
        // capa superior más pequeña para volumen
        place(
          x + CELL * 0.08,
          2.2,
          z - CELL * 0.06,
          CELL * 0.72 * puff,
          2.2,
          CELL * 0.72 * puff,
        );
        // bulto lateral ocasional (determinista)
        if (n > 0.75) {
          place(
            x - CELL * 0.42,
            -0.3,
            z + CELL * 0.18,
            CELL * 0.55,
            2.0,
            CELL * 0.6,
          );
        }
      }
    }
    this.cloudMesh = new THREE.InstancedMesh(
      box,
      this.cloudMat,
      matrices.length,
    );
    for (let i = 0; i < matrices.length; i++)
      this.cloudMesh.setMatrixAt(i, matrices[i]);
    this.cloudMesh.instanceMatrix.needsUpdate = true;
    this.cloudMesh.frustumCulled = false;
    this.cloudMesh.renderOrder = -7;
    this.cloudWidth = GRID * CELL;
    this.clouds = new THREE.Group();
    this.clouds.add(this.cloudMesh);
    this.clouds.position.y = 112;
    this.cloudBase = 112;
    this.group.add(this.clouds);

    // Estado
    this.time = 0;
    this.daylight = 1;
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.fogColor = new THREE.Color();
    this.zenith = new THREE.Color();
    this.horizon = new THREE.Color();

    const dayZ = C("#3f74d8"),
      dayH = C("#b8dcff");
    const nightZ = C("#040714"),
      nightH = C("#0a1226");
    const sunsetH = C("#ff9a55"),
      sunsetZ = C("#4b4a8a");
    this._dayZ = dayZ;
    this._dayH = dayH;
    this._nightZ = nightZ;
    this._nightH = nightH;
    this._sunsetH = sunsetH;
    this._sunsetZ = sunsetZ;
  }

  /** Avanza el tiempo y actualiza uniformes del cielo. */
  update(cameraPos, time) {
    this.time = time;
    const frac = (time / DAY_LENGTH) % 1;
    const angle = frac * Math.PI * 2; // 0 = amanecer, PI/2 = mediodía
    const elev = Math.sin(angle);
    const dayT = smoothstep(clamp((elev + 0.12) / 0.35, 0, 1));
    this.daylight = lerp(0.2, 1.0, dayT);

    // Dirección del sol (sale por +X, se pone por -X)
    this.sunDir.set(Math.cos(angle), Math.sin(angle), 0.28).normalize();

    // Colores
    const sunset = Math.exp(-Math.pow(elev / 0.22, 2));
    this.zenith.copy(this._nightZ).lerp(this._dayZ, dayT);
    this.zenith.lerp(this._sunsetZ, sunset * 0.45 * (1 - dayT * 0.3));
    this.horizon.copy(this._nightH).lerp(this._dayH, dayT);
    this.horizon.lerp(this._sunsetH, sunset * 0.75);
    this.fogColor.copy(this.horizon).lerp(this.zenith, 0.25);

    this.domeMat.uniforms.uZenith.value.copy(this.zenith);
    this.domeMat.uniforms.uHorizon.value.copy(this.horizon);
    this.domeMat.uniforms.uBottom.value.copy(this.horizon).multiplyScalar(0.35);

    // Posiciones relativas a la cámara
    this.dome.position.copy(cameraPos);
    const sunDist = 380;
    this.sun.position.copy(cameraPos).addScaledVector(this.sunDir, sunDist);
    this.sun.lookAt(cameraPos);
    this.sun.visible = elev > -0.2;
    this.sun.material.opacity = clamp((elev + 0.15) / 0.2, 0, 1);

    this.moon.position.copy(cameraPos).addScaledVector(this.sunDir, -sunDist);
    this.moon.lookAt(cameraPos);
    this.moon.visible = elev < 0.2;
    this.moon.material.opacity = clamp((-elev + 0.15) / 0.2, 0, 1);

    this.stars.position.copy(cameraPos);
    this.starMat.opacity = clamp(1 - dayT * 1.6, 0, 1);
    this.stars.rotation.y = angle * 0.15;

    // Nubes: siguen a la cámara y se desplazan
    const drift = (time * 1.1) % this.cloudWidth;
    this.clouds.position.x = Math.round(cameraPos.x / 12) * 12 - drift;
    this.clouds.position.z = Math.round(cameraPos.z / 12) * 12;
    this.clouds.position.y = this.cloudBase + Math.sin(time * 0.08) * 0.8;
    this.cloudMat.opacity = lerp(0.28, 0.88, dayT);
    const warm = sunset * (1 - dayT * 0.4);
    this.cloudMat.color.setRGB(
      lerp(0.32, 1.0, dayT) + warm * 0.35,
      lerp(0.38, 0.98, dayT) + warm * 0.12,
      lerp(0.55, 1.0, dayT) - warm * 0.08,
    );
  }

  /** Las nubes siguen al nivel del mar del mundo actual. */
  setCloudHeight(y) {
    this.cloudBase = y;
    this.clouds.position.y = y;
  }

  setUnderwaterColor(fogColor) {
    this.domeMat.uniforms.uZenith.value.copy(fogColor);
    this.domeMat.uniforms.uHorizon.value.copy(fogColor);
    this.domeMat.uniforms.uBottom.value.copy(fogColor);
    this.fogColor.copy(fogColor);
  }
}
