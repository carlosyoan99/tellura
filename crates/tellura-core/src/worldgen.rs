use crate::math::{clamp_f64, hash2, hash3, lerp_f64, mulberry32, smoothstep_f64};
use crate::noise::Noise;
use std::collections::HashMap;

pub const CHUNK_SIZE: i32 = 16;
pub const WORLD_HEIGHT: i32 = 192;
pub const SEA_LEVEL: i32 = 126; // WORLD_HEIGHT - SKY_BLOCKS(66)
pub const CHUNK_VOLUME: usize = (CHUNK_SIZE as usize) * (CHUNK_SIZE as usize) * (WORLD_HEIGHT as usize);

// Block IDs (orden de src/blocks/blocks.js)
pub const B_AIR: u16 = 0;
pub const B_STONE: u16 = 1;
pub const B_GRASS_BLOCK: u16 = 2;
pub const B_DIRT: u16 = 3;
pub const B_COBBLESTONE: u16 = 4;
pub const B_BEDROCK: u16 = 5;
pub const B_SAND: u16 = 6;
pub const B_GRAVEL: u16 = 7;
pub const B_CLAY: u16 = 8;
pub const B_SANDSTONE: u16 = 9;
pub const B_SNOW_BLOCK: u16 = 10;
pub const B_ICE: u16 = 11;
pub const B_WATER: u16 = 12;
pub const B_LAVA: u16 = 13;
pub const B_LOG_OAK: u16 = 14;
pub const B_LOG_BIRCH: u16 = 15;
pub const B_LOG_SPRUCE: u16 = 16;
pub const B_LOG_JUNGLE: u16 = 17;
pub const B_PLANKS_OAK: u16 = 18;
pub const B_PLANKS_BIRCH: u16 = 19;
pub const B_PLANKS_SPRUCE: u16 = 20;
pub const B_LEAVES_OAK: u16 = 21;
pub const B_LEAVES_BIRCH: u16 = 22;
pub const B_LEAVES_SPRUCE: u16 = 23;
pub const B_LEAVES_JUNGLE: u16 = 24;
pub const B_COAL_ORE: u16 = 25;
pub const B_IRON_ORE: u16 = 26;
pub const B_GOLD_ORE: u16 = 27;
pub const B_DIAMOND_ORE: u16 = 28;
pub const B_EMERALD_ORE: u16 = 29;
pub const B_VETA_LUMITA: u16 = 30;
pub const B_GLASS: u16 = 31;
pub const B_OBSIDIAN: u16 = 32;
pub const B_BRICKS: u16 = 33;
pub const B_STONE_BRICKS: u16 = 34;
pub const B_MOSSY_COBBLESTONE: u16 = 35;
pub const B_BOOKSHELF: u16 = 36;
pub const B_WOOL_WHITE: u16 = 37;
pub const B_FAROL_DE_CRISTAL: u16 = 38;
pub const B_BANCO_DE_TRABAJO: u16 = 39;
pub const B_FURNACE: u16 = 40;
pub const B_CHEST: u16 = 41;
pub const B_TORCH: u16 = 42;
pub const B_TALL_GRASS: u16 = 43;
pub const B_FLOWER_RED: u16 = 44;
pub const B_FLOWER_YELLOW: u16 = 45;
pub const B_DEAD_BUSH: u16 = 46;
pub const B_CACTUS: u16 = 47;
pub const B_BASALTO_HUECO: u16 = 48;
pub const B_ARENA_UMBRIA: u16 = 49;
pub const B_PIEDRA_PALIDA: u16 = 50;
pub const B_VETA_COBRE: u16 = 51;
pub const B_PLANKS_JUNGLE: u16 = 52;
pub const B_FARO: u16 = 53;
pub const B_FARO_ENCENDIDO: u16 = 54;
pub const B_CAMA: u16 = 55;
pub const B_PUERTA: u16 = 56;
pub const B_ANCLAJE_CUERDA: u16 = 57;
pub const B_VETA_TELURITA: u16 = 58;
// 59-74 water/lava levels
pub const B_ALTAR_MENOR: u16 = 75;
pub const B_ALTAR_MAYOR: u16 = 76;
pub const B_ALTAR_GUARDIAN_RAICES: u16 = 77;
pub const B_ALTAR_GUARDIAN_MARES: u16 = 78;
pub const B_ALTAR_GUARDIAN_CORAZON: u16 = 79;
pub const B_ALTAR_DEL_LATIDO: u16 = 80;
pub const B_YUNQUE_DE_VETAS: u16 = 81;

// No existe en blocks.js actual: JS usa ?.id ?? 0
pub const B_BROWN_MUSHROOM: u16 = 0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Biome {
    Ocean = 0,
    Beach = 1,
    Plains = 2,
    Forest = 3,
    BirchForest = 4,
    Taiga = 5,
    Jungle = 6,
    Desert = 7,
    Savanna = 8,
    Swamp = 9,
    Mountains = 10,
    SnowyTundra = 11,
    River = 12,
}

pub fn pick_biome(temp: f64, humid: f64, height: i32, sea_level: i32, river: f64, variant: f64) -> u8 {
    let sl = sea_level;
    if river > 0.92 && height < sl + 4 { return Biome::River as u8; }
    if height < sl - 3 { return Biome::Ocean as u8; }
    if height <= sl + 1 && temp > 0.3 { return Biome::Beach as u8; }
    if height > sl + 28 { return Biome::Mountains as u8; }
    if height > sl + 20 && temp < 0.2 { return Biome::Mountains as u8; }
    if temp < -0.45 { return Biome::SnowyTundra as u8; }
    if temp < -0.1 { return if humid > 0.05 { Biome::Taiga as u8 } else { Biome::SnowyTundra as u8 }; }
    if temp > 0.9 { return if humid > 0.45 { Biome::Jungle as u8 } else { Biome::Desert as u8 }; }
    if temp > 0.45 {
        return if humid < 0.15 { Biome::Desert as u8 }
        else if humid > 0.15 && humid < 0.5 { Biome::Savanna as u8 }
        else { Biome::Jungle as u8 };
    }
    if humid > 0.62 && height < sl + 5 { return Biome::Swamp as u8; }
    if humid > 0.5 { return Biome::Forest as u8; }
    if humid > 0.2 { return if variant > 0.2 { Biome::BirchForest as u8 } else { Biome::Forest as u8 }; }
    if humid > 0.05 { return Biome::Plains as u8; }
    Biome::Savanna as u8
}

#[derive(Clone, Copy)]
struct BiomeInfo {
    surface: u16,
    filler: u16,
    underwater: u16,
    tree_key: u16, // 0 = none
    tree_kind: TreeKind,
    tree_chance: f64,
    grass_chance: f64,
    flower_chance: f64,
    cactus_chance: f64,
    bush_chance: f64,
    mushroom_chance: f64,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum TreeKind { None, Oak, Birch, Spruce, Jungle, SwampOak, Acacia }

fn biome_info(biome: u8) -> BiomeInfo {
    match biome {
        0 => BiomeInfo { // OCEAN
            surface: B_SAND, filler: B_SAND, underwater: B_GRAVEL,
            tree_key: 0, tree_kind: TreeKind::None, tree_chance: 0.0,
            grass_chance: 0.01, flower_chance: 0.0, cactus_chance: 0.0, bush_chance: 0.002, mushroom_chance: 0.0,
        },
        1 => BiomeInfo { // BEACH
            surface: B_SAND, filler: B_SAND, underwater: B_SAND,
            tree_key: 0, tree_kind: TreeKind::None, tree_chance: 0.0,
            grass_chance: 0.012, flower_chance: 0.0, cactus_chance: 0.0, bush_chance: 0.012, mushroom_chance: 0.0,
        },
        2 => BiomeInfo { // PLAINS
            surface: B_GRASS_BLOCK, filler: B_DIRT, underwater: B_GRAVEL,
            tree_key: B_LOG_OAK, tree_kind: TreeKind::Oak, tree_chance: 0.004,
            grass_chance: 0.26, flower_chance: 0.055, cactus_chance: 0.0, bush_chance: 0.003, mushroom_chance: 0.001,
        },
        3 => BiomeInfo { // FOREST
            surface: B_GRASS_BLOCK, filler: B_DIRT, underwater: B_GRAVEL,
            tree_key: B_LOG_OAK, tree_kind: TreeKind::Oak, tree_chance: 0.055,
            grass_chance: 0.22, flower_chance: 0.03, cactus_chance: 0.0, bush_chance: 0.006, mushroom_chance: 0.024,
        },
        4 => BiomeInfo { // BIRCH_FOREST
            surface: B_GRASS_BLOCK, filler: B_DIRT, underwater: B_GRAVEL,
            tree_key: B_LOG_BIRCH, tree_kind: TreeKind::Birch, tree_chance: 0.055,
            grass_chance: 0.16, flower_chance: 0.022, cactus_chance: 0.0, bush_chance: 0.003, mushroom_chance: 0.012,
        },
        5 => BiomeInfo { // TAIGA
            surface: B_GRASS_BLOCK, filler: B_DIRT, underwater: B_GRAVEL,
            tree_key: B_LOG_SPRUCE, tree_kind: TreeKind::Spruce, tree_chance: 0.05,
            grass_chance: 0.1, flower_chance: 0.003, cactus_chance: 0.0, bush_chance: 0.01, mushroom_chance: 0.02,
        },
        6 => BiomeInfo { // JUNGLE
            surface: B_GRASS_BLOCK, filler: B_DIRT, underwater: B_GRAVEL,
            tree_key: B_LOG_JUNGLE, tree_kind: TreeKind::Jungle, tree_chance: 0.09,
            grass_chance: 0.42, flower_chance: 0.03, cactus_chance: 0.0, bush_chance: 0.008, mushroom_chance: 0.018,
        },
        7 => BiomeInfo { // DESERT
            surface: B_SAND, filler: B_SAND, underwater: B_SAND,
            tree_key: 0, tree_kind: TreeKind::None, tree_chance: 0.0,
            grass_chance: 0.0, flower_chance: 0.0, cactus_chance: 0.013, bush_chance: 0.018, mushroom_chance: 0.0,
        },
        8 => BiomeInfo { // SAVANNA
            surface: B_GRASS_BLOCK, filler: B_DIRT, underwater: B_GRAVEL,
            tree_key: B_LOG_OAK, tree_kind: TreeKind::Acacia, tree_chance: 0.008,
            grass_chance: 0.2, flower_chance: 0.004, cactus_chance: 0.0, bush_chance: 0.02, mushroom_chance: 0.0,
        },
        9 => BiomeInfo { // SWAMP
            surface: B_GRASS_BLOCK, filler: B_DIRT, underwater: B_CLAY,
            tree_key: B_LOG_OAK, tree_kind: TreeKind::SwampOak, tree_chance: 0.02,
            grass_chance: 0.24, flower_chance: 0.01, cactus_chance: 0.0, bush_chance: 0.016, mushroom_chance: 0.045,
        },
        10 => BiomeInfo { // MOUNTAINS
            surface: B_STONE, filler: B_STONE, underwater: B_GRAVEL,
            tree_key: B_LOG_SPRUCE, tree_kind: TreeKind::Spruce, tree_chance: 0.006,
            grass_chance: 0.02, flower_chance: 0.001, cactus_chance: 0.0, bush_chance: 0.008, mushroom_chance: 0.003,
        },
        11 => BiomeInfo { // SNOWY_TUNDRA
            surface: B_SNOW_BLOCK, filler: B_DIRT, underwater: B_GRAVEL,
            tree_key: B_LOG_SPRUCE, tree_kind: TreeKind::Spruce, tree_chance: 0.004,
            grass_chance: 0.006, flower_chance: 0.0, cactus_chance: 0.0, bush_chance: 0.004, mushroom_chance: 0.0,
        },
        12 => BiomeInfo { // RIVER
            surface: B_SAND, filler: B_SAND, underwater: B_GRAVEL,
            tree_key: 0, tree_kind: TreeKind::None, tree_chance: 0.0,
            grass_chance: 0.03, flower_chance: 0.003, cactus_chance: 0.0, bush_chance: 0.008, mushroom_chance: 0.004,
        },
        _ => biome_info(2),
    }
}
#[derive(Clone, Copy, Debug)]
pub struct Layer { pub min_y: i32, pub max_y: i32 }

pub fn get_layers(sea_level: i32) -> [Layer; 4] {
    let d = sea_level;
    let root = (d as f64 * 0.65).round() as i32;
    let heart = (d as f64 * 0.30).round() as i32;
    [
        Layer { min_y: sea_level, max_y: WORLD_HEIGHT - 1 }, // altos
        Layer { min_y: root, max_y: sea_level - 1 },          // raices
        Layer { min_y: heart, max_y: root - 1 },              // mares
        Layer { min_y: 0, max_y: heart - 1 },                 // corazon
    ]
}

#[inline]
fn idx(x: i32, y: i32, z: i32) -> usize {
    ((y << 8) | (z << 4) | x) as usize
}

// ---- Veins (gameplay/veins.js) ----
pub const VEIN_CELL: i32 = 12;
pub const VEIN_RADIUS: i32 = 4;
const VEIN_HALF: i32 = VEIN_CELL / 2;
const VEIN_CHANCE: f64 = 0.55;
const VEIN_STEPS: [[i32; 3]; 6] = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];

