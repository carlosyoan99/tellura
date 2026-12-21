// Generador procedural del Overworld. Funciones deterministas: el mismo
// resultado se obtiene en cualquier hilo a partir de la semilla.
import { CHUNK_SIZE, WORLD_HEIGHT, SEA_LEVEL, getLayers } from "../config.js";
import { Noise } from "../core/Noise.js";
import {
  clamp,
  lerp,
  smoothstep,
  hash2,
  hash3,
  mulberry32,
} from "../core/MathUtils.js";
import { BIOME, pickBiome } from "../world/biomes.js";
import { blockByName } from "../blocks/BlockRegistry.js";
import { veinShape, VEIN_CELL, VEIN_RADIUS } from "../gameplay/veins.js";
import { ruinsForChunk, ruinBlocks } from "../gameplay/ruins.js";
import {
  specialStructuresForChunk,
  structureBlocks,
} from "../gameplay/structures.js";
import { storySites } from "../gameplay/storySites.js";

const CS = CHUNK_SIZE;
const idx = (x, y, z) => (y << 8) | (z << 4) | x;

export class WorldGenerator {
  constructor(seed, dimension = "overworld") {
    this.seed = seed >>> 0;
    // Reservado para la extensión de dimensiones; hoy solo existe el mundo principal.
    if (dimension !== "overworld")
      throw new Error(`Dimensión no soportada: ${dimension}`);
    this.dimension = dimension;
    // Ruidos independientes derivados de la semilla
    this.nCont = new Noise(this.seed ^ 0x1234567);
    this.nHills = new Noise(this.seed ^ 0x2a3b4c);
    this.nMount = new Noise(this.seed ^ 0x3c4d5e);
    this.nRidge = new Noise(this.seed ^ 0x4d5e6f);
    this.nTemp = new Noise(this.seed ^ 0x5e6f70);
    this.nHumid = new Noise(this.seed ^ 0x6f7081);
    this.nVariant = new Noise(this.seed ^ 0x708192);
    this.nRiver = new Noise(this.seed ^ 0x8192a3);
    this.nCave1 = new Noise(this.seed ^ 0x92a3b4);
    this.nCave2 = new Noise(this.seed ^ 0xa3b4c5);
    this.nOre = new Noise(this.seed ^ 0xb4c5d6);
    this.nDeep = new Noise(this.seed ^ 0xd6e7f8);
    this.nDetail = new Noise(this.seed ^ 0xc5d6e7);
    this._heightCache = new Map();
    this.cacheLimit = 4096;
  }

  /** Altura de la superficie (bloque sólido más alto) en coordenadas de mundo. */
  heightAt(wx, wz) {
    const H = WORLD_HEIGHT;
    const key = (wx + 1048576) * 2097152 + (wz + 1048576);
    const cached = this._heightCache.get(key);
    if (cached !== undefined) return cached;

    const cont = this.nCont.fbm2(wx / 520, wz / 520, 3); // -1..1
    const hills = this.nHills.fbm2(wx / 96, wz / 96, 4);
    const detail = this.nDetail.fbm2(wx / 26, wz / 26, 2);
    let h = SEA_LEVEL + 2 + cont * 22 + hills * 11 + detail * 2.2;

    // Montañas: máscara suave + crestas
    const maskN = this.nMount.fbm2(wx / 360 + 31.7, wz / 360 - 17.3, 2);
    const mask = smoothstep(clamp((maskN - 0.02) * 3.2, 0, 1));
    if (mask > 0.001) {
      const ridge = this.nRidge.ridged2(wx / 150, wz / 150, 4);
      h += mask * (ridge * 52 - 8);
    }
    // Continentes oceánicos más planos
    if (cont < -0.35)
      h = lerp(h, SEA_LEVEL - 8 + hills * 3, clamp((-0.35 - cont) * 3, 0, 1));

    // Ríos
    const rn = this.nRiver.fbm2(wx / 240 + 11.3, wz / 240 - 7.7, 2);
    const river = 1 - Math.abs(rn);
    if (river > 0.965)
      h = lerp(h, SEA_LEVEL - 2, clamp((river - 0.965) / 0.03, 0, 1));

    h = clamp(Math.floor(h), 4, H - 12);
    if (this._heightCache.size > this.cacheLimit) this._heightCache.clear();
    this._heightCache.set(key, h);
    return h;
  }

  biomeAt(wx, wz) {
    const h = this.heightAt(wx, wz);
    const temp =
      this.nTemp.fbm2(wx / 480 + 100, wz / 480 - 100, 2) * 2.1 +
      this.nDetail.noise2(wx / 70, wz / 70) * 0.15;
    const humid =
      this.nHumid.fbm2(wx / 440 - 55, wz / 440 + 42, 2) * 2.1 +
      this.nDetail.noise2(wx / 60 + 13, wz / 60 - 9) * 0.15;
    const variant = this.nVariant.fbm2(wx / 300 + 7, wz / 300 + 3, 2) * 2.5;
    const rn = this.nRiver.fbm2(wx / 240 + 11.3, wz / 240 - 7.7, 2);
    const river = 1 - Math.abs(rn);
    return pickBiome(temp, humid, h, SEA_LEVEL, river, variant);
  }

