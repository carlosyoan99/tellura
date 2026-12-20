// Fuentes de luz cercanas para halos aditivos (antorcha, farol, lumita, lava…).
// Lógica pura: no depende de Three.js ni del DOM, testeable en Node.
import { getBlock } from "../blocks/BlockRegistry.js";
import { CHUNK_SIZE, WORLD_HEIGHT } from "../config.js";

// Estilo visual de cada halo. `radius` = tamaño del sprite en bloques,
// `intensity` = opacidad máxima, `flicker` = parpadeo, `pulse` = velocidad.
export const GLOW_STYLES = {
  torch: {
    color: [1.0, 0.63, 0.28],
    radius: 2.2,
    intensity: 0.56,
    flicker: 0.14,
    pulse: 6.2,
    offsetY: 0.62,
  },
  farol_de_cristal: {
    color: [1.0, 0.84, 0.55],
    radius: 3.6,
    intensity: 0.8,
    flicker: 0.05,
    pulse: 2.1,
    offsetY: 0.5,
  },
  faro_encendido: {
    color: [1.0, 0.78, 0.4],
    radius: 5.4,
    intensity: 0.86,
    flicker: 0.04,
    pulse: 1.6,
    offsetY: 0.5,
  },
  veta_lumita: {
    color: [0.62, 0.42, 1.0],
    radius: 1.9,
    intensity: 0.52,
    flicker: 0.12,
    pulse: 1.5,
    offsetY: 0.5,
  },
  lava: {
    color: [1.0, 0.36, 0.12],
    radius: 2.8,
    intensity: 0.62,
    flicker: 0.11,
    pulse: 0.9,
    offsetY: 0.82,
  },
};

export const DEFAULT_GLOW_STYLE = {
  color: [1.0, 0.82, 0.56],
  radius: 2.4,
  intensity: 0.62,
  flicker: 0.08,
  pulse: 1.8,
  offsetY: 0.5,
};

/** Devuelve el estilo de halo de un bloque emisor, o null si no emite luz. */
export function glowStyleFor(def) {
  if (!def || !(def.light > 0)) return null;
  return GLOW_STYLES[def.name] ?? DEFAULT_GLOW_STYLE;
}

/**
 * Recoge los bloques emisores de luz cercanos a `center` dentro de los chunks
 * cargados. Devuelve como máximo `max` fuentes ordenadas de más cercana a más
 * lejana. `opts`: { radius = 22, vertical = 10, max = 48 }.
 */
export function collectGlowSources(world, center, opts = {}) {
  const radius = Math.max(1, opts.radius ?? 22);
  const vertical = Math.max(1, opts.vertical ?? 10);
  const max = Math.max(1, opts.max ?? 48);
  const cx = Math.floor(center.x);
  const cy = Math.floor(center.y);
  const cz = Math.floor(center.z);
  const x0 = cx - radius;
  const x1 = cx + radius;
  const z0 = cz - radius;
  const z1 = cz + radius;
  const y0 = Math.max(0, cy - vertical);
  const y1 = Math.min(WORLD_HEIGHT - 1, cy + vertical);
  if (y0 > y1) return [];

  const found = [];
  const keep = () => {
    found.sort((a, b) => a.d2 - b.d2 || a.y - b.y || a.x - b.x || a.z - b.z);
    found.length = Math.min(found.length, max);
  };

  const c0x = Math.floor(x0 / CHUNK_SIZE);
  const c1x = Math.floor(x1 / CHUNK_SIZE);
  const c0z = Math.floor(z0 / CHUNK_SIZE);
  const c1z = Math.floor(z1 / CHUNK_SIZE);
  for (let czc = c0z; czc <= c1z; czc++) {
    for (let cxc = c0x; cxc <= c1x; cxc++) {
      const chunk = world.getChunkAt?.(cxc, czc);
      if (!chunk || !chunk.blocks) continue;
      const blocks = chunk.blocks;
      const bx0 = Math.max(x0, cxc * CHUNK_SIZE);
      const bx1 = Math.min(x1, cxc * CHUNK_SIZE + CHUNK_SIZE - 1);
      const bz0 = Math.max(z0, czc * CHUNK_SIZE);
      const bz1 = Math.min(z1, czc * CHUNK_SIZE + CHUNK_SIZE - 1);
      for (let wy = y0; wy <= y1; wy++) {
        for (let wz = bz0; wz <= bz1; wz++) {
          const row = (wy << 8) | ((wz & 15) << 4);
          for (let wx = bx0; wx <= bx1; wx++) {
            const id = blocks[row | (wx & 15)];
            if (!id) continue;
            const def = getBlock(id);
            const style = glowStyleFor(def);
            if (!style) continue;
            const dx = wx + 0.5 - center.x;
            const dy = wy + 0.5 - center.y;
            const dz = wz + 0.5 - center.z;
            const d2 = dx * dx + dy * dy + dz * dz;
            found.push({
              x: wx,
              y: wy,
              z: wz,
              name: def.name,
              light: def.light,
              style,
              d2,
            });
            if (found.length > 512) keep();
          }
        }
      }
    }
  }
  keep();
  return found;
}
