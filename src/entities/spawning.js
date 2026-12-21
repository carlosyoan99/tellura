// Reglas de aparición de criaturas. Funciones puras: reciben el mundo y un generador aleatorio.
import {
  MOB_TYPES,
  PASSIVE_IDS,
  HOSTILE_IDS,
  NEUTRAL_IDS,
} from "./EntityTypes.js";
import { layerAt } from "../config.js";
import { getBlock } from "../blocks/BlockRegistry.js";
import { liquidInfo } from "../gameplay/fluids.js";
import { BIOME } from "../world/biomes.js";
import { hash3 } from "../core/MathUtils.js";

const GROUND_OK = new Set(["grass_block", "snow_block"]);

// Vivacidad por bioma de superficie: menos fauna en desierto/tundra, más en zonas vivas.
const BIOME_LIVELINESS = {
  [BIOME.OCEAN]: 0.3,
  [BIOME.BEACH]: 0.5,
  [BIOME.PLAINS]: 1.0,
  [BIOME.FOREST]: 1.25,
  [BIOME.BIRCH_FOREST]: 1.25,
  [BIOME.TAIGA]: 0.85,
  [BIOME.JUNGLE]: 1.35,
  [BIOME.DESERT]: 0.25,
  [BIOME.SAVANNA]: 0.7,
  [BIOME.SWAMP]: 1.2,
  [BIOME.MOUNTAINS]: 0.45,
  [BIOME.SNOWY_TUNDRA]: 0.2,
  [BIOME.RIVER]: 0.75,
};

function biomeLiveliness(biomeId) {
  return BIOME_LIVELINESS[biomeId] ?? 0.8;
}

// Señal determinista de "pocket" de cueva (coherente por zona) para reflejar
// los biomas de cueva: fúngico/musgoso en Raíces, húmedo/luminoso en Mares,
// caliente en Corazón. No usa Math.random().
function cavePocket(x, y, z) {
  // hash3 devuelve [0,1); lo centramos en [-1,1] para umbrales legibles.
  return hash3((x / 14) | 0, (y / 8) | 0, (z / 14) | 0, 0x7c0a) * 2 - 1;
}

const isSolid = (w, x, y, z) => {
  const id = w.getBlock(x, y, z);
  return id !== 0 && getBlock(id).collision;
};
const isAir = (w, x, y, z) => w.getBlock(x, y, z) === 0;

/** Luz efectiva (0-15): la luz del cielo se atenúa de noche; la de bloque no. */
export function effectiveLight(world, x, y, z, daylight) {
  const p = world.getLight(x, y, z);
  return Math.max(p & 15, Math.round((p >> 4) * daylight));
}

export function pickWeighted(items, weightOf, rng) {
  let total = 0;
  for (const it of items) total += weightOf(it);
  if (total <= 0) return null;
  let r = rng() * total;
  for (const it of items) {
    r -= weightOf(it);
    if (r <= 0) return it;
  }
  return items[items.length - 1];
}

function ring(px, pz, rng, minR, maxR) {
  const a = rng() * Math.PI * 2,
    d = minR + rng() * (maxR - minR);
  return {
    x: Math.floor(px + Math.cos(a) * d),
    z: Math.floor(pz + Math.sin(a) * d),
  };
}

/** Pacífica: sobre hierba o nieve, a la luz y según el bioma. Devuelve { typeId, x, y, z } o null. */
export function findPassiveSpawn(world, px, pz, rng, daylight = 1) {
  const { x, z } = ring(px, pz, rng, 16, 42);
  if (!world.isLoadedAt(x, z)) return null;
  const top = world.topSolid(x, z);
  if (top < 1 || !GROUND_OK.has(getBlock(world.getBlock(x, top, z)).name))
    return null;
  if (!isAir(world, x, top + 1, z) || !isAir(world, x, top + 2, z)) return null;
  if (effectiveLight(world, x, top + 1, z, daylight) < 9) return null;
  const biome = world.getBiome(x, z);
  const liveliness = biomeLiveliness(biome);
  // Menos fauna en desierto/tundra, más en zonas vivas (determinista por rng).
  if (rng() > liveliness) return null;
  const typeId = pickWeighted(
    PASSIVE_IDS,
    (id) => (MOB_TYPES[id].weights[biome] ?? 0) * liveliness,
    rng,
  );
  if (!typeId) return null;
  return { typeId, x: x + 0.5, y: top + 1, z: z + 0.5 };
}

/**
 * Hostil: en cuevas oscuras según la capa, o en superficie de noche (solo espora).
 * Nunca a menos de `minDist` del jugador. Devuelve { typeId, x, y, z } o null.
 */