  /** Genera un chunk completo. Devuelve { blocks, heights, biomes }. */
  generateChunk(cx, cz) {
    const H = WORLD_HEIGHT;

    const blocks = new Uint8Array(CS * CS * H);
    const heights = new Uint8Array(CS * CS);
    const biomes = new Uint8Array(CS * CS);
    const baseX = cx * CS;
    const baseZ = cz * CS;

    const B = {
      air: 0,
      stone: blockByName("stone").id,
      bedrock: blockByName("bedrock").id,
      dirt: blockByName("dirt").id,
      grass: blockByName("grass_block").id,
      sand: blockByName("sand").id,
      gravel: blockByName("gravel").id,
      clay: blockByName("clay").id,
      sandstone: blockByName("sandstone").id,
      snow: blockByName("snow_block").id,
      water: blockByName("water").id,
      lava: blockByName("lava").id,
      ice: blockByName("ice").id,
      coal: blockByName("coal_ore").id,
      iron: blockByName("iron_ore").id,
      gold: blockByName("gold_ore").id,
      diamond: blockByName("diamond_ore").id,
      emerald: blockByName("emerald_ore").id,
      lumita: blockByName("veta_lumita").id,
      cobre: blockByName("veta_cobre").id,
      telurita: blockByName("veta_telurita").id,
      basalto: blockByName("basalto_hueco").id,
      arenaUmbria: blockByName("arena_umbria").id,
      piedraPalida: blockByName("piedra_palida").id,
      cactus: blockByName("cactus").id,
      grassPlant: blockByName("tall_grass").id,
      flowerRed: blockByName("flower_red").id,
      flowerYellow: blockByName("flower_yellow").id,
      deadBush: blockByName("dead_bush").id,
      chest: blockByName("chest").id,
      torch: blockByName("torch").id,
      faro: blockByName("faro").id,
      cobblestone: blockByName("cobblestone").id,
      planks: blockByName("planks_oak").id,
      brownMushroom: blockByName("brown_mushroom")?.id ?? 0,
    };

    // 1. Columna base
    for (let z = 0; z < CS; z++) {
      for (let x = 0; x < CS; x++) {
        const wx = baseX + x;
        const wz = baseZ + z;
        const h = this.heightAt(wx, wz);
        const biomeId = this.biomeAt(wx, wz);
        const ci = z * CS + x;
        heights[ci] = h;
        biomes[ci] = biomeId;
        const b = this._biomeInfo(biomeId, B);

        const underwater = h < SEA_LEVEL;
        const top = underwater
          ? h < SEA_LEVEL - 8
            ? b.underwater
            : B.sand
          : b.surface;
        for (let y = 0; y <= h; y++) {
          let id = B.stone;
          if (y === 0) id = B.bedrock;
          else if (y <= 3 && hash3(wx, y, wz, this.seed) < 0.55 - y * 0.15)
            id = B.bedrock;
          else if (y === h) id = top;
          else if (y >= h - 3)
            id = underwater
              ? biomeId === BIOME.DESERT
                ? B.sand
                : b.filler
              : b.filler;
          blocks[idx(x, y, z)] = id;
        }
        // Relleno de agua / hielo hasta el nivel del mar
        for (let y = h + 1; y <= SEA_LEVEL; y++) blocks[idx(x, y, z)] = B.water;
        if (underwater && biomeId === BIOME.SNOWY_TUNDRA && SEA_LEVEL - h < 3) {
          blocks[idx(x, SEA_LEVEL, z)] = B.ice;
        }
      }
    }

    // 2. Cuevas (rejilla gruesa interpolada)
    this._carveCaves(blocks, baseX, baseZ, B);
    // 3. Minerales
    this._placeOres(blocks, baseX, baseZ, B, biomes, heights);
    // 3a. Vetas de lumita con forma y raíz deterministas (Mares Huecos)
    this._placeLumitaVeins(blocks, baseX, baseZ, B);
    // 3b. Rocas propias de las capas profundas (Raíces, Mares Huecos, Corazón)
    this._placeDeepRocks(blocks, baseX, baseZ, B);
    // 3c. Cuevas vivas: charcos, musgo y vetas expuestas con identidad por capa
    this._dressCaves(blocks, heights, baseX, baseZ, B);
    // 4. Árboles y cactus (con margen para hojas que cruzan el borde)
    this._placeTrees(blocks, heights, biomes, baseX, baseZ, B);
    // 5. Vegetación baja
    for (let z = 0; z < CS; z++) {
      for (let x = 0; x < CS; x++) {
        const wx = baseX + x,
          wz = baseZ + z;
        const ci = z * CS + x;
        const h = heights[ci];
        if (h + 1 >= H - 1) continue;
        if (Math.abs(wx) < 8 && Math.abs(wz) < 8) continue; // claro de aparición
        const above = blocks[idx(x, h + 1, z)];
        if (above !== 0 || h < SEA_LEVEL) continue;
        const surf = blocks[idx(x, h, z)];
        const biomeId = biomes[ci];
        const bi = this._biomeInfo(biomeId, B);
        const r = hash2(wx, wz, this.seed ^ 0x55aa);
        const r2 = hash2(wx, wz, this.seed ^ 0x77cc);
        const r3 = hash2(wx, wz, this.seed ^ 0x1bcd);
        const r4 = hash2(wx, wz, this.seed ^ 0xa5c3);
        // Densidad local determinista: parches vivos en biomas húmedos,
        // claros sobrios en sabana/desierto/tundra.
        const patchNoise = this.nDetail.noise2(wx / 24 + 3, wz / 24 - 7);
        const patch = 0.55 + 0.75 * (patchNoise + 0.5);
        const moistPatch = this.nDetail.noise2(wx / 18 - 11, wz / 18 + 4);
        const grassMul =
          biomeId === BIOME.PLAINS
            ? 0.7
            : biomeId === BIOME.SAVANNA
              ? 0.42
              : biomeId === BIOME.SNOWY_TUNDRA
                ? 0.1
                : biomeId === BIOME.FOREST || biomeId === BIOME.BIRCH_FOREST
                  ? 0.95
                  : biomeId === BIOME.JUNGLE
                    ? 1.25
                    : biomeId === BIOME.SWAMP
                      ? 1.05
                      : biomeId === BIOME.TAIGA
                        ? 0.65
                        : biomeId === BIOME.RIVER
                          ? 0.85
                          : 0.55;
        if (surf === B.grass) {
          const mushroomChance = (bi.mushroomChance ?? 0) * patch;
          const flowerChance = (bi.flowerChance ?? 0) * patch;
          const grassChance = (bi.grassChance ?? 0) * grassMul * patch;
          const bushChance = (bi.bushChance ?? 0) * (0.6 + 0.4 * patch);

          // Identidad por bioma: mezcla y prioridades distintas.
          if (biomeId === BIOME.SWAMP) {
            // Pantano: hongos y matorral húmedo, flores escasas.
            if (
              B.brownMushroom &&
              r < mushroomChance + (moistPatch > 0.12 ? 0.015 : 0)
            ) {
              blocks[idx(x, h + 1, z)] = B.brownMushroom;
            } else if (B.deadBush && r < mushroomChance + bushChance * 0.75) {
              blocks[idx(x, h + 1, z)] = B.deadBush;
            } else if (
              B.grassPlant &&
              r < mushroomChance + bushChance * 0.75 + grassChance
            ) {
              blocks[idx(x, h + 1, z)] = B.grassPlant;
            } else if (
              r <
              mushroomChance +
                bushChance * 0.75 +
                grassChance +
                flowerChance * 0.5
            ) {
              blocks[idx(x, h + 1, z)] =
                r2 < 0.7 ? B.flowerYellow : B.flowerRed;
            } else if (B.brownMushroom && r2 > 0.985 && moistPatch > 0.25) {
              blocks[idx(x, h + 1, z)] = B.brownMushroom;
            }
          } else if (biomeId === BIOME.JUNGLE) {
            // Jungla: sotobosque denso, flores cálidas, hongos en sombra.
            if (B.grassPlant && r < grassChance) {
              blocks[idx(x, h + 1, z)] = B.grassPlant;
            } else if (r < grassChance + flowerChance) {
              blocks[idx(x, h + 1, z)] =
                r2 < 0.35 ? B.flowerYellow : B.flowerRed;
            } else if (
              B.brownMushroom &&
              r <
                grassChance +
                  flowerChance +
                  mushroomChance * (moistPatch > 0.05 ? 1.2 : 0.5)
            ) {
              blocks[idx(x, h + 1, z)] = B.brownMushroom;
            } else if (
              B.deadBush &&
              r < grassChance + flowerChance + mushroomChance + bushChance * 0.4
            ) {
              blocks[idx(x, h + 1, z)] = B.deadBush;
            } else if (B.grassPlant && r2 > 0.9 && r3 > 0.45) {
              blocks[idx(x, h + 1, z)] = B.grassPlant; // parche de sotobosque
            }
          } else if (biomeId === BIOME.FOREST) {
            // Bosque: mezcla equilibrada, hongos en zonas sombrías.
            const shady = moistPatch > 0.08 || patchNoise > 0.18;
            if (B.brownMushroom && r < mushroomChance * (shady ? 1.4 : 0.7)) {
              blocks[idx(x, h + 1, z)] = B.brownMushroom;
            } else if (r < mushroomChance * 1.1 + flowerChance) {
              blocks[idx(x, h + 1, z)] =
                r2 < 0.5 ? B.flowerYellow : B.flowerRed;
            } else if (
              B.grassPlant &&
              r < mushroomChance * 1.1 + flowerChance + grassChance
            ) {
              blocks[idx(x, h + 1, z)] = B.grassPlant;
            } else if (
              B.deadBush &&
              r < mushroomChance * 1.1 + flowerChance + grassChance + bushChance
            ) {
              blocks[idx(x, h + 1, z)] = B.deadBush;
            }
          } else if (biomeId === BIOME.BIRCH_FOREST) {
            // Abedular: claro y aireado, flores suaves, pocos hongos.
            if (r < flowerChance) {
              blocks[idx(x, h + 1, z)] =
                r2 < 0.65 ? B.flowerYellow : B.flowerRed;
            } else if (B.grassPlant && r < flowerChance + grassChance) {
              blocks[idx(x, h + 1, z)] = B.grassPlant;
            } else if (
              B.brownMushroom &&
              r < flowerChance + grassChance + mushroomChance * 0.8
            ) {
              blocks[idx(x, h + 1, z)] = B.brownMushroom;
            } else if (
              B.deadBush &&
              r < flowerChance + grassChance + mushroomChance + bushChance
            ) {
              blocks[idx(x, h + 1, z)] = B.deadBush;
            }
          } else if (biomeId === BIOME.TAIGA) {
            // Taiga: fría, hongos y arbustos secos, casi sin flores.
            if (
              B.brownMushroom &&
              r < mushroomChance + (moistPatch > 0.2 ? 0.008 : 0)
            ) {
              blocks[idx(x, h + 1, z)] = B.brownMushroom;
            } else if (B.deadBush && r < mushroomChance + bushChance) {
              blocks[idx(x, h + 1, z)] = B.deadBush;
            } else if (
              B.grassPlant &&
              r < mushroomChance + bushChance + grassChance
            ) {
              blocks[idx(x, h + 1, z)] = B.grassPlant;
            } else if (
              r <
              mushroomChance + bushChance + grassChance + flowerChance
            ) {
              blocks[idx(x, h + 1, z)] = B.flowerYellow;
            }
          } else if (biomeId === BIOME.PLAINS) {
            // Llanura: pradera abierta con flores en manchas.
            const meadow = patchNoise > 0.05;
            if (B.grassPlant && r < grassChance) {
              blocks[idx(x, h + 1, z)] = B.grassPlant;
            } else if (r < grassChance + flowerChance * (meadow ? 1.25 : 0.6)) {
              blocks[idx(x, h + 1, z)] =
                r2 < 0.58 ? B.flowerYellow : B.flowerRed;
            } else if (
              B.brownMushroom &&
              r < grassChance + flowerChance + mushroomChance &&
              moistPatch > 0.28
            ) {
              blocks[idx(x, h + 1, z)] = B.brownMushroom;
            } else if (
              B.deadBush &&
              r < grassChance + flowerChance + mushroomChance + bushChance
            ) {
              blocks[idx(x, h + 1, z)] = B.deadBush;
            }
          } else if (biomeId === BIOME.SAVANNA) {
            // Sabana: pasto seco y arbustos, flores raras.
            if (B.grassPlant && r < grassChance) {
              blocks[idx(x, h + 1, z)] = B.grassPlant;
            } else if (B.deadBush && r < grassChance + bushChance) {
              blocks[idx(x, h + 1, z)] = B.deadBush;
            } else if (
              r < grassChance + bushChance + flowerChance &&
              r2 > 0.6
            ) {
              blocks[idx(x, h + 1, z)] = B.flowerYellow;
            } else if (B.deadBush && r2 > 0.992 && moistPatch < -0.1) {
              blocks[idx(x, h + 1, z)] = B.deadBush;
            }
          } else {
            // Genérico (otros biomas con césped): mantener variedad sobria.
            if (B.brownMushroom && r < mushroomChance) {
              blocks[idx(x, h + 1, z)] = B.brownMushroom;
            } else if (r < mushroomChance + flowerChance) {
              blocks[idx(x, h + 1, z)] =
                r2 < 0.55 ? B.flowerYellow : B.flowerRed;
            } else if (
              B.grassPlant &&
              r < mushroomChance + flowerChance + grassChance
            ) {
              blocks[idx(x, h + 1, z)] = B.grassPlant;
            } else if (
              B.deadBush &&
              r < mushroomChance + flowerChance + grassChance + bushChance
            ) {
              blocks[idx(x, h + 1, z)] = B.deadBush;
            }
          }
        } else if (surf === B.sand && biomeId === BIOME.DESERT) {
          const cactusChance = bi.cactusChance ?? 0;
          const dune = patchNoise > 0.1;
          if (r < cactusChance) {
            const ch = 1 + Math.floor(hash2(wx, wz, this.seed ^ 0x99ee) * 3);
            for (let k = 1; k <= ch; k++)
              if (h + k < H) blocks[idx(x, h + k, z)] = B.cactus;
          } else if (
            B.deadBush &&
            r < cactusChance + (bi.bushChance ?? 0.01) * (dune ? 0.7 : 1.2)
          ) {
            blocks[idx(x, h + 1, z)] = B.deadBush;
          } else if (B.deadBush && r2 > 0.992 && r3 < 0.25) {
            blocks[idx(x, h + 1, z)] = B.deadBush; // arbusto seco aislado
          }
        } else if (surf === B.sand && biomeId === BIOME.BEACH) {
          if (
            B.deadBush &&
            r < (bi.bushChance ?? 0.008) * (patchNoise > 0.2 ? 1.2 : 0.7)
          ) {
            blocks[idx(x, h + 1, z)] = B.deadBush;
          } else if (B.grassPlant && r2 < (bi.grassChance ?? 0.01) * 0.45) {
            blocks[idx(x, h + 1, z)] = B.grassPlant;
          }
        } else if (surf === B.sand && biomeId === BIOME.RIVER) {
          if (B.grassPlant && r < (bi.grassChance ?? 0.015) * 0.9) {
            blocks[idx(x, h + 1, z)] = B.grassPlant;
          } else if (
            B.deadBush &&
            r2 < (bi.bushChance ?? 0.006) * (moistPatch < -0.1 ? 1.2 : 0.7)
          ) {
            blocks[idx(x, h + 1, z)] = B.deadBush;
          } else if (B.brownMushroom && r3 > 0.988 && moistPatch > 0.25) {
            blocks[idx(x, h + 1, z)] = B.brownMushroom;
          }
        } else if (surf === B.snow && biomeId === BIOME.SNOWY_TUNDRA) {
          // Tundra: escasa y sobria, casi desnuda.
          if (
            B.deadBush &&
            r < (bi.bushChance ?? 0.003) * (patchNoise > 0.15 ? 0.3 : 1.0)
          ) {
            blocks[idx(x, h + 1, z)] = B.deadBush;
          } else if (
            B.grassPlant &&
            r2 < (bi.grassChance ?? 0.004) * 0.35 &&
            moistPatch > 0.1
          ) {
            blocks[idx(x, h + 1, z)] = B.grassPlant; // brote frío aislado
          }
        } else if (surf === B.stone && biomeId === BIOME.MOUNTAINS) {
          // Montaña: vegetación mínima entre roca.
          if (B.deadBush && r < (bi.bushChance ?? 0.006) * 0.6) {
            blocks[idx(x, h + 1, z)] = B.deadBush;
          } else if (
            B.grassPlant &&
            r2 < (bi.grassChance ?? 0.01) * 0.35 &&
            moistPatch > 0.2
          ) {
            blocks[idx(x, h + 1, z)] = B.grassPlant;
          }
        }
      }
    }

    // 6. Ruinas del Códice (deterministas por semilla, pequeñas)
    this._placeRuins(blocks, heights, baseX, baseZ, B);
    // 6b. Cámaras de guardianes y Altar del Latido (0.5)
    this._placeSpecialStructures(blocks, baseX, baseZ, B);
    // 6c. Sitios de historias paralelas (XVII)
    this._placeStorySites(blocks, heights, baseX, baseZ, B);

    // 7. Vetas: posiciones compactas (x, y, z locales) para Escuchar y la brújula
    const veinIds = new Set([
      B.coal,
      B.iron,
      B.gold,
      B.diamond,
      B.emerald,
      B.lumita,
      B.cobre,
      B.telurita,
    ]);
    const veinList = [];
    for (let i = 0; i < blocks.length; i++) {
      if (!veinIds.has(blocks[i])) continue;
      veinList.push(i & 15, i >> 8, (i >> 4) & 15);
    }
    return {
      blocks,
      heights,
      biomes,
      veins: new Uint16Array(veinList),
    };
  }

