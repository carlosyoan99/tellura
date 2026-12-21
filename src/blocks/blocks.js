// Definición de todos los bloques del juego.
// El orden fija los IDs: nunca reordenar, sólo añadir al final.
import { defineBlock } from "./BlockRegistry.js";

export const B = {};

function block(name, props) {
  B[name.toUpperCase()] = defineBlock(name, props);
  return B[name.toUpperCase()];
}

// --- Aire ---
block("air", {
  solid: false,
  opaque: false,
  collision: false,
  replaceable: true,
  textures: { all: "stone" },
  drops: null,
  hardness: 0,
});

// --- Naturales ---
block("stone", {
  hardness: 1.5,
  tool: "pickaxe",
  drops: "cobblestone",
  sound: "stone",
});
block("grass_block", {
  textures: { top: "grass_top", side: "grass_side", bottom: "dirt" },
  hardness: 0.6,
  tool: "shovel",
  drops: "dirt",
  sound: "grass",
  tint: "grass",
});
block("dirt", { hardness: 0.5, tool: "shovel", sound: "dirt" });
block("cobblestone", { hardness: 2, tool: "pickaxe", sound: "stone" });
block("bedrock", { hardness: Infinity, drops: null, sound: "stone" });
block("sand", { hardness: 0.5, tool: "shovel", gravity: true, sound: "sand" });
block("gravel", {
  hardness: 0.6,
  tool: "shovel",
  gravity: true,
  sound: "sand",
});
block("clay", {
  hardness: 0.6,
  tool: "shovel",
  drops: "bola_arcilla",
  sound: "dirt",
});
block("sandstone", {
  textures: {
    top: "sandstone_top",
    side: "sandstone_side",
    bottom: "sandstone_bottom",
  },
  hardness: 0.8,
  tool: "pickaxe",
  sound: "stone",
});
block("snow_block", {
  textures: { all: "snow" },
  hardness: 0.2,
  tool: "shovel",
  sound: "snow",
});
block("ice", {
  opaque: false,
  lightOpacity: 2,
  hardness: 0.5,
  tool: "pickaxe",
  sound: "glass",
});

// --- Líquidos ---
block("water", {
  render: "liquid",
  solid: false,
  opaque: false,
  liquid: true,
  collision: false,
  lightOpacity: 2,
  replaceable: true,
  hardness: 0,
  drops: null,
  sound: "liquid",
});
block("lava", {
  render: "liquid",
  solid: false,
  opaque: false,
  liquid: true,
  collision: false,
  light: 15,
  lightOpacity: 15,
  replaceable: true,
  hardness: 0,
  drops: null,
  sound: "liquid",
  hurt: 4,
});

// --- Maderas ---
block("log_oak", {
  textures: { top: "log_oak_top", side: "log_oak_side", bottom: "log_oak_top" },
  hardness: 2,
  tool: "axe",
  sound: "wood",
});
block("log_birch", {
  textures: {
    top: "log_birch_top",
    side: "log_birch_side",
    bottom: "log_birch_top",
  },
  hardness: 2,
  tool: "axe",
  sound: "wood",
});
block("log_spruce", {
  textures: {
    top: "log_spruce_top",
    side: "log_spruce_side",
    bottom: "log_spruce_top",
  },
  hardness: 2,
  tool: "axe",
  sound: "wood",
});
block("log_jungle", {
  textures: {
    top: "log_jungle_top",
    side: "log_jungle_side",
    bottom: "log_jungle_top",
  },
  hardness: 2,
  tool: "axe",
  sound: "wood",
});
block("planks_oak", { hardness: 2, tool: "axe", sound: "wood" });
block("planks_birch", { hardness: 2, tool: "axe", sound: "wood" });
block("planks_spruce", { hardness: 2, tool: "axe", sound: "wood" });
block("leaves_oak", {
  opaque: false,
  lightOpacity: 1,
  hardness: 0.2,
  tool: "hoe",
  sound: "grass",
  tint: "foliage",
  drops: null,
});
block("leaves_birch", {
  opaque: false,
  lightOpacity: 1,
  hardness: 0.2,
  tool: "hoe",
  sound: "grass",
  tint: "foliage",
  drops: null,
});
block("leaves_spruce", {
  opaque: false,
  lightOpacity: 1,
  hardness: 0.2,
  tool: "hoe",
  sound: "grass",
  tint: "foliage",
  drops: null,
});
block("leaves_jungle", {
  opaque: false,
  lightOpacity: 1,
  hardness: 0.2,
  tool: "hoe",
  sound: "grass",
  tint: "foliage",
  drops: null,
});

