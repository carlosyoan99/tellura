// Gestor de chunks: carga asíncrona (generación + luz + meshing en workers),
// descarga por distancia y gestión de mallas Three.js.
import * as THREE from "three";
import { CHUNK_SIZE, WORLD_HEIGHT, setWorldHeight } from "../config.js";
import {
  computeChunkLight,
  propagateChunkBorders,
  relightAfterChange,
  drainLightQueue,
} from "../lighting/LightEngine.js";
import { gatherNeighbors } from "../rendering/Mesher.js";
import {
  computeChunkVeins,
  updateChunkVein,
  isVeinBlock,
} from "../gameplay/veins.js";
import { getBlock } from "../blocks/BlockRegistry.js";
import { FluidSimulator } from "../gameplay/fluids.js";

export class ChunkManager {
  constructor(world, renderer, pool) {
    this.world = world;
    this.renderer = renderer;
    this.pool = pool;
    this.container = new THREE.Group();
    this.renderer.scene.add(this.container);
    this.renderDistance = 6;
    this.pendingGen = new Map();
    this.genQueue = [];
    this.center = { cx: 1e9, cz: 1e9, rd: -1 };
    this.lastPlanned = 0;
    this.generation = 0;
    this.onChunkReady = null;
    this.onChunkUnload = null;
    this.onStats = null;
    this.maxInflight = Math.max(4, this.pool.size * 3);
    this.meshInflight = 0;
    this.maxMeshInflight = Math.max(6, this.pool.size * 4);
    this._remeshScheduled = false;
    this.stats = { chunks: 0, meshed: 0, pendingGen: 0, pendingMesh: 0 };
    this.paused = false;
    this.fluids = new FluidSimulator();
    // Frustum cacheado para priorizar chunks visibles (frustum-friendly).
    this._frustum = new THREE.Frustum();
    this._projScreen = new THREE.Matrix4();
    this._viewBox = new THREE.Box3();
    this._frustumReady = false;
  }

  /** Prepara un mundo nuevo (semilla/dimensión y datos modificados guardados). */
  async setWorld(
    seed,
    dimension = "overworld",
    modifiedData = null,
    height = WORLD_HEIGHT,
  ) {
    this.generation++;
    const gen = this.generation;
    this.pause(true);
    // Disponer mallas
    for (const chunk of this.world.chunks.values())
      this._disposeChunkMeshes(chunk);
    this.container.clear();
    this.world.clear();
    setWorldHeight(height); // tras vaciar: los chunks viejos tenían otro tamaño
    this.world.height = height;
    this.world.seed = seed;
    this.world.dimension = dimension;
    this.world.modifiedData = modifiedData ?? new Map();
    this.pendingGen.clear();
    this.genQueue = [];
    this.center = { cx: 1e9, cz: 1e9, rd: -1 };
    this.stats = { chunks: 0, meshed: 0, pendingGen: 0, pendingMesh: 0 };
    this.meshInflight = 0;
    this.fluids.reset();
    await this.pool.reset(seed, dimension, height);
    if (gen !== this.generation) return false;
    this.pause(false);
    return true;
  }

  pause(v) {
    this.paused = v;
  }

  /** Actualiza el frustum de cámara para priorización de streaming. */
  _refreshFrustum() {
    const cam = this.renderer?.camera;
    if (!cam || !cam.projectionMatrix || !cam.matrixWorld) {
      this._frustumReady = false;
      return;
    }
    if (cam.updateMatrixWorld) cam.updateMatrixWorld();
    // matrixWorldInverse puede estar desactualizado fuera del render; lo
    // calculamos aquí para una prioridad frustum-friendly estable.
    if (cam.matrixWorldInverse) {
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    }
    this._projScreen.multiplyMatrices(
      cam.projectionMatrix,
      cam.matrixWorldInverse,
    );
    this._frustum.setFromProjectionMatrix(this._projScreen);
    this._frustumReady = true;
  }

  _chunkInFrustum(cx, cz) {
    if (!this._frustumReady) return true;
    const minX = cx * CHUNK_SIZE;
    const minZ = cz * CHUNK_SIZE;
    const h = this.world?.height || WORLD_HEIGHT;
    this._viewBox.min.set(minX, 0, minZ);
    this._viewBox.max.set(minX + CHUNK_SIZE, h, minZ + CHUNK_SIZE);
    return this._frustum.intersectsBox(this._viewBox);
  }

  /**
   * Prioridad de carga/malla (menor = antes).
   * Distancia primero; ligera penalización a chunks fuera de frustum.
   */
  _chunkPriority(cx, cz) {
    const dx = cx - this.center.cx;
    const dz = cz - this.center.cz;
    const d2 = dx * dx + dz * dz;
    let p = d2 * 10;
    if (!this._chunkInFrustum(cx, cz)) p += 250;
    return p;
  }

