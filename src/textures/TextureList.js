// Lista ordenada de texturas del atlas. Este módulo es puro (sin DOM) porque
// lo importan también los workers para calcular las coordenadas UV.
export const TEXTURE_NAMES = [
  // terreno
  "stone",
  "dirt",
  "grass_top",
  "grass_side",
  "sand",
  "gravel",
  "cobblestone",
  "bedrock",
  "clay",
  "sandstone_top",
  "sandstone_side",
  "sandstone_bottom",
  "snow",
  "ice",
  "basalto_hueco",
  "arena_umbria",
  "piedra_palida",
  // líquidos
  "water",
  "lava",
  // maderas
  "log_oak_top",
  "log_oak_side",
  "log_birch_top",
  "log_birch_side",
  "log_spruce_top",
  "log_spruce_side",
  "log_jungle_top",
  "log_jungle_side",
  "planks_oak",
  "planks_birch",
  "planks_spruce",
  // hojas
  "leaves_oak",
  "leaves_birch",
  "leaves_spruce",
  "leaves_jungle",
  // minerales
  "coal_ore",
  "iron_ore",
  "gold_ore",
  "diamond_ore",
  "emerald_ore",
  "veta_lumita",
  // construcción
  "glass",
  "obsidian",
  "bricks",
  "stone_bricks",
  "mossy_cobblestone",
  "bookshelf",
  "wool_white",
  "farol_de_cristal",
  "crafting_table_top",
  "crafting_table_side",
  "furnace_top",
  "furnace_side",
  "furnace_front",
  "chest_top",
  "chest_side",
  "chest_front",
  // vegetación
  "torch",
  "tall_grass",
  "flower_red",
  "flower_yellow",
  "dead_bush",
  "cactus_top",
  "cactus_side",
  // Tellura 0.2–0.3: cobre, Faro, cama, puerta, cuerda
  "veta_cobre",
  "planks_jungle",
  "faro",
  "faro_encendido",
  "cama_top",
  "cama_side",
  "puerta",
  "anclaje_cuerda",
  // grietas de minado
  "crack_0",
  "crack_1",
  "crack_2",
  "crack_3",
  // Tellura 0.4: telurita del Corazón
  "veta_telurita",
  // Tellura 0.4/0.5: altares
  "altar_menor",
  "altar_mayor",
  "altar_guardian_raices",
  "altar_guardian_mares",
  "altar_guardian_corazon",
  "altar_del_latido",
  "yunque_de_vetas",
];

export const TEXTURE_COUNT = TEXTURE_NAMES.length;

const indexByName = new Map(TEXTURE_NAMES.map((n, i) => [n, i]));

export function tileIndex(name) {
  const i = indexByName.get(name);
  if (i === undefined) throw new Error(`Textura desconocida: ${name}`);
  return i;
}

export const ATLAS_COLS = 16;
export const TILE_PX = 16;
export const ATLAS_PX = ATLAS_COLS * TILE_PX;

/** Coordenadas UV (u0,v0,u1,v1) de un tile en el atlas. */
export function tileUV(name) {
  const i = tileIndex(name);
  const col = i % ATLAS_COLS;
  const row = Math.floor(i / ATLAS_COLS);
  const s = 1 / ATLAS_COLS;
  // Three.js usa origen UV abajo-izquierda; el canvas se pinta arriba-izquierda.
  const v0 = 1 - (row + 1) * s;
  const v1 = 1 - row * s;
  // pequeño margen para evitar sangrado entre tiles con NearestFilter
  const e = 0.25 / ATLAS_PX;
  return [col * s + e, v0 + e, (col + 1) * s - e, v1 - e];
}