// --- Minerales ---
block("coal_ore", {
  vein: true,
  hardness: 3,
  tool: "pickaxe",
  minTier: 1,
  drops: "carbon",
  sound: "stone",
});
block("iron_ore", {
  vein: true,
  hardness: 3,
  tool: "pickaxe",
  minTier: 2,
  drops: "iron_ore",
  sound: "stone",
});
block("gold_ore", {
  vein: true,
  hardness: 3,
  tool: "pickaxe",
  minTier: 3,
  drops: "gold_ore",
  sound: "stone",
});
block("diamond_ore", {
  vein: true,
  hardness: 3,
  tool: "pickaxe",
  minTier: 3,
  drops: "diamante",
  sound: "stone",
});
block("emerald_ore", {
  vein: true,
  hardness: 3,
  tool: "pickaxe",
  minTier: 3,
  drops: "esmeralda",
  sound: "stone",
});
block("veta_lumita", {
  vein: true,
  light: 6,
  hardness: 3,
  tool: "pickaxe",
  minTier: 3,
  drops: "lumita",
  sound: "stone",
});

// --- Construcción / decoración ---
block("glass", {
  opaque: false,
  lightOpacity: 0,
  hardness: 0.3,
  sound: "glass",
  drops: "glass",
});
block("obsidian", {
  hardness: 40,
  tool: "pickaxe",
  minTier: 4,
  sound: "stone",
});
block("bricks", { hardness: 2, tool: "pickaxe", sound: "stone" });
block("stone_bricks", { hardness: 2, tool: "pickaxe", sound: "stone" });
block("mossy_cobblestone", { hardness: 2, tool: "pickaxe", sound: "stone" });
block("bookshelf", {
  textures: { top: "planks_oak", side: "bookshelf", bottom: "planks_oak" },
  hardness: 1.5,
  tool: "axe",
  sound: "wood",
});
block("wool_white", { hardness: 0.8, tool: "shears", sound: "wool" });
block("farol_de_cristal", { light: 15, hardness: 0.3, sound: "glass" });
block("banco_de_trabajo", {
  textures: {
    top: "crafting_table_top",
    side: "crafting_table_side",
    bottom: "planks_oak",
  },
  hardness: 2.5,
  tool: "axe",
  sound: "wood",
  interact: "banco_de_trabajo",
});
block("furnace", {
  textures: {
    top: "furnace_top",
    side: "furnace_side",
    bottom: "furnace_top",
    north: "furnace_front",
  },
  hardness: 3.5,
  tool: "pickaxe",
  sound: "stone",
  interact: "furnace",
});
block("chest", {
  textures: {
    top: "chest_top",
    side: "chest_side",
    bottom: "chest_top",
    north: "chest_front",
  },
  opaque: false,
  hardness: 2.5,
  tool: "axe",
  sound: "wood",
  interact: "chest",
});

// --- Vegetación (modelo cruzado) ---
block("torch", {
  render: "cross",
  solid: false,
  opaque: false,
  collision: false,
  light: 14,
  textures: { all: "torch" },
  hardness: 0,
  sound: "wood",
});
block("tall_grass", {
  render: "cross",
  solid: false,
  opaque: false,
  collision: false,
  replaceable: true,
  textures: { all: "tall_grass" },
  hardness: 0,
  tint: "grass",
  drops: null,
  sound: "grass",
});
block("flower_red", {
  render: "cross",
  solid: false,
  opaque: false,
  collision: false,
  textures: { all: "flower_red" },
  hardness: 0,
  sound: "grass",
});
block("flower_yellow", {
  render: "cross",
  solid: false,
  opaque: false,
  collision: false,
  textures: { all: "flower_yellow" },
  hardness: 0,
  sound: "grass",
});
block("dead_bush", {
  render: "cross",
  solid: false,
  opaque: false,
  collision: false,
  replaceable: true,
  textures: { all: "dead_bush" },
  hardness: 0,
  drops: null,
  sound: "grass",
});
block("cactus", {
  textures: { top: "cactus_top", side: "cactus_side", bottom: "cactus_top" },
  hardness: 0.4,
  sound: "wool",
  hurt: 1,
});