  _placeRuins(blocks, heights, baseX, baseZ, B) {
    const H = WORLD_HEIGHT;
    const ruins = ruinsForChunk(
      this.seed,
      Math.floor(baseX / CS),
      Math.floor(baseZ / CS),
      CS,
      4,
    );
    for (const ruin of ruins) {
      // Altura de superficie en el ancla (puede estar en otro chunk: aproximar por altura local).
      const ax = ruin.x - baseX;
      const az = ruin.z - baseZ;
      const surface =
        ax >= 0 && ax < CS && az >= 0 && az < CS
          ? heights[az * CS + ax]
          : this.heightAt(ruin.x, ruin.z);
      if (surface <= SEA_LEVEL + 1) continue;
      const parts = ruinBlocks(ruin);
      for (const p of parts) {
        const wx = ruin.x + p.dx;
        const wz = ruin.z + p.dz;
        const lx = wx - baseX;
        const lz = wz - baseZ;
        if (lx < 0 || lx >= CS || lz < 0 || lz >= CS) continue;
        const wy = surface + p.dy;
        if (wy < 1 || wy >= H - 2) continue;
        const id = blockByName(p.block)?.id;
        if (id == null) continue;
        const i = idx(lx, wy, lz);
        const cur = blocks[i];
        if (cur === B.bedrock || cur === B.water || cur === B.lava) continue;
        blocks[i] = id;
      }
    }
  }

