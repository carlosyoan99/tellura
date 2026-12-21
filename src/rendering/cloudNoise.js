// Textura de ruido procedural para las nubes (RGBA, tileable y determinista).
// Lógica pura: devuelve un Uint8Array listo para THREE.DataTexture.
// Canales:
//   R = forma base de cúmulos (fbm 4 ciclos)
//   G = detalle/erosión (fbm 8 ciclos)
//   B = jirones altos estirados (fbm alargado en X)
//   A = volumen/pompas suaves (fbm 6 ciclos)
import { hash2, lerp } from "../core/MathUtils.js";

const smooth = (t) => t * t * (3 - 2 * t);
const wrap = (v, p) => ((v % p) + p) % p;

function valueNoise(x, y, px, py, seed) {
  const ix = Math.floor(x),
    iy = Math.floor(y);
  const fx = smooth(x - ix),
    fy = smooth(y - iy);
  const x0 = wrap(ix, px),
    x1 = wrap(ix + 1, px);
  const y0 = wrap(iy, py),
    y1 = wrap(iy + 1, py);
  const a = hash2(x0, y0, seed),
    b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed),
    d = hash2(x1, y1, seed);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
}

function fbm(u, v, cx, cy, octaves, seed, gain = 0.5) {
  let fx = cx,
    fy = cy,
    amp = 1,
    sum = 0,
    norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(u * fx, v * fy, fx, fy, seed + o * 131);
    norm += amp;
    amp *= gain;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

/**
 * Genera la textura de ruido de nubes (size × size × 4 bytes).
 * Determinista: mismo size ⇒ mismos bytes.
 */
export function generateCloudNoise(size = 256) {
  const n = Math.max(16, Math.min(512, size | 0));
  const out = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    const v = (y + 0.5) / n;
    for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n;
      // Forma base: cúmulos grandes con algo de contraste
      const base = fbm(u, v, 4, 4, 5, 101, 0.55);
      // Detalle: erosión fina en los bordes
      const detail = fbm(u, v, 8, 8, 4, 313, 0.5);
      // Jirones altos: alargados a lo largo de X
      const wisp = fbm(u, v, 7, 2, 4, 577, 0.52);
      // Volumen suave para dar luz y sombra a las nubes
      const puff = fbm(u, v, 6, 6, 3, 811, 0.5);
      const i = (y * n + x) * 4;
      const toByte = (val) => Math.max(0, Math.min(255, Math.round(val * 255)));
      // Normaliza ligeramente alrededor de 0.5 para aprovechar el rango
      const shape = (val, k) => 0.5 + (val - 0.5) * k;
      out[i] = toByte(shape(base, 1.35));
      out[i + 1] = toByte(shape(detail, 1.5));
      out[i + 2] = toByte(shape(wisp, 1.45));
      out[i + 3] = toByte(shape(puff, 1.3));
    }
  }
  return out;
}
