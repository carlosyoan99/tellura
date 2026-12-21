// Registro de objetos: bloques colocables, materiales y herramientas.
// Los objetos se identifican por una cadena estable (se guarda en los mundos).
import "../blocks/blocks.js";
import { allBlocks, blockByName } from "../blocks/BlockRegistry.js";

const items = new Map();

export function defineItem(id, props = {}) {
  if (items.has(id)) throw new Error(`Objeto duplicado: ${id}`);
  const item = {
    id,
    name: props.name ?? id,
    stack: props.stack ?? 64,
    block: props.block ?? null, // id de bloque si se puede colocar
    tool: props.tool ?? null, // { type, tier, speed, material }
    durability: props.durability ?? null,
    food: props.food ?? null, // { hunger, sat } si se puede comer
    rope: props.rope ?? null, // { uses, block } anclaje de cuerda
    heldLight: props.heldLight ?? 0, // luz portátil mientras está en la mano
    compass: props.compass ?? false, // brújula de veta
  };
  items.set(id, item);
  return item;
}

export const getItem = (id) => items.get(id) ?? null;
export const allItems = () => [...items.values()];

const BLOCK_NAMES_ES = {
  stone: "Piedra",
  grass_block: "Bloque de hierba",
  dirt: "Tierra",
  cobblestone: "Adoquín",
  sand: "Arena",
  gravel: "Grava",
  clay: "Arcilla",
  sandstone: "Arenisca",
  snow_block: "Bloque de nieve",
  ice: "Hielo",
  log_oak: "Tronco de roble",
  log_birch: "Tronco de abedul",
  log_spruce: "Tronco de abeto",
  log_jungle: "Tronco de jungla",
  planks_oak: "Tablones de roble",
  planks_birch: "Tablones de abedul",
  planks_spruce: "Tablones de abeto",
  leaves_oak: "Hojas de roble",
  leaves_birch: "Hojas de abedul",
  leaves_spruce: "Hojas de abeto",
  leaves_jungle: "Hojas de jungla",
  coal_ore: "Veta de carbón",
  iron_ore: "Mineral de hierro",
  gold_ore: "Mineral de oro",
  diamond_ore: "Mineral de diamante",
  emerald_ore: "Mineral de esmeralda",
  veta_lumita: "Veta de lumita",
  glass: "Vidrio",
  obsidian: "Obsidiana",
  bricks: "Ladrillos",
  stone_bricks: "Ladrillos de piedra",
  mossy_cobblestone: "Adoquín musgoso",
  bookshelf: "Estantería",
  wool_white: "Lana blanca",
  farol_de_cristal: "Farol de cristal",
  banco_de_trabajo: "Banco de trabajo",
  furnace: "Horno",
  chest: "Cofre",
  torch: "Antorcha",
  tall_grass: "Hierba alta",
  flower_red: "Flor roja",
  flower_yellow: "Flor amarilla",
  dead_bush: "Arbusto seco",
  cactus: "Cactus",
  basalto_hueco: "Basalto hueco",
  arena_umbria: "Arena umbría",
  piedra_palida: "Piedra pálida",
  veta_cobre: "Veta de cobre",
  planks_jungle: "Tablones de jungla",
  faro: "Faro (apagado)",
  faro_encendido: "Faro encendido",
  cama: "Cama",
  puerta: "Puerta",
  anclaje_cuerda: "Anclaje de cuerda",
  veta_telurita: "Veta de telurita",
  altar_menor: "Altar menor",
  altar_mayor: "Altar mayor",
  altar_guardian_raices: "Altar del Gólem",
  altar_guardian_mares: "Altar de la Tejedora",
  altar_guardian_corazon: "Altar del Coloso",
  altar_del_latido: "Altar del Latido",
  yunque_de_vetas: "Yunque de vetas",
};

// Todo bloque (salvo aire, líquidos y la base) es también un objeto colocable.
for (const b of allBlocks()) {
  if (b.id === 0 || b.liquid || b.name === "bedrock") continue;
  defineItem(b.name, {
    name: BLOCK_NAMES_ES[b.name] ?? b.displayName,
    block: b.id,
    heldLight: b.name === "torch" ? 14 : 0,
  });
}