#[derive(Clone, Debug)]
pub struct VeinCell { pub x: i32, pub y: i32, pub z: i32 }
#[derive(Clone, Debug)]
pub struct VeinShape { pub cells: Vec<VeinCell>, pub root: VeinCell }

pub fn vein_shape(seed: u32, gx: i32, gy: i32, gz: i32) -> Option<VeinShape> {
    let s = seed;
    if hash3(gx, gy, gz, (s ^ 0x51a7e) as i32) >= VEIN_CHANCE { return None; }
    let mut rng = mulberry32((hash3(gx, gy, gz, (s ^ 0x29f31) as i32) * 4_294_967_296.0).floor() as u32);
    let length = 5 + (rng() * 4.0).floor() as i32;
    let mut seen: Vec<[i32;3]> = vec![[0,0,0]];
    let mut offsets: Vec<[i32;3]> = vec![[0,0,0]];
    for _ in 1..length {
        // shuffle dirs copy
        let mut dirs = VEIN_STEPS;
        for i in (1..dirs.len()).rev() {
            let j = (rng() * ((i + 1) as f64)).floor() as usize;
            dirs.swap(i, j);
        }
        let mut moved = false;
        let last = *offsets.last().unwrap();
        for [dx,dy,dz] in dirs {
            let ax = last[0] + dx;
            let ay = last[1] + dy;
            let az = last[2] + dz;
            if ax.abs() > VEIN_RADIUS || ay.abs() > VEIN_RADIUS || az.abs() > VEIN_RADIUS { continue; }
            if seen.iter().any(|p| p[0]==ax && p[1]==ay && p[2]==az) { continue; }
            seen.push([ax,ay,az]);
            offsets.push([ax,ay,az]);
            moved = true;
            break;
        }
        if !moved { break; }
    }
    let cx = gx * VEIN_CELL + VEIN_HALF;
    let cy = gy * VEIN_CELL + VEIN_HALF;
    let cz = gz * VEIN_CELL + VEIN_HALF;
    let mut cells: Vec<VeinCell> = offsets.iter().map(|[dx,dy,dz]| VeinCell { x: cx+dx, y: cy+dy, z: cz+dz }).collect();
    cells.sort_by(|a,b| a.y.cmp(&b.y).then(a.x.cmp(&b.x)).then(a.z.cmp(&b.z)));
    let root = cells[0].clone();
    Some(VeinShape { cells, root })
}
// ---- Ruins (gameplay/ruins.js) ----
#[derive(Clone, Copy)]
struct RuinDef { id: i32, ring: [f64;2], symbol: &'static str }
const RUINS: [RuinDef; 5] = [
    RuinDef { id: 1, ring: [120.0, 250.0], symbol: "faro" },
    RuinDef { id: 2, ring: [250.0, 450.0], symbol: "eco" },
    RuinDef { id: 3, ring: [300.0, 600.0], symbol: "musgo" },
    RuinDef { id: 4, ring: [400.0, 700.0], symbol: "onda" },
    RuinDef { id: 5, ring: [500.0, 800.0], symbol: "extrano" },
];

#[derive(Clone, Copy, Debug)]
struct RuinAnchor { id: i32, x: i32, z: i32, symbol: &'static str }

fn ruin_anchor(seed: u32, r: RuinDef) -> RuinAnchor {
    let s = seed as i32;
    let a = hash2(r.id * 97, s ^ 0x51a7, s ^ 0xa11c) * std::f64::consts::PI * 2.0;
    let t = hash2(s ^ 0x00d1, r.id * 131, r.id * 17);
    let rad = r.ring[0] + t * (r.ring[1] - r.ring[0]);
    RuinAnchor { id: r.id, x: (a.cos() * rad).round() as i32, z: (a.sin() * rad).round() as i32, symbol: r.symbol }
}

fn ruins_for_chunk(seed: u32, cx: i32, cz: i32, chunk_size: i32, pad: i32) -> Vec<RuinAnchor> {
    let min_x = cx * chunk_size - pad;
    let max_x = cx * chunk_size + chunk_size - 1 + pad;
    let min_z = cz * chunk_size - pad;
    let max_z = cz * chunk_size + chunk_size - 1 + pad;
    RUINS.iter().copied().map(|r| ruin_anchor(seed, r)).filter(|r| r.x >= min_x && r.x <= max_x && r.z >= min_z && r.z <= max_z).collect()
}

struct RuinBlock { dx: i32, dy: i32, dz: i32, block: u16 }
fn ruin_blocks(symbol: &str) -> Vec<RuinBlock> {
    let mut out: Vec<RuinBlock> = Vec::new();
    let stone = B_STONE_BRICKS;
    let moss = B_MOSSY_COBBLESTONE;
    let lamp = B_FAROL_DE_CRISTAL;
    let book = B_BOOKSHELF;
    let base = B_COBBLESTONE;
    for dz in -1..=1 {
        for dx in -1..=1 {
            let block = if (dx + dz) % 2 == 0 { moss } else { stone };
            out.push(RuinBlock { dx, dy: 0, dz, block });
        }
    }
    for dy in 1..=3 { out.push(RuinBlock { dx: 0, dy, dz: 0, block: stone }); }
    out.push(RuinBlock { dx: 0, dy: 4, dz: 0, block: if symbol == "extrano" { B_OBSIDIAN } else { lamp } });
    out.push(RuinBlock { dx: 1, dy: 1, dz: 0, block: book });
    out.push(RuinBlock { dx: -1, dy: 1, dz: 0, block: base });
    if symbol == "extrano" {
        out.push(RuinBlock { dx: 1, dy: 0, dz: 1, block: B_OBSIDIAN });
        out.push(RuinBlock { dx: -1, dy: 0, dz: -1, block: B_OBSIDIAN });
    } else {
        out.push(RuinBlock { dx: 1, dy: 0, dz: 1, block: base });
    }
    out
}

// ---- Special structures (gameplay/structures.js) ----
#[derive(Clone, Copy)]
struct StructureDef { kind: &'static str, altar: u16, ring: [f64;2], y_min: i32, y_max: i32 }
const GUARDIAN_CHAMBERS: [StructureDef; 3] = [
    StructureDef { kind: "golem_de_musgo", altar: B_ALTAR_GUARDIAN_RAICES, ring: [260.0, 520.0], y_min: 28, y_max: 52 },
    StructureDef { kind: "tejedora_madre", altar: B_ALTAR_GUARDIAN_MARES, ring: [320.0, 620.0], y_min: -5, y_max: 18 },
    StructureDef { kind: "coloso_de_cuarzo", altar: B_ALTAR_GUARDIAN_CORAZON, ring: [420.0, 760.0], y_min: -70, y_max: -30 },
];
const LATIDO_ALTAR: StructureDef = StructureDef { kind: "altar_del_latido", altar: B_ALTAR_DEL_LATIDO, ring: [520.0, 820.0], y_min: -95, y_max: -60 };

#[derive(Clone, Copy, Debug)]
struct StructureAnchor { _kind: &'static str, altar: u16, y_min: i32, y_max: i32, x: i32, z: i32 }

fn anchor_for(seed: u32, key: i32, ring: [f64;2]) -> (i32,i32) {
    let s = seed as i32;
    let a = hash2(key * 97, s ^ 0x7a11, s ^ 0x33d) * std::f64::consts::PI * 2.0;
    let t = hash2(s ^ 0x00d5, key * 131, key * 17);
    let r = ring[0] + t * (ring[1] - ring[0]);
    ((a.cos() * r).round() as i32, (a.sin() * r).round() as i32)
}

fn chamber_anchor(seed: u32, c: StructureDef) -> StructureAnchor {
    let key = match c.kind { "golem_de_musgo" => 1, "tejedora_madre" => 2, _ => 3 };
    let (x,z) = anchor_for(seed, key, c.ring);
    StructureAnchor { _kind: c.kind, altar: c.altar, y_min: c.y_min, y_max: c.y_max, x, z }
}
fn latido_altar_anchor(seed: u32) -> StructureAnchor {
    let (x,z) = anchor_for(seed, 4, LATIDO_ALTAR.ring);
    StructureAnchor { _kind: LATIDO_ALTAR.kind, altar: LATIDO_ALTAR.altar, y_min: LATIDO_ALTAR.y_min, y_max: LATIDO_ALTAR.y_max, x, z }
}
fn special_structures_for_chunk(seed: u32, cx: i32, cz: i32, chunk_size: i32, pad: i32) -> Vec<StructureAnchor> {
    let min_x = cx * chunk_size - pad;
    let max_x = cx * chunk_size + chunk_size - 1 + pad;
    let min_z = cz * chunk_size - pad;
    let max_z = cz * chunk_size + chunk_size - 1 + pad;
    let mut list: Vec<StructureAnchor> = GUARDIAN_CHAMBERS.iter().copied().map(|c| chamber_anchor(seed, c)).collect();
    list.push(latido_altar_anchor(seed));
    list.into_iter().filter(|s| s.x >= min_x && s.x <= max_x && s.z >= min_z && s.z <= max_z).collect()
}
struct StructBlock { dx: i32, dy: i32, dz: i32, block: u16 }
fn structure_blocks(altar: u16) -> Vec<StructBlock> {
    let mut out: Vec<StructBlock> = Vec::new();
    let floor = if altar == B_ALTAR_DEL_LATIDO { B_STONE_BRICKS } else { B_COBBLESTONE };
    let trim = if altar == B_ALTAR_DEL_LATIDO { B_OBSIDIAN } else { B_MOSSY_COBBLESTONE };
    for dz in -2i32..=2i32 {
        for dx in -2i32..=2i32 {
            let edge = dx.abs() == 2 || dz.abs() == 2;
            out.push(StructBlock { dx, dy: 0, dz, block: if edge { trim } else { floor } });
        }
    }
    for (dx,dz) in [(-2i32,-2i32),(2i32,-2i32),(-2i32,2i32),(2i32,2i32)] {
        for dy in 1..=3 { out.push(StructBlock { dx, dy, dz, block: B_STONE_BRICKS }); }
        out.push(StructBlock { dx, dy: 4, dz, block: B_FAROL_DE_CRISTAL });
    }
    out.push(StructBlock { dx: 0, dy: 1, dz: 0, block: altar });
    for dy in 1..=4 {
        for dz in -1i32..=1i32 {
            for dx in -1i32..=1i32 {
                if dx == 0 && dz == 0 && dy == 1 { continue; } // altar
                out.push(StructBlock { dx, dy, dz, block: B_AIR });
            }
        }
    }
    out
}

// ---- Story sites (gameplay/storySites.js) ----
#[derive(Clone, Copy)]
struct StorySiteDef { id: &'static str, ring: [f64;2] }
const STORY_SITES: [StorySiteDef; 3] = [
    StorySiteDef { id: "linterna_apagada", ring: [180.0, 320.0] },
    StorySiteDef { id: "faro_caido", ring: [320.0, 520.0] },
    StorySiteDef { id: "cuaderno_mojado", ring: [420.0, 680.0] },
];
#[derive(Clone, Copy, Debug)]
struct StorySiteAnchor { id: &'static str, x: i32, z: i32 }
fn story_site_anchor(seed: u32, sdef: StorySiteDef) -> StorySiteAnchor {
    let s = seed as i32;
    let id_len = sdef.id.len() as i32;
    let a = hash2(id_len * 97, s ^ 0x7a17, s ^ 0x51c3) * std::f64::consts::PI * 2.0;
    let t = hash2(s ^ 0x00d1, id_len * 131, 77);
    let r = sdef.ring[0] + t * (sdef.ring[1] - sdef.ring[0]);
    StorySiteAnchor { id: sdef.id, x: (a.cos() * r).round() as i32, z: (a.sin() * r).round() as i32 }
}
fn story_sites(seed: u32) -> Vec<StorySiteAnchor> {
    STORY_SITES.iter().copied().map(|s| story_site_anchor(seed, s)).collect()
}

pub struct GenChunk {
    pub blocks: Vec<u16>,
    pub heights: Vec<u8>,
    pub biomes: Vec<u8>,
    pub veins: Vec<u16>,
}

pub struct WorldGenerator {
    pub seed: u32,
    world_height: i32,
    sea_level: i32,
    n_cont: Noise,
    n_hills: Noise,
    n_mount: Noise,
    n_ridge: Noise,
    n_temp: Noise,
    n_humid: Noise,
    n_variant: Noise,
    n_river: Noise,
    n_cave1: Noise,
    n_cave2: Noise,
    n_ore: Noise,
    n_deep: Noise,
    n_detail: Noise,
    height_cache: HashMap<(i32,i32), i32>,
}

impl WorldGenerator {
    pub fn new(seed: u32) -> Self {
        let s = seed;
        Self {
            seed: s,
            world_height: WORLD_HEIGHT,
            sea_level: SEA_LEVEL,
            n_cont: Noise::new(s ^ 0x0123_4567),
            n_hills: Noise::new(s ^ 0x002a_3b4c),
            n_mount: Noise::new(s ^ 0x003c_4d5e),
            n_ridge: Noise::new(s ^ 0x004d_5e6f),
            n_temp: Noise::new(s ^ 0x005e_6f70),
            n_humid: Noise::new(s ^ 0x006f_7081),
            n_variant: Noise::new(s ^ 0x0070_8192),
            n_river: Noise::new(s ^ 0x0081_92a3),
            n_cave1: Noise::new(s ^ 0x0092_a3b4),
            n_cave2: Noise::new(s ^ 0x00a3_b4c5),
            n_ore: Noise::new(s ^ 0x00b4_c5d6),
            n_deep: Noise::new(s ^ 0x00d6_e7f8),
            n_detail: Noise::new(s ^ 0x00c5_d6e7),
            height_cache: HashMap::new(),
        }
    }

