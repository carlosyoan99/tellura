// Ruido Perlin determinista con semilla, 2D y 3D + fBm
import { mulberry32 } from "./MathUtils.js";

const GRAD3 = [
  [1, 1, 0],
  [-1, 1, 0],
  [1, -1, 0],
  [-1, -1, 0],
  [1, 0, 1],
  [-1, 0, 1],
  [1, 0, -1],
  [-1, 0, -1],
  [0, 1, 1],
  [0, -1, 1],
  [0, 1, -1],
  [0, -1, -1],
];

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

export class Noise {
  constructor(seed = 0) {
    const rand = mulberry32(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    this.perm = new Uint8Array(512);
    this.permMod12 = new Uint8Array(512);
    for (let i = 0; i < 512; i++) {
      this.perm[i] = p[i & 255];
      this.permMod12[i] = this.perm[i] % 12;
    }
  }

  /** Perlin 3D en [-1, 1]. */
  noise3(x, y, z) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    z -= Math.floor(z);
    const u = fade(x);
    const v = fade(y);
    const w = fade(z);
    const p = this.perm;
    const A = p[X] + Y;
    const AA = p[A] + Z;
    const AB = p[A + 1] + Z;
    const B = p[X + 1] + Y;
    const BA = p[B] + Z;
    const BB = p[B + 1] + Z;

    const g = (hash, dx, dy, dz) => {
      const gr = GRAD3[hash % 12];
      return gr[0] * dx + gr[1] * dy + gr[2] * dz;
    };

    const x1 = g(p[AA], x, y, z);
    const x2 = g(p[BA], x - 1, y, z);
    const x3 = g(p[AB], x, y - 1, z);
    const x4 = g(p[BB], x - 1, y - 1, z);
    const y1 = x1 + u * (x2 - x1);
    const y2 = x3 + u * (x4 - x3);
    const z1 = y1 + v * (y2 - y1);

    const x5 = g(p[AA + 1], x, y, z - 1);
    const x6 = g(p[BA + 1], x - 1, y, z - 1);
    const x7 = g(p[AB + 1], x, y - 1, z - 1);
    const x8 = g(p[BB + 1], x - 1, y - 1, z - 1);
    const y3 = x5 + u * (x6 - x5);
    const y4 = x7 + u * (x8 - x7);
    const z2 = y3 + v * (y4 - y3);

    return (z1 + w * (z2 - z1)) * 0.8;
  }

  /** Perlin 2D en [-1, 1] (usa una capa del 3D para reutilizar la tabla). */
  noise2(x, y) {
    return this.noise3(x, y, 0.5);
  }

  /** fBm 2D: suma de octavas normalizada. */
  fbm2(x, y, octaves = 4, lacunarity = 2, gain = 0.5) {
    let amp = 1;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += this.noise2(x * freq, y * freq) * amp;
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }

  /** fBm 3D: suma de octavas normalizada. */
  fbm3(x, y, z, octaves = 4, lacunarity = 2, gain = 0.5) {
    let amp = 1;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += this.noise3(x * freq, y * freq, z * freq) * amp;
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }

  /** Ruido "ridged" para montañas. */
  ridged2(x, y, octaves = 4) {
    let amp = 1;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      const n = 1 - Math.abs(this.noise2(x * freq, y * freq));
      sum += n * n * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  }
}
