// Puente WASM. Carga opcional del núcleo Rust/WASM.
// Si no hay binario/loader, el runtime usa la implementación JS actual.

import { CHUNK_AREA } from "../config.js";

let corePromise = null;

export async function loadWasmCore() {
  if (!corePromise) {
    corePromise = (async () => {
      try {
        // Cargado desde /public en runtime; string no literal para que Vite no lo analice.
        const wasmUrl = `${location.origin}/wasm/tellura_core.js`;
        const mod = await import(/* @vite-ignore */ wasmUrl);
        if (typeof mod.default === "function") await mod.default();
        const version = mod.abi_version?.();
        if (version !== 1) return null;
        return mod;
      } catch {
        return null;
      }
    })();
  }
  return corePromise;
}

export async function wasmAbiVersion() {
  const core = await loadWasmCore();
  return core?.abi_version?.() ?? null;
}

function toUint8(raw) {
  if (raw instanceof Uint8Array) return new Uint8Array(raw);
  if (raw instanceof Uint16Array) {
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw[i] & 0xff;
    return out;
  }
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw.slice(0));
  if (ArrayBuffer.isView(raw)) {
    // No reinterpretar bytes de tipos no-u8 (p. ej. Uint16Array).
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = Number(raw[i]) & 0xff;
    return out;
  }
  if (Array.isArray(raw)) return new Uint8Array(raw);
  return null;
}

function toUint16(raw) {
  if (raw instanceof Uint16Array) return new Uint16Array(raw);
  if (raw instanceof ArrayBuffer) {
    if (raw.byteLength % 2 !== 0) return null;
    return new Uint16Array(raw.slice(0));
  }
  if (ArrayBuffer.isView(raw)) {
    if (raw.byteLength % 2 !== 0) return null;
    const bytes = new Uint8Array(
      raw.buffer,
      raw.byteOffset,
      raw.byteLength,
    ).slice();
    return new Uint16Array(bytes.buffer);
  }
  if (Array.isArray(raw)) return new Uint16Array(raw);
  return null;
}

// Normaliza la salida WASM al shape esperado por el worker:
// { blocks: Uint8Array, heights: Uint8Array, biomes: Uint8Array, veins: Uint16Array }
// Copia a buffers propios para que sean transferibles y no dependan de memoria WASM.
export function normalizeWasmChunk(raw) {
  if (!raw || typeof raw !== "object") return null;
  try {
    const blocks = toUint8(raw.blocks);
    const heights = toUint8(raw.heights);
    const biomes = toUint8(raw.biomes);
    const veins = toUint16(raw.veins);
    if (!blocks || !heights || !biomes || !veins) return null;
    if (heights.length !== CHUNK_AREA || biomes.length !== CHUNK_AREA)
      return null;
    if (blocks.length === 0 || blocks.length % CHUNK_AREA !== 0) return null;
    if (veins.length % 3 !== 0) return null;
    return { blocks, heights, biomes, veins };
  } catch {
    return null;
  }
}

// Genera un chunk usando un núcleo WASM ya cargado. Devuelve shape normalizado o null.
export async function generateChunkWithCore(core, seed, cx, cz, height = 192) {
  const fn = core?.generate_chunk ?? core?.generateChunk;
  if (typeof fn !== "function") return null;
  try {
    // ABI actual: (seed,cx,cz,height?) ; se intenta con height y se cae a 3 args.
    let raw;
    try {
      raw = await fn.call(core, seed >>> 0, cx | 0, cz | 0, height | 0);
    } catch {
      raw = await fn.call(core, seed >>> 0, cx | 0, cz | 0);
    }
    return normalizeWasmChunk(raw);
  } catch {
    return null;
  }
}

// Conveniencia: carga el núcleo (cacheado) y genera. Fallback seguro => null.
export async function generateChunkWasm(seed, cx, cz) {
  const core = await loadWasmCore();
  return generateChunkWithCore(core, seed, cx, cz);
}