    pub fn height_at(&mut self, wx: i32, wz: i32) -> i32 {
        if let Some(&h) = self.height_cache.get(&(wx, wz)) { return h; }
        let h = self.height_at_uncached(wx, wz);
        if self.height_cache.len() > 4096 { self.height_cache.clear(); }
        self.height_cache.insert((wx, wz), h);
        h
    }

    fn height_at_uncached(&self, wx: i32, wz: i32) -> i32 {
        let (wxf, wzf) = (wx as f64, wz as f64);
        let sea = self.sea_level as f64;
        let cont = self.n_cont.fbm2(wxf / 520.0, wzf / 520.0, 3, 2.0, 0.5); // -1..1
        let hills = self.n_hills.fbm2(wxf / 96.0, wzf / 96.0, 4, 2.0, 0.5);
        let detail = self.n_detail.fbm2(wxf / 26.0, wzf / 26.0, 2, 2.0, 0.5);
        let mut h = sea + 2.0 + cont * 22.0 + hills * 11.0 + detail * 2.2;

        let mask_n = self.n_mount.fbm2(wxf / 360.0 + 31.7, wzf / 360.0 - 17.3, 2, 2.0, 0.5);
        let mask = smoothstep_f64(clamp_f64((mask_n - 0.02) * 3.2, 0.0, 1.0));
        if mask > 0.001 {
            let ridge = self.n_ridge.ridged2(wxf / 150.0, wzf / 150.0, 4);
            h += mask * (ridge * 52.0 - 8.0);
        }
        if cont < -0.35 {
            h = lerp_f64(h, sea - 8.0 + hills * 3.0, clamp_f64((-0.35 - cont) * 3.0, 0.0, 1.0));
        }
        let rn = self.n_river.fbm2(wxf / 240.0 + 11.3, wzf / 240.0 - 7.7, 2, 2.0, 0.5);
        let river = 1.0 - rn.abs();
        if river > 0.965 {
            h = lerp_f64(h, sea - 2.0, clamp_f64((river - 0.965) / 0.03, 0.0, 1.0));
        }
        clamp_f64(h.floor(), 4.0, (self.world_height - 12) as f64) as i32
    }