// --- Bloques de las capas profundas (aún sin generar; ver docs/DISENO.md) ---
block("basalto_hueco", { hardness: 0.4, tool: "pickaxe", sound: "stone" });
block("arena_umbria", { hardness: 0.5, tool: "shovel", sound: "sand" });
block("piedra_palida", { hardness: 3, tool: "pickaxe", sound: "stone" });

// --- Tellura 0.2–0.3: cobre, jungla, Faro, cama, puerta y cuerda ---
block("veta_cobre", {
  vein: true,
  hardness: 3,
  tool: "pickaxe",
  minTier: 1,
  drops: "cobre",
  sound: "stone",
});
block("planks_jungle", { hardness: 2, tool: "axe", sound: "wood" });
block("faro", {
  hardness: 2.5,
  tool: "pickaxe",
  minTier: 1,
  sound: "glass",
  interact: "faro",
});
block("faro_encendido", {
  light: 15,
  hardness: 2.5,
  tool: "pickaxe",
  minTier: 1,
  drops: "faro",
  sound: "glass",
  interact: "faro",
});
block("cama", {
  textures: {
    top: "cama_top",
    side: "cama_side",
    bottom: "planks_oak",
  },
  hardness: 0.8,
  tool: "axe",
  sound: "wool",
  interact: "cama",
});
block("puerta", {
  hardness: 1.5,
  tool: "axe",
  sound: "wood",
});
block("anclaje_cuerda", {
  render: "cross",
  solid: false,
  opaque: false,
  collision: false,
  hardness: 0.3,
  drops: "cuerda",
  textures: { all: "anclaje_cuerda" },
  sound: "wood",
});

// --- Tellura 0.4: minerales de las capas profundas ---
block("veta_telurita", {
  vein: true,
  light: 4,
  hardness: 4,
  tool: "pickaxe",
  minTier: 4,
  drops: "telurita",
  sound: "stone",
});

// --- Tellura 0.4: líquidos en movimiento ---
// `water` y `lava` son manantiales (nivel 8). Los niveles 1..7 y la caída
// se guardan como bloques para persistir en el formato binario sin cambios.
function flowingLiquid(name, kind, extra = {}) {
  block(name, {
    render: "liquid",
    solid: false,
    opaque: false,
    liquid: true,
    collision: false,
    replaceable: true,
    hardness: 0,
    drops: null,
    sound: "liquid",
    textures: { all: kind },
    ...(kind === "water"
      ? { lightOpacity: 2 }
      : { light: 15, lightOpacity: 15, hurt: 4 }),
    ...extra,
  });
}
for (const lvl of [1, 2, 3, 4, 5, 6, 7])
  flowingLiquid(`water_${lvl}`, "water", { liquidLevel: lvl });
flowingLiquid("water_falling", "water", { liquidLevel: 8, falling: true });
for (const lvl of [1, 2, 3, 4, 5, 6, 7])
  flowingLiquid(`lava_${lvl}`, "lava", { liquidLevel: lvl });
flowingLiquid("lava_falling", "lava", { liquidLevel: 8, falling: true });

// --- Tellura 0.4/0.5: altares ---
block("altar_menor", {
  hardness: 3,
  tool: "pickaxe",
  minTier: 1,
  sound: "stone",
  interact: "altar_menor",
  light: 5,
});
block("altar_mayor", {
  hardness: 4,
  tool: "pickaxe",
  minTier: 2,
  sound: "stone",
  interact: "altar_mayor",
  light: 8,
});
block("altar_guardian_raices", {
  hardness: 4,
  tool: "pickaxe",
  minTier: 2,
  sound: "stone",
  interact: "altar_guardian",
  light: 6,
});
block("altar_guardian_mares", {
  hardness: 4,
  tool: "pickaxe",
  minTier: 2,
  sound: "stone",
  interact: "altar_guardian",
  light: 6,
});
block("altar_guardian_corazon", {
  hardness: 4,
  tool: "pickaxe",
  minTier: 2,
  sound: "stone",
  interact: "altar_guardian",
  light: 6,
});
block("altar_del_latido", {
  hardness: 5,
  tool: "pickaxe",
  minTier: 3,
  sound: "stone",
  interact: "altar_del_latido",
  light: 10,
});
block("yunque_de_vetas", {
  hardness: 4,
  tool: "pickaxe",
  minTier: 2,
  sound: "stone",
  interact: "yunque_de_vetas",
});
