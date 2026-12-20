// Núcleo del juego: crea los sistemas, gestiona estados, guardado y el bucle principal.
import "../blocks/blocks.js";
import { Settings } from "../core/Settings.js";
import { Input } from "../core/Input.js";
import { seedFromString } from "../core/MathUtils.js";
import { createAtlas } from "../textures/TextureGenerator.js";
import { Renderer } from "../rendering/Renderer.js";
import { World } from "../world/World.js";
import { ChunkManager } from "../world/ChunkManager.js";
import { WorkerPool } from "../workers/WorkerPool.js";
import { Player } from "../player/Player.js";
import { Interaction, CREATIVE_KIT } from "../player/Interaction.js";
import { EntityManager } from "../entities/EntityManager.js";
import { EntityRenderer } from "../rendering/EntityRenderer.js";
import { Hud } from "../ui/Hud.js";
import { InventoryUI } from "../ui/InventoryUI.js";
import { Inventory } from "../inventory/Inventory.js";
import { BlockEntities } from "../inventory/Containers.js";
import { Survival, DEATH_MESSAGES } from "../survival/Survival.js";
import { openStorage } from "../persistence/Storage.js";
import {
  buildRecord,
  validateRecord,
  validateChunkRecord,
  serializeInventory,
  restoreInventory,
  serializeBlockEntities,
  restoreBlockEntities,
  serializeEntities,
} from "../persistence/serialize.js";
import { setIconAtlas } from "../items/ItemIcons.js";
import { getBlock, isSolid } from "../blocks/BlockRegistry.js";
import { EventBus } from "../story/EventBus.js";
import {
  DaysClock,
  dayFraction,
  isNight,
  nextDawn,
} from "../story/DaysClock.js";
import {
  createStory,
  serializeStory,
  sanitizeStory,
  applyStoryEvent,
} from "../story/Story.js";
import { EventDirector } from "../story/EventDirector.js";
import {
  DAY_LENGTH,
  AUTOSAVE_SECONDS,
  MAX_RENDER_DISTANCE,
  SEA_LEVEL,
  WORLD_HEIGHT,
  WORLD_HEIGHTS,
  DEFAULT_WORLD_HEIGHT,
  LATIDO_MODES,
  DEFAULT_LATIDO,
  layerAt,
} from "../config.js";

const TIME_PRESETS = [
  ["Amanecer", 0.02],
  ["Mediodía", 0.25],
  ["Atardecer", 0.46],
  ["Medianoche", 0.75],
];