  _placeStorySites(blocks, heights, baseX, baseZ, B) {
    const H = WORLD_HEIGHT;
    const sites = storySites(this.seed);
    for (const s of sites) {
      const lx = s.x - baseX;
      const lz = s.z - baseZ;
      if (lx < 2 || lx >= CS - 2 || lz < 2 || lz >= CS - 2) continue;
      if (s.id === "linterna_apagada") {
        const y = heights[lz * CS + lx];
        if (y < SEA_LEVEL + 2 || y >= H - 5) continue;
        const chest = B.chest ?? B.cobblestone;
        const torch = B.torch ?? 0;
        const cob = B.cobblestone;
        // sendero pequeño y cofre
        for (let dx = -1; dx <= 1; dx++)
          for (let dz = -1; dz <= 1; dz++) {
            const i = idx(lx + dx, y, lz + dz);
            if (blocks[i] !== B.bedrock) blocks[i] = cob;
          }
        blocks[idx(lx, y + 1, lz)] = chest;
        if (torch) blocks[idx(lx + 1, y + 1, lz)] = torch;
        blocks[idx(lx - 1, y + 1, lz - 1)] = cob;
      } else if (s.id === "faro_caido") {
        const y = heights[lz * CS + lx];
        if (y < SEA_LEVEL + 1 || y >= H - 6) continue;
        const faro = B.faro ?? B.cobblestone;
        const cob = B.cobblestone;
        const gravel = B.gravel ?? B.cobblestone;
        // faro caído (apagado) con escombros
        for (let dx = -1; dx <= 1; dx++)
          for (let dz = -1; dz <= 1; dz++) {
            const b =
              dx === 0 && dz === 0
                ? cob
                : hash3(s.x + dx, y, s.z + dz, this.seed) < 0.5
                  ? gravel
                  : cob;
            const i = idx(lx + dx, y, lz + dz);
            if (blocks[i] !== B.bedrock) blocks[i] = b;
          }
        blocks[idx(lx, y + 1, lz)] = faro;
        blocks[idx(lx + 1, y + 1, lz)] = gravel;
      } else if (s.id === "cuaderno_mojado") {
        // campamento en profundidad de Mares Huecos
        const layers = getLayers();
        const mares = layers.find((l) => l.id === "mares");
        if (!mares) continue;
        const y = Math.max(mares.minY + 4, Math.min(mares.maxY - 4, -20));
        const cob = B.cobblestone;
        const plank = B.planks ?? B.cobblestone;
        const chest = B.chest ?? B.cobblestone;
        for (let dx = -2; dx <= 2; dx++)
          for (let dz = -2; dz <= 2; dz++) {
            const wx = lx + dx,
              wz = lz + dz;
            if (wx < 0 || wx >= CS || wz < 0 || wz >= CS) continue;
            for (let dy = 0; dy <= 3; dy++) {
              const wy = y + dy;
              if (wy < 2 || wy >= H - 2) continue;
              const border = Math.abs(dx) === 2 || Math.abs(dz) === 2;
              const id = dy === 0 ? plank : border ? (dy < 3 ? cob : 0) : 0;
              if (dy === 0 || border) blocks[idx(wx, wy, wz)] = id || B.air;
              else blocks[idx(wx, wy, wz)] = B.air;
            }
          }
        blocks[idx(lx, y + 1, lz)] = chest;
        blocks[idx(lx + 1, y + 1, lz)] = B.torch ?? 0;
      }
    }
  }
  _placeSpecialStructures(blocks, baseX, baseZ, B) {
    const H = WORLD_HEIGHT;
    const structures = specialStructuresForChunk(
      this.seed,
      Math.floor(baseX / CS),
      Math.floor(baseZ / CS),
      CS,
      8,
    );
    for (const s of structures) {
      const t = (Math.sin(this.seed * 0.001 + (s.x + s.z) * 0.01) + 1) / 2;
      const baseY = Math.round(s.yMin + t * (s.yMax - s.yMin));
      const parts = structureBlocks(s);
      for (const p of parts) {
        const wx = s.x + p.dx;
        const wz = s.z + p.dz;
        const lx = wx - baseX;
        const lz = wz - baseZ;
        if (lx < 0 || lx >= CS || lz < 0 || lz >= CS) continue;
        const wy = baseY + p.dy;
        if (wy < 2 || wy >= H - 2) continue;
        const id = blockByName(p.block)?.id;
        if (id == null) continue;
        const i = idx(lx, wy, lz);
        const cur = blocks[i];
        if (cur === B.bedrock) continue;
        blocks[i] = id;
      }
      // pocket of air around chamber
      for (let dy = 1; dy <= 5; dy++) {
        for (let dz = -3; dz <= 3; dz++) {
          for (let dx = -3; dx <= 3; dx++) {
            const wx = s.x + dx;
            const wz = s.z + dz;
            const lx = wx - baseX;
            const lz = wz - baseZ;
            if (lx < 0 || lx >= CS || lz < 0 || lz >= CS) continue;
            const wy = baseY + dy;
            if (wy < 2 || wy >= H - 2) continue;
            const i = idx(lx, wy, lz);
            const cur = blocks[i];
            if (cur === B.bedrock || cur === B.water || cur === B.lava)
              continue;
            const name = blockByName ? null : null;
            // keep structural blocks
            const keep = new Set([
              B.stonebricks ?? -1,
              B.cobblestone,
              B.mossy ?? -1,
              B.obsidian ?? -1,
            ]);
            // use names via ids from blockByName lookups
            const keepIds = [
              "stone_bricks",
              "cobblestone",
              "mossy_cobblestone",
              "obsidian",
              "farol_de_cristal",
              "altar_guardian_raices",
              "altar_guardian_mares",
              "altar_guardian_corazon",
              "altar_del_latido",
            ]
              .map((n) => blockByName(n)?.id)
              .filter((v) => v != null);
            if (keepIds.includes(cur)) continue;
            blocks[i] = 0;
          }
        }
      }
    }
  }

  _biomeInfo(biomeId, B) {
    // Importación diferida para evitar ciclos de inicialización
    if (!this._biomeTable) {
      // eslint-disable-next-line global-require
      this._biomeTable = BIOME_INFO;
    }
    const info = this._biomeTable[biomeId];
    return {
      ...info,
      surface: B[info.surfaceKey] ?? B.grass,
      filler: B[info.fillerKey] ?? B.dirt,
      underwater: B[info.underwaterKey] ?? B.gravel,
    };
  }

  _carveCaves(blocks, baseX, baseZ, B) {
    const H = WORLD_HEIGHT;
    // Rejilla 5 x 5 x (Y/4+1) con interpolación trilineal
    const GX = 5,
      GZ = 5,
      GY = H / 4 + 1; // y = 0,4,...,128
    const grid1 = new Float32Array(GX * GZ * GY);
    const grid2 = new Float32Array(GX * GZ * GY);
    for (let gy = 0; gy < GY; gy++) {
      for (let gz = 0; gz < GZ; gz++) {
        for (let gx = 0; gx < GX; gx++) {
          const wx = baseX + gx * 4,
            wy = gy * 4,
            wz = baseZ + gz * 4;
          const g = (gy * GZ + gz) * GX + gx;
          grid1[g] = this.nCave1.fbm3(wx / 38, wy / 26, wz / 38, 2);
          grid2[g] = this.nCave2.fbm3(
            wx / 38 + 9.1,
            wy / 26 - 4.2,
            wz / 38 + 2.7,
            2,
          );
        }
      }
    }
    for (let z = 0; z < CS; z++) {
      const gz0 = z >> 2;
      const tz = (z & 3) / 4;
      for (let x = 0; x < CS; x++) {
        const gx0 = x >> 2;
        const tx = (x & 3) / 4;
        const ci = z * CS + x;
        for (let y = 4; y < H - 8; y++) {
          // No excavar cerca de la superficie para evitar huecos raros
          // (se consulta el bloque real: si es agua no se toca)
          const cur = blocks[idx(x, y, z)];
          if (
            cur !== B.stone &&
            cur !== B.dirt &&
            cur !== B.gravel &&
            cur !== B.sand
          )
            continue;
          const gy0 = y >> 2;
          const ty = (y & 3) / 4;
          const g000 = (gy0 * GZ + gz0) * GX + gx0;
          const g100 = g000 + 1;
          const g010 = g000 + GX;
          const g110 = g010 + 1;
          const g001 = g000 + GX * GZ;
          const g101 = g001 + 1;
          const g011 = g001 + GX;
          const g111 = g011 + 1;
          // Interpolación de grid1
          const c00 = lerp(grid1[g000], grid1[g100], tx);
          const c10 = lerp(grid1[g010], grid1[g110], tx);
          const c01 = lerp(grid1[g001], grid1[g101], tx);
          const c11 = lerp(grid1[g011], grid1[g111], tx);
          const n1 = lerp(lerp(c00, c10, tz), lerp(c01, c11, tz), ty);
          if (n1 > 0.34 || n1 < -0.44) continue;
          const d00 = lerp(grid2[g000], grid2[g100], tx);
          const d10 = lerp(grid2[g010], grid2[g110], tx);
          const d01 = lerp(grid2[g001], grid2[g101], tx);
          const d11 = lerp(grid2[g011], grid2[g111], tx);
          const n2 = lerp(lerp(d00, d10, tz), lerp(d01, d11, tz), ty);
          // "espagueti": intersección de dos campos cercanos a un umbral
          const tunnel = Math.abs(n1 - 0.12) + Math.abs(n2 + 0.05) < 0.085;
          const cavern = n1 * n1 + n2 * n2 < 0.022 && y < SEA_LEVEL - 14;
          const nearSurface = y > SEA_LEVEL + 38;
          if (!nearSurface && (tunnel || cavern)) {
            // Evitar abrir bajo el agua del océano
            blocks[idx(x, y, z)] = y <= 9 ? B.lava : 0;
          }
        }
      }
    }
  }