    pub fn biome_at(&mut self, wx: i32, wz: i32) -> u8 {
        let h = self.height_at(wx, wz);
        let (wxf, wzf) = (wx as f64, wz as f64);
        let temp = self.n_temp.fbm2(wxf / 480.0 + 100.0, wzf / 480.0 - 100.0, 2, 2.0, 0.5) * 2.1
            + self.n_detail.noise2(wxf / 70.0, wzf / 70.0) * 0.15;
        let humid = self.n_humid.fbm2(wxf / 440.0 - 55.0, wzf / 440.0 + 42.0, 2, 2.0, 0.5) * 2.1
            + self.n_detail.noise2(wxf / 60.0 + 13.0, wzf / 60.0 - 9.0) * 0.15;
        let variant = self.n_variant.fbm2(wxf / 300.0 + 7.0, wzf / 300.0 + 3.0, 2, 2.0, 0.5) * 2.5;
        let rn = self.n_river.fbm2(wxf / 240.0 + 11.3, wzf / 240.0 - 7.7, 2, 2.0, 0.5);
        let river = 1.0 - rn.abs();
        pick_biome(temp, humid, h, self.sea_level, river, variant)
    }
    pub fn generate_chunk(&mut self, cx: i32, cz: i32) -> GenChunk {
        let h_world = self.world_height;
        let sea = self.sea_level;
        let cs = CHUNK_SIZE;
        let mut blocks = vec![0u16; (cs as usize) * (cs as usize) * (h_world as usize)];
        let mut heights = vec![0u8; (cs as usize) * (cs as usize)];
        let mut biomes = vec![0u8; (cs as usize) * (cs as usize)];
        let base_x = cx * cs;
        let base_z = cz * cs;

        // 1. Columna base
        for z in 0..cs {
            for x in 0..cs {
                let wx = base_x + x;
                let wz = base_z + z;
                let h = self.height_at(wx, wz);
                let biome_id = self.biome_at(wx, wz);
                let ci = (z * cs + x) as usize;
                heights[ci] = h.clamp(0, 255) as u8;
                biomes[ci] = biome_id;
                let b = biome_info(biome_id);

                let underwater = h < sea;
                let top = if underwater {
                    if h < sea - 8 { b.underwater } else { B_SAND }
                } else {
                    b.surface
                };
                for y in 0..=h {
                    let mut id = B_STONE;
                    if y == 0 { id = B_BEDROCK; }
                    else if y <= 3 && hash3(wx, y, wz, self.seed as i32) < 0.55 - (y as f64) * 0.15 {
                        id = B_BEDROCK;
                    } else if y == h { id = top; }
                    else if y >= h - 3 {
                        id = if underwater {
                            if biome_id == Biome::Desert as u8 { B_SAND } else { b.filler }
                        } else { b.filler };
                    }
                    blocks[idx(x, y, z)] = id;
                }
                // Relleno de agua / hielo hasta el nivel del mar
                for y in (h + 1)..=sea {
                    if y >= 0 && y < h_world { blocks[idx(x, y, z)] = B_WATER; }
                }
                if underwater && biome_id == Biome::SnowyTundra as u8 && (sea - h) < 3 {
                    if sea >= 0 && sea < h_world { blocks[idx(x, sea, z)] = B_ICE; }
                }
            }
        }

        // 2. Cuevas
        self.carve_caves(&mut blocks, base_x, base_z);
        // 3. Minerales
        self.place_ores(&mut blocks, &biomes, &heights, base_x, base_z);
        // 3a. Vetas de lumita
        self.place_lumita_veins(&mut blocks, base_x, base_z);
        // 3b. Rocas profundas
        self.place_deep_rocks(&mut blocks, base_x, base_z);
        // 3c. Cuevas vivas
        self.dress_caves(&mut blocks, &heights, base_x, base_z);
        // 4. Árboles y cactus
        self.place_trees(&mut blocks, &heights, &biomes, base_x, base_z);
        // 5. Vegetación baja
        self.place_vegetation(&mut blocks, &heights, &biomes, base_x, base_z);
        // 6. Ruinas
        self.place_ruins(&mut blocks, &heights, base_x, base_z);
        // 6b. Estructuras especiales
        self.place_special_structures(&mut blocks, base_x, base_z);
        // 6c. Sitios de historias
        self.place_story_sites(&mut blocks, &heights, base_x, base_z);

        // 7. Vetas: posiciones compactas
        let mut vein_list: Vec<u16> = Vec::new();
        let vein_ids: [u16;8] = [B_COAL_ORE,B_IRON_ORE,B_GOLD_ORE,B_DIAMOND_ORE,B_EMERALD_ORE,B_VETA_LUMITA,B_VETA_COBRE,B_VETA_TELURITA];
        for i in 0..blocks.len() {
            let bid = blocks[i];
            if vein_ids.contains(&bid) {
                vein_list.push((i & 15) as u16);
                vein_list.push((i >> 8) as u16);
                vein_list.push(((i >> 4) & 15) as u16);
            }
        }

        GenChunk { blocks, heights, biomes, veins: vein_list }
    }
    fn carve_caves(&self, blocks: &mut [u16], base_x: i32, base_z: i32) {
        let h_world = self.world_height;
        let sea = self.sea_level;
        let gx_n: i32 = 5;
        let gz_n: i32 = 5;
        let gy_n: i32 = h_world / 4 + 1;
        let total = (gx_n * gz_n * gy_n) as usize;
        let mut grid1 = vec![0.0f32; total];
        let mut grid2 = vec![0.0f32; total];
        for gy in 0..gy_n {
            for gz in 0..gz_n {
                for gx in 0..gx_n {
                    let wx = (base_x + gx * 4) as f64;
                    let wy = (gy * 4) as f64;
                    let wz = (base_z + gz * 4) as f64;
                    let g = ((gy * gz_n + gz) * gx_n + gx) as usize;
                    grid1[g] = self.n_cave1.fbm3(wx / 38.0, wy / 26.0, wz / 38.0, 2, 2.0, 0.5) as f32;
                    grid2[g] = self.n_cave2.fbm3(wx / 38.0 + 9.1, wy / 26.0 - 4.2, wz / 38.0 + 2.7, 2, 2.0, 0.5) as f32;
                }
            }
        }
        let lerp = |a: f32, b: f32, t: f32| -> f32 { a + (b - a) * t };
        for z in 0..CHUNK_SIZE {
            let gz0 = z >> 2;
            let tz = ((z & 3) as f32) / 4.0;
            for x in 0..CHUNK_SIZE {
                let gx0 = x >> 2;
                let tx = ((x & 3) as f32) / 4.0;
                for y in 4..(h_world - 8) {
                    let cur = blocks[idx(x, y, z)];
                    if cur != B_STONE && cur != B_DIRT && cur != B_GRAVEL && cur != B_SAND { continue; }
                    let gy0 = y >> 2;
                    let ty = ((y & 3) as f32) / 4.0;
                    let g000 = ((gy0 * gz_n + gz0) * gx_n + gx0) as usize;
                    let g100 = g000 + 1;
                    let g010 = g000 + (gx_n as usize);
                    let g110 = g010 + 1;
                    let g001 = g000 + (gx_n as usize) * (gz_n as usize);
                    let g101 = g001 + 1;
                    let g011 = g001 + (gx_n as usize);
                    let g111 = g011 + 1;
                    let c00 = lerp(grid1[g000], grid1[g100], tx);
                    let c10 = lerp(grid1[g010], grid1[g110], tx);
                    let c01 = lerp(grid1[g001], grid1[g101], tx);
                    let c11 = lerp(grid1[g011], grid1[g111], tx);
                    let n1 = lerp(lerp(c00, c10, tz), lerp(c01, c11, tz), ty);
                    if n1 > 0.34 || n1 < -0.44 { continue; }
                    let d00 = lerp(grid2[g000], grid2[g100], tx);
                    let d10 = lerp(grid2[g010], grid2[g110], tx);
                    let d01 = lerp(grid2[g001], grid2[g101], tx);
                    let d11 = lerp(grid2[g011], grid2[g111], tx);
                    let n2 = lerp(lerp(d00, d10, tz), lerp(d01, d11, tz), ty);
                    let tunnel = (n1 - 0.12).abs() + (n2 + 0.05).abs() < 0.085;
                    let cavern = n1 * n1 + n2 * n2 < 0.022 && y < sea - 14;
                    let near_surface = y > sea + 38;
                    if !near_surface && (tunnel || cavern) {
                        blocks[idx(x, y, z)] = if y <= 9 { B_LAVA } else { B_AIR };
                    }
                }
            }
        }
    }
    fn place_ores(&self, blocks: &mut [u16], biomes: &[u8], heights: &[u8], base_x: i32, base_z: i32) {
        let sea = self.sea_level;
        let layers = get_layers(sea);
        let raices = layers[1];
        let _mares = layers[2];
        let corazon = layers[3];
        let seed_i = self.seed as i32;
        for z in 0..CHUNK_SIZE {
            for x in 0..CHUNK_SIZE {
                let wx = base_x + x;
                let wz = base_z + z;
                let ci = (z * CHUNK_SIZE + x) as usize;
                let surface = heights[ci] as i32;
                let biome_id = biomes[ci];
                let max_y = (surface - 1).min(sea + 38);
                let mut y = 1;
                while y <= max_y {
                    if blocks[idx(x, y, z)] != B_STONE { y += 1; continue; }
                    let gate = hash3(wx, y, wz, seed_i ^ 0x0f0f);
                    if gate > 0.35 { y += 1; continue; }
                    // Cobre: Raíces
                    if y >= raices.min_y && y <= raices.max_y && gate > 0.2 {
                        let v = self.n_ore.noise3(wx as f64 * 0.18 - 70.0, y as f64 * 0.18 + 24.0, wz as f64 * 0.18 + 51.0);
                        if v > 0.24 { blocks[idx(x, y, z)] = B_VETA_COBRE; y += 1; continue; }
                    }
                    // Telurita: Corazón
                    if y >= corazon.min_y && y <= corazon.max_y && gate > 0.24 {
                        let v = self.n_ore.noise3(wx as f64 * 0.2 - 13.0, y as f64 * 0.2 + 41.0, wz as f64 * 0.2 + 17.0);
                        if v > 0.26 { blocks[idx(x, y, z)] = B_VETA_TELURITA; y += 1; continue; }
                    }
                    // Diamante: Corazón
                    if y >= corazon.min_y && y <= corazon.max_y && gate < 0.07 {
                        let v = self.n_ore.noise3(wx as f64 * 0.21 + 7.0, y as f64 * 0.21 - 19.0, wz as f64 * 0.21 + 5.0);
                        if v > 0.38 { blocks[idx(x, y, z)] = B_DIAMOND_ORE; y += 1; continue; }
                    }
                    // Gold
                    if y < sea - 30 && gate > 0.27 {
                        let v = self.n_ore.noise3(wx as f64 * 0.2 + 50.0, y as f64 * 0.2, wz as f64 * 0.2 - 20.0);
                        if v > 0.3 { blocks[idx(x, y, z)] = B_GOLD_ORE; y += 1; continue; }
                    }
                    // Iron
                    if y < sea + 2 && gate > 0.22 {
                        let v = self.n_ore.noise3(wx as f64 * 0.21 - 30.0, y as f64 * 0.21 + 7.0, wz as f64 * 0.21 + 11.0);
                        if v > 0.27 { blocks[idx(x, y, z)] = B_IRON_ORE; y += 1; continue; }
                    }
                    // Coal
                    if y < sea + 30 && gate > 0.2 {
                        let v = self.n_ore.noise3(wx as f64 * 0.17 + 90.0, y as f64 * 0.17 - 40.0, wz as f64 * 0.17 + 33.0);
                        if v > 0.25 { blocks[idx(x, y, z)] = B_COAL_ORE; y += 1; continue; }
                    }
                    // Emerald (mountains)
                    if biome_id == Biome::Mountains as u8 && y > 10 && y < sea + 2 && gate > 0.28 {
                        let v = self.n_ore.noise3(wx as f64 * 0.24 + 17.0, y as f64 * 0.24, wz as f64 * 0.24 - 65.0);
                        if v > 0.33 { blocks[idx(x, y, z)] = B_EMERALD_ORE; }
                    }
                    y += 1;
                }
            }
        }
    }
    fn place_lumita_veins(&self, blocks: &mut [u16], base_x: i32, base_z: i32) {
        let layers = get_layers(self.sea_level);
        let mares = layers[2];
        let half = VEIN_CELL / 2;
        let pad = half + VEIN_RADIUS;
        let gx0 = ((base_x - pad) as f64 / VEIN_CELL as f64).floor() as i32;
        let gx1 = ((base_x + CHUNK_SIZE - 1 + pad) as f64 / VEIN_CELL as f64).floor() as i32;
        let gz0 = ((base_z - pad) as f64 / VEIN_CELL as f64).floor() as i32;
        let gz1 = ((base_z + CHUNK_SIZE - 1 + pad) as f64 / VEIN_CELL as f64).floor() as i32;
        let gy0 = ((mares.min_y - pad) as f64 / VEIN_CELL as f64).floor() as i32;
        let gy1 = ((mares.max_y + pad) as f64 / VEIN_CELL as f64).floor() as i32;
        for gy in gy0..=gy1 {
            for gz in gz0..=gz1 {
                for gx in gx0..=gx1 {
                    let shape = match vein_shape(self.seed, gx, gy, gz) { Some(s) => s, None => continue };
                    for c in &shape.cells {
                        if c.x < base_x || c.x >= base_x + CHUNK_SIZE || c.z < base_z || c.z >= base_z + CHUNK_SIZE || c.y < mares.min_y || c.y > mares.max_y { continue; }
                        let lx = c.x - base_x;
                        let lz = c.z - base_z;
                        let i = idx(lx, c.y, lz);
                        if blocks[i] == B_STONE { blocks[i] = B_VETA_LUMITA; }
                    }
                }
            }
        }
    }
    fn place_deep_rocks(&self, blocks: &mut [u16], base_x: i32, base_z: i32) {
        let n = &self.n_deep;
        let seed_i = self.seed as i32;
        let layers = get_layers(self.sea_level);
        let raices = layers[1];
        let mares = layers[2];
        let corazon = layers[3];
        let moss = B_MOSSY_COBBLESTONE;
        let max_y = raices.max_y;
        for z in 0..CHUNK_SIZE {
            for x in 0..CHUNK_SIZE {
                let wx = base_x + x;
                let wz = base_z + z;
                for y in 4..=max_y {
                    let i = idx(x, y, z);
                    if blocks[i] != B_STONE { continue; }
                    let gate = hash3(wx, y, wz, seed_i ^ 0x5d5d);
                    let rarity = hash3(wx, y, wz, seed_i ^ 0x51a7);
                    if gate > 0.42 { continue; }

                    if y >= corazon.min_y && y <= corazon.max_y {
                        let depth = clamp_f64((corazon.max_y - y) as f64 / (corazon.max_y - corazon.min_y).max(1) as f64, 0.0, 1.0);
                        let v = n.noise3(wx as f64 * 0.16 + 31.0, y as f64 * 0.16 - 12.0, wz as f64 * 0.16 + 47.0);
                        let ash = n.noise3(wx as f64 * 0.09 - 11.0, y as f64 * 0.08 + 4.0, wz as f64 * 0.09 + 19.0);
                        let heat = n.noise3(wx as f64 * 0.06 + 3.0, y as f64 * 0.05 - 7.0, wz as f64 * 0.06 + 13.0);
                        if v > -0.02 + (1.0 - depth) * 0.08 {
                            if ash > 0.32 || (heat > 0.24 && depth > 0.25) {
                                blocks[i] = B_GRAVEL;
                            } else if ash < -0.44 || (rarity > 0.982 && depth > 0.1) {
                                blocks[i] = B_COBBLESTONE;
                            } else {
                                blocks[i] = B_BASALTO_HUECO;
                            }
                        } else if rarity > 0.986 {
                            blocks[i] = if ash < -0.1 { B_COBBLESTONE } else { B_BASALTO_HUECO };
                        }
                    } else if y >= mares.min_y && y <= mares.max_y {
                        let depth = clamp_f64((mares.max_y - y) as f64 / (mares.max_y - mares.min_y).max(1) as f64, 0.0, 1.0);
                        let v = n.noise3(wx as f64 * 0.15 - 48.0, y as f64 * 0.15 + 23.0, wz as f64 * 0.15 - 9.0);
                        let wet = n.noise3(wx as f64 * 0.10 + 7.0, y as f64 * 0.07 - 13.0, wz as f64 * 0.10 + 2.0);
                        let basin = n.noise3(wx as f64 * 0.06 - 21.0, y as f64 * 0.05 + 8.0, wz as f64 * 0.06 + 11.0);
                        if v > 0.03 {
                            if wet > 0.24 || (basin > 0.28 && depth > 0.18) {
                                blocks[i] = if wet > 0.42 && basin > 0.05 { moss } else { B_GRAVEL };
                                if wet > 0.18 && wet <= 0.42 { blocks[i] = moss; }
                            } else if wet < -0.34 {
                                blocks[i] = B_ARENA_UMBRIA;
                            } else if wet < -0.18 {
                                blocks[i] = B_ARENA_UMBRIA;
                            } else {
                                blocks[i] = if basin < -0.25 { B_GRAVEL } else { B_ARENA_UMBRIA };
                            }
                        } else if rarity > 0.988 && wet > 0.05 {
                            blocks[i] = moss;
                        } else if rarity > 0.992 {
                            blocks[i] = if wet < -0.1 { B_ARENA_UMBRIA } else { B_COBBLESTONE };
                        }
                    } else if y >= raices.min_y && y <= raices.max_y {
                        let depth = clamp_f64((raices.max_y - y) as f64 / (raices.max_y - raices.min_y).max(1) as f64, 0.0, 1.0);
                        let v = n.noise3(wx as f64 * 0.15 + 12.0, y as f64 * 0.15 + 37.0, wz as f64 * 0.15 - 23.0);
                        let organic = n.noise3(wx as f64 * 0.11 - 5.0, y as f64 * 0.09 + 17.0, wz as f64 * 0.11 + 29.0);
                        let pocket = n.noise3(wx as f64 * 0.07 + 33.0, y as f64 * 0.06 - 9.0, wz as f64 * 0.07 - 14.0);
                        if v > 0.02 {
                            if organic > 0.18 || (pocket > 0.2 && organic > -0.08) {
                                blocks[i] = if gate < 0.16 { moss }
                                    else if gate < 0.28 { B_DIRT }
                                    else if organic > 0.42 { moss }
                                    else { B_PIEDRA_PALIDA };
                            } else if organic < -0.36 {
                                blocks[i] = if rarity > 0.7 { B_GRAVEL } else { B_COBBLESTONE };
                            } else {
                                blocks[i] = if rarity > 0.97 { moss } else { B_PIEDRA_PALIDA };
                            }
                        } else if rarity > 0.992 && depth < 0.75 {
                            blocks[i] = B_COBBLESTONE;
                        } else if rarity > 0.982 && organic > 0.05 {
                            blocks[i] = if organic > 0.28 { B_DIRT } else { moss };
                        }
                    }
                }
            }
        }
    }
    fn dress_caves(&self, blocks: &mut [u16], heights: &[u8], base_x: i32, base_z: i32) {
        let h_world = self.world_height;
        let layers = get_layers(self.sea_level);
        let raices = layers[1];
        let mares = layers[2];
        let corazon = layers[3];
        let moss = B_MOSSY_COBBLESTONE;
        let seed_i = self.seed as i32;
        for z in 0..CHUNK_SIZE {
            for x in 0..CHUNK_SIZE {
                let wx = base_x + x;
                let wz = base_z + z;
                let surface = heights[(z * CHUNK_SIZE + x) as usize] as i32;
                let top = (surface - 3).min(h_world - 2);
                let mut y = 6;
                while y <= top {
                    let i = idx(x, y, z);
                    let cur = blocks[i];
                    if cur != B_AIR { y += 1; continue; }
                    let below = blocks[idx(x, y - 1, z)];
                    let above = if y + 1 < h_world { blocks[idx(x, y + 1, z)] } else { 0 };
                    if below == B_AIR || below == B_WATER || below == B_LAVA { y += 1; continue; }
                    let gate = hash3(wx, y, wz, seed_i ^ 0xcafe);
                    let micro = hash3(wx, y, wz, seed_i ^ 0xa11ce);

                    // Mares Huecos
                    if y >= mares.min_y && y <= mares.max_y {
                        let wet = self.n_ore.noise3(wx as f64 * 0.08 + 5.0, y as f64 * 0.10, wz as f64 * 0.08 - 3.0);
                        let basin = self.n_cave2.noise3(wx as f64 * 0.06 - 17.0, y as f64 * 0.05 + 3.0, wz as f64 * 0.06 + 21.0);
                        let wet_zone = wet > -0.02 || basin > 0.14;
                        let deep_basin = basin > 0.24 || (wet > 0.12 && basin > 0.08);
                        let water_chance = if deep_basin { 0.045 } else if wet_zone { 0.02 } else { 0.006 };
                        if gate < water_chance && below != B_WATER {
                            let left = if x > 0 { blocks[idx(x - 1, y, z)] } else { 1 };
                            let right = if x < CHUNK_SIZE - 1 { blocks[idx(x + 1, y, z)] } else { 1 };
                            let front = if z > 0 { blocks[idx(x, y, z - 1)] } else { 1 };
                            let back = if z < CHUNK_SIZE - 1 { blocks[idx(x, y, z + 1)] } else { 1 };
                            let walls = [left,right,front,back].iter().filter(|&&v| v != B_AIR).count();
                            if walls >= 2 || (walls >= 1 && (wet > 0.04 || basin > 0.18)) {
                                blocks[i] = B_WATER;
                            }
                        } else if gate > 0.965 && (below == B_STONE || below == B_ARENA_UMBRIA || below == B_GRAVEL || below == B_COBBLESTONE || below == B_SAND) {
                            let by = y - 1;
                            let in_mares = by >= mares.min_y && by <= mares.max_y;
                            if !in_mares {
                                blocks[idx(x, by, z)] = if wet > -0.05 { moss } else { B_GRAVEL };
                            } else if wet > 0.08 {
                                blocks[idx(x, by, z)] = moss;
                            } else if wet < -0.28 {
                                blocks[idx(x, by, z)] = if basin < -0.05 { B_ARENA_UMBRIA } else { B_GRAVEL };
                            } else {
                                blocks[idx(x, by, z)] = B_ARENA_UMBRIA;
                            }
                        } else if gate > 0.993 && wet_zone && B_VETA_LUMITA != 0 && (below == B_STONE || below == B_ARENA_UMBRIA || below == B_GRAVEL) {
                            let by = y - 1;
                            if by >= mares.min_y && by <= mares.max_y { blocks[idx(x, by, z)] = B_VETA_LUMITA; }
                        } else if micro > 0.992 && above == B_AIR && (below == B_ARENA_UMBRIA || below == B_GRAVEL) {
                            blocks[idx(x, y - 1, z)] = if wet > -0.1 { moss } else { B_ARENA_UMBRIA };
                        } else if micro < 0.006 && below == B_STONE && wet_zone {
                            let by = y - 1;
                            if by >= mares.min_y && by <= mares.max_y {
                                blocks[idx(x, by, z)] = if wet < -0.15 { B_ARENA_UMBRIA } else { B_GRAVEL };
                            }
                        }
                        y += 1; continue;
                    }

                    // Raíces
                    if y >= raices.min_y && y <= raices.max_y {
                        let organic = self.n_detail.noise3(wx as f64 * 0.11 - 5.0, y as f64 * 0.09 + 17.0, wz as f64 * 0.11 + 29.0);
                        let pocket = self.n_cave1.noise3(wx as f64 * 0.07 + 33.0, y as f64 * 0.06 - 9.0, wz as f64 * 0.07 - 14.0);
                        let fungal = organic > 0.18 || pocket > 0.22;
                        let rocky = organic < -0.28 && pocket < -0.1;

                        if (below == B_STONE || below == B_DIRT || below == B_PIEDRA_PALIDA || below == B_GRAVEL || below == moss)
                            && gate < if fungal { 0.09 } else { 0.035 } {
                            if fungal && gate < 0.065 {
                                blocks[idx(x, y - 1, z)] = if gate < 0.02 { B_DIRT } else if gate < 0.05 { moss } else { B_DIRT };
                            } else if rocky {
                                blocks[idx(x, y - 1, z)] = if gate < 0.012 { B_GRAVEL } else { B_COBBLESTONE };
                            } else {
                                let by = y - 1;
                                let in_raices = by >= raices.min_y && by <= raices.max_y;
                                blocks[idx(x, by, z)] = if gate < 0.012 { B_GRAVEL } else if in_raices { B_PIEDRA_PALIDA } else { B_STONE };
                            }
                        } else if rocky && gate > 0.975 && (below == B_STONE || below == B_PIEDRA_PALIDA) {
                            blocks[idx(x, y - 1, z)] = B_COBBLESTONE;
                        } else if fungal && gate > 0.955 && (below == B_STONE || below == B_PIEDRA_PALIDA || below == B_DIRT || below == B_COBBLESTONE) {
                            blocks[idx(x, y - 1, z)] = moss;
                        } else if micro > 0.996 && below == B_PIEDRA_PALIDA {
                            blocks[idx(x, y - 1, z)] = if fungal { moss } else { B_COBBLESTONE };
                        }

                        let floor_after = blocks[idx(x, y - 1, z)];
                        if B_BROWN_MUSHROOM != 0 && above == B_AIR && (floor_after == B_DIRT || floor_after == moss) && fungal && micro < 0.035 {
                            blocks[i] = B_BROWN_MUSHROOM;
                        } else if B_BROWN_MUSHROOM != 0 && above == B_AIR && floor_after == B_PIEDRA_PALIDA && fungal && micro > 0.998 {
                            blocks[i] = B_BROWN_MUSHROOM;
                        }
                        y += 1; continue;
                    }

                    // Corazón
                    if y >= corazon.min_y && y <= corazon.max_y {
                        let depth = clamp_f64((corazon.max_y - y) as f64 / (corazon.max_y - corazon.min_y).max(1) as f64, 0.0, 1.0);
                        let heat = self.n_ore.noise3(wx as f64 * 0.07 - 40.0, y as f64 * 0.09 + 11.0, wz as f64 * 0.07 + 6.0);
                        let hot_zone = heat > 0.08 || depth > 0.45;
                        if gate < (if hot_zone { 0.022 + depth * 0.018 } else { 0.005 }) && below != B_LAVA && y < corazon.max_y - 2 {
                            let left = if x > 0 { blocks[idx(x - 1, y, z)] } else { 1 };
                            let right = if x < CHUNK_SIZE - 1 { blocks[idx(x + 1, y, z)] } else { 1 };
                            let front = if z > 0 { blocks[idx(x, y, z - 1)] } else { 1 };
                            let back = if z < CHUNK_SIZE - 1 { blocks[idx(x, y, z + 1)] } else { 1 };
                            let walls = [left,right,front,back].iter().filter(|&&v| v != B_AIR).count();
                            if (walls >= 2 || (depth > 0.55 && walls >= 1) || (heat > 0.28 && walls >= 1)) && below != B_LAVA {
                                blocks[i] = B_LAVA;
                            }
                        } else if gate > 0.978 && (below == B_STONE || below == B_BASALTO_HUECO || below == B_COBBLESTONE || below == B_GRAVEL) {
                            if heat > 0.14 || depth > 0.6 {
                                blocks[idx(x, y - 1, z)] = B_GRAVEL;
                            } else if heat < -0.3 {
                                blocks[idx(x, y - 1, z)] = B_COBBLESTONE;
                            } else {
                                blocks[idx(x, y - 1, z)] = B_BASALTO_HUECO;
                            }
                        } else if gate > 0.992 && depth > 0.25 && (below == B_BASALTO_HUECO || below == B_STONE) {
                            blocks[idx(x, y - 1, z)] = if micro > 0.55 { B_COBBLESTONE } else if micro < 0.15 { B_GRAVEL } else { B_BASALTO_HUECO };
                        } else if micro < 0.005 && hot_zone && (below == B_BASALTO_HUECO || below == B_COBBLESTONE) {
                            blocks[idx(x, y - 1, z)] = B_GRAVEL;
                        }
                        y += 1; continue;
                    }

                    y += 1;
                }
            }
        }
    }
    fn set_if_in_chunk(blocks: &mut [u16], h_world: i32, wx: i32, wy: i32, wz: i32, base_x: i32, base_z: i32, id: u16, only_air: bool) {
        let x = wx - base_x;
        let z = wz - base_z;
        if x < 0 || x >= CHUNK_SIZE || z < 0 || z >= CHUNK_SIZE || wy < 0 || wy >= h_world { return; }
        let i = idx(x, wy, z);
        if only_air && blocks[i] != B_AIR { return; }
        blocks[i] = id;
    }