  _disposeChunkMeshes(chunk) {
    if (chunk.solidMesh) {
      this.renderer.disposeMesh(chunk.solidMesh);
      chunk.solidMesh = null;
    }
    if (chunk.waterMesh) {
      this.renderer.disposeMesh(chunk.waterMesh);
      chunk.waterMesh = null;
    }
    chunk.meshReady = false;
  }

  /** Llamar cada frame con la posición del jugador. */
  update(px, pz, rd) {
    this.renderDistance = rd;
    const pcx = Math.floor(px / CHUNK_SIZE);
    const pcz = Math.floor(pz / CHUNK_SIZE);
    const now = performance.now();
    this._refreshFrustum();
    // Drenar luz incremental con presupuesto para evitar picos al cargar chunks.
    drainLightQueue(this.world, 6000);
    // Bajo carga (generación/meshing activos) se replanifica menos para no
    // recalcular colas/cercanía en cada frame; el cambio de chunk o de distancia
    // de render sigue siendo inmediato.
    const busy = this.pendingGen.size > 0 || this.meshInflight > 0;
    const replanMs = busy ? 600 : 250;
    if (
      pcx !== this.center.cx ||
      pcz !== this.center.cz ||
      rd !== this.center.rd ||
      (this.genQueue.length === 0 && now - this.lastPlanned > replanMs)
    ) {
      this.center = { cx: pcx, cz: pcz, rd };
      this.lastPlanned = now;
      this._plan(px, pz, rd);
    }
    if (!this.paused) this._pump();
  }

  _plan(px, pz, rd) {
    const pcx = this.center.cx,
      pcz = this.center.cz;
    const R = rd + 0.35;
    // Descargar chunks lejanos (iteración directa: evita copia del array).
    const unloadR = rd + 2.5;
    for (const chunk of this.world.chunks.values()) {
      const dx = chunk.cx - pcx,
        dz = chunk.cz - pcz;
      const d2 = dx * dx + dz * dz;
      if (d2 > unloadR * unloadR) {
        this.world.snapshotModified(chunk);
        if (chunk.modified && this.onChunkUnload) this.onChunkUnload(chunk);
        this._disposeChunkMeshes(chunk);
        this.world.removeChunk(chunk.cx, chunk.cz);
      }
    }
    // Lista ordenada de chunks deseados
    const list = [];
    const maxD = Math.ceil(rd) + 1;
    for (let dz = -maxD; dz <= maxD; dz++) {
      for (let dx = -maxD; dx <= maxD; dx++) {
        const cx = pcx + dx,
          cz = pcz + dz;
        const d2 = dx * dx + dz * dz;
        if (d2 > R * R) continue;
        const key = `${cx},${cz}`;
        if (this.world.chunks.has(key) || this.pendingGen.has(key)) continue;
        list.push({ cx, cz, d: d2 });
      }
    }
    // Prioridad por distancia y visibilidad (frustum-friendly): lo cercano y
    // visible se genera antes, sin romper el orden determinista del mundo.
    for (const it of list) it.p = this._chunkPriority(it.cx, it.cz);
    list.sort((a, b) => a.p - b.p || a.d - b.d || a.cx - b.cx || a.cz - b.cz);
    this.genQueue = list;
    const limit2 = (rd + 3) * (rd + 3);
    for (const [key, val] of this.pendingGen) {
      const dx = val.cx - pcx;
      const dz = val.cz - pcz;
      if (dx * dx + dz * dz > limit2) this.pendingGen.delete(key);
    }
  }

  _pump() {
    while (
      this.pendingGen.size < this.maxInflight &&
      this.genQueue.length > 0
    ) {
      const item = this.genQueue.shift();
      const key = `${item.cx},${item.cz}`;
      if (this.world.chunks.has(key) || this.pendingGen.has(key)) continue;
      this.pendingGen.set(key, item);
      this.world.ensureChunk(item.cx, item.cz);
      const generation = this.generation;
      this.pool
        .call({ type: "generate", cx: item.cx, cz: item.cz })
        .then((msg) => this._onGenerated(msg, generation))
        .catch((err) => {
          console.error("Fallo generando chunk", key, err);
          this.pendingGen.delete(key);
          this.world.removeChunk(item.cx, item.cz);
          this._pump();
        });
    }
  }