  _placeOres(blocks, baseX, baseZ, B, biomes, heights) {
    const n = this.nOre;
    const seed = this.seed;
    const layers = getLayers();
    const raices = layers.find((l) => l.id === "raices");
    const mares = layers.find((l) => l.id === "mares");
    const corazon = layers.find((l) => l.id === "corazon");
    for (let z = 0; z < CS; z++) {
      for (let x = 0; x < CS; x++) {
        const wx = baseX + x,
          wz = baseZ + z;
        const ci = z * CS + x;
        const surface = heights[ci];
        const biomeId = biomes[ci];
        const maxY = Math.min(surface - 1, SEA_LEVEL + 38);
        for (let y = 1; y <= maxY; y++) {
          if (blocks[idx(x, y, z)] !== B.stone) continue;
          // Puerta barata por hash antes de evaluar ruido
          const gate = hash3(wx, y, wz, seed ^ 0x0f0f);
          if (gate > 0.35) continue;
          // Cobre: mineral característico de Raíces (0.3, D9)
          if (raices && y >= raices.minY && y <= raices.maxY && gate > 0.2) {
            const v = n.noise3(wx * 0.18 - 70, y * 0.18 + 24, wz * 0.18 + 51);
            if (v > 0.24) {
              blocks[idx(x, y, z)] = B.cobre;
              continue;
            }
          }
          // (La lumita se coloca como vetas con forma en _placeLumitaVeins)
          // Telurita: mineral característico del Corazón (0.4)
          if (
            corazon &&
            y >= corazon.minY &&
            y <= corazon.maxY &&
            gate > 0.24
          ) {
            const v = n.noise3(wx * 0.2 - 13, y * 0.2 + 41, wz * 0.2 + 17);
            if (v > 0.26) {
              blocks[idx(x, y, z)] = B.telurita;
              continue;
            }
          }
          // Diamante: cristal raro del Corazón (se conserva el mineral clásico)
          if (
            corazon &&
            y >= corazon.minY &&
            y <= corazon.maxY &&
            gate < 0.07
          ) {
            const v = n.noise3(wx * 0.21 + 7, y * 0.21 - 19, wz * 0.21 + 5);
            if (v > 0.38) {
              blocks[idx(x, y, z)] = B.diamond;
              continue;
            }
          }
          if (y < SEA_LEVEL - 30 && gate > 0.27) {
            const v = n.noise3(wx * 0.2 + 50, y * 0.2, wz * 0.2 - 20);
            if (v > 0.3) {
              blocks[idx(x, y, z)] = B.gold;
              continue;
            }
          }
          if (y < SEA_LEVEL + 2 && gate > 0.22) {
            const v = n.noise3(wx * 0.21 - 30, y * 0.21 + 7, wz * 0.21 + 11);
            if (v > 0.27) {
              blocks[idx(x, y, z)] = B.iron;
              continue;
            }
          }
          if (y < SEA_LEVEL + 30 && gate > 0.2) {
            const v = n.noise3(wx * 0.17 + 90, y * 0.17 - 40, wz * 0.17 + 33);
            if (v > 0.25) {
              blocks[idx(x, y, z)] = B.coal;
              continue;
            }
          }
          if (
            biomeId === BIOME.MOUNTAINS &&
            y > 10 &&
            y < SEA_LEVEL + 2 &&
            gate > 0.28
          ) {
            const v = n.noise3(wx * 0.24 + 17, y * 0.24, wz * 0.24 - 65);
            if (v > 0.33) blocks[idx(x, y, z)] = B.emerald;
          }
        }
      }
    }
  }