    fn build_tree(&self, blocks: &mut [u16], wx: i32, ground_y: i32, wz: i32, kind: TreeKind, log_id: u16, base_x: i32, base_z: i32) {
        let h_world = self.world_height;
        let s = (((wx as i32).wrapping_mul(73856093i32)) ^ ((wz as i32).wrapping_mul(19349663i32)) ^ (self.seed as i32)) as u32;
        let mut rng = mulberry32(s);
        let leaf_id = match kind {
            TreeKind::Oak => B_LEAVES_OAK,
            TreeKind::Birch => B_LEAVES_BIRCH,
            TreeKind::Spruce => B_LEAVES_SPRUCE,
            TreeKind::Jungle => B_LEAVES_JUNGLE,
            TreeKind::SwampOak => B_LEAVES_OAK,
            TreeKind::Acacia => B_LEAVES_OAK,
            TreeKind::None => B_LEAVES_OAK,
        };
        // use inline calls (avoid double mutable borrow of blocks)

        match kind {
            TreeKind::Oak | TreeKind::Birch | TreeKind::SwampOak | TreeKind::Acacia => {
                let trunk_h = if kind == TreeKind::Birch { 5 + (rng() * 3.0).floor() as i32 }
                    else if kind == TreeKind::SwampOak { 5 + (rng() * 2.0).floor() as i32 }
                    else if kind == TreeKind::Acacia { 4 + (rng() * 2.0).floor() as i32 }
                    else { 4 + (rng() * 3.0).floor() as i32 };
                for i in 1..=trunk_h { Self::set_if_in_chunk(blocks,h_world,wx, ground_y + i, wz,base_x,base_z,log_id,false); }
                let top = ground_y + trunk_h;
                if kind == TreeKind::SwampOak || kind == TreeKind::Acacia {
                    for dy in -1..=1 {
                        let rad: i32 = if dy == 0 { 3 } else { 2 };
                        for dz in -rad..=rad {
                            for dx in -rad..=rad {
                                if dx.abs() == rad && dz.abs() == rad && (dy != 0 || rng() < 0.6) { continue; }
                                if dy == 1 && dx.abs() + dz.abs() > 2 { continue; }
                                Self::set_if_in_chunk(blocks,h_world,wx + dx, top + dy, wz + dz,base_x,base_z,leaf_id,true);
                            }
                        }
                    }
                    Self::set_if_in_chunk(blocks,h_world,wx, top + 2, wz,base_x,base_z,leaf_id,true);
                } else {
                    for dy in -2..=1 {
                        let rad: i32 = if dy >= 0 { 1 } else { 2 };
                        for dz in -rad..=rad {
                            for dx in -rad..=rad {
                                if dx.abs() == rad && dz.abs() == rad {
                                    if dy == 0 && rng() < 0.5 { continue; }
                                    if dy == -2 && rng() < 0.4 { continue; }
                                }
                                if dy == -2 && dx.abs() + dz.abs() > 2 { continue; }
                                Self::set_if_in_chunk(blocks,h_world,wx + dx, top + dy, wz + dz,base_x,base_z,leaf_id,true);
                            }
                        }
                    }
                }
            }
            TreeKind::Spruce | TreeKind::Jungle => {
                let trunk_h = if kind == TreeKind::Jungle { 8 + (rng() * 4.0).floor() as i32 } else { 6 + (rng() * 4.0).floor() as i32 };
                for i in 1..=trunk_h { Self::set_if_in_chunk(blocks,h_world,wx, ground_y + i, wz,base_x,base_z,log_id,false); }
                let top = ground_y + trunk_h;
                if kind == TreeKind::Spruce {
                    for layer in 0..7 {
                        let y = top + 1 - layer;
                        if y < ground_y + 2 { break; }
                        let mut rad: i32 = if layer == 0 { 0 } else if layer == 1 { 1 } else if layer == 2 { 1 } else if layer == 3 { 2 } else if layer == 4 { 2 } else { 3 };
                        if layer > 4 { rad = 2; }
                        for dz in -rad..=rad {
                            for dx in -rad..=rad {
                                if dx.abs() + dz.abs() > rad + 1 { continue; }
                                if dx.abs() == rad && dz.abs() == rad && rad > 1 && rng() < 0.6 { continue; }
                                Self::set_if_in_chunk(blocks,h_world,wx + dx, y, wz + dz,base_x,base_z,leaf_id,true);
                            }
                        }
                    }
                } else {
                    for dy in -1..=1 {
                        let rad: i32 = if dy == 0 { 3 } else { 2 };
                        for dz in -rad..=rad {
                            for dx in -rad..=rad {
                                if dx.abs() == rad && dz.abs() == rad { continue; }
                                Self::set_if_in_chunk(blocks,h_world,wx + dx, top + dy, wz + dz,base_x,base_z,leaf_id,true);
                            }
                        }
                    }
                    Self::set_if_in_chunk(blocks,h_world,wx, top + 2, wz,base_x,base_z,leaf_id,true);
                    Self::set_if_in_chunk(blocks,h_world,wx + 1, top + 2, wz,base_x,base_z,leaf_id,true);
                }
            }
            TreeKind::None => {}
        }
    }