  _onGenerated(msg, generation) {
    const key = `${msg.cx},${msg.cz}`;
    this.pendingGen.delete(key);
    if (generation !== this.generation) return;
    const chunk = this.world.getChunkAny(msg.cx, msg.cz);
    if (!chunk || chunk.state !== "pending") {
      this._pump();
      return;
    }
    chunk.blocks = msg.blocks;
    chunk.heights = msg.heights;
    chunk.biomes = msg.biomes;
    chunk.state = "generated";
    const modifiedApplied = this.world.applyModified(chunk);
    chunk.veins =
      !modifiedApplied && msg.veins
        ? msg.veins
        : computeChunkVeins(chunk.blocks);
    if (!modifiedApplied && msg.light) {
      chunk.light = msg.light;
      propagateChunkBorders(this.world, chunk, 8000);
    } else {
      computeChunkLight(this.world, chunk);
    }
    chunk.state = "lit";
    chunk.dirtyMesh = true;
    chunk.meshVersion++;
    // Semillas de líquidos del chunk nuevo y de los bordes ya cargados
    this.fluids.seedChunk(this.world, chunk);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const n = this.world.getChunkAt(msg.cx + dx, msg.cz + dz);
        if (n) this.fluids.seedChunkBorder(this.world, n);
      }
    }
    // Intentar mallar el chunk y sus vecinos ya listos
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = this.world.getChunkAt(msg.cx + dx, msg.cz + dz);
        if (c && c.state === "lit" && c.dirtyMesh && !c.meshing)
          this._tryMesh(c);
      }
    }
    if (this.onChunkReady) this.onChunkReady(chunk);
    this._pump();
  }

  _readyNeighbors(cx, cz) {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const c = this.world.getChunkAt(cx + dx, cz + dz);
        if (!c || c.state !== "lit") return false;
      }
    }
    return true;
  }

  _tryMesh(chunk) {
    if (this.paused) return;
    if (chunk.state !== "lit" || chunk.meshing) return;
    if (!chunk.dirtyMesh && chunk.meshReady) return;
    if (this.meshInflight >= this.maxMeshInflight) return; // se reintentará
    if (!this._readyNeighbors(chunk.cx, chunk.cz)) return;
    const version = chunk.meshVersion;
    chunk.meshing = true;
    this.meshInflight++;
    const generation = this.generation;
    const neighbors = gatherNeighbors(this.world, chunk.cx, chunk.cz);
    this.pool
      .call({
        type: "mesh",
        cx: chunk.cx,
        cz: chunk.cz,
        version,
        blocks: chunk.blocks,
        light: chunk.light,
        biomes: chunk.biomes,
        neighbors,
      })
      .then((msg) => {
        this.meshInflight = Math.max(0, this.meshInflight - 1);
        if (generation !== this.generation) return;
        const c = this.world.getChunkAny(msg.cx, msg.cz);
        if (!c) return;
        c.meshing = false;
        if (c.state !== "lit") return;
        if (msg.version !== c.meshVersion) {
          // El chunk cambió mientras se mallaba: repetir con datos nuevos
          if (c.dirtyMesh) this._tryMesh(c);
          return;
        }
        this._disposeChunkMeshes(c);
        const meshes = this.renderer.createChunkMeshes(
          { solid: msg.solid, water: msg.water },
          c.cx,
          c.cz,
          this.container,
        );
        c.solidMesh = meshes.solid;
        c.waterMesh = meshes.water;
        c.meshReady = true;
        c.dirtyMesh = false;
        this._schedulePumpedReady();
      })
      .catch((err) => {
        this.meshInflight = Math.max(0, this.meshInflight - 1);
        const c = this.world.getChunkAny(msg.cx, msg.cz);
        if (c) c.meshing = false;
        console.error("Fallo en meshing", msg.cx, msg.cz, err);
      });
  }

  /** Tras liberarse un slot de meshing, atender chunks pendientes. */
  _schedulePumpedReady() {
    if (this._remeshScheduled) return;
    this._remeshScheduled = true;
    requestAnimationFrame(() => {
      this._remeshScheduled = false;
      this.remeshDirty();
    });
  }

  remeshDirty() {
    if (this.paused) return;
    const free = this.maxMeshInflight - this.meshInflight;
    if (free <= 0) {
      this.scheduleRemesh();
      return;
    }
    // Presupuesto estable: pocos despachos por pasada; el resto espera al rAF.
    // Así se evita barrer/ordenar trabajo en exceso cuando hay carga.
    const busy = this.pendingGen.size > 0 || this.genQueue.length > 0;
    const maxDispatch = busy ? Math.min(free, 2) : Math.min(free, 4);
    const candidates = [];
    for (const chunk of this.world.chunks.values()) {
      if (!chunk.needsMesh()) continue;
      if (!this._readyNeighbors(chunk.cx, chunk.cz)) continue;
      candidates.push(chunk);
    }
    if (candidates.length === 0) return;
    // Prioridad por distancia y frustum: chunks cercanos/visibles primero.
    const cx0 = this.center.cx;
    const cz0 = this.center.cz;
    for (const c of candidates) {
      const dx = c.cx - cx0;
      const dz = c.cz - cz0;
      const d2 = dx * dx + dz * dz;
      c._meshP = d2 * 10 + (this._chunkInFrustum(c.cx, c.cz) ? 0 : 250);
    }
    candidates.sort(
      (a, b) => a._meshP - b._meshP || a.cx - b.cx || a.cz - b.cz,
    );
    let dispatched = 0;
    for (let i = 0; i < candidates.length && dispatched < maxDispatch; i++) {
      const c = candidates[i];
      if (!c.needsMesh()) continue;
      const before = this.meshInflight;
      this._tryMesh(c);
      if (this.meshInflight > before) dispatched++;
    }
    if (candidates.length > dispatched) this.scheduleRemesh();
  }

  /** Aplica un cambio de bloque (colocación/rotura) con relight y remesh. */
  applyBlockChange(wx, wy, wz, newId) {
    const old = this.world.getBlock(wx, wy, wz);
    if (old === newId) return false;
    this.world.setBlock(wx, wy, wz, newId);
    relightAfterChange(this.world, wx, wy, wz);
    // Un cambio en el borde afecta a las caras y al AO de los chunks vecinos
    const lx = wx & 15,
      lz = wz & 15;
    const cx = Math.floor(wx / CHUNK_SIZE),
      cz = Math.floor(wz / CHUNK_SIZE);
    const chunk = this.world.getChunkAt(cx, cz);
    if (chunk && isVeinBlock(old) !== isVeinBlock(newId))
      updateChunkVein(chunk, lx, wy, lz, isVeinBlock(old), isVeinBlock(newId));
    this.world.dirtySave.add(`${cx},${cz}`);
    const sx = lx === 0 ? -1 : lx === 15 ? 1 : 0;
    const sz = lz === 0 ? -1 : lz === 15 ? 1 : 0;
    for (let dz = Math.min(0, sz); dz <= Math.max(0, sz); dz++) {
      for (let dx = Math.min(0, sx); dx <= Math.max(0, sx); dx++) {
        if (dx === 0 && dz === 0) continue;
        const n = this.world.getChunkAt(cx + dx, cz + dz);
        if (n) this.world.markChunkDirty(n);
      }
    }
    this.fluids.scheduleAround(wx, wy, wz);
    this.remeshDirty();
    this.scheduleRemesh();
    return true;
  }

  /** Avanza la simulación de agua y lava (ticks fijos deterministas). */
  updateFluids(dt) {
    if (this.paused) return 0;
    const changes = this.fluids.update(dt, this.world);
    if (!changes.length) return 0;
    this._applyFluidChanges(changes);
    return changes.length;
  }

  /** Aplica luz, guardado y remallado de los cambios de líquidos en lote. */
  _applyFluidChanges(changes) {
    const relights = new Map();
    const cx0 = (x) => Math.floor(x / CHUNK_SIZE);
    for (const ch of changes) {
      const { x, y, z } = ch;
      const cx = cx0(x),
        cz = cx0(z);
      this.world.dirtySave.add(`${cx},${cz}`);
      const lx = x & 15,
        lz = z & 15;
      const sx = lx === 0 ? -1 : lx === 15 ? 1 : 0;
      const sz = lz === 0 ? -1 : lz === 15 ? 1 : 0;
      for (let dz = Math.min(0, sz); dz <= Math.max(0, sz); dz++) {
        for (let dx = Math.min(0, sx); dx <= Math.max(0, sx); dx++) {
          if (dx === 0 && dz === 0) continue;
          const n = this.world.getChunkAt(cx + dx, cz + dz);
          if (n) this.world.markChunkDirty(n);
        }
      }
      const band = Math.floor(y / 16);
      relights.set(`${cx},${cz},${band}`, [cx, cz, band]);
    }
    for (const [cx, cz, band] of relights.values()) {
      const wy = Math.min(this.world.height - 1, Math.max(0, band * 16 + 8));
      relightAfterChange(this.world, cx * 16 + 8, wy, cz * 16 + 8);
    }
    this.scheduleRemesh();
  }

  scheduleRemesh() {
    if (this._remeshScheduled) return;
    this._remeshScheduled = true;
    requestAnimationFrame(() => {
      this._remeshScheduled = false;
      this.remeshDirty();
    });
  }

  /** Número de chunks completamente mallados. */
  meshedCount() {
    let n = 0;
    for (const c of this.world.chunks.values()) if (c.meshReady) n++;
    return n;
  }

  loadedCount() {
    return this.world.chunks.size;
  }

  dispose() {
    for (const chunk of this.world.chunks.values())
      this._disposeChunkMeshes(chunk);
    this.container.clear();
  }
}
