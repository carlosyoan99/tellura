// Criaturas de Tellura: datos de comportamiento, aparición y botín. Todas son originales.
import { BIOME } from "../world/biomes.js";

const drop = (id, min, max, chance = 1) => ({ id, min, max, chance });

export const MOB_TYPES = {
  // ---- Pacíficas ----
  lanudo: {
    id: "lanudo",
    name: "Lanudo",
    kind: "passive",
    health: 8,
    width: 0.9,
    height: 1.2,
    speed: 1.5,
    fleeSpeed: 3.2,
    weights: {
      [BIOME.PLAINS]: 3,
      [BIOME.FOREST]: 2,
      [BIOME.BIRCH_FOREST]: 2,
      [BIOME.SAVANNA]: 1,
      [BIOME.SNOWY_TUNDRA]: 1,
    },
    drops: [drop("wool_white", 1, 2), drop("carne_cruda", 1, 2)],
  },
  trufero: {
    id: "trufero",
    name: "Trufero",
    kind: "passive",
    health: 10,
    width: 0.9,
    height: 0.9,
    speed: 1.4,
    fleeSpeed: 3.4,
    weights: {
      [BIOME.FOREST]: 3,
      [BIOME.JUNGLE]: 2,
      [BIOME.SWAMP]: 2,
      [BIOME.PLAINS]: 1,
      [BIOME.BIRCH_FOREST]: 1,
    },
    drops: [drop("carne_cruda", 1, 3)],
  },
  pico: {
    id: "pico",
    name: "Pico",
    kind: "passive",
    health: 4,
    width: 0.5,
    height: 0.7,
    speed: 1.3,
    fleeSpeed: 3.0,
    glide: true,
    weights: {
      [BIOME.PLAINS]: 2,
      [BIOME.FOREST]: 2,
      [BIOME.SAVANNA]: 3,
      [BIOME.JUNGLE]: 3,
      [BIOME.BIRCH_FOREST]: 2,
      [BIOME.SWAMP]: 1,
    },
    drops: [drop("carne_cruda", 1, 1), drop("pluma", 0, 2)],
  },
  zorro_cuarzo: {
    id: "zorro_cuarzo",
    name: "Zorro de cuarzo",
    kind: "passive",
    health: 8,
    width: 0.6,
    height: 0.65,
    speed: 1.6,
    fleeSpeed: 4.6,
    shy: 9,
    weights: {
      [BIOME.TAIGA]: 3,
      [BIOME.SNOWY_TUNDRA]: 3,
      [BIOME.MOUNTAINS]: 2,
    },
    drops: [drop("fragmento_cuarzo", 0, 1, 0.6)],
  },

  // ---- Hostiles ----
  espora: {
    id: "espora",
    name: "Espora",
    kind: "hostile",
    health: 10,
    width: 0.8,
    height: 1.0,
    speed: 1.9,
    aggro: 8,
    lose: 26,
    fertilize: true,
    fuse: { trigger: 2.6, cancel: 5, time: 1.5, radius: 4, damage: 10 },
    spawn: {
      layers: ["raices", "mares", "corazon"],
      surfaceNight: true,
      maxLight: 5,
      nightLight: 7,
      weight: 2,
    },
    drops: [],
  },
  tejedor: {
    id: "tejedor",
    name: "Tejedor",
    kind: "hostile",
    health: 12,
    width: 1.0,
    height: 0.6,
    speed: 2.6,
    aggro: 10,
    lose: 16,
    dodgeDrop: "hilo",
    attack: { damage: 3, reach: 1.5, cooldown: 1.0 },
    leap: { min: 2.5, max: 5, cooldown: 2.0, speed: 7, up: 6 },
    spawn: { layers: ["raices", "mares"], maxLight: 4, weight: 3 },
    drops: [drop("hilo", 0, 2), drop("carne_cruda", 0, 1, 0.3)],
  },
  espectro_raiz: {
    id: "espectro_raiz",
    name: "Espectro de raíz",
    kind: "hostile",
    health: 14,
    width: 0.6,
    height: 1.9,
    speed: 2.1,
    aggro: 20,
    lose: 30,
    lightAttracted: true,
    attack: { damage: 2, reach: 1.6, cooldown: 1.2, exhaustion: 3 },
    spawn: { layers: ["mares", "corazon"], maxLight: 3, weight: 2 },
    drops: [drop("esencia_raiz", 0, 1, 0.5)],
  },

  // ---- Neutrales de cueva ----
  fanal: {
    id: "fanal",
    name: "Fanal",
    kind: "neutral",
    health: 6,
    width: 0.6,
    height: 0.7,
    speed: 0.9,
    float: true,
    glow: true,
    light: 12,
    guide: true,
    spawn: {
      layers: ["raices", "mares", "corazon"],
      maxLight: 8,
      weight: 2,
      cave: true,
      minDist: 12,
    },
    drops: [drop("luz_fanal", 1, 1, 0.5)],
  },
  cangrejo_lacustre: {
    id: "cangrejo_lacustre",
    name: "Cangrejo lacustre",
    kind: "neutral",
    health: 12,
    width: 0.8,
    height: 0.5,
    speed: 1.2,
    fleeSpeed: 2.6,
    aquatic: true,
    spawn: {
      layers: ["mares"],
      water: true,
      maxLight: 10,
      weight: 2,
      minDist: 12,
    },
    drops: [drop("carne_cruda", 1, 2)],
  },
};

export const MOB_IDS = Object.keys(MOB_TYPES);
export const PASSIVE_IDS = MOB_IDS.filter(
  (k) => MOB_TYPES[k].kind === "passive",
);
export const HOSTILE_IDS = MOB_IDS.filter(
  (k) => MOB_TYPES[k].kind === "hostile",
);
export const NEUTRAL_IDS = MOB_IDS.filter(
  (k) => MOB_TYPES[k].kind === "neutral",
);

export const CAPS = {
  passive: 14,
  neutral: 4,
  hostile: 10,
  hostileProspector: 14,
};
