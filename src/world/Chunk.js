// Chunk: almacenamiento de bloques, luz, altura y biomas de una región 16x16x128.
import { CHUNK_SIZE, WORLD_HEIGHT } from "../config.js";

export class Chunk {
  constructor(cx, cz) {
    this.cx = cx;
    this.cz = cz;
    this.key = `${cx},${cz}`;
    this.blocks = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT);
    this.light = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT);
    this.heights = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);
    this.biomes = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);
    this.veins = new Uint16Array(0); // posiciones locales (x,y,z) de bloques de veta
    this.state = "pending"; // pending → generated → lit
    this.meshReady = false;
    this.meshing = false;
    this.dirtyMesh = true;
    this.modified = false;
    this.meshVersion = 0;
    this.solidMesh = null;
    this.waterMesh = null;
    this.generatedAt = 0;
  }

  static idx(x, y, z) {
    return (y << 8) | (z << 4) | x;
  }

  getBlock(x, y, z) {
    if (y < 0 || y >= WORLD_HEIGHT) return 0;
    return this.blocks[(y << 8) | (z << 4) | x];
  }

  setBlock(x, y, z, id) {
    if (y < 0 || y >= WORLD_HEIGHT) return;
    this.blocks[(y << 8) | (z << 4) | x] = id;
  }

  getLight(x, y, z) {
    if (y < 0) return 0;
    if (y >= WORLD_HEIGHT) return 0xf0;
    return this.light[(y << 8) | (z << 4) | x];
  }

  getBiome(x, z) {
    return this.biomes[(z << 4) | x];
  }

  /** Distancia al cuadrado en coordenadas de chunk. */
  dist2To(cx, cz) {
    const dx = this.cx - cx;
    const dz = this.cz - cz;
    return dx * dx + dz * dz;
  }

  /** ¿Listo para mallar y pendiente de malla? */
  needsMesh() {
    return this.state === "lit" && this.dirtyMesh && !this.meshing;
  }
}