export function findHostileSpawn(
  world,
  player,
  rng,
  daylight = 1,
  minDist = 16,
) {
  const { x, z } = ring(player.x, player.z, rng, minDist, 40);
  if (!world.isLoadedAt(x, z)) return null;
  const top = world.topSolid(x, z);
  if (top < 4) return null;

  let y;
  if (rng() < 0.7) {
    // Subterráneo: cualquier altura bajo la superficie, con espacio libre y suelo firme
    const hi = Math.max(2, top - 5);
    const y0 = 2 + Math.floor(rng() * (hi - 1));
    for (let k = 0; k < 10 && y === undefined; k++) {
      const yy = y0 + k;
      if (yy >= top - 3) break;
      if (
        isAir(world, x, yy, z) &&
        isAir(world, x, yy + 1, z) &&
        isSolid(world, x, yy - 1, z) &&
        !getBlock(world.getBlock(x, yy - 1, z)).liquid
      )
        y = yy;
    }
  } else if (
    top > 0 &&
    isAir(world, x, top + 1, z) &&
    isSolid(world, x, top, z)
  ) {
    y = top + 1; // superficie
  }
  if (y === undefined) return null;
  if (
    Math.hypot(x + 0.5 - player.x, (y - player.y) * 1.5, z + 0.5 - player.z) <
    minDist
  )
    return null;

  const layer = layerAt(y).id;
  const light = effectiveLight(world, x, y, z, daylight);
  const pocket = cavePocket(x, y, z);
  const fits = HOSTILE_IDS.filter((id) => {
    const s = MOB_TYPES[id].spawn;
    if (layer === "altos") return s.surfaceNight && light <= s.nightLight;
    return s.layers.includes(layer) && light <= s.maxLight;
  });
  const typeId = pickWeighted(
    fits,
    (id) => {
      const s = MOB_TYPES[id].spawn;
      let w = s.weight;
      // La Espora prospera más en Raíces fúngicas y menos en el Corazón caliente.
      if (id === "espora") {
        if (layer === "raices") w *= pocket > -0.1 ? 1.6 : 1.1;
        else if (layer === "corazon") w *= 0.7;
      }
      // El Espectro de raíz es más propio de Mares/Corazón profundos.
      if (id === "espectro_raiz" && layer === "corazon") w *= 1.2;
      return w;
    },
    rng,
  );
  return typeId ? { typeId, x: x + 0.5, y, z: z + 0.5 } : null;
}

/**
 * Neutral de cueva: Fanal, luciérnaga y cangrejo de musgo en cuevas oscuras
 * (según capa/pocket), o fauna acuática (cangrejo lacustre/medusa) en agua
 * subterránea de Mares Huecos. Nunca a menos de `minDist`.
 * Devuelve { typeId, x, y, z } o null.
 */
export function findNeutralSpawn(
  world,
  player,
  rng,
  daylight = 1,
  minDist = 12,
) {
  const { x, z } = ring(player.x, player.z, rng, minDist, 40);
  if (!world.isLoadedAt(x, z)) return null;
  const top = world.topSolid(x, z);
  if (top < 4) return null;

  let y;
  let aquatic = false;
  if (rng() < 0.55) {
    // Agua subterránea en Mares Huecos
    for (let yy = 2; yy < top - 1; yy++) {
      if (layerAt(yy).id !== "mares") continue;
      if (liquidInfo(world.getBlock(x, yy, z))?.kind !== "water") continue;
      const above = world.getBlock(x, yy + 1, z);
      if (above !== 0 && liquidInfo(above)?.kind !== "water") continue;
      y = yy;
      aquatic = true;
      break;
    }
  }
  if (y === undefined) {
    // Cueva subterránea: hueco con suelo firme
    const hi = Math.max(2, top - 5);
    const y0 = 2 + Math.floor(rng() * (hi - 1));
    for (let k = 0; k < 12 && y === undefined; k++) {
      const yy = y0 + k;
      if (yy >= top - 3) break;
      if (
        layerAt(yy).id === "altos" ||
        !isAir(world, x, yy, z) ||
        !isAir(world, x, yy + 1, z) ||
        !isSolid(world, x, yy - 1, z) ||
        getBlock(world.getBlock(x, yy - 1, z)).liquid
      )
        continue;
      y = yy;
    }
  }
  if (y === undefined) return null;
  if (
    Math.hypot(x + 0.5 - player.x, (y - player.y) * 1.5, z + 0.5 - player.z) <
    minDist
  )
    return null;

  const layer = layerAt(y).id;
  const light = effectiveLight(world, x, y, z, daylight);
  const pocket = cavePocket(x, y, z);
  const fits = NEUTRAL_IDS.filter((id) => {
    const s = MOB_TYPES[id].spawn;
    if (!s.layers.includes(layer)) return false;
    if (s.water) return aquatic && light <= s.maxLight;
    return !aquatic && light <= s.maxLight;
  });
  const typeId = pickWeighted(
    fits,
    (id) => {
      const s = MOB_TYPES[id].spawn;
      let w = s.weight;
      // Fauna marina en agua: cangrejo lacustre y medusa en Mares Huecos húmedos.
      if (s.water) {
        if (layer === "mares") w *= pocket > -0.2 ? 1.5 : 1.0;
        if (id === "medusa_bruma") w *= pocket > 0.0 ? 1.4 : 0.9; // bruma luminosa
        if (id === "cangrejo_lacustre") w *= 1.1;
      } else {
        // Caracol de musgo: más en Raíces fúngicas/musgosas, algo en Mares.
        if (id === "caracol_musgo") {
          if (layer === "raices") w *= pocket > -0.1 ? 1.7 : 1.0;
          else if (layer === "mares") w *= 0.7;
        }
        // Fanal: aparece en cuevas oscuras de cualquier capa, un poco más en Mares.
        if (id === "fanal" && layer === "mares") w *= 1.2;
        // Luciérnaga de cueva: flotante y luminosa, prefiere bolsillos húmedos/musgosos
        // oscuros de Raíces y, en menor medida, Mares; evita bolsillos secos.
        if (id === "luciernaga_cueva") {
          if (layer === "raices") w *= pocket > -0.1 ? 1.6 : 0.9;
          else if (layer === "mares") w *= pocket > -0.2 ? 1.2 : 0.8;
          else w *= 0.6;
        }
        // Cangrejo de musgo: terrestre (no acuático), más común en Raíces musgosas
        // y ocasional en Mares; rara vez fuera de bolsillos húmedos.
        if (id === "cangrejo_musgo") {
          if (layer === "raices") w *= pocket > -0.1 ? 1.7 : 0.9;
          else if (layer === "mares") w *= 0.8;
          else w *= 0.5;
        }
      }
      return w;
    },
    rng,
  );
  return typeId ? { typeId, x: x + 0.5, y, z: z + 0.5 } : null;
}