  /**
   * Vetas de lumita: cada celda global de 12³ puede contener una veta cuya
   * forma sale de (semilla, celda). Se escribe la parte que cae en este chunk;
   * las celdas no se alinean con los chunks, así que una veta puede cruzarlos
   * y ambas mitades se regeneran igual.
   */
  _placeLumitaVeins(blocks, baseX, baseZ, B) {
    const layers = getLayers();
    const mares = layers.find((l) => l.id === "mares");
    if (!mares) return;
    const half = VEIN_CELL / 2;
    const pad = half + VEIN_RADIUS;
    const gx0 = Math.floor((baseX - pad) / VEIN_CELL);
    const gx1 = Math.floor((baseX + CS - 1 + pad) / VEIN_CELL);
    const gz0 = Math.floor((baseZ - pad) / VEIN_CELL);
    const gz1 = Math.floor((baseZ + CS - 1 + pad) / VEIN_CELL);
    const gy0 = Math.floor((mares.minY - pad) / VEIN_CELL);
    const gy1 = Math.floor((mares.maxY + pad) / VEIN_CELL);
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        for (let gx = gx0; gx <= gx1; gx++) {
          const shape = veinShape(this.seed, gx, gy, gz);
          if (!shape) continue;
          for (const c of shape.cells) {
            if (
              c.x < baseX ||
              c.x >= baseX + CS ||
              c.z < baseZ ||
              c.z >= baseZ + CS ||
              c.y < mares.minY ||
              c.y > mares.maxY
            )
              continue;
            const lx = c.x - baseX,
              lz = c.z - baseZ;
            const i = idx(lx, c.y, lz);
            if (blocks[i] === B.stone) blocks[i] = B.lumita;
          }
        }
      }
    }
  }

  /** Sustituye parte de la piedra por la roca propia de cada capa profunda. */
  _placeDeepRocks(blocks, baseX, baseZ, B) {
    const n = this.nDeep;
    const seed = this.seed;
    const layers = getLayers();
    const raices = layers.find((l) => l.id === "raices");
    const mares = layers.find((l) => l.id === "mares");
    const corazon = layers.find((l) => l.id === "corazon");
    const moss = blockByName("mossy_cobblestone")?.id ?? B.cobblestone;
    const maxY = raices?.maxY ?? 0;
    for (let z = 0; z < CS; z++) {
      for (let x = 0; x < CS; x++) {
        const wx = baseX + x,
          wz = baseZ + z;
        for (let y = 4; y <= maxY; y++) {
          if (blocks[idx(x, y, z)] !== B.stone) continue;
          const gate = hash3(wx, y, wz, seed ^ 0x5d5d);
          const rarity = hash3(wx, y, wz, seed ^ 0x51a7);
          if (gate > 0.42) continue;

          if (corazon && y >= corazon.minY && y <= corazon.maxY) {
            const depth = clamp(
              (corazon.maxY - y) / Math.max(1, corazon.maxY - corazon.minY),
              0,
              1,
            );
            const v = n.noise3(wx * 0.16 + 31, y * 0.16 - 12, wz * 0.16 + 47);
            const ash = n.noise3(wx * 0.09 - 11, y * 0.08 + 4, wz * 0.09 + 19);
            const heat = n.noise3(wx * 0.06 + 3, y * 0.05 - 7, wz * 0.06 + 13);
            // Corazón basáltico/caliente: basalto dominante, con bolsillos de ceniza
            // y fracturas rocosas. Cuanto más profundo, más basalto y calor.
            if (v > -0.02 + (1 - depth) * 0.08) {
              if (ash > 0.32 || (heat > 0.24 && depth > 0.25)) {
                blocks[idx(x, y, z)] = B.gravel; // ceniza/escoria suelta
              } else if (ash < -0.44 || (rarity > 0.982 && depth > 0.1)) {
                blocks[idx(x, y, z)] = B.cobblestone; // roca fracturada
              } else {
                blocks[idx(x, y, z)] = B.basalto;
              }
            } else if (rarity > 0.986) {
              blocks[idx(x, y, z)] = ash < -0.1 ? B.cobblestone : B.basalto;
            }
          } else if (mares && y >= mares.minY && y <= mares.maxY) {
            const depth = clamp(
              (mares.maxY - y) / Math.max(1, mares.maxY - mares.minY),
              0,
              1,
            );
            const v = n.noise3(wx * 0.15 - 48, y * 0.15 + 23, wz * 0.15 - 9);
            const wet = n.noise3(wx * 0.1 + 7, y * 0.07 - 13, wz * 0.1 + 2);
            const basin = n.noise3(
              wx * 0.06 - 21,
              y * 0.05 + 8,
              wz * 0.06 + 11,
            );
            // Mares Huecos húmedos/luminosos: sedimento umbrío, roca húmeda y
            // cuencas de agua. Las zonas "wet/basin" se leen como cavidad viva.
            if (v > 0.03) {
              if (wet > 0.24 || (basin > 0.28 && depth > 0.18)) {
                // Roca húmeda y orillas musgosas.
                blocks[idx(x, y, z)] =
                  wet > 0.42 && basin > 0.05 ? moss : B.gravel;
                if (wet > 0.18 && wet <= 0.42) blocks[idx(x, y, z)] = moss;
              } else if (wet < -0.34) {
                blocks[idx(x, y, z)] = B.arenaUmbria; // arena de cuenca
              } else if (wet < -0.18) {
                blocks[idx(x, y, z)] = B.arenaUmbria; // sedimento umbrío
              } else {
                blocks[idx(x, y, z)] = basin < -0.25 ? B.gravel : B.arenaUmbria; // mezcla de sedimento
              }
            } else if (rarity > 0.988 && wet > 0.05) {
              blocks[idx(x, y, z)] = moss;
            } else if (rarity > 0.992) {
              blocks[idx(x, y, z)] = wet < -0.1 ? B.arenaUmbria : B.cobblestone;
            }
          } else if (raices && y >= raices.minY && y <= raices.maxY) {
            const depth = clamp(
              (raices.maxY - y) / Math.max(1, raices.maxY - raices.minY),
              0,
              1,
            );
            const v = n.noise3(wx * 0.15 + 12, y * 0.15 + 37, wz * 0.15 - 23);
            const organic = n.noise3(
              wx * 0.11 - 5,
              y * 0.09 + 17,
              wz * 0.11 + 29,
            );
            const pocket = n.noise3(
              wx * 0.07 + 33,
              y * 0.06 - 9,
              wz * 0.07 - 14,
            );
            // Raíces fúngicas/musgosas: piedra pálida con bolsillos orgánicos.
            // "pocket" separa zonas fúngicas (moss/tierra) de corredores rocosos.
            if (v > 0.02) {
              if (organic > 0.18 || (pocket > 0.2 && organic > -0.08)) {
                // Bolsón vivo: musgo dominante, tierra húmeda y algún nódulo pálido.
                blocks[idx(x, y, z)] =
                  gate < 0.16
                    ? moss
                    : gate < 0.28
                      ? B.dirt
                      : organic > 0.42
                        ? moss
                        : B.piedraPalida;
              } else if (organic < -0.36) {
                blocks[idx(x, y, z)] = rarity > 0.7 ? B.gravel : B.cobblestone; // derrumbe seco/raíces pétreas
              } else {
                blocks[idx(x, y, z)] = rarity > 0.97 ? moss : B.piedraPalida;
              }
            } else if (rarity > 0.992 && depth < 0.75) {
              // Nudos rocosos raros cerca de la transición.
              blocks[idx(x, y, z)] = B.cobblestone;
            } else if (rarity > 0.982 && organic > 0.05) {
              blocks[idx(x, y, z)] = organic > 0.28 ? B.dirt : moss;
            }
          }
        }
      }
    }
  }

  /** Da vida a cuevas por capa: Raíces fúngicas/musgosas, Mares húmedos/luminosos, Corazón basáltico/caliente. */
  _dressCaves(blocks, heights, baseX, baseZ, B) {
    const H = WORLD_HEIGHT;
    const layers = getLayers();
    const raices = layers.find((l) => l.id === "raices");
    const mares = layers.find((l) => l.id === "mares");
    const corazon = layers.find((l) => l.id === "corazon");
    const moss = blockByName("mossy_cobblestone")?.id ?? B.cobblestone;
    for (let z = 0; z < CS; z++) {
      for (let x = 0; x < CS; x++) {
        const wx = baseX + x;
        const wz = baseZ + z;
        const surface = heights[z * CS + x];
        const top = Math.min(surface - 3, H - 2);
        for (let y = 6; y <= top; y++) {
          const i = idx(x, y, z);
          const cur = blocks[i];
          if (cur !== 0) continue; // solo aire de cueva
          const below = blocks[idx(x, y - 1, z)];
          const above = y + 1 < H ? blocks[idx(x, y + 1, z)] : 0;
          if (below === 0 || below === B.water || below === B.lava) continue;
          const gate = hash3(wx, y, wz, this.seed ^ 0xcafe);
          const micro = hash3(wx, y, wz, this.seed ^ 0xa11ce);

          // Mares Huecos: bioma húmedo/luminoso (charcos, musgo, brillo de lumita)
          if (mares && y >= mares.minY && y <= mares.maxY) {
            const wet = this.nOre.noise3(wx * 0.08 + 5, y * 0.1, wz * 0.08 - 3);
            const basin = this.nCave2.noise3(
              wx * 0.06 - 17,
              y * 0.05 + 3,
              wz * 0.06 + 21,
            );
            const wetZone = wet > -0.02 || basin > 0.14;
            const deepBasin = basin > 0.24 || (wet > 0.12 && basin > 0.08);
            if (
              gate < (deepBasin ? 0.045 : wetZone ? 0.02 : 0.006) &&
              below !== B.water
            ) {
              const left = x > 0 ? blocks[idx(x - 1, y, z)] : 1;
              const right = x < CS - 1 ? blocks[idx(x + 1, y, z)] : 1;
              const front = z > 0 ? blocks[idx(x, y, z - 1)] : 1;
              const back = z < CS - 1 ? blocks[idx(x, y, z + 1)] : 1;
              const walls = [left, right, front, back].filter(
                (v) => v !== 0,
              ).length;
              if (walls >= 2 || (walls >= 1 && (wet > 0.04 || basin > 0.18))) {
                blocks[i] = B.water;
              }
            } else if (
              gate > 0.965 &&
              (below === B.stone ||
                below === B.arenaUmbria ||
                below === B.gravel ||
                below === B.cobblestone ||
                below === B.sand)
            ) {
              // Orilla húmeda/musgosa o sedimento arenoso.
              const by = y - 1;
              const inMares = mares && by >= mares.minY && by <= mares.maxY;
              if (!inMares) {
                blocks[idx(x, by, z)] = wet > -0.05 ? moss : B.gravel;
              } else if (wet > 0.08) {
                blocks[idx(x, by, z)] = moss;
              } else if (wet < -0.28) {
                blocks[idx(x, by, z)] =
                  basin < -0.05 ? B.arenaUmbria : B.gravel;
              } else {
                blocks[idx(x, by, z)] = B.arenaUmbria;
              }
            } else if (
              gate > 0.993 &&
              wetZone &&
              B.lumita &&
              (below === B.stone ||
                below === B.arenaUmbria ||
                below === B.gravel)
            ) {
              // Brillo luminoso raro en cavidades húmedas (señal de Mares Huecos).
              const by = y - 1;
              if (mares && by >= mares.minY && by <= mares.maxY)
                blocks[idx(x, by, z)] = B.lumita;
            } else if (
              micro > 0.992 &&
              above === 0 &&
              (below === B.arenaUmbria || below === B.gravel)
            ) {
              blocks[idx(x, y - 1, z)] = wet > -0.1 ? moss : B.arenaUmbria;
            } else if (micro < 0.006 && below === B.stone && wetZone) {
              const by = y - 1;
              if (mares && by >= mares.minY && by <= mares.maxY)
                blocks[idx(x, by, z)] = wet < -0.15 ? B.arenaUmbria : B.gravel;
            }
            continue;
          }

          // Raíces: bioma fúngico/musgoso (tierra, musgo, grietas rocosas)
          if (raices && y >= raices.minY && y <= raices.maxY) {
            const organic = this.nDetail.noise3(
              wx * 0.11 - 5,
              y * 0.09 + 17,
              wz * 0.11 + 29,
            );
            const pocket = this.nCave1.noise3(
              wx * 0.07 + 33,
              y * 0.06 - 9,
              wz * 0.07 - 14,
            );
            const fungal = organic > 0.18 || pocket > 0.22;
            const rocky = organic < -0.28 && pocket < -0.1;

            if (
              (below === B.stone ||
                below === B.dirt ||
                below === B.piedraPalida ||
                below === B.gravel ||
                below === moss) &&
              gate < (fungal ? 0.09 : 0.035)
            ) {
              if (fungal && gate < 0.065) {
                // Bolsón fúngico/musgoso: suelo vivo de musgo y tierra.
                blocks[idx(x, y - 1, z)] =
                  gate < 0.02 ? B.dirt : gate < 0.05 ? moss : B.dirt;
              } else if (rocky) {
                blocks[idx(x, y - 1, z)] =
                  gate < 0.012 ? B.gravel : B.cobblestone;
              } else {
                const by = y - 1;
                const inRaices =
                  raices && by >= raices.minY && by <= raices.maxY;
                blocks[idx(x, by, z)] =
                  gate < 0.012 ? B.gravel : inRaices ? B.piedraPalida : B.stone;
              }
            } else if (
              rocky &&
              gate > 0.975 &&
              (below === B.stone || below === B.piedraPalida)
            ) {
              blocks[idx(x, y - 1, z)] = B.cobblestone; // grieta rocosa
            } else if (
              fungal &&
              gate > 0.955 &&
              (below === B.stone ||
                below === B.piedraPalida ||
                below === B.dirt ||
                below === B.cobblestone)
            ) {
              blocks[idx(x, y - 1, z)] = moss; // manto musgoso
            } else if (micro > 0.996 && below === B.piedraPalida) {
              blocks[idx(x, y - 1, z)] = fungal ? moss : B.cobblestone;
            }

            // Hongos de cueva en bolsillos fúngicos (identidad de Raíces).
            const floorAfter = blocks[idx(x, y - 1, z)];
            if (
              B.brownMushroom &&
              above === 0 &&
              (floorAfter === B.dirt || floorAfter === moss) &&
              fungal &&
              micro < 0.035
            ) {
              blocks[i] = B.brownMushroom;
            } else if (
              B.brownMushroom &&
              above === 0 &&
              floorAfter === B.piedraPalida &&
              fungal &&
              micro > 0.998
            ) {
              blocks[i] = B.brownMushroom;
            }
            continue;
          }

          // Corazón: bioma basáltico/caliente (lava, ceniza, roca fracturada)
          if (corazon && y >= corazon.minY && y <= corazon.maxY) {
            const depth = clamp(
              (corazon.maxY - y) / Math.max(1, corazon.maxY - corazon.minY),
              0,
              1,
            );
            const heat = this.nOre.noise3(
              wx * 0.07 - 40,
              y * 0.09 + 11,
              wz * 0.07 + 6,
            );
            const hotZone = heat > 0.08 || depth > 0.45;
            if (
              gate < (hotZone ? 0.022 + depth * 0.018 : 0.005) &&
              below !== B.lava &&
              y < corazon.maxY - 2
            ) {
              // Charco de lava en depresión caliente.
              const left = x > 0 ? blocks[idx(x - 1, y, z)] : 1;
              const right = x < CS - 1 ? blocks[idx(x + 1, y, z)] : 1;
              const front = z > 0 ? blocks[idx(x, y, z - 1)] : 1;
              const back = z < CS - 1 ? blocks[idx(x, y, z + 1)] : 1;
              const walls = [left, right, front, back].filter(
                (v) => v !== 0,
              ).length;
              if (
                (walls >= 2 ||
                  (depth > 0.55 && walls >= 1) ||
                  (heat > 0.28 && walls >= 1)) &&
                below !== B.lava
              ) {
                blocks[i] = B.lava;
              }
            } else if (
              gate > 0.978 &&
              (below === B.stone ||
                below === B.basalto ||
                below === B.cobblestone ||
                below === B.gravel)
            ) {
              // Piso de ceniza/roca fracturada/basalto caliente.
              if (heat > 0.14 || depth > 0.6) {
                blocks[idx(x, y - 1, z)] = B.gravel; // ceniza/escoria
              } else if (heat < -0.3) {
                blocks[idx(x, y - 1, z)] = B.cobblestone; // fractura fría
              } else {
                blocks[idx(x, y - 1, z)] = B.basalto;
              }
            } else if (
              gate > 0.992 &&
              depth > 0.25 &&
              (below === B.basalto || below === B.stone)
            ) {
              // Fractura rocosa/ceniza rara en el corazón.
              blocks[idx(x, y - 1, z)] =
                micro > 0.55
                  ? B.cobblestone
                  : micro < 0.15
                    ? B.gravel
                    : B.basalto;
            } else if (
              micro < 0.005 &&
              hotZone &&
              (below === B.basalto || below === B.cobblestone)
            ) {
              blocks[idx(x, y - 1, z)] = B.gravel;
            }
            continue;
          }
        }
      }
    }
  }

  _placeTrees(blocks, heights, biomes, baseX, baseZ, B) {
    const H = WORLD_HEIGHT;
    const margin = 2;
    for (let wz = baseZ - margin; wz < baseZ + CS + margin; wz++) {
      for (let wx = baseX - margin; wx < baseX + CS + margin; wx++) {
        if (Math.abs(wx) < 12 && Math.abs(wz) < 12) continue; // claro de aparición
        const h = this.heightAt(wx, wz);
        if (h <= SEA_LEVEL + 1 || h > H - 14) continue;
        const biomeId = this.biomeAt(wx, wz);
        const bi = this._biomeInfo(biomeId, B);
        if (!bi.treeKey || !bi.treeChance) continue;
        const r = hash2(wx, wz, this.seed ^ 0x1234);
        // Bosques más densos en grupos
        const density =
          0.55 + 0.75 * (this.nDetail.noise2(wx / 28, wz / 28) + 0.5);
        if (r > bi.treeChance * density) continue;
        // Evitar árboles junto a otros demasiado pegados (menos densidad = mejor FPS en superficie)
        const r2 = hash2(wx, wz, this.seed ^ 0x4321);
        if (r2 < 0.42) continue;
        this._buildTree(
          blocks,
          wx,
          h,
          wz,
          bi.treeKind,
          bi.treeKey,
          baseX,
          baseZ,
          B,
        );
      }
    }
  }

  _setIfInChunk(blocks, wx, wy, wz, baseX, baseZ, id, onlyAir = true) {
    const H = WORLD_HEIGHT;
    const x = wx - baseX,
      z = wz - baseZ;
    if (x < 0 || x >= CS || z < 0 || z >= CS || wy < 0 || wy >= H) return;
    const i = idx(x, wy, z);
    if (onlyAir && blocks[i] !== 0) return;
    blocks[i] = id;
  }

  _buildTree(blocks, wx, groundY, wz, kind, key, baseX, baseZ, B) {
    const seed = this.seed;
    const rand = mulberry32(((wx * 73856093) ^ (wz * 19349663) ^ seed) >>> 0);
    const logId = blockByName(key).id;
    const leafKey =
      {
        oak: "leaves_oak",
        birch: "leaves_birch",
        spruce: "leaves_spruce",
        jungle: "leaves_jungle",
        swamp_oak: "leaves_oak",
        acacia: "leaves_oak",
      }[kind] ?? "leaves_oak";
    const leafId = blockByName(leafKey).id;
    const setLog = (x, y, z) =>
      this._setIfInChunk(blocks, x, y, z, baseX, baseZ, logId, false);
    const setLeaf = (x, y, z) =>
      this._setIfInChunk(blocks, x, y, z, baseX, baseZ, leafId, true);

    if (
      kind === "oak" ||
      kind === "birch" ||
      kind === "swamp_oak" ||
      kind === "acacia"
    ) {
      const trunkH =
        kind === "birch"
          ? 5 + Math.floor(rand() * 3)
          : kind === "swamp_oak"
            ? 5 + Math.floor(rand() * 2)
            : kind === "acacia"
              ? 4 + Math.floor(rand() * 2)
              : 4 + Math.floor(rand() * 3);
      for (let i = 1; i <= trunkH; i++) setLog(wx, groundY + i, wz);
      const top = groundY + trunkH;
      if (kind === "swamp_oak" || kind === "acacia") {
        // copa ancha y plana
        for (let dy = -1; dy <= 1; dy++) {
          const rad = dy === 0 ? 3 : 2;
          for (let dz = -rad; dz <= rad; dz++)
            for (let dx = -rad; dx <= rad; dx++) {
              if (
                Math.abs(dx) === rad &&
                Math.abs(dz) === rad &&
                (dy !== 0 || rand() < 0.6)
              )
                continue;
              if (dy === 1 && Math.abs(dx) + Math.abs(dz) > 2) continue;
              setLeaf(wx + dx, top + dy, wz + dz);
            }
        }
        setLeaf(wx, top + 2, wz);
      } else {
        // copa clásica en dos capas + cúpula
        for (let dy = -2; dy <= 1; dy++) {
          const rad = dy >= 0 ? 1 : 2;
          for (let dz = -rad; dz <= rad; dz++)
            for (let dx = -rad; dx <= rad; dx++) {
              if (Math.abs(dx) === rad && Math.abs(dz) === rad) {
                if (dy === 0 && rand() < 0.5) continue;
                if (dy === -2 && rand() < 0.4) continue;
              }
              if (dy === -2 && Math.abs(dx) + Math.abs(dz) > 2) continue;
              setLeaf(wx + dx, top + dy, wz + dz);
            }
        }
      }
    } else if (kind === "spruce" || kind === "jungle") {
      const trunkH =
        kind === "jungle"
          ? 8 + Math.floor(rand() * 4)
          : 6 + Math.floor(rand() * 4);
      for (let i = 1; i <= trunkH; i++) setLog(wx, groundY + i, wz);
      const top = groundY + trunkH;
      if (kind === "spruce") {
        for (let layer = 0; layer < 7; layer++) {
          const y = top + 1 - layer;
          if (y < groundY + 2) break;
          let rad =
            layer === 0
              ? 0
              : layer === 1
                ? 1
                : layer === 2
                  ? 1
                  : layer === 3
                    ? 2
                    : layer === 4
                      ? 2
                      : 3;
          if (layer > 4) rad = 2;
          for (let dz = -rad; dz <= rad; dz++)
            for (let dx = -rad; dx <= rad; dx++) {
              if (Math.abs(dx) + Math.abs(dz) > rad + 1) continue;
              if (
                Math.abs(dx) === rad &&
                Math.abs(dz) === rad &&
                rad > 1 &&
                rand() < 0.6
              )
                continue;
              setLeaf(wx + dx, y, wz + dz);
            }
        }
      } else {
        // jungla: copa ancha
        for (let dy = -1; dy <= 1; dy++) {
          const rad = dy === 0 ? 3 : 2;
          for (let dz = -rad; dz <= rad; dz++)
            for (let dx = -rad; dx <= rad; dx++) {
              if (Math.abs(dx) === rad && Math.abs(dz) === rad) continue;
              setLeaf(wx + dx, top + dy, wz + dz);
            }
        }
        setLeaf(wx, top + 2, wz);
        setLeaf(wx + 1, top + 2, wz);
      }
    }
  }
}