    fn place_trees(&mut self, blocks: &mut [u16], heights: &[u8], biomes_arr: &[u8], base_x: i32, base_z: i32) {
        let h_world = self.world_height;
        let sea = self.sea_level;
        let margin = 2;
        for wz in (base_z - margin)..(base_z + CHUNK_SIZE + margin) {
            for wx in (base_x - margin)..(base_x + CHUNK_SIZE + margin) {
                if wx.abs() < 12 && wz.abs() < 12 { continue; }
                let h = self.height_at(wx, wz);
                if h <= sea + 1 || h > h_world - 14 { continue; }
                let biome_id = self.biome_at(wx, wz);
                let bi = biome_info(biome_id);
                if bi.tree_key == 0 || bi.tree_chance <= 0.0 { continue; }
                let r = hash2(wx, wz, (self.seed ^ 0x1234) as i32);
                let density = 0.55 + 0.75 * (self.n_detail.noise2(wx as f64 / 28.0, wz as f64 / 28.0) + 0.5);
                if r > bi.tree_chance * density { continue; }
                let r2 = hash2(wx, wz, (self.seed ^ 0x4321) as i32);
                if r2 < 0.42 { continue; }
                self.build_tree(blocks, wx, h, wz, bi.tree_kind, bi.tree_key, base_x, base_z);
            }
        }
        let _ = (heights, biomes_arr); // silence unused in this signature
    }
    fn place_vegetation(&self, blocks: &mut [u16], heights: &[u8], biomes_arr: &[u8], base_x: i32, base_z: i32) {
        let h_world = self.world_height;
        let sea = self.sea_level;
        let seed_i = self.seed as i32;
        for z in 0..CHUNK_SIZE {
            for x in 0..CHUNK_SIZE {
                let wx = base_x + x;
                let wz = base_z + z;
                let ci = (z * CHUNK_SIZE + x) as usize;
                let h = heights[ci] as i32;
                if h + 1 >= h_world - 1 { continue; }
                if wx.abs() < 8 && wz.abs() < 8 { continue; } // claro de aparición
                let above = blocks[idx(x, h + 1, z)];
                if above != B_AIR || h < sea { continue; }
                let surf = blocks[idx(x, h, z)];
                let biome_id = biomes_arr[ci];
                let bi = biome_info(biome_id);
                let r = hash2(wx, wz, seed_i ^ 0x55aa);
                let r2 = hash2(wx, wz, seed_i ^ 0x77cc);
                let r3 = hash2(wx, wz, seed_i ^ 0x1bcd);
                let _r4 = hash2(wx, wz, seed_i ^ 0xa5c3);
                let patch_noise = self.n_detail.noise2(wx as f64 / 24.0 + 3.0, wz as f64 / 24.0 - 7.0);
                let patch = 0.55 + 0.75 * (patch_noise + 0.5);
                let moist_patch = self.n_detail.noise2(wx as f64 / 18.0 - 11.0, wz as f64 / 18.0 + 4.0);
                let grass_mul = match biome_id {
                    2 => 0.7,  // PLAINS
                    8 => 0.42, // SAVANNA
                    11 => 0.1, // SNOWY_TUNDRA
                    3 | 4 => 0.95, // FOREST/BIRCH
                    6 => 1.25, // JUNGLE
                    9 => 1.05, // SWAMP
                    5 => 0.65, // TAIGA
                    12 => 0.85, // RIVER
                    _ => 0.55,
                };
                let setb = |blocks: &mut [u16], id: u16| { blocks[idx(x, h + 1, z)] = id; };

                if surf == B_GRASS_BLOCK {
                    let mushroom_chance = bi.mushroom_chance * patch;
                    let flower_chance = bi.flower_chance * patch;
                    let grass_chance = bi.grass_chance * grass_mul * patch;
                    let bush_chance = bi.bush_chance * (0.6 + 0.4 * patch);

                    match biome_id {
                        9 => { // SWAMP
                            if B_BROWN_MUSHROOM != 0 && r < mushroom_chance + if moist_patch > 0.12 { 0.015 } else { 0.0 } {
                                setb(blocks, B_BROWN_MUSHROOM);
                            } else if B_DEAD_BUSH != 0 && r < mushroom_chance + bush_chance * 0.75 {
                                setb(blocks, B_DEAD_BUSH);
                            } else if B_TALL_GRASS != 0 && r < mushroom_chance + bush_chance * 0.75 + grass_chance {
                                setb(blocks, B_TALL_GRASS);
                            } else if r < mushroom_chance + bush_chance * 0.75 + grass_chance + flower_chance * 0.5 {
                                setb(blocks, if r2 < 0.7 { B_FLOWER_YELLOW } else { B_FLOWER_RED });
                            } else if B_BROWN_MUSHROOM != 0 && r2 > 0.985 && moist_patch > 0.25 {
                                setb(blocks, B_BROWN_MUSHROOM);
                            }
                        }
                        6 => { // JUNGLE
                            if B_TALL_GRASS != 0 && r < grass_chance {
                                setb(blocks, B_TALL_GRASS);
                            } else if r < grass_chance + flower_chance {
                                setb(blocks, if r2 < 0.35 { B_FLOWER_YELLOW } else { B_FLOWER_RED });
                            } else if B_BROWN_MUSHROOM != 0 && r < grass_chance + flower_chance + mushroom_chance * if moist_patch > 0.05 { 1.2 } else { 0.5 } {
                                setb(blocks, B_BROWN_MUSHROOM);
                            } else if B_DEAD_BUSH != 0 && r < grass_chance + flower_chance + mushroom_chance + bush_chance * 0.4 {
                                setb(blocks, B_DEAD_BUSH);
                            } else if B_TALL_GRASS != 0 && r2 > 0.9 && r3 > 0.45 {
                                setb(blocks, B_TALL_GRASS);
                            }
                        }
                        3 => { // FOREST
                            let shady = moist_patch > 0.08 || patch_noise > 0.18;
                            if B_BROWN_MUSHROOM != 0 && r < mushroom_chance * if shady { 1.4 } else { 0.7 } {
                                setb(blocks, B_BROWN_MUSHROOM);
                            } else if r < mushroom_chance * 1.1 + flower_chance {
                                setb(blocks, if r2 < 0.5 { B_FLOWER_YELLOW } else { B_FLOWER_RED });
                            } else if B_TALL_GRASS != 0 && r < mushroom_chance * 1.1 + flower_chance + grass_chance {
                                setb(blocks, B_TALL_GRASS);
                            } else if B_DEAD_BUSH != 0 && r < mushroom_chance * 1.1 + flower_chance + grass_chance + bush_chance {
                                setb(blocks, B_DEAD_BUSH);
                            }
                        }
                        4 => { // BIRCH_FOREST
                            if r < flower_chance {
                                setb(blocks, if r2 < 0.65 { B_FLOWER_YELLOW } else { B_FLOWER_RED });
                            } else if B_TALL_GRASS != 0 && r < flower_chance + grass_chance {
                                setb(blocks, B_TALL_GRASS);
                            } else if B_BROWN_MUSHROOM != 0 && r < flower_chance + grass_chance + mushroom_chance * 0.8 {
                                setb(blocks, B_BROWN_MUSHROOM);
                            } else if B_DEAD_BUSH != 0 && r < flower_chance + grass_chance + mushroom_chance + bush_chance {
                                setb(blocks, B_DEAD_BUSH);
                            }
                        }
                        5 => { // TAIGA
                            if B_BROWN_MUSHROOM != 0 && r < mushroom_chance + if moist_patch > 0.2 { 0.008 } else { 0.0 } {
                                setb(blocks, B_BROWN_MUSHROOM);
                            } else if B_DEAD_BUSH != 0 && r < mushroom_chance + bush_chance {
                                setb(blocks, B_DEAD_BUSH);
                            } else if B_TALL_GRASS != 0 && r < mushroom_chance + bush_chance + grass_chance {
                                setb(blocks, B_TALL_GRASS);
                            } else if r < mushroom_chance + bush_chance + grass_chance + flower_chance {
                                setb(blocks, B_FLOWER_YELLOW);
                            }
                        }
                        2 => { // PLAINS
                            let meadow = patch_noise > 0.05;
                            if B_TALL_GRASS != 0 && r < grass_chance {
                                setb(blocks, B_TALL_GRASS);
                            } else if r < grass_chance + flower_chance * if meadow { 1.25 } else { 0.6 } {
                                setb(blocks, if r2 < 0.58 { B_FLOWER_YELLOW } else { B_FLOWER_RED });
                            } else if B_BROWN_MUSHROOM != 0 && r < grass_chance + flower_chance + mushroom_chance && moist_patch > 0.28 {
                                setb(blocks, B_BROWN_MUSHROOM);
                            } else if B_DEAD_BUSH != 0 && r < grass_chance + flower_chance + mushroom_chance + bush_chance {
                                setb(blocks, B_DEAD_BUSH);
                            }
                        }
                        8 => { // SAVANNA
                            if B_TALL_GRASS != 0 && r < grass_chance {
                                setb(blocks, B_TALL_GRASS);
                            } else if B_DEAD_BUSH != 0 && r < grass_chance + bush_chance {
                                setb(blocks, B_DEAD_BUSH);
                            } else if r < grass_chance + bush_chance + flower_chance && r2 > 0.6 {
                                setb(blocks, B_FLOWER_YELLOW);
                            } else if B_DEAD_BUSH != 0 && r2 > 0.992 && moist_patch < -0.1 {
                                setb(blocks, B_DEAD_BUSH);
                            }
                        }
                        _ => { // generic
                            if B_BROWN_MUSHROOM != 0 && r < mushroom_chance {
                                setb(blocks, B_BROWN_MUSHROOM);
                            } else if r < mushroom_chance + flower_chance {
                                setb(blocks, if r2 < 0.55 { B_FLOWER_YELLOW } else { B_FLOWER_RED });
                            } else if B_TALL_GRASS != 0 && r < mushroom_chance + flower_chance + grass_chance {
                                setb(blocks, B_TALL_GRASS);
                            } else if B_DEAD_BUSH != 0 && r < mushroom_chance + flower_chance + grass_chance + bush_chance {
                                setb(blocks, B_DEAD_BUSH);
                            }
                        }
                    }
                } else if surf == B_SAND && biome_id == Biome::Desert as u8 {
                    let cactus_chance = bi.cactus_chance;
                    let dune = patch_noise > 0.1;
                    if r < cactus_chance {
                        let ch = 1 + (hash2(wx, wz, seed_i ^ 0x99ee) * 3.0).floor() as i32;
                        for k in 1..=ch {
                            if h + k < h_world { blocks[idx(x, h + k, z)] = B_CACTUS; }
                        }
                    } else if B_DEAD_BUSH != 0 && r < cactus_chance + bi.bush_chance * if dune { 0.7 } else { 1.2 } {
                        setb(blocks, B_DEAD_BUSH);
                    } else if B_DEAD_BUSH != 0 && r2 > 0.992 && r3 < 0.25 {
                        setb(blocks, B_DEAD_BUSH);
                    }
                } else if surf == B_SAND && biome_id == Biome::Beach as u8 {
                    if B_DEAD_BUSH != 0 && r < bi.bush_chance * if patch_noise > 0.2 { 1.2 } else { 0.7 } {
                        setb(blocks, B_DEAD_BUSH);
                    } else if B_TALL_GRASS != 0 && r2 < bi.grass_chance * 0.45 {
                        setb(blocks, B_TALL_GRASS);
                    }
                } else if surf == B_SAND && biome_id == Biome::River as u8 {
                    if B_TALL_GRASS != 0 && r < bi.grass_chance * 0.9 {
                        setb(blocks, B_TALL_GRASS);
                    } else if B_DEAD_BUSH != 0 && r2 < bi.bush_chance * if moist_patch < -0.1 { 1.2 } else { 0.7 } {
                        setb(blocks, B_DEAD_BUSH);
                    } else if B_BROWN_MUSHROOM != 0 && r3 > 0.988 && moist_patch > 0.25 {
                        setb(blocks, B_BROWN_MUSHROOM);
                    }
                } else if surf == B_SNOW_BLOCK && biome_id == Biome::SnowyTundra as u8 {
                    if B_DEAD_BUSH != 0 && r < bi.bush_chance * if patch_noise > 0.15 { 0.3 } else { 1.0 } {
                        setb(blocks, B_DEAD_BUSH);
                    } else if B_TALL_GRASS != 0 && r2 < bi.grass_chance * 0.35 && moist_patch > 0.1 {
                        setb(blocks, B_TALL_GRASS);
                    }
                } else if surf == B_STONE && biome_id == Biome::Mountains as u8 {
                    if B_DEAD_BUSH != 0 && r < bi.bush_chance * 0.6 {
                        setb(blocks, B_DEAD_BUSH);
                    } else if B_TALL_GRASS != 0 && r2 < bi.grass_chance * 0.35 && moist_patch > 0.2 {
                        setb(blocks, B_TALL_GRASS);
                    }
                }
            }
        }
    }
    pub fn block_id_by_name(name: &str) -> Option<u16> {
        Some(match name {
            "air" => B_AIR,
            "stone" => B_STONE,
            "grass_block" => B_GRASS_BLOCK,
            "dirt" => B_DIRT,
            "cobblestone" => B_COBBLESTONE,
            "bedrock" => B_BEDROCK,
            "sand" => B_SAND,
            "gravel" => B_GRAVEL,
            "clay" => B_CLAY,
            "sandstone" => B_SANDSTONE,
            "snow_block" => B_SNOW_BLOCK,
            "ice" => B_ICE,
            "water" => B_WATER,
            "lava" => B_LAVA,
            "log_oak" => B_LOG_OAK,
            "log_birch" => B_LOG_BIRCH,
            "log_spruce" => B_LOG_SPRUCE,
            "log_jungle" => B_LOG_JUNGLE,
            "planks_oak" => B_PLANKS_OAK,
            "leaves_oak" => B_LEAVES_OAK,
            "leaves_birch" => B_LEAVES_BIRCH,
            "leaves_spruce" => B_LEAVES_SPRUCE,
            "leaves_jungle" => B_LEAVES_JUNGLE,
            "coal_ore" => B_COAL_ORE,
            "iron_ore" => B_IRON_ORE,
            "gold_ore" => B_GOLD_ORE,
            "diamond_ore" => B_DIAMOND_ORE,
            "emerald_ore" => B_EMERALD_ORE,
            "veta_lumita" => B_VETA_LUMITA,
            "obsidian" => B_OBSIDIAN,
            "stone_bricks" => B_STONE_BRICKS,
            "mossy_cobblestone" => B_MOSSY_COBBLESTONE,
            "bookshelf" => B_BOOKSHELF,
            "farol_de_cristal" => B_FAROL_DE_CRISTAL,
            "chest" => B_CHEST,
            "torch" => B_TORCH,
            "tall_grass" => B_TALL_GRASS,
            "flower_red" => B_FLOWER_RED,
            "flower_yellow" => B_FLOWER_YELLOW,
            "dead_bush" => B_DEAD_BUSH,
            "cactus" => B_CACTUS,
            "basalto_hueco" => B_BASALTO_HUECO,
            "arena_umbria" => B_ARENA_UMBRIA,
            "piedra_palida" => B_PIEDRA_PALIDA,
            "veta_cobre" => B_VETA_COBRE,
            "faro" => B_FARO,
            "veta_telurita" => B_VETA_TELURITA,
            "altar_guardian_raices" => B_ALTAR_GUARDIAN_RAICES,
            "altar_guardian_mares" => B_ALTAR_GUARDIAN_MARES,
            "altar_guardian_corazon" => B_ALTAR_GUARDIAN_CORAZON,
            "altar_del_latido" => B_ALTAR_DEL_LATIDO,
            _ => return None,
        })
    }