export class Game {
  constructor() {
    // create → loading → menu ⇄ playing ⇄ paused · inventory · dead · (→ create)
    this.state = "create";
    this.settings = new Settings();
    this.canvas = document.getElementById("game");
    this.atlas = createAtlas();
    setIconAtlas(this.atlas.canvas);
    this.renderer = new Renderer(this.canvas, this.atlas.canvas, this.settings);
    this.renderer.camera.layers.enable(1); // capa del agua
    this.world = new World();
    this.pool = new WorkerPool();
    this.chunks = new ChunkManager(this.world, this.renderer, this.pool);
    this.entities = new EntityManager(this.world);
    this.entityRenderer = new EntityRenderer(this.renderer.scene);
    this._entCtx = null;
    this.input = new Input(this.canvas);
    this.player = new Player(this);
    this.inventory = new Inventory();
    this.blockEntities = new BlockEntities();
    this.survival = new Survival({
      isCreative: () => this.interaction.creative,
      onHurt: () => this.hud.hurt(),
      onDeath: (src) => this._onDeath(src),
    });
    this.interaction = new Interaction(this);
    this.hud = new Hud(this);
    this.invUI = new InventoryUI(this);

    this.storage = null;
    this.worldMeta = null; // { id, name, seed, height, latido, createdAt }
    this.seed = undefined;
    this.time = DAY_LENGTH * 0.2;
    this.timePreset = 1;
    this.fps = 60;
    this._last = performance.now();
    this._animAcc = 0;
    this._autoAcc = 0;
    this._saving = false;
    this._loadStart = performance.now();
    this._loadReady = false;
    this._loadTarget = { x: 0, z: 0 };
    this._resume = null;
    this._spawn = null;
    this._needSurfaceCheck = false;
    this._lastSpaceTap = 0;
    this.events = new EventBus();
    this.story = createStory(DEFAULT_LATIDO);
    this.clock = new DaysClock(1);
    this.director = new EventDirector(0);
    this._layerSeen = null;
    this._biomeSeen = null;
    this._storyTick = 0;
    this._bindStory();
    this._bindInput();
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.saveWorld();
    });
    requestAnimationFrame((t) => this._frame(t));
  }

  // ---------------------------------------------------------------- menús y mundos

  async boot() {
    this.state = "create";
    this.hud.setLoading("Abriendo el almacén…");
    this.storage = await openStorage();
    await this.showWorlds();
  }

  /** Pantalla de mundos: lista de guardados y formulario de nuevo mundo (acepta ?seed= y ?height=). */
  async showWorlds() {
    let list = [];
    if (this.storage) {
      try {
        list = await this.storage.listWorlds();
      } catch (e) {
        console.error(e);
      }
    }
    const q = new URLSearchParams(location.search);
    this.state = "create";
    this.hud.showCreate({
      seed: q.get("seed") ?? "",
      height: WORLD_HEIGHTS.includes(Number(q.get("height")))
        ? Number(q.get("height"))
        : undefined,
    });
    const where = this.storage?.location
      ? await this.storage.location().catch(() => null)
      : null;
    this.hud.showWorlds(list, !!this.storage, where);
    this.hud.sync();
  }

  async exitToMenu() {
    this.input.exitLock();
    await this.saveWorld();
    this.worldMeta = null;
    await this.showWorlds();
  }

  async deleteWorld(id) {
    try {
      await this.storage.deleteWorld(id);
    } catch (e) {
      console.error(e);
      this.hud.toast("No se pudo borrar");
    }
    await this.showWorlds();
  }

  /** Crea un mundo nuevo con las opciones elegidas. */
  async createWorld(opts = {}) {
    const height = WORLD_HEIGHTS.includes(opts.height)
      ? opts.height
      : DEFAULT_WORLD_HEIGHT;
    const latido = opts.latido in LATIDO_MODES ? opts.latido : DEFAULT_LATIDO;
    const raw = String(opts.seed ?? "").trim();
    const seed =
      raw === "" ? Math.floor(Math.random() * 2147483647) : seedFromString(raw);
    this.settings.set("worldHeight", height);
    this.settings.set("latido", latido);
    await this._startWorld({
      id: `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name:
        String(opts.name ?? "")
          .trim()
          .slice(0, 40) || "Mundo nuevo",
      seed,
      height,
      latido,
      createdAt: Date.now(),
      modified: null,
      rec: null,
    });
  }

  /** Carga un mundo guardado, descartando los chunks dañados (se regeneran). */
  async loadWorld(id) {
    this.state = "loading";
    this._loadReady = false;
    this.hud.setLoading("Leyendo el mundo guardado…");
    try {
      const rec = validateRecord(await this.storage.getWorld(id));
      if (!rec) throw new Error("Registro de mundo inválido o de otra versión");
      const saved = await this.storage.getChunks(id);
      const modified = new Map();
      let discarded = 0;
      for (const [k, c] of saved) {
        if (validateChunkRecord(c, rec.height)) modified.set(k, c);
        else discarded++;
      }
      await this._startWorld({ ...rec, modified, rec });
      if (discarded)
        this.hud.toast(`${discarded} chunks dañados se regeneraron`);
    } catch (e) {
      console.error(e);
      await this.showWorlds();
      this.hud.toast("No se pudo cargar el mundo");
    }
  }

  async _startWorld({
    id,
    name,
    seed,
    height,
    latido,
    createdAt,
    modified,
    rec,
  }) {
    this.state = "loading";
    this._loadReady = false;
    this.seed = seed;
    this.worldMeta = { id, name, seed, height, latido, createdAt };
    this.hud.setLoading("Despertando las vetas…");
    await this.pool.ready;
    const ok = await this.chunks.setWorld(seed, "overworld", modified, height);
    if (!ok) return;
    this.world.latido = latido;
    this.world.dirtySave.clear();
    this.renderer.sky.setCloudHeight(SEA_LEVEL + 50);

    const p = this.player;
    p.dead = false;
    p.flying = !!rec?.player.flying;
    this.interaction.creative = false;
    this.interaction.fastBreak = false;
    const latidoActual = latido in LATIDO_MODES ? latido : DEFAULT_LATIDO;
    this.story = rec?.story
      ? sanitizeStory(rec.story, latidoActual)
      : createStory(latidoActual);
    this.story.decisions.latido = latidoActual;
    this._layerSeen = null;
    this._biomeSeen = null;
    this._storyTick = 0;
    this.director.setSeed(seed);
    this.director.reset();
    this.events.clear();
    if (rec) {
      restoreBlockEntities(this.blockEntities, rec.blockEntities);
      this.entities.restore(rec.entities);
      this.interaction.slot = restoreInventory(this.inventory, rec.inventory);
      this.survival.restore(rec.survival);
      this.time = rec.time;
      this._spawn = rec.spawn;
      this._resume = rec.player;
      this._loadTarget = { x: rec.player.x, z: rec.player.z };
    } else {
      this.blockEntities.clear();
      this.entities.clear();
      this.inventory.clear();
      this.interaction.slot = 0;
      this.survival.reset();
      this.time = DAY_LENGTH * 0.2;
      this._spawn = null;
      this._resume = null;
      this._loadTarget = { x: 0, z: 0 };
    }
    this.clock.reset(this.story.days, this.time);
    this.timePreset = 1;
    this.hud.updateHotbar(false);
    this._autoAcc = 0;
    this._loadStart = performance.now();
    this._loadReady = true;
    this.hud.setLoading("Generando terreno…", 0);
  }

  _finishLoading() {
    const p = this.player,
      r = this._resume;
    if (r) {
      p.setPosition(r.x, r.y, r.z);
      p.yaw = r.yaw;
      p.pitch = r.pitch;
      // Si el terreno cambió y quedó dentro de un bloque, se reubica en la superficie
      if (
        isSolid(
          this.world.getBlock(
            Math.floor(r.x),
            Math.floor(r.y),
            Math.floor(r.z),
          ),
        )
      ) {
        this._placeAtSurface(Math.floor(r.x), Math.floor(r.z));
      }
    } else {
      this._placeAtSurface(0, 0);
      this._spawn = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
    }
    this.state = "menu";
    this.hud.sync();
    if (!r) this.saveWorld(); // un mundo nuevo queda guardado desde el primer momento
  }

  // ---------------------------------------------------------------- guardado

  _record() {
    const p = this.player,
      inv = this.inventory;
    const extra = [inv.cursor, ...inv.grid].filter(Boolean);
    return buildRecord({
      ...this.worldMeta,
      time: this.time,
      spawn: this._spawn ?? { x: 0, y: 100, z: 0 },
      player: {
        x: p.pos.x,
        y: p.pos.y,
        z: p.pos.z,
        yaw: p.yaw,
        pitch: p.pitch,
        flying: p.flying,
      },
      survival: this.survival.toJSON(),
      inventory: serializeInventory(inv, this.interaction.slot, extra),
      blockEntities: serializeBlockEntities(this.blockEntities),
      entities: serializeEntities(this.entities, { x: p.pos.x, z: p.pos.z }),
      story: (() => {
        this.story.days = this.clock.days;
        return serializeStory(this.story);
      })(),
    });
  }

  /** Guarda el mundo y solo los chunks modificados desde el último guardado, en una transacción. */
  async saveWorld(manual = false) {
    if (!this.storage || !this.worldMeta || this._saving) return false;
    if (this.state === "loading" || this.state === "create") return false;
    this._saving = true;
    const w = this.world;
    const keys = [...w.dirtySave];
    try {
      const recs = [];
      for (const k of keys) {
        const chunk = w.chunks.get(k);
        if (chunk) w.snapshotModified(chunk);
        const d = w.modifiedData.get(k);
        if (d)
          recs.push({
            cx: d.cx,
            cz: d.cz,
            blocks: d.blocks,
            biomes: d.biomes,
            heights: d.heights,
          });
      }
      await this.storage.save(this._record(), recs);
      for (const k of keys) w.dirtySave.delete(k);
      if (manual) this.hud.toast("Mundo guardado");
      return true;
    } catch (e) {
      console.error("Error al guardar:", e);
      this.hud.toast("Error al guardar el mundo");
      return false;
    } finally {
      this._saving = false;
    }
  }

  // ---------------------------------------------------------------- combate

  /** Daño de una criatura al jugador, con retroceso. */
  hurtPlayer(amount, source, from) {
    if (!this.survival.damage(amount, source) || !from) return;
    const p = this.player;
    const dx = p.pos.x - from.x,
      dz = p.pos.z - from.z,
      d = Math.hypot(dx, dz) || 1;
    p.vel.x += (dx / d) * 6;
    p.vel.z += (dz / d) * 6;
    p.vel.y = Math.max(p.vel.y, 4.5);
  }

  _updateEntities(dt) {
    const p = this.player;
    if (!this._entCtx) {
      this._entCtx = {
        player: { x: 0, y: 0, z: 0, alive: true, creative: false },
        daylight: 1,
        hostiles: true,
        latido: "explorador",
        inventory: this.inventory,
        damagePlayer: (a, s, f) => this.hurtPlayer(a, s, f),
        addExhaustion: (x) => this.survival.addExhaustion(x),
        onEvent: () => {},
      };
    }
    const c = this._entCtx;
    c.player.x = p.pos.x;
    c.player.y = p.pos.y;
    c.player.z = p.pos.z;
    c.player.alive = !this.survival.dead;
    c.player.creative = this.interaction.creative;
    c.daylight = this.renderer.sky.daylight;
    c.hostiles = this.settings.get("hostiles");
    c.latido = this.world.latido;
    this.entities.update(dt, c);
  }

  // ---------------------------------------------------------------- muerte

  _onDeath(source) {
    const p = this.player,
      inv = this.inventory;
    // Todo lo que llevas queda en una mochila en el lugar de la muerte
    const stacks = [...inv.slots, inv.cursor, ...inv.grid].filter(Boolean);
    let msg = DEATH_MESSAGES[source] ?? DEATH_MESSAGES.generic;
    if (stacks.length) {
      const y = Math.max(2, p.pos.y + 0.3);
      this.entities.spawnBag(stacks, p.pos.x, y, p.pos.z);
      inv.slots.fill(null);
      inv.cursor = null;
      inv.grid.fill(null);
      inv._changed();
      msg += ` Tu mochila quedó en ${Math.floor(p.pos.x)}, ${Math.floor(y)}, ${Math.floor(p.pos.z)}.`;
    }
    this.player.dead = true;
    this.state = "dead";
    this.input.exitLock();
    this.hud.showDeath(msg);
    this.hud.sync();
    this.saveWorld();
  }

  respawn() {
    const s = this._spawn ?? { x: 0, y: 100, z: 0 };
    this.survival.reset();
    this.player.dead = false;
    this.player.flying = false;
    this.player.setPosition(s.x, s.y, s.z);
    this._needSurfaceCheck = true; // se recoloca sobre el suelo cuando el terreno esté cargado
    this.state = "paused";
    this.hud.sync();
    this.input.requestLock();
  }

  /** Botón principal del overlay: reaparecer o capturar el ratón. */
  primaryAction() {
    if (this.state === "dead") this.respawn();
    else this.input.requestLock();
  }

  // ---------------------------------------------------------------- historia
  _bindStory() {
    this.events.on("*", (evt) => applyStoryEvent(this.story, evt));
    this.events.on("director:event", (evt) => {
      if (evt.text) this.hud.toast(evt.text);
    });
    this.events.on("veta_vista", () => {
      this.story.flags.veta_vista = true;
    });
    this.events.on("escuchar_inicio", () => {
      this.story.flags.escuchado = true;
    });
    this.events.on("amanecer", (evt) => {
      this.hud.toast(`Amanece · Día ${evt.day}`);
    });
  }

  /** Reloj de días, capas/biomas vistos, Director y bestiario. */
  _updateStory(dt, p) {
    const bx = Math.floor(p.pos.x),
      by = Math.floor(p.pos.y),
      bz = Math.floor(p.pos.z);
    const dawn = this.clock.update(dt, this.time, DAY_LENGTH);
    this.story.days = this.clock.days;
    if (dawn) this.events.emit("amanecer", { day: this.story.days });

    const layer = layerAt(by).id;
    if (layer !== this._layerSeen) {
      this._layerSeen = layer;
      this.events.emit("capa_vista", { layer });
    }
    if (this.world.isLoadedAt(bx, bz)) {
      const biome = this.world.getBiome(bx, bz);
      if (biome !== this._biomeSeen) {
        this._biomeSeen = biome;
        this.events.emit("bioma_visto", { biome });
      }
    }
    const rawLight = this.world.getLight(bx, by, bz);
    const daylight = this.renderer.sky.daylight ?? 1;
    const light = Math.max(
      rawLight & 15,
      Math.round((rawLight >> 4) * daylight),
    );
    const snap = {
      seed: this.seed,
      day: this.story.days,
      time: this.time,
      dayLength: DAY_LENGTH,
      timeFrac: dayFraction(this.time, DAY_LENGTH),
      night: isNight(this.time, DAY_LENGTH),
      layer,
      biome: this._biomeSeen ?? 2,
      light,
      flags: this.story.flags,
    };
    const fired = this.director.update(dt, snap, this.story);
    for (const ev of fired) {
      this.events.emit("director:event", ev);
      if (ev.type === "encuentro") this.events.emit("encuentro_evento", ev);
    }

    this._storyTick += dt;
    if (this._storyTick >= 0.5) {
      this._storyTick = 0;
      const known = this.story.stats.criaturas;
      const seen = new Set();
      for (const m of this.entities.mobs) {
        if (m.dead || seen.has(m.typeId)) continue;
        if (Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) > 28) continue;
        seen.add(m.typeId);
        if (!known[m.typeId])
          this.events.emit("criatura_vista", { mob: m.typeId });
      }
    }
  }

  // ---------------------------------------------------------------- entrada

  _bindInput() {
    const inp = this.input;
    inp.callbacks.onLockChange = (locked) => {
      if (locked && (this.state === "menu" || this.state === "paused"))
        this.state = "playing";
      else if (!locked && this.state === "playing") {
        this.state = "paused";
        this.saveWorld();
      }
      this.hud.sync();
    };
    inp.callbacks.onMouseDown = (button, e) => {
      if (this.state !== "playing") return;
      e.preventDefault();
      if (button === 2) this.interaction.placeCooldown = 0;
      if (button === 1) this.interaction.pick();
    };
    inp.callbacks.onWheel = (dir) => {
      if (this.state === "playing")
        this.interaction.select(this.interaction.slot + dir);
    };
    inp.callbacks.onKeyDown = (code, e) => {
      if (code === "F3") {
        e.preventDefault();
        this.settings.set("showFps", !this.settings.get("showFps"));
        return;
      }
      if (code === "F11") {
        e.preventDefault();
        this.toggleFullscreen();
        return;
      }
      if (this.state === "inventory") {
        if (code === "KeyE" || code === "Escape") this.closeInventory();
        return;
      }
      if (this.state !== "playing") return;
      const it = this.interaction,
        p = this.player;
      if (code.startsWith("Digit")) {
        const n = Number(code.slice(5));
        if (n >= 1 && n <= 9) it.select(n - 1);
      } else if (code === "KeyE") {
        this.openInventory(2);
      } else if (code === "KeyG") {
        this.setCreative(!it.creative);
      } else if (code === "KeyF") {
        this._setFlying(!p.flying);
      } else if (code === "Space") {
        const now = performance.now();
        if (now - this._lastSpaceTap < 280) this._setFlying(!p.flying);
        this._lastSpaceTap = now;
      } else if (code === "KeyT") {
        this.timePreset = (this.timePreset + 1) % TIME_PRESETS.length;
        const [name, f] = TIME_PRESETS[this.timePreset];
        this.time = DAY_LENGTH * f;
        this.hud.toast(name);
      } else if (code === "KeyH") {
        const v = !this.settings.get("hostiles");
        this.settings.set("hostiles", v);
        this.hud.toast(v ? "Criaturas hostiles: sí" : "Criaturas hostiles: no");
      } else if (code === "KeyB") {
        it.fastBreak = !it.fastBreak;
        this.hud.toast(it.fastBreak ? "Rotura rápida" : "Rotura normal");
      } else if (code === "KeyR") {
        this._placeAtSurface(Math.floor(p.pos.x), Math.floor(p.pos.z));
        this.hud.toast("A la superficie");
      } else if (code === "Minus" || code === "Equal") {
        const rd =
          this.settings.get("renderDistance") + (code === "Equal" ? 1 : -1);
        const v = Math.max(2, Math.min(MAX_RENDER_DISTANCE, rd));
        this.settings.set("renderDistance", v);
        this.hud.toast(`Distancia de render: ${v}`);
      }
    };
  }

  /** kind: 2 (inventario con fabricación 2×2) o 3 (banco de trabajo). */
  openInventory(kind = 2) {
    if (this.state !== "playing") return;
    this.state = "inventory";
    this.input.exitLock();
    this.invUI.open(kind);
    this.hud.sync();
  }

  openContainer(entity) {
    if (this.state !== "playing") return;
    this.state = "inventory";
    this.input.exitLock();
    this.invUI.openContainer(entity);
    this.hud.sync();
  }

  closeInventory() {
    this.invUI.close();
    this.state = "playing";
    this.hud.sync();
    this.input.requestLock();
    // Si el navegador rechaza recapturar el ratón, pasamos a pausa en lugar de quedarnos bloqueados
    setTimeout(() => {
      if (this.state === "playing" && !this.input.locked) {
        this.state = "paused";
        this.hud.sync();
      }
    }, 400);
  }

  /** Modo de pruebas: rotura instantánea, bloques infinitos, sin desgaste ni daño. */
  setCreative(v) {
    this.interaction.creative = v;
    if (v) {
      const inv = this.inventory;
      CREATIVE_KIT.forEach((name, k) => {
        if (!inv.slots[k]) inv.slots[k] = inv.newStack(name, 64);
      });
      inv._changed();
    }
    this.hud.toast(v ? "Modo creativo (pruebas)" : "Modo supervivencia");
  }

  /** Pantalla completa: ventana nativa en el escritorio, API del navegador en la web. */
  async toggleFullscreen() {
    try {
      const win = globalThis.__TAURI__?.window?.getCurrentWindow?.();
      if (win) await win.setFullscreen(!(await win.isFullscreen()));
      else if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (e) {
      console.warn("Pantalla completa no disponible:", e);
    }
  }

  _setFlying(v) {
    this.player.flying = v;
    this.player.vel.y = 0;
    this.hud.toast(v ? "Vuelo activado" : "Vuelo desactivado");
  }

  // ---------------------------------------------------------------- mundo

  /** Busca una columna firme sobre el nivel del mar cerca de (x, z). */
  findSurface(x0, z0, maxR = 24) {
    const w = this.world;
    for (let r = 0; r <= maxR; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const x = x0 + dx,
            z = z0 + dz;
          if (!w.isLoadedAt(x, z)) continue;
          const top = w.topSolid(x, z);
          if (top < SEA_LEVEL || top > WORLD_HEIGHT - 4) continue;
          const def = getBlock(w.getBlock(x, top, z));
          if (def.liquid || /^(leaves|log)/.test(def.name)) continue;
          return { x, y: top + 1, z };
        }
      }
    }
    const top = Math.max(w.topSolid(x0, z0), SEA_LEVEL);
    return { x: x0, y: top + 1, z: z0 };
  }

  _placeAtSurface(x, z) {
    const s = this.findSurface(x, z);
    this.player.setPosition(s.x + 0.5, s.y + 0.01, s.z + 0.5);
  }

  _spawnReady(x, z) {
    const cx0 = Math.floor(x / 16),
      cz0 = Math.floor(z / 16);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = this.world.getChunkAt(cx0 + dx, cz0 + dz);
        if (!c || !c.meshReady) return false;
      }
    }
    return true;
  }

  // ---------------------------------------------------------------- bucle

  _frame(now) {
    requestAnimationFrame((t) => this._frame(t));
    const raw = Math.max(0.001, (now - this._last) / 1000);
    this._last = now;
    const dt = Math.min(0.05, raw);
    this.fps += (1 / raw - this.fps) * 0.05;

    const p = this.player;
    const rd = this.settings.get("renderDistance");

    if (this.state === "create") {
      this.renderer.render(dt, this.time, {
        underwater: false,
        renderDistance: rd,
      });
      return;
    }

    if (this.state === "loading") {
      if (!this._loadReady) return; // el mundo aún se está preparando
      const t = this._loadTarget;
      this.chunks.update(t.x, t.z, rd);
      this.hud.setLoading(
        "Generando terreno…",
        Math.min(1, this.chunks.meshedCount() / 9),
      );
      if (this._spawnReady(t.x, t.z)) this._finishLoading();
      else if (performance.now() - this._loadStart > 30000) {
        this.hud.setLoading(
          "La generación tarda demasiado. Revisa la consola (F12).",
        );
      }
    } else {
      this.chunks.update(p.pos.x, p.pos.z, rd);
      const live = this.state === "playing" || this.state === "inventory";
      if (live) {
        this.blockEntities.tick(dt);
        this._autoAcc += dt;
        if (this._autoAcc >= AUTOSAVE_SECONDS) {
          this._autoAcc = 0;
          this.saveWorld();
        }
      }
      if (this.state === "playing") {
        if (this.world.isLoadedAt(Math.floor(p.pos.x), Math.floor(p.pos.z))) {
          if (this._needSurfaceCheck) {
            this._needSurfaceCheck = false;
            this._placeAtSurface(Math.floor(p.pos.x), Math.floor(p.pos.z));
          }
          p.update(dt, this.input, this.world);
          this.survival.update(dt, {
            x: p.pos.x,
            z: p.pos.z,
            sprinting: p.sprinting,
            submerged: p.submerged,
            inWater: p.inWater,
          });
        } else {
          this.input.consumeMouse(); // suelo aún sin cargar: no caer
        }
        if (this.state === "playing") {
          this.interaction.update(dt);
          this._updateEntities(dt);
          this.time += dt;
          this._updateStory(dt, p);
        }
      } else if (this.state === "inventory") {
        this.invUI.tick(dt);
      }
    }

    p.syncCamera();

    // Animación de agua y lava (repintado del atlas)
    this._animAcc += dt;
    if (this._animAcc > 0.2) {
      this._animAcc = 0;
      const a =
        this.atlas.animate("water", this.time) |
        this.atlas.animate("lava", this.time);
      if (a) this.renderer.atlasTexture.needsUpdate = true;
    }

    this.entityRenderer.sync(this.entities, {
      world: this.world,
      daylight: this.renderer.sky.daylight,
      camera: this.renderer.camera,
    });
    this.renderer.render(dt, this.time, {
      underwater: p.submerged,
      renderDistance: rd,
    });
    this.hud.update(dt);
  }
}