// Tabla de mapeo bioma → bloques (se resuelve una vez por generador)
const BIOME_INFO = (() => {
  const m = [
    // OCEAN
    {
      surfaceKey: "sand",
      fillerKey: "sand",
      underwaterKey: "gravel",
      treeKey: null,
      treeKind: null,
      treeChance: 0,
      grassChance: 0.01,
      flowerChance: 0,
      cactusChance: 0,
      bushChance: 0.002,
      mushroomChance: 0,
    },
    // BEACH
    {
      surfaceKey: "sand",
      fillerKey: "sand",
      underwaterKey: "sand",
      treeKey: null,
      treeKind: null,
      treeChance: 0,
      grassChance: 0.012,
      flowerChance: 0,
      cactusChance: 0,
      bushChance: 0.012,
      mushroomChance: 0,
    },
    // PLAINS
    {
      surfaceKey: "grass",
      fillerKey: "dirt",
      underwaterKey: "gravel",
      treeKey: "log_oak",
      treeKind: "oak",
      treeChance: 0.004,
      grassChance: 0.26,
      flowerChance: 0.055,
      cactusChance: 0,
      bushChance: 0.003,
      mushroomChance: 0.001,
    },
    // FOREST
    {
      surfaceKey: "grass",
      fillerKey: "dirt",
      underwaterKey: "gravel",
      treeKey: "log_oak",
      treeKind: "oak",
      treeChance: 0.055,
      grassChance: 0.22,
      flowerChance: 0.03,
      cactusChance: 0,
      bushChance: 0.006,
      mushroomChance: 0.024,
    },
    // BIRCH_FOREST
    {
      surfaceKey: "grass",
      fillerKey: "dirt",
      underwaterKey: "gravel",
      treeKey: "log_birch",
      treeKind: "birch",
      treeChance: 0.055,
      grassChance: 0.16,
      flowerChance: 0.022,
      cactusChance: 0,
      bushChance: 0.003,
      mushroomChance: 0.012,
    },
    // TAIGA
    {
      surfaceKey: "grass",
      fillerKey: "dirt",
      underwaterKey: "gravel",
      treeKey: "log_spruce",
      treeKind: "spruce",
      treeChance: 0.05,
      grassChance: 0.1,
      flowerChance: 0.003,
      cactusChance: 0,
      bushChance: 0.01,
      mushroomChance: 0.02,
    },
    // JUNGLE
    {
      surfaceKey: "grass",
      fillerKey: "dirt",
      underwaterKey: "gravel",
      treeKey: "log_jungle",
      treeKind: "jungle",
      treeChance: 0.09,
      grassChance: 0.42,
      flowerChance: 0.03,
      cactusChance: 0,
      bushChance: 0.008,
      mushroomChance: 0.018,
    },
    // DESERT
    {
      surfaceKey: "sand",
      fillerKey: "sand",
      underwaterKey: "sand",
      treeKey: null,
      treeKind: null,
      treeChance: 0,
      grassChance: 0,
      flowerChance: 0,
      cactusChance: 0.013,
      bushChance: 0.018,
      mushroomChance: 0,
    },
    // SAVANNA
    {
      surfaceKey: "grass",
      fillerKey: "dirt",
      underwaterKey: "gravel",
      treeKey: "log_oak",
      treeKind: "acacia",
      treeChance: 0.008,
      grassChance: 0.2,
      flowerChance: 0.004,
      cactusChance: 0,
      bushChance: 0.02,
      mushroomChance: 0,
    },
    // SWAMP
    {
      surfaceKey: "grass",
      fillerKey: "dirt",
      underwaterKey: "clay",
      treeKey: "log_oak",
      treeKind: "swamp_oak",
      treeChance: 0.02,
      grassChance: 0.24,
      flowerChance: 0.01,
      cactusChance: 0,
      bushChance: 0.016,
      mushroomChance: 0.045,
    },
    // MOUNTAINS
    {
      surfaceKey: "stone",
      fillerKey: "stone",
      underwaterKey: "gravel",
      treeKey: "log_spruce",
      treeKind: "spruce",
      treeChance: 0.006,
      grassChance: 0.02,
      flowerChance: 0.001,
      cactusChance: 0,
      bushChance: 0.008,
      mushroomChance: 0.003,
    },
    // SNOWY_TUNDRA
    {
      surfaceKey: "snow",
      fillerKey: "dirt",
      underwaterKey: "gravel",
      treeKey: "log_spruce",
      treeKind: "spruce",
      treeChance: 0.004,
      grassChance: 0.006,
      flowerChance: 0,
      cactusChance: 0,
      bushChance: 0.004,
      mushroomChance: 0,
    },
    // RIVER
    {
      surfaceKey: "sand",
      fillerKey: "sand",
      underwaterKey: "gravel",
      treeKey: null,
      treeKind: null,
      treeChance: 0,
      grassChance: 0.03,
      flowerChance: 0.003,
      cactusChance: 0,
      bushChance: 0.008,
      mushroomChance: 0.004,
    },
  ];
  return m;
})();

/** Semilla legible para mostrar en la interfaz. */
export function formatSeed(seed) {
  return String(seed >>> 0);
}