    fn place_ruins(&mut self, blocks: &mut [u16], heights: &[u8], base_x: i32, base_z: i32) {
        let h_world = self.world_height;
        let sea = self.sea_level;
        let ruins = ruins_for_chunk(self.seed, (base_x as f64 / CHUNK_SIZE as f64).floor() as i32, (base_z as f64 / CHUNK_SIZE as f64).floor() as i32, CHUNK_SIZE, 4);
        for ruin in ruins {
            let ax = ruin.x - base_x;
            let az = ruin.z - base_z;
            let surface = if ax >= 0 && ax < CHUNK_SIZE && az >= 0 && az < CHUNK_SIZE {
                heights[(az * CHUNK_SIZE + ax) as usize] as i32
            } else {
                self.height_at(ruin.x, ruin.z)
            };
            if surface <= sea + 1 { continue; }
            let parts = ruin_blocks(ruin.symbol);
            for p in parts {
                let wx = ruin.x + p.dx;
                let wz = ruin.z + p.dz;
                let lx = wx - base_x;
                let lz = wz - base_z;
                if lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE { continue; }
                let wy = surface + p.dy;
                if wy < 1 || wy >= h_world - 2 { continue; }
                let id = p.block;
                let i = idx(lx, wy, lz);
                let cur = blocks[i];
                if cur == B_BEDROCK || cur == B_WATER || cur == B_LAVA { continue; }
                blocks[i] = id;
            }
        }
    }

