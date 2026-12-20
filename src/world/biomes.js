// Biomas: datos puros compartidos entre generador (worker) y mesher (tintes).
import { blockByName } from "../blocks/BlockRegistry.js";

export const BIOME = {
  OCEAN: 0,
  BEACH: 1,
  PLAINS: 2,
  FOREST: 3,
  BIRCH_FOREST: 4,
  TAIGA: 5,
  JUNGLE: 6,
  DESERT: 7,
  SAVANNA: 8,
  SWAMP: 9,
  MOUNTAINS: 10,
  SNOWY_TUNDRA: 11,
  RIVER: 12,
};

// Colores en [r,g,b] 0..1
const hex01 = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const list = [];

function biome(id, props) {
  list[id] = {
    id,
    name: props.name,
    grass: hex01(props.grass ?? "#7fb238"),
    foliage: hex01(props.foliage ?? props.grass ?? "#7fb238"),
    surface: blockByName(props.surface ?? "grass_block").id,
    filler: blockByName(props.filler ?? "dirt").id,
    underwater: blockByName(props.underwater ?? "gravel").id,
    temp: props.temp ?? 0.5,
    tree: props.tree ?? null,
    treeChance: props.treeChance ?? 0,
    grassChance: props.grassChance ?? 0,
    flowerChance: props.flowerChance ?? 0,
    cactusChance: props.cactusChance ?? 0,
    snow: props.snow ?? false,
    heightMod: props.heightMod ?? 0,
  };
}

biome(BIOME.OCEAN, {
  name: "Océano",
  surface: "sand",
  filler: "sand",
  underwater: "gravel",
  grass: "#8eb971",
  grassChance: 0.02,
});
biome(BIOME.BEACH, {
  name: "Playa",
  surface: "sand",
  filler: "sand",
  underwater: "sand",
  grass: "#91bd59",
  grassChance: 0.02,
});
biome(BIOME.PLAINS, {
  name: "Llanuras",
  grass: "#91bd59",
  foliage: "#77ab2f",
  treeChance: 0.004,
  tree: "oak",
  grassChance: 0.22,
  flowerChance: 0.035,
});
biome(BIOME.FOREST, {
  name: "Bosque",
  grass: "#79c05a",
  foliage: "#59ae30",
  treeChance: 0.055,
  tree: "oak",
  grassChance: 0.14,
  flowerChance: 0.015,
});
biome(BIOME.BIRCH_FOREST, {
  name: "Bosque de abedules",
  grass: "#88bb67",
  foliage: "#6ba941",
  treeChance: 0.055,
  tree: "birch",
  grassChance: 0.12,
  flowerChance: 0.01,
});
biome(BIOME.TAIGA, {
  name: "Taiga",
  grass: "#86b783",
  foliage: "#68a464",
  surface: "grass_block",
  filler: "dirt",
  treeChance: 0.05,
  tree: "spruce",
  grassChance: 0.08,
  temp: 0.25,
});
biome(BIOME.JUNGLE, {
  name: "Jungla",
  grass: "#59c93c",
  foliage: "#30bb0b",
  treeChance: 0.09,
  tree: "jungle",
  grassChance: 0.3,
  flowerChance: 0.01,
  temp: 0.95,
});
biome(BIOME.DESERT, {
  name: "Desierto",
  surface: "sand",
  filler: "sand",
  underwater: "sand",
  grass: "#bfb755",
  foliage: "#aea42a",
  cactusChance: 0.012,
  temp: 1.6,
});
biome(BIOME.SAVANNA, {
  name: "Sabana",
  grass: "#bfb755",
  foliage: "#aea42a",
  treeChance: 0.008,
  tree: "acacia",
  grassChance: 0.25,
  temp: 1.05,
});
biome(BIOME.SWAMP, {
  name: "Pantano",
  grass: "#6a7039",
  foliage: "#6a7039",
  treeChance: 0.02,
  tree: "swamp_oak",
  grassChance: 0.1,
  heightMod: -2,
});
biome(BIOME.MOUNTAINS, {
  name: "Montañas",
  surface: "stone",
  filler: "stone",
  grass: "#8ab689",
  foliage: "#6da36b",
  treeChance: 0.006,
  tree: "spruce",
  grassChance: 0.02,
  temp: 0.1,
});
biome(BIOME.SNOWY_TUNDRA, {
  name: "Tundra nevada",
  surface: "snow_block",
  filler: "dirt",
  grass: "#80b497",
  foliage: "#60a17b",
  treeChance: 0.004,
  tree: "spruce",
  temp: -0.9,
  snow: true,
});
biome(BIOME.RIVER, {
  name: "Río",
  surface: "sand",
  filler: "sand",
  underwater: "gravel",
  grass: "#8eb971",
  grassChance: 0.01,
});

export const biomes = list;
export const biomeCount = list.length;

/** Devuelve el bioma según clima y altura. */
export function pickBiome(temp, humid, height, seaLevel, river, variant = 0) {
  if (river > 0.92 && height < seaLevel + 4) return BIOME.RIVER;
  if (height < seaLevel - 3) return BIOME.OCEAN;
  if (height <= seaLevel + 1 && temp > 0.3) return BIOME.BEACH;
  if (height > seaLevel + 28) return BIOME.MOUNTAINS;
  if (height > seaLevel + 20 && temp < 0.2) return BIOME.MOUNTAINS;
  if (temp < -0.45) return BIOME.SNOWY_TUNDRA;
  if (temp < -0.1) return humid > 0.05 ? BIOME.TAIGA : BIOME.SNOWY_TUNDRA;
  if (temp > 0.9) return humid > 0.45 ? BIOME.JUNGLE : BIOME.DESERT;
  if (temp > 0.45)
    return humid < 0.15
      ? BIOME.DESERT
      : humid > 0.15 && humid < 0.5
        ? BIOME.SAVANNA
        : BIOME.JUNGLE;
  if (humid > 0.62 && height < seaLevel + 5) return BIOME.SWAMP;
  if (humid > 0.5) return BIOME.FOREST;
  if (humid > 0.2) return variant > 0.2 ? BIOME.BIRCH_FOREST : BIOME.FOREST;
  if (humid > 0.05) return BIOME.PLAINS;
  return BIOME.SAVANNA;
}