// Materiales
defineItem("palo", { name: "Palo" });
defineItem("carbon", { name: "Carbón" });
defineItem("diamante", { name: "Diamante" });
defineItem("esmeralda", { name: "Esmeralda" });
defineItem("lumita", { name: "Lumita" });
defineItem("bola_arcilla", { name: "Bola de arcilla" });
defineItem("lingote_hierro", { name: "Lingote de hierro" });
defineItem("lingote_oro", { name: "Lingote de oro" });
defineItem("cobre", { name: "Cobre" });
defineItem("telurita", { name: "Telurita" });
defineItem("luz_fanal", { name: "Luz de fanal", heldLight: 12 });
defineItem("brujula_de_veta", {
  name: "Brújula de veta",
  stack: 1,
  compass: true,
});
defineItem("farol_portatil", {
  name: "Farol portátil",
  stack: 1,
  heldLight: 14,
});
defineItem("cuerda", {
  name: "Cuerda",
  stack: 16,
  rope: { uses: 20, block: blockByName("anclaje_cuerda").id },
});
defineItem("cuerda_reforzada", {
  name: "Cuerda reforzada",
  stack: 16,
  rope: { uses: 40, block: blockByName("anclaje_cuerda").id },
});

// Comida
defineItem("manzana", { name: "Manzana", food: { hunger: 4, sat: 2.4 } });
defineItem("carne_cruda", {
  name: "Carne cruda",
  food: { hunger: 3, sat: 1.8 },
});
defineItem("carne_asada", {
  name: "Carne asada",
  food: { hunger: 8, sat: 12.8 },
});

// Materiales de criaturas (ingredientes de recetas futuras)
defineItem("pluma", { name: "Pluma" });
defineItem("hilo", { name: "Hilo de tejedor" });
defineItem("polvo_espora", { name: "Polvo de espora" });
defineItem("esencia_raiz", { name: "Esencia de raíz" });
defineItem("fragmento_cuarzo", { name: "Fragmento de cuarzo" });

// Semillas de Vena (0.5)
defineItem("semilla_vena_1", { name: "Semilla de Vena I", stack: 1 });
defineItem("semilla_vena_2", { name: "Semilla de Vena II", stack: 1 });
defineItem("semilla_vena_3", { name: "Semilla de Vena III", stack: 1 });

// Herramientas: el nivel (tier) decide qué bloques se pueden recolectar.
export const MATERIALS = [
  { key: "madera", label: "madera", tier: 1, durability: 59, speed: 2 },
  { key: "piedra", label: "piedra", tier: 2, durability: 131, speed: 4 },
  { key: "hierro", label: "hierro", tier: 3, durability: 250, speed: 6 },
  { key: "lumita", label: "lumita", tier: 4, durability: 450, speed: 8 },
  { key: "telurita", label: "telurita", tier: 5, durability: 700, speed: 10 },
];
export const TOOL_KINDS = [
  ["pico", "pickaxe", "Pico"],
  ["hacha", "axe", "Hacha"],
  ["pala", "shovel", "Pala"],
  ["espada", "sword", "Espada"],
];
// Daño por golpe según el tipo de herramienta y su nivel (la mano hace 1)
const TOOL_DAMAGE = {
  sword: (t) => 3 + t,
  axe: (t) => 2 + t,
  pickaxe: (t) => 1 + t,
  shovel: (t) => 1 + t * 0.5,
};

for (const m of MATERIALS) {
  for (const [key, type, label] of TOOL_KINDS) {
    defineItem(`${key}_${m.key}`, {
      name: `${label} de ${m.label}`,
      stack: 1,
      durability: m.durability,
      tool: {
        type,
        tier: m.tier,
        speed: type === "sword" ? 1 : m.speed,
        material: m.key,
        damage: TOOL_DAMAGE[type](m.tier),
      },
    });
  }
}