    fn place_special_structures(&mut self, blocks: &mut [u16], base_x: i32, base_z: i32) {
        let h_world = self.world_height;
        let structures = special_structures_for_chunk(self.seed, (base_x as f64 / CHUNK_SIZE as f64).floor() as i32, (base_z as f64 / CHUNK_SIZE as f64).floor() as i32, CHUNK_SIZE, 8);
        let keep_ids: [u16; 10] = [B_STONE_BRICKS, B_COBBLESTONE, B_MOSSY_COBBLESTONE, B_OBSIDIAN, B_FAROL_DE_CRISTAL, B_ALTAR_GUARDIAN_RAICES, B_ALTAR_GUARDIAN_MARES, B_ALTAR_GUARDIAN_CORAZON, B_ALTAR_DEL_LATIDO, B_AIR /* unused but harmless */];
        for s in structures {
            let t = (((self.seed as f64) * 0.001 + ((s.x + s.z) as f64) * 0.01).sin() + 1.0) / 2.0;
            let base_y = (s.y_min as f64 + t * ((s.y_max - s.y_min) as f64)).round() as i32;
            let parts = structure_blocks(s.altar);
            for p in &parts {
                let wx = s.x + p.dx;
                let wz = s.z + p.dz;
                let lx = wx - base_x;
                let lz = wz - base_z;
                if lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE { continue; }
                let wy = base_y + p.dy;
                if wy < 2 || wy >= h_world - 2 { continue; }
                let i = idx(lx, wy, lz);
                let cur = blocks[i];
                if cur == B_BEDROCK { continue; }
                blocks[i] = p.block;
            }
            // pocket of air around chamber
            for dy in 1..=5 {
                for dz in -3..=3 {
                    for dx in -3..=3 {
                        let wx = s.x + dx;
                        let wz = s.z + dz;
                        let lx = wx - base_x;
                        let lz = wz - base_z;
                        if lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE { continue; }
                        let wy = base_y + dy;
                        if wy < 2 || wy >= h_world - 2 { continue; }
                        let i = idx(lx, wy, lz);
                        let cur = blocks[i];
                        if cur == B_BEDROCK || cur == B_WATER || cur == B_LAVA { continue; }
                        if keep_ids.contains(&cur) { continue; }
                        blocks[i] = B_AIR;
                    }
                }
            }
        }
    }

    fn place_story_sites(&mut self, blocks: &mut [u16], heights: &[u8], base_x: i32, base_z: i32) {
        let h_world = self.world_height;
        let sea = self.sea_level;
        let sites = story_sites(self.seed);
        for s in sites {
            let lx = s.x - base_x;
            let lz = s.z - base_z;
            if lx < 2 || lx >= CHUNK_SIZE - 2 || lz < 2 || lz >= CHUNK_SIZE - 2 { continue; }
            match s.id {
                "linterna_apagada" => {
                    let y = heights[(lz * CHUNK_SIZE + lx) as usize] as i32;
                    if y < sea + 2 || y >= h_world - 5 { continue; }
                    let chest = B_CHEST;
                    let torch = B_TORCH;
                    let cob = B_COBBLESTONE;
                    for dx in -1..=1 {
                        for dz in -1..=1 {
                            let i = idx(lx + dx, y, lz + dz);
                            if blocks[i] != B_BEDROCK { blocks[i] = cob; }
                        }
                    }
                    blocks[idx(lx, y + 1, lz)] = chest;
                    if torch != 0 { blocks[idx(lx + 1, y + 1, lz)] = torch; }
                    blocks[idx(lx - 1, y + 1, lz - 1)] = cob;
                }
                "faro_caido" => {
                    let y = heights[(lz * CHUNK_SIZE + lx) as usize] as i32;
                    if y < sea + 1 || y >= h_world - 6 { continue; }
                    let faro = B_FARO;
                    let cob = B_COBBLESTONE;
                    let gravel = B_GRAVEL;
                    for dx in -1..=1 {
                        for dz in -1..=1 {
                            let b = if dx == 0 && dz == 0 { cob }
                                else if hash3(s.x + dx, y, s.z + dz, self.seed as i32) < 0.5 { gravel }
                                else { cob };
                            let i = idx(lx + dx, y, lz + dz);
                            if blocks[i] != B_BEDROCK { blocks[i] = b; }
                        }
                    }
                    blocks[idx(lx, y + 1, lz)] = faro;
                    blocks[idx(lx + 1, y + 1, lz)] = gravel;
                }
                "cuaderno_mojado" => {
                    let layers = get_layers(sea);
                    let mares = layers[2];
                    let y = (mares.min_y + 4).max((mares.max_y - 4).min(-20));
                    let cob = B_COBBLESTONE;
                    let plank = B_PLANKS_OAK;
                    let chest = B_CHEST;
                    for dx in -2..=2 {
                        for dz in -2..=2 {
                            let wxp = lx + dx;
                            let wzp = lz + dz;
                            if wxp < 0 || wxp >= CHUNK_SIZE || wzp < 0 || wzp >= CHUNK_SIZE { continue; }
                            for dy in 0..=3 {
                                let wy = y + dy;
                                if wy < 2 || wy >= h_world - 2 { continue; }
                                let border = dx.abs() == 2 || dz.abs() == 2;
                                if dy == 0 || (border && dy < 3) {
                                    let id = if dy == 0 { plank } else { cob };
                                    blocks[idx(wxp, wy, wzp)] = if id == 0 { B_AIR } else { id };
                                } else if border && dy >= 3 {
                                    blocks[idx(wxp, wy, wzp)] = B_AIR;
                                } else {
                                    blocks[idx(wxp, wy, wzp)] = B_AIR;
                                }
                            }
                        }
                    }
                    blocks[idx(lx, y + 1, lz)] = chest;
                    blocks[idx(lx + 1, y + 1, lz)] = B_TORCH;
                }
                _ => {}
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hash_u16(arr: &[u16]) -> u32 {
        let mut h: u32 = 2166136261;
        for &v in arr {
            h ^= (v & 0xff) as u32; h = h.wrapping_mul(16777619);
            h ^= ((v >> 8) & 0xff) as u32; h = h.wrapping_mul(16777619);
        }
        h
    }
    fn hash_u8(arr: &[u8]) -> u32 {
        let mut h: u32 = 2166136261;
        for &v in arr { h ^= v as u32; h = h.wrapping_mul(16777619); }
        h
    }
    fn at(blocks: &[u16], x: i32, y: i32, z: i32) -> u16 { blocks[idx(x,y,z)] }

    #[test]
    fn parity_with_js_fixture_seed_12345() {
        // Fixture generado desde JS (src/terrain/WorldGenerator.js) con seed=12345, WORLD_HEIGHT=192.
        // Picks: [[0,0,0],[8,64,8],[0,SEA_LEVEL,0],[15,SEA_LEVEL,15],[4,10,4],[7,120,9],[2,30,13],[12,150,3],[0,1,0],[15,191,15],[3,SEA_LEVEL-1,5]]
        struct Case { cx:i32, cz:i32, blocks_hash:u32, heights_hash:u32, biomes_hash:u32, veins_hash:u32, non_air:usize, veins_len:usize, samples:[u16;11] }
        let cases = [
            Case { cx:0, cz:0, blocks_hash:3306004974, heights_hash:2849593361, biomes_hash:2647363013, veins_hash:3075581633, non_air:25536, veins_len:3189, samples:[5,1,12,6,1,1,0,0,5,0,6] },
            Case { cx:1, cz:0, blocks_hash:1203567501, heights_hash:1419280036, biomes_hash:3978713681, veins_hash:4225745972, non_air:22405, veins_len:2988, samples:[5,0,6,1,1,1,1,0,1,0,1] },
            Case { cx:0, cz:1, blocks_hash:3180381364, heights_hash:943973079, biomes_hash:2647363013, veins_hash:4072307346, non_air:21794, veins_len:2760, samples:[5,1,6,6,0,1,0,0,5,0,6] },
            Case { cx:-2, cz:3, blocks_hash:485973705, heights_hash:2494390191, biomes_hash:2647363013, veins_hash:2990928073, non_air:26738, veins_len:3720, samples:[5,1,6,6,7,1,1,0,5,0,0] },
            Case { cx:5, cz:-4, blocks_hash:1617579000, heights_hash:8785090, biomes_hash:1632145861, veins_hash:1568706568, non_air:20287, veins_len:2634, samples:[5,1,1,1,1,50,48,0,1,0,1] },
        ];
        let mut g = WorldGenerator::new(12345);
        let picks: [(i32,i32,i32);11] = [(0,0,0),(8,64,8),(0,SEA_LEVEL,0),(15,SEA_LEVEL,15),(4,10,4),(7,120,9),(2,30,13),(12,150,3),(0,1,0),(15,191,15),(3,SEA_LEVEL-1,5)];
        for c in &cases {
            let r = g.generate_chunk(c.cx, c.cz);
            assert_eq!(r.blocks.len(), CHUNK_VOLUME, "blocks len cx={} cz={}", c.cx, c.cz);
            assert_eq!(r.heights.len(), (CHUNK_SIZE*CHUNK_SIZE) as usize);
            assert_eq!(r.biomes.len(), (CHUNK_SIZE*CHUNK_SIZE) as usize);
            assert_eq!(hash_u8(&r.heights), c.heights_hash, "heights hash cx={} cz={}", c.cx, c.cz);
            assert_eq!(hash_u8(&r.biomes), c.biomes_hash, "biomes hash cx={} cz={}", c.cx, c.cz);
            assert_eq!(hash_u16(&r.blocks), c.blocks_hash, "blocks hash cx={} cz={}", c.cx, c.cz);
            assert_eq!(hash_u16(&r.veins), c.veins_hash, "veins hash cx={} cz={}", c.cx, c.cz);
            let non_air = r.blocks.iter().filter(|&&v| v!=0).count();
            assert_eq!(non_air, c.non_air, "nonAir cx={} cz={}", c.cx, c.cz);
            assert_eq!(r.veins.len(), c.veins_len, "veinsLen cx={} cz={}", c.cx, c.cz);
            let samples: Vec<u16> = picks.iter().map(|&(x,y,z)| at(&r.blocks,x,y,z)).collect();
            assert_eq!(samples.as_slice(), c.samples.as_slice(), "samples cx={} cz={}", c.cx, c.cz);
        }
    }
}
