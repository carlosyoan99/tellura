// Mundo: contenedor de chunks cargados + ediciones persistentes.
import { CHUNK_SIZE, WORLD_HEIGHT } from "../config.js";
import { Chunk } from "./Chunk.js";

export class World {
  constructor() {
    this.chunks = new Map();
    this.modifiedData = new Map(); // key → { blocks, biomes, heights }
    this.dimension = "overworld";
    this.seed = 0;
    this.height = WORLD_HEIGHT;
    this.latido = "explorador";
    this.dirtySave = new Set(); // claves de chunks modificados desde el último guardado
  }

  key(cx, cz) {
    return `${cx},${cz}`;
  }

  /** Chunk con bloques cargados (estado generated o lit). */
  getChunkAt(cx, cz) {
    const c = this.chunks.get(this.key(cx, cz));
    if (!c || c.state === "pending") return undefined;
    return c;
  }

  /** Chunk existente (incluido placeholder pendiente). */
  getChunkAny(cx, cz) {
    return this.chunks.get(this.key(cx, cz));
  }

  ensureChunk(cx, cz) {
    const k = this.key(cx, cz);
    let c = this.chunks.get(k);
    if (!c) {
      c = new Chunk(cx, cz);
      this.chunks.set(k, c);
    }
    return c;
  }

  removeChunk(cx, cz) {
    this.chunks.delete(this.key(cx, cz));
  }

  markChunkDirty(chunk) {
    chunk.dirtyMesh = true;
    chunk.meshVersion++;
  }

  getBlock(wx, wy, wz) {
    if (wy < 0 || wy >= WORLD_HEIGHT) return 0;
    const c = this.getChunkAt(
      Math.floor(wx / CHUNK_SIZE),
      Math.floor(wz / CHUNK_SIZE),
    );
    if (!c) return 0;
    return c.blocks[(wy << 8) | ((wz & 15) << 4) | (wx & 15)];
  }

  isLoadedAt(wx, wz) {
    return !!this.getChunkAt(
      Math.floor(wx / CHUNK_SIZE),
      Math.floor(wz / CHUNK_SIZE),
    );
  }

  setBlock(wx, wy, wz, id) {
    if (wy < 0 || wy >= WORLD_HEIGHT) return 0;
    const cx = Math.floor(wx / CHUNK_SIZE),
      cz = Math.floor(wz / CHUNK_SIZE);
    const c = this.getChunkAt(cx, cz);
    if (!c) return 0;
    const i = (wy << 8) | ((wz & 15) << 4) | (wx & 15);
    const old = c.blocks[i];
    if (old === id) return old;
    c.blocks[i] = id;
    c.modified = true;
    this.markChunkDirty(c);
    return old;
  }

  getLight(wx, wy, wz) {
    if (wy < 0) return 0;
    if (wy >= WORLD_HEIGHT) return 0xf0;
    const c = this.getChunkAt(
      Math.floor(wx / CHUNK_SIZE),
      Math.floor(wz / CHUNK_SIZE),
    );
    if (!c) return 0xf0;
    return c.light[(wy << 8) | ((wz & 15) << 4) | (wx & 15)];
  }

  getSky(wx, wy, wz) {
    return this.getLight(wx, wy, wz) >> 4;
  }

  getBlockLight(wx, wy, wz) {
    return this.getLight(wx, wy, wz) & 15;
  }

  getBiome(wx, wz) {
    const c = this.getChunkAt(
      Math.floor(wx / CHUNK_SIZE),
      Math.floor(wz / CHUNK_SIZE),
    );
    if (!c) return 2; // plains
    return c.biomes[(wz & 15) * CHUNK_SIZE + (wx & 15)];
  }

  /** Altura del bloque sólido más alto en la columna (o -1). */
  topSolid(wx, wz) {
    for (let y = WORLD_HEIGHT - 1; y >= 0; y--) {
      if (this.getBlock(wx, y, wz) !== 0) return y;
    }
    return -1;
  }

  /** Guarda una copia del chunk modificado para persistencia y descarga. */
  snapshotModified(chunk) {
    if (!chunk || !chunk.modified || chunk.state === "pending") return;
    this.modifiedData.set(chunk.key, {
      cx: chunk.cx,
      cz: chunk.cz,
      blocks: chunk.blocks.slice(),
      biomes: chunk.biomes.slice(),
      heights: chunk.heights.slice(),
    });
  }

  /** Aplica datos modificados guardados a un chunk recién generado. */
  applyModified(chunk) {
    const saved = this.modifiedData.get(chunk.key);
    if (!saved) return false;
    chunk.blocks.set(saved.blocks);
    if (saved.biomes) chunk.biomes.set(saved.biomes);
    if (saved.heights) chunk.heights.set(saved.heights);
    chunk.modified = true;
    return true;
  }

  /** Limpia todo (cambio de mundo/dimensión). */
  clear() {
    this.chunks.clear();
  }
}
