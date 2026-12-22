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
import { TouchControls } from "../ui/TouchControls.js";
import { InventoryUI } from "../ui/InventoryUI.js";
import { JournalUI } from "../ui/JournalUI.js";
import { AudioEngine } from "../audio/AudioEngine.js";
import { Inventory } from "../inventory/Inventory.js";
import { BlockEntities } from "../inventory/Containers.js";
import {
  Survival,
  DEATH_MESSAGES,
  darknessRate,
} from "../survival/Survival.js";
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
import { getBlock, isSolid, blockByName } from "../blocks/BlockRegistry.js";
import { biomes } from "../world/biomes.js";
import { getItem } from "../items/ItemRegistry.js";
import {
  checkFaroComforts,
  addFaro,
  removeFaro,
  chooseRespawn,
  advanceFaroPulse,
  nearestFaroWithin,
  faroCandidates,
  findFaroWithin,
  FARO_TRAVEL_HOLD,
  FARO_PULSE_RADIUS,
} from "../gameplay/faros.js";
import {
  addRope,
  removeRope,
  findAttachedRope,
  consumeDescent,
  ROPE_DESCENT_STEP,
  ROPE_SAFE_FALL_SPEED,
} from "../gameplay/ropes.js";
import {
  nearVeins,
  veinForBlock,
  veinStatusAt,
  planVeinRegrow,
} from "../gameplay/veins.js";
import {
  pulsePhase,
  PULSE_BONUS,
  latidoDue,
  latidoDuration,
  latidoActive,
  inPulseWindow,
} from "../gameplay/pulse.js";
import {
  hasNearbyLight,
  heldLightOf,
  survivalLight,
} from "../gameplay/light.js";
import {
  ListenMachine,
  collectListenPoints,
  LISTEN_MAX_SECONDS,
} from "../gameplay/Listen.js";
import { ListenRenderer } from "../rendering/ListenRenderer.js";
import {
  nearestRuin,
  ruinsNear,
  RUIN_READ_RADIUS,
  codexEntries,
} from "../gameplay/ruins.js";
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
  computeEpilogue,
} from "../story/Story.js";
import {
  guardianDef,
  guardianByAltar,
  guardianOfferText,
  hasOffer,
  takeOffer,
} from "../gameplay/guardians.js";
import {
  startEncounter,
  tickEncounter,
  ENCOUNTER_DEFS,
} from "../gameplay/encounters.js";
import { storySiteById } from "../gameplay/storySites.js";
import { EventDirector } from "../story/EventDirector.js";
import { syncJournal, updateJournal } from "../story/Journal.js";
import { evaluateAchievements } from "../story/achievements.js";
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
    this.audio = new AudioEngine(this.settings);
    this.audio.onPlay = (name, opts = {}) => {
      if (!this.settings.get("subtitles")) return;
      const labels = {
        weather:
          opts.kind === "rain"
            ? "[lluvia]"
            : opts.kind === "snow"
              ? "[nieve]"
              : opts.kind === "fog"
                ? "[niebla]"
                : "[clima]",
        hurt: "[daño]",
        discover: "[descubrimiento]",
        faro_lit: "[faro encendido]",
        pickup: "[recoges objeto]",
        ui_open: "[menú]",
        ui_close: "[menú]",
        craft: "[fabricas]",
        place: "[colocas]",
        break: "[rompes]",
        step: "[pasos]",
        eat: "[comes]",
        pulse: "[pulso]",
        guardian: "[guardián]",
        mob: "[criatura]",
        thunder: "[trueno]",
      };
      const text = labels[name];
      if (text) this.hud?.subtitleAudio?.(text);
    };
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
    this.listenRenderer = new ListenRenderer(this.renderer.scene);
    this.listen = new ListenMachine();
    this._listenPressed = false;
    this._heldLight = 0;
    this._entCtx = null;
    this.input = new Input(this.canvas);
    this.player = new Player(this);
    this.inventory = new Inventory();
    this.blockEntities = new BlockEntities();
    this.survival = new Survival({
      isCreative: () => this.interaction.creative,
      onHurt: () => {
        this.hud.hurt();
        this.audio?.play("hurt");
      },
      onDeath: (src) => this._onDeath(src),
    });
    this.interaction = new Interaction(this);
    this.hud = new Hud(this);
    this.invUI = new InventoryUI(this);
    this.journalUI = new JournalUI(this);
    this.touch = new TouchControls(this);
    this.touch.mount();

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
    this._pulseWindowKey = null;
    this._latidoOn = false;
    this._storyTick = 0;
    this._comfortTick = 0;
    this._comfortMax = 0;
    this._compassTick = 0;
    this._ruinTick = 0;
    this._deathPos = null;
    this._deathRope = null;
    this._ropeRef = null;
    this._ropeDetached = false;
    this._ropeMark = 0;
    this._ropeRelease = 0;
    this._faroTravelHold = 0;
    this._faroTravelFrom = null;
    this._pendingJournal = null;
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
    this._pulseWindowKey = null;
    this._latidoOn = false;
    this._storyTick = 0;
    this._comfortTick = 0;
    this._comfortMax = this.story.decisions.hogar;
    this._compassTick = 0;
    this._ruinTick = 0;
    this._deathPos = null;
    this._deathRope = null;
    this._ropeRef = null;
    this._ropeDetached = false;
    this._ropeRelease = 0;
    this._faroTravelHold = 0;
    this._faroTravelFrom = null;
    this._endingSeq = 0;
    this._endingLineShown = !!this.story.flags.ending;
    this._encounter = null;
    this.listen.reset();
    this._listenPressed = false;
    this.listenRenderer.hide();
    this.hud.setCompass?.(null);
    this.hud.setListen?.(this.listen);
    this.hud.setPulse?.("");
    this.director.setSeed(seed);
    this.director.reset();
    this.events.clear();
    this.audio.reset();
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
    this.renderer.sky.ending = !!this.story.flags.ending;
    this.journalUI.close();
    this._pendingJournal = syncJournal(this.story, seed);
    this.renderer.particles?.clear();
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
    if (this._pendingJournal) {
      this._announceJournal(this._pendingJournal);
      this._pendingJournal = null;
    }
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
  async exportCurrentWorld() {
    if (!this.storage || !this.worldId) {
      this.hud.toast("No hay mundo cargado para exportar.");
      return;
    }
    try {
      await this.saveWorld(false);
      const record = await this.storage.getWorld(this.worldId);
      if (!record) {
        this.hud.toast("No se pudo leer el mundo.");
        return;
      }
      const chunks = await this.storage.getChunks(this.worldId);
      const payload = {
        format: "tellura-world",
        version: 1,
        exportedAt: Date.now(),
        record,
        chunks: [...chunks.values()],
      };
      const blob = new Blob([JSON.stringify(payload)], {
        type: "application/json",
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(record.name || "mundo").replace(/[^a-z0-9-_]+/gi, "_")}.tellura`;
      a.click();
      URL.revokeObjectURL(a.href);
      this.hud.toast("Mundo exportado.");
    } catch (e) {
      console.error("Exportar mundo:", e);
      this.hud.toast("No se pudo exportar el mundo.");
    }
  }

  async importWorldFile(file) {
    if (!this.storage) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const record = data?.record ?? data;
      if (!record || typeof record !== "object" || !record.id) {
        this.hud.toast("Archivo de mundo inválido.");
        return;
      }
      const now = Date.now();
      const imported = {
        ...record,
        id: `w_${now}_${Math.random().toString(36).slice(2, 8)}`,
        name: `${String(record.name || "Mundo importado").slice(0, 32)} (importado)`,
        updatedAt: now,
        createdAt: record.createdAt ?? now,
      };
      const rawChunks = Array.isArray(data?.chunks)
        ? data.chunks
        : data?.chunks instanceof Map
          ? [...data.chunks.values()]
          : [];
      const chunks = rawChunks
        .filter(
          (c) =>
            c && Number.isInteger(c.cx) && Number.isInteger(c.cz) && c.blocks,
        )
        .slice(0, 200000);
      await this.storage.save(imported, chunks);
      await this._refreshWorlds();
      this.hud.toast("Mundo importado.");
    } catch (e) {
      console.error("Importar mundo:", e);
      this.hud.toast("No se pudo importar el mundo.");
    }
  }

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
        onPickup: (id, count) =>
          this.events.emit("objeto_recogido", { id, count }),
        damagePlayer: (a, s, f) => this.hurtPlayer(a, s, f),
        addExhaustion: (x) => this.survival.addExhaustion(x),
        onEvent: (evt) => {
          if (evt?.type === "burst") this.audio?.play("burst", { pos: evt });
        },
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
    c.latidoActive = latidoActive(this.story, this.time);
    c.ending = !!this.story.flags.ending;
    c.renderDistance = this.settings.get("renderDistance");
    c.surface = layerAt(Math.floor(p.pos.y)).id === "altos";
    const stack = this.inventory.slots[this.interaction.slot];
    const held = stack ? heldLightOf(getItem(stack.id)) : 0;
    this._heldLight = held;
    c.heldLight = held;
    // Antorcha/farol en la mano o luz colocada a ≤ 6 bloques de Runa
    c.playerLight = held > 0 || hasNearbyLight(this.world, p.pos, 6);
    this.entities.update(dt, c);
  }

  // ---------------------------------------------------------------- Escuchar

  /** Avanza Escuchar (Q), su coste y la percepción de vetas/criaturas. */
  _updateListen(dt, p) {
    const toggle = !!this.settings.get("listenToggle");
    const kb = this.settings.get("keybinds") || {};
    const kListen = kb.listen || "KeyQ";
    const evt = this.listen.update(dt, {
      held: this.input.down(kListen),
      pressed: this._listenPressed,
      toggle,
    });
    this._listenPressed = false;
    const layer = layerAt(Math.floor(p.pos.y)).id;
    if (evt.started) this.events.emit("escuchar_inicio", { layer });
    if (evt.stopped) {
      this.events.emit("escuchar", {
        layer,
        seconds: evt.seconds,
        expired: evt.expired,
      });
      if (evt.expired)
        this.hud.toast("El eco se apaga: deja descansar la escucha");
    }
    if (this.listen.active) {
      const points = collectListenPoints(this.world, p.pos, {
        mobs: this.entities.mobs,
      });
      this.listenRenderer.update(points, this.time);
    } else {
      this.listenRenderer.hide();
    }
    this.hud.setListen?.(this.listen);
  }

  // ---------------------------------------------------------------- Faro, cama y cuerda

  /** Cambios de bloque colocados por el jugador (Faro y comodidades). */
  onBlockPlaced(x, y, z, def) {
    if (def.name === "faro") {
      this.events.emit("faro_construido", { x, y, z });
      // Campana de faro (si el motor la soporta); el bus también la dispara.
      this.audio?.playFaroEvent?.({ type: "faro_construido", x, y, z });
      this.hud.toast("Faro colocado. Necesita una lumita para encenderse.");
    }
    if (def.name === "altar_menor" || def.name === "altar_mayor") {
      this.story.flags.altar_menor = true;
      this.hud.toast("El altar responde al Polvo de Veta.");
    }
    if (def.name !== "anclaje_cuerda" && def.name !== "faro_encendido")
      this._refreshFaroComforts();
  }

  /** Limpieza al romper bloques con estado narrativo (Faro, cama, anclaje). */
  onBlockBroken(hit, def) {
    if (def.name === "faro" || def.name === "faro_encendido") {
      if (removeFaro(this.story, hit))
        this.events.emit("faro_apagado", { x: hit.x, y: hit.y, z: hit.z });
    } else if (def.name === "anclaje_cuerda") {
      if (removeRope(this.story, hit))
        this.events.emit("cuerda_soltada", { x: hit.x, y: hit.y, z: hit.z });
    } else if (def.name === "cama") {
      const b = this.story.bedSpawn;
      if (b && b.x === hit.x && b.y === hit.y + 1 && b.z === hit.z)
        this.story.bedSpawn = null;
    }
    if (def.name !== "anclaje_cuerda") this._refreshFaroComforts();
  }

  /** Clic derecho en un Faro: encender con lumita o consultar comodidades. */
  useFaro(hit, def) {
    const stack = this.inventory.slots[this.interaction.slot];
    if (def.name === "faro") {
      if (!stack || stack.id !== "lumita") {
        this.hud.toast("Este Faro necesita una lumita para encenderse.");
        return;
      }
      const id = blockByName("faro_encendido").id;
      if (!this.chunks.applyBlockChange(hit.x, hit.y, hit.z, id)) return;
      if (!this.interaction.creative)
        this.inventory.take(this.interaction.slot, 1);
      addFaro(this.story, hit);
      const faroEvt = { type: "faro_encendido", x: hit.x, y: hit.y, z: hit.z };
      this.events.emit("faro_encendido", faroEvt);
      // Campana de faro (si el motor la soporta); el bus también la dispara.
      this.audio?.playFaroEvent?.(faroEvt);
      const info = checkFaroComforts(this.world, hit.x, hit.y, hit.z);
      this._recordComforts(info);
      this.hud.toast(this._comfortText(info, "El Faro se enciende"));
    } else {
      // Uso extra de polvo: cargar el Faro (mecánica propia).
      if (stack?.id === "polvo_espora") {
        const faro = (this.story.faros ?? []).find(
          (f) => f.x === hit.x && f.y === hit.y && f.z === hit.z,
        );
        if (faro) {
          const take = Math.min(5, stack.count || 0);
          if (take > 0) {
            this.inventory.take(this.interaction.slot, take);
            faro.pulso = Math.min(100, (Number(faro.pulso) || 0) + take * 4);
            this.hud.toast(`El Faro absorbe el polvo (+${take * 4} pulso).`);
            this.audio?.play("discover");
            return;
          }
        }
      }
      const info = checkFaroComforts(this.world, hit.x, hit.y, hit.z);
      this._recordComforts(info);
      this.hud.toast(this._comfortText(info, "El Faro arde"));
    }
  }

  _comfortText(info, prefix) {
    if (info.all)
      return `${prefix} · Faro completo (${info.count}/5 comodidades)`;
    const miss = [];
    if (!info.cama) miss.push("cama");
    if (!info.horno) miss.push("horno");
    if (!info.cofre) miss.push("cofre");
    if (!info.puerta) miss.push("puerta");
    if (!info.luzOk) miss.push("4 luces");
    return `${prefix} · ${info.count}/5 comodidades (falta: ${miss.join(", ")})`;
  }

  _recordComforts(info) {
    const before = this.story.decisions.hogar;
    this.events.emit("faro_comodidades", {
      count: info.count,
      ...info,
    });
    if (info.count > before) this._comfortMax = info.count;
    else this._comfortMax = Math.max(this._comfortMax, info.count);
    if (info.all) this.story.flags.faro_completo = true;
    return info.count > before;
  }

  _refreshFaroComforts(announce = false) {
    let max = 0,
      best = null;
    for (const f of this.story.faros ?? []) {
      const info = checkFaroComforts(this.world, f.x, f.y, f.z);
      if (info.count >= max) {
        max = info.count;
        best = info;
      }
    }
    this._comfortMax = Math.max(this._comfortMax, max);
    if (max > 0) {
      this.events.emit("faro_comodidades", { count: max });
      if (max >= 5) this.story.flags.faro_completo = true;
    }
    if (announce && best && this._comfortMax > 0 && max >= this._comfortMax) {
      this.hud.toast(this._comfortText(best, "Faro"));
    }
    return max;
  }

  onGuardianSurrender(mob) {
    const def = guardianDef(mob.typeId);
    if (!def) return;
    const g = (this.story.guardians[def.id] =
      this.story.guardians[def.id] &&
      typeof this.story.guardians[def.id] === "object"
        ? this.story.guardians[def.id]
        : { state: "dormido", invocations: 0, seedGiven: false });
    const first = !g.seedGiven;
    g.state = "rendido";
    if (first) {
      if (this.inventory.canFit(def.seed, 1)) {
        this.inventory.add(def.seed, 1);
        g.seedGiven = true;
        this.hud.toast(def.first);
        this.events.emit("guardian_rendido", {
          id: def.id,
          seed: def.seed,
          seedGiven: true,
        });
      } else {
        // No se marca como entregada: el jugador debe liberar espacio y volver.
        this.hud.toast(`${def.name}: "Lleva esto... pero no tienes espacio."`);
        this.audio?.play("discover");
        return;
      }
    } else {
      this.hud.toast(def.again);
      this.events.emit("guardian_rendido", {
        id: def.id,
        seed: def.seed,
        seedGiven: false,
      });
    }
    this.audio?.play("discover");
  }

  onGuardianTalk(mob) {
    const def = guardianDef(mob.typeId);
    if (!def) return;
    const g = (this.story.guardians[def.id] =
      this.story.guardians[def.id] &&
      typeof this.story.guardians[def.id] === "object"
        ? this.story.guardians[def.id]
        : { state: "rendido", invocations: 1, seedGiven: false });
    // Si se rindió pero no pudo entregar la semilla (inventario lleno), reintenta.
    if (!g.seedGiven) {
      if (this.inventory.canFit(def.seed, 1)) {
        this.inventory.add(def.seed, 1);
        g.seedGiven = true;
        this.hud.toast(def.first);
        this.events.emit("guardian_rendido", {
          id: def.id,
          seed: def.seed,
          seedGiven: true,
        });
        this.audio?.play("discover");
      } else {
        this.hud.toast("Haz espacio para recibir la Semilla.");
      }
      return;
    }
    const inv = Math.max(0, Number(g.invocations) || 0);
    this.hud.toast(inv > 1 ? def.again : def.first);
  }

  _countItem(id) {
    let n = 0;
    for (const s of this.inventory.slots) if (s && s.id === id) n += s.count;
    return n;
  }

  _takeItem(id, count) {
    let left = count;
    for (let i = 0; i < this.inventory.slots.length && left > 0; i++) {
      const s = this.inventory.slots[i];
      if (!s || s.id !== id) continue;
      const n = Math.min(left, s.count);
      this.inventory.take(i, n);
      left -= n;
    }
    return left === 0;
  }

  useGuardianAltar(hit, def) {
    const gd = guardianByAltar(def.name);
    if (!gd) return;
    // Si ya hay guardián rendido cerca, hablar.
    const near = this.entities.mobs.find(
      (m) =>
        m.typeId === gd.id &&
        Math.hypot(m.pos.x - (hit.x + 0.5), m.pos.z - (hit.z + 0.5)) < 12,
    );
    if (near && near.surrendered) {
      this.onGuardianTalk(near);
      return;
    }
    if (near && !near.dead) {
      this.hud.toast(`${gd.name} ya está presente.`);
      return;
    }
    // Comprobar ofrenda
    if (!hasOffer(this.inventory, gd)) {
      this.hud.toast(`Ofrenda: ${guardianOfferText(gd)}`);
      return;
    }
    takeOffer(this.inventory, gd);
    const mob = this.entities.spawnMob(
      gd.id,
      hit.x + 0.5,
      hit.y + 1,
      hit.z + 0.5,
    );
    mob.home = { x: hit.x + 0.5, y: hit.y + 1, z: hit.z + 0.5 };
    mob.provoked = true;
    this.events.emit("guardian_invocado", {
      id: gd.id,
      x: hit.x,
      y: hit.y,
      z: hit.z,
    });
    this.audio?.play("discover");
    this.hud.toast(`${gd.name} despierta.`);
  }

  useAltarDelLatido(hit, def) {
    const placed = this.story.seedsPlaced ?? [];
    const needed = ["semilla_vena_1", "semilla_vena_2", "semilla_vena_3"];
    // Colocar semillas que lleve el jugador
    let placedNow = 0;
    for (const id of needed) {
      if (placed.includes(id)) continue;
      if (this._countItem(id) > 0) {
        this._takeItem(id, 1);
        this.events.emit("semilla_colocada", { id });
        placedNow++;
      }
    }
    const have = this.story.seedsPlaced ?? [];
    const missing = needed.filter((id) => !have.includes(id));
    if (missing.length > 0) {
      this.hud.toast(`Faltan semillas: ${missing.length}. El altar espera.`);
      return;
    }
    if (this.story.flags.ending) {
      this.hud.toast("El Corazón ya recuerda cómo latir.");
      return;
    }
    this._triggerEnding();
  }

  _triggerEnding() {
    this.story.flags.ending = true;
    this.story.flags.final_abierto = true;
    this.story.decisions.epilogue = this._computeEpilogue();
    this.events.emit("final_abierto", {
      epilogue: this.story.decisions.epilogue,
    });
    this.renderer.sky.ending = true;
    // Secuencia breve: silencio -> pulso/linea final.
    this._endingSeq = 0.6;
    this._endingLineShown = false;
  }

  _computeEpilogue() {
    const d = this.story.decisions ?? {};
    const faros = d.faros ?? {};
    const listen = d.listen ?? {};
    const listenTotal = Object.values(listen).reduce(
      (a, b) => a + (+b || 0),
      0,
    );
    const hogar = +d.hogar || 0;
    const lit = +faros.lit || 0;
    const vinculo = d.vinculo?.length ?? 0;
    const ruinsRead = +d.ruinsRead || this.story.ruinsRead?.length || 0;
    if (hogar >= 4 && lit >= 2) return "farera";
    if (listenTotal >= 60 && ruinsRead >= 3) return "escucha";
    if (vinculo >= 3) return "sembradora";
    return "ultima-prospectora";
  }

  /** Yunque de vetas: repara la herramienta en mano usando Polvo de Veta. */
  useYunque() {
    const j = this.story.journal;
    const unlocks = Array.isArray(j.unlocks) ? j.unlocks : (j.unlocks = []);
    if (!unlocks.includes("receta_yunque_de_vetas")) {
      this.hud.toast(
        "El yunque está frío. El Códice completo revela su secreto.",
      );
      return;
    }
    const stack = this.inventory.slots[this.interaction.slot];
    const item = stack ? getItem(stack.id) : null;
    if (!item?.tool || !item.durability || !stack.dur) {
      this.hud.toast("Sostén una herramienta dañada para repararla.");
      return;
    }
    const max = item.durability;
    const missing = max - stack.dur;
    if (missing <= 0) {
      this.hud.toast("La herramienta ya está en buen estado.");
      return;
    }
    const cost = 15;
    const polvo = Math.max(0, Math.floor(Number(j.polvo) || 0));
    if (polvo < cost) {
      this.hud.toast(
        `Necesitas ${cost} de Polvo de Veta para reparar (${polvo}).`,
      );
      return;
    }
    j.polvo = polvo - cost;
    stack.dur = Math.min(max, stack.dur + Math.ceil(max * 0.4));
    this.hud.toast(`La veta sella las grietas. (-${cost} polvo)`);
    this.audio?.play("craft");
    this.events.emit("yunque_usado", { id: item.id });
  }

  /** Clic derecho en un altar: canjea Polvo de Veta por cosméticos/mejoras (D7). */
  useAltar(kind) {
    const j = this.story.journal;
    this.story.flags.altar_menor = true;
    const polvo = Math.max(0, Math.floor(Number(j.polvo) || 0));
    const cost = 20;
    if (polvo < cost) {
      this.hud.toast(
        `Altar: necesitas ${cost} de Polvo de Veta (${polvo} disponibles).`,
      );
      return;
    }
    j.polvo = polvo - cost;
    // Recompensa blanda: mejora de brújula o desbloqueo cosmético. Nunca poder.
    const unlocks = Array.isArray(j.unlocks) ? j.unlocks : (j.unlocks = []);
    let reward = "tinte_faro";
    if (!this.story.flags.brujula_mejorada) {
      this.story.flags.brujula_mejorada = true;
      reward = "mejora_brujula";
      this.hud.toast("El altar afina tu brújula. Vibra más lejos.");
    } else if (!unlocks.includes("receta_cosmetica")) {
      unlocks.push("receta_cosmetica");
      reward = "receta_cosmetica";
      this.hud.toast("El altar te entrega un adorno para el Faro.");
    } else if (!unlocks.includes("estandarte")) {
      unlocks.push("estandarte");
      reward = "estandarte";
      this.hud.toast("El altar teje un estandarte para tu refugio.");
    } else {
      reward = "tinte_faro";
      if (!unlocks.includes("tinte_faro")) unlocks.push("tinte_faro");
      this.hud.toast("El altar tiñe la luz de tu Faro. (-20 polvo)");
    }
    this.audio?.play("discover");
    this.events.emit("altar_canje", { polvo: cost, reward, kind });
  }

  /** Clic derecho en una cama: fija el punto de reaparición y duerme de noche. */
  useBed(hit) {
    this.story.bedSpawn = { x: hit.x, y: hit.y + 1, z: hit.z };
    this.events.emit("cama_usada", { x: hit.x, y: hit.y, z: hit.z });
    if (!isNight(this.time, DAY_LENGTH)) {
      this.hud.toast("Cama fijada como punto de reaparición");
      return;
    }
    if (this.survival.dead) return;
    const dawn = nextDawn(this.time, DAY_LENGTH);
    const advance = Math.max(
      1,
      Math.floor(dawn / DAY_LENGTH) - Math.floor(this.time / DAY_LENGTH),
    );
    this.time = dawn;
    this.clock.sleepAdvance(this.time, advance);
    this.story.days = this.clock.days;
    this.survival.darkTimer = 0;
    this.survival.drownTimer = 0;
    this.survival.starveTimer = 0;
    this.events.emit("dormir", { day: this.story.days });
    this.events.emit("amanecer", { day: this.story.days });
    this.hud.toast("Runa duerme hasta el amanecer");
  }

  /** Sujeción a la cuerda antes de mover al jugador (descenso seguro y soltarse). */
  _updateRopeBefore(p, dt) {
    const rope = p.dead ? null : findAttachedRope(this.story, p.pos);
    if (!rope) {
      this._ropeRef = null;
      this._ropeDetached = false;
      this._ropeRelease = 0;
      return;
    }
    if (this._ropeRef !== rope) {
      this._ropeRef = rope;
      this._ropeDetached = false;
      this._ropeRelease = 0;
      this._ropeMark = p.pos.y;
    }
    const shift = this.input.down("ShiftLeft") || this.input.down("ShiftRight");
    if (
      !this._ropeDetached &&
      !p.onGround &&
      this.input.down("Space") &&
      shift
    ) {
      this._ropeRelease += dt;
      if (this._ropeRelease >= 0.35) {
        this._ropeDetached = true;
        p.fallPeak = p.pos.y;
        this.hud.toast("Te sueltas de la cuerda");
      }
    } else this._ropeRelease = 0;
    if (!this._ropeDetached) {
      if (p.vel.y < -ROPE_SAFE_FALL_SPEED) p.vel.y = -ROPE_SAFE_FALL_SPEED;
      p.fallPeak = p.pos.y;
    }
  }

  /** Desgasta la cuerda por descenso y la retira cuando se agota. */
  _updateRopeAfter(p) {
    const rope = this._ropeRef;
    if (!rope || this._ropeDetached) return;
    if (this._ropeMark - p.pos.y < ROPE_DESCENT_STEP) return;
    this._ropeMark = p.pos.y;
    if (consumeDescent(rope)) {
      removeRope(this.story, rope);
      const id = blockByName("anclaje_cuerda").id;
      if (this.world.getBlock(rope.x, rope.y, rope.z) === id)
        this.chunks.applyBlockChange(rope.x, rope.y, rope.z, 0);
      this._ropeRef = null;
      this.events.emit("cuerda_agotada", { x: rope.x, y: rope.y, z: rope.z });
      this.hud.toast("La cuerda se ha desgastado");
    } else if (rope.uses <= 5) {
      this.hud.toast(`La cuerda aguanta ${rope.uses} descensos más`);
    }
  }

  /** Viaje rápido entre Faros encendidos: Tab mantenido junto a un Faro. */
  _updateFaroTravel(dt, p) {
    if (this.state !== "playing" || p.dead) {
      this._faroTravelHold = 0;
      this._faroTravelFrom = null;
      return null;
    }
    const faros = this.story.faros ?? [];
    const from = findFaroWithin(faros, p.pos, 6);
    const holding = this.input.down("Tab");
    if (!from || !holding) {
      if (this._faroTravelHold > 0 && !holding) {
        // soltó antes de completar: silencio
      }
      this._faroTravelHold = 0;
      this._faroTravelFrom = null;
      return from;
    }
    const dests = faroCandidates(faros, from);
    if (dests.length === 0) {
      if (this._faroTravelHold === 0)
        this.hud.toast("Este Faro no encuentra otro encendido en la red.");
      this._faroTravelHold = 0;
      this._faroTravelFrom = null;
      return from;
    }
    this._faroTravelFrom = from;
    this._faroTravelHold += dt;
    const left = Math.max(0, FARO_TRAVEL_HOLD - this._faroTravelHold);
    if (left > 0) {
      this.hud.setPulse?.(
        `Sostén Tab: el Faro prepara el viaje (${left.toFixed(1)} s)`,
      );
      return from;
    }
    // Destino: el más alineado con la mirada; si ninguno al frente, el más cercano.
    const sin = Math.sin(p.yaw),
      cos = Math.cos(p.yaw);
    let best = null,
      bestScore = -Infinity,
      bestDist = Infinity;
    for (const f of dests) {
      const dx = f.x + 0.5 - p.pos.x;
      const dz = f.z + 0.5 - p.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      const fwd = (-sin * dx - cos * dz) / d; // 1 = al frente
      const score = fwd;
      if (
        score > bestScore + 0.05 ||
        (Math.abs(score - bestScore) <= 0.05 && d < bestDist)
      ) {
        bestScore = score;
        bestDist = d;
        best = f;
      }
    }
    if (!best) best = dests[0];
    this.player.setPosition(best.x + 0.5, best.y + 1, best.z + 0.5);
    this.player.vel.x = 0;
    this.player.vel.y = 0;
    this.player.vel.z = 0;
    this.player.fallPeak = this.player.pos.y;
    this._faroTravelHold = 0;
    this._faroTravelFrom = null;
    this._needSurfaceCheck = false;
    const travelEvt = {
      type: "faro_viaje",
      from,
      to: { x: best.x, y: best.y, z: best.z },
    };
    this.events.emit("faro_viaje", travelEvt);
    // Campana de faro (si el motor la soporta); el bus también la dispara.
    this.audio?.playFaroEvent?.(travelEvt);
    this.hud.toast("La campana suena y la red de Faros te lleva.");
    return null;
  }

  /** Brújula de veta: muestra dirección y distancia a la veta más cercana. */
  _updateCompass(dt, p) {
    this._compassTick += dt;
    if (this._compassTick < 0.25) return;
    this._compassTick = 0;
    const stack = this.inventory.slots[this.interaction.slot];
    if (!getItem(stack?.id)?.compass) {
      this.hud.setCompass?.(null);
      return;
    }
    // Ruina no leída cercana: la brújula vibra (eco).
    const ruinRange = this.story.flags.brujula_mejorada ? 260 : 160;
    const ruin = nearestRuin(this.seed, p.pos, ruinRange);
    const unreadRuin =
      ruin && !this.story.ruinsRead.includes(ruin.id) ? ruin : null;

    const near = nearVeins(this.world, p.pos.x, p.pos.y, p.pos.z, 24, 1)[0];
    if (!near) {
      const faro = nearestFaroWithin(this.story.faros, p.pos, 800);
      if (faro) {
        const dx = faro.x + 0.5 - p.pos.x;
        const dz = faro.z + 0.5 - p.pos.z;
        const sin = Math.sin(p.yaw),
          cos = Math.cos(p.yaw);
        const fwd = -sin * dx - cos * dz,
          right = cos * dx - sin * dz;
        const ang = Math.atan2(right, fwd);
        const arrows = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];
        const idx = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
        const dist = Math.round(Math.hypot(dx, dz));
        const vib = unreadRuin
          ? ` · eco a ${Math.round(unreadRuin.distance)} m`
          : "";
        this.hud.setCompass?.(`Brújula: Faro ${arrows[idx]} ${dist} m${vib}`);
      } else if (unreadRuin) {
        const d = Math.round(unreadRuin.distance);
        this.hud.setCompass?.(`Brújula de veta · vibra (eco a ${d} m)`);
      } else {
        this.hud.setCompass?.("Brújula de veta · sin vetas a 24 m");
      }
      return;
    }
    const dx = near.x + 0.5 - p.pos.x,
      dz = near.z + 0.5 - p.pos.z,
      dy = near.y + 0.5 - (p.pos.y + p.eye);
    const sin = Math.sin(p.yaw),
      cos = Math.cos(p.yaw);
    const fwd = -sin * dx - cos * dz,
      right = cos * dx - sin * dz;
    const ang = Math.atan2(right, fwd);
    const arrows = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];
    const idx = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
    const dist = Math.round(Math.hypot(dx, dy, dz));
    const vib = unreadRuin && unreadRuin.distance < 80 ? " · vibra" : "";
    this.hud.setCompass?.(`Brújula de veta ${arrows[idx]} ${dist} m${vib}`);
  }

  // ---------------------------------------------------------------- muerte

  _onDeath(source) {
    const p = this.player,
      inv = this.inventory;
    this._deathPos = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
    const rope = findAttachedRope(this.story, p.pos);
    this._deathRope = rope ? { ...rope } : null;
    this.audio?.play("death");
    this._ropeRef = null;
    this._ropeDetached = false;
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
    this.listen.cancel();
    this.listenRenderer.hide();
    this.hud.setListen?.(this.listen);
    this.state = "dead";
    this.input.exitLock();
    this.hud.showDeath(msg);
    this.hud.sync();
    this.saveWorld();
  }

  respawn() {
    const start = this._spawn ?? { x: 0, y: 100, z: 0 };
    const s = chooseRespawn({
      start,
      faros: this.story.faros,
      bed: this.story.bedSpawn,
      rope: this._deathRope,
      death: this._deathPos ?? start,
    });
    const kind = s.kind;
    this._deathPos = null;
    this._deathRope = null;
    this._ropeRef = null;
    this._ropeDetached = false;
    this.survival.reset();
    this.player.dead = false;
    this.player.flying = false;
    this.player.setPosition(s.x, s.y, s.z);
    // Los puntos de Faro/cama/cuerda ya están en una celda libre; el inicio busca el suelo
    this._needSurfaceCheck = kind === "inicio";
    if (kind === "faro") this.hud.toast("El Faro te guía de vuelta");
    else if (kind === "cuerda")
      this.hud.toast("La cuerda te sostiene de vuelta");
    else if (kind === "cama") this.hud.toast("Despiertas junto a tu cama");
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
    this.events.on("*", (evt) => {
      applyStoryEvent(this.story, evt);
      this._announceJournal(updateJournal(this.story, evt, this.seed ?? 0));
    });
    this.events.on("*", (evt) => this.audio?.handleEvent(evt));
    this.events.on("director:event", (evt) => {
      if (evt.text) this.hud.toast(evt.text);
    });
    this.events.on("veta_vista", () => {
      this.story.flags.veta_vista = true;
    });
    this.events.on("escuchar_inicio", () => {
      // El hito se marca con una escucha efectiva de al menos 1 s (ver M0.2)
    });
    this.events.on("escuchar", (evt) => {
      if (evt.seconds >= 1 && !this.story.flags.escuchado) {
        this.story.flags.escuchado = true;
      }
      const layer = layerAt(Math.floor(this.player.pos.y)).id;
      if (evt.seconds >= 2 && layer === "corazon")
        this.story.flags.historia_eco_corazon = true;
      if (evt.seconds >= 2 && layer === "raices" && this._heldLight > 0)
        this.story.flags.historia_nido = true;
    });
    this.events.on("amanecer", (evt) => {
      this.hud.toast(`Amanece · Día ${evt.day}`);
    });
    this.events.on("veta_fertilizada", () => {
      this.hud.toast("La espora fecunda una veta cercana");
    });
    this.events.on("receta", (evt) => {
      if (evt?.id === "farol_portatil") {
        this.story.flags.historia_linterna = true;
        this.hud.toast("La linterna vuelve a encender el camino.");
      }
    });
    this.events.on("contenedor_abierto", (evt) => {
      if (evt?.type === "chest" && !this.story.flags.historia_linterna) {
        this.story.flags.historia_linterna_hint = true;
      }
      if (evt?.type === "chest") {
        const layer = layerAt(Math.floor(this.player.pos.y)).id;
        if (layer === "mares") {
          this.story.flags.historia_cuaderno = true;
          this.hud.toast("Cuaderno mojado: notas borrosas, pero legibles.");
        }
        const linterna = storySiteById(this.seed, "linterna_apagada");
        if (
          linterna &&
          Math.hypot(
            linterna.x - this.player.pos.x,
            linterna.z - this.player.pos.z,
          ) < 30
        ) {
          this.story.flags.historia_linterna = true;
          this.hud.toast("La linterna que no se apagó: alguien dejó una ruta.");
        }
      }
    });
    this.events.on("ruina_leida", (evt) => {
      if (evt?.id === 4) {
        this.story.flags.historia_cuaderno = true;
        this.hud.toast(
          "Cuaderno mojado: esperar, escuchar, no confundir el eco.",
        );
      }
      if (evt?.id === 5) {
        this.story.flags.historia_marca = true;
        this.hud.toast(
          "La marca no coincide con las demás. La brújula vibra raro.",
        );
      }
    });
    this.events.on("faro_encendido", (evt) => {
      if ((this.story.decisions?.faros?.lit ?? 0) >= 2)
        this.story.flags.historia_faro_caido = true;
      const site = storySiteById(this.seed, "faro_caido");
      if (site && evt && Math.hypot(site.x - evt.x, site.z - evt.z) < 40) {
        this.story.flags.historia_faro_caido = true;
        this.hud.toast("El Faro caído vuelve a iluminar la ruta.");
      }
    });
    this.events.on("veta_rebrota", () => {
      this.story.flags.veta_rebroto = true;
      this.story.flags.historia_vigilia = true;
    });
  }

  /** Registra la rotura de un bloque de veta: salud, raíz y muerte. */
  onVeinBroken(hit, def) {
    if (def?.name !== "veta_lumita") return;
    const info = veinForBlock(this.seed, hit.x, hit.y, hit.z);
    if (!info) return;
    const id = info.shape.id;
    const cur = this.story.veins[id] ?? {
      viva: true,
      raizRota: false,
      ultimoRebrote: 0,
    };
    if (!cur.raizRota) cur.viva = true;
    if (info.isRoot) {
      cur.viva = false;
      cur.raizRota = true;
      this.hud.toast("Arrancaste la raíz: la veta no rebrotará.");
      this.events.emit("veta_muerta", { vein: id });
    }
    this.story.veins[id] = cur;
  }

  /** Estado legible de una veta apuntada para el HUD ("" si no aplica). */
  veinStatusText(hit) {
    if (!hit) return "";
    const status = veinStatusAt(
      this.world,
      this.seed,
      hit.x,
      hit.y,
      hit.z,
      hit.id,
      this.story,
    );
    if (!status) return "";
    if (status.dead) return "Veta de lumita · muerta (raíz rota)";
    const pct = Math.round(status.ratio * 100);
    return `Veta de lumita · salud ${pct} % (${status.remaining}/${status.total})${
      status.isRoot ? " · raíz" : ""
    }`;
  }

  /** Rebrote de vetas vivas hasta el 80 % en cada Latido mayor. */
  _regrowVeins(day, { nearFaro = false } = {}) {
    const lumitaId = blockByName("veta_lumita")?.id;
    if (lumitaId == null) return 0;
    let addedTotal = 0;
    const ratio = nearFaro ? 1 : 0.8;
    for (const [id, state] of Object.entries(this.story.veins)) {
      if (!state || state.raizRota || state.viva === false) continue;
      if (state.ultimoRebrote >= day) continue;
      const add = planVeinRegrow(
        this.world,
        this.seed,
        id,
        lumitaId,
        (c) => this.world.isLoadedAt(c.x, c.z),
        ratio,
      );
      let n = 0;
      for (const c of add)
        if (this.chunks.applyBlockChange(c.x, c.y, c.z, lumitaId)) n++;
      state.ultimoRebrote = day;
      state.viva = true;
      addedTotal += n;
      if (n > 0) {
        const p = add[0];
        this.renderer.particles?.blockBurst(p, getBlock(lumitaId), "place");
      }
    }
    if (addedTotal > 0) {
      this.hud.toast("El Latido hace rebrotar las vetas heridas.");
      this.events.emit("veta_rebrota", { count: addedTotal });
    }
    return addedTotal;
  }

  /** Dispara el Latido mayor del día: vetas, criaturas y encargos dobles. */
  _triggerLatido() {
    const day = this.story.days;
    const mode =
      this.world.latido === "prospector" ? "prospector" : "explorador";
    const ending = !!this.story.flags.ending;
    const duration = latidoDuration(mode, ending);
    this.story.lastLatidoDay = day;
    this.story.latidoUntil = this.time + duration;
    this.story.flags.latido_mayor = true;
    this._latidoOn = true;
    const nearFaro = !!nearestFaroWithin(
      this.story.faros,
      this.player.pos,
      FARO_PULSE_RADIUS,
    );
    this._regrowVeins(day, { nearFaro });
    this.events.emit("latido_mayor", { day, mode, duration, nearFaro, ending });
    this.hud.toast(
      ending
        ? "El Corazón late con fuerza: el mundo responde."
        : mode === "prospector"
          ? "Latido mayor: las vetas laten y las criaturas se agitan."
          : "El Latido mayor recorre las capas: las vetas despiertan.",
    );
  }

  /** Mantiene `flags.latido_mayor` sincronizado con la ventana activa. */
  _syncLatido() {
    const active = latidoActive(this.story, this.time);
    if (active && !this.story.flags.latido_mayor)
      this.story.flags.latido_mayor = true;
    else if (!active && this.story.flags.latido_mayor)
      this.story.flags.latido_mayor = false;
    if (this._latidoOn && !active) {
      this._latidoOn = false;
      this.hud.toast("El Latido mayor se calma.");
    } else if (!this._latidoOn && active) {
      this._latidoOn = true;
    }
  }

  /** ¿Está activa ahora la ventana de Pulso de la capa del jugador? */
  pulseActive() {
    const p = this.player;
    if (!p) return false;
    return pulsePhase(
      this.time,
      layerAt(Math.floor(p.pos.y)).id,
      !!this.story?.flags?.ending,
    ).inWindow;
  }

  /** Velocidad de acción con el bonus de Pulso (1 o +25 %). */
  pulseSpeed() {
    return this.pulseActive() ? PULSE_BONUS.speed : 1;
  }

  /** Avisa de encargos o hitos recién cumplidos y refresca el Diario si está abierto. */
  _announceJournal(res) {
    if (!res) return;
    const msgs = [];
    for (const c of res.completed ?? [])
      msgs.push(`Diario: ${c.name} (+${c.reward} Polvo de Veta)`);
    for (const m of res.milestones ?? []) msgs.push(`Hito: ${m.name}`);
    if (!msgs.length) {
      this._announceAchievements();
      return;
    }
    this.audio?.play("journal_done");
    this.hud.toast(msgs.join(" · "));
    this._announceAchievements();
    if (this.journalUI?.isOpen) this.journalUI.refresh();
  }

  _announceAchievements() {
    const earned = evaluateAchievements(this.story);
    if (!earned.length) return;
    const msg = earned.map((a) => `Logro: ${a.name}`).join(" · ");
    this.audio?.play("journal_done");
    this.hud.toast(msg);
    if (this.journalUI?.isOpen) this.journalUI.refresh();
  }

  /** Audio procedural: oyente, ambiente por capa, música reactiva y voces cercanas. */
  _updateAudio(dt, p) {
    this.audio.setListener(
      { x: p.pos.x, y: p.pos.y + p.eye, z: p.pos.z },
      p.yaw,
    );
    const active =
      this.state === "playing" ||
      this.state === "inventory" ||
      this.state === "journal";
    const weather = this.renderer?.sky?.weather ?? "clear";
    if (weather !== this._lastWeather) {
      const prev = this._lastWeather;
      this._lastWeather = weather;
      if (prev && active) {
        const names = {
          rain: "Lluvia",
          snow: "Nieve",
          fog: "Niebla",
          clear: "Cielo despejado",
        };
        this.hud.toast(names[weather] || weather);
      }
    }
    if (active && weather !== "clear") {
      this._weatherSoundT = (this._weatherSoundT || 0) - dt;
      if (this._weatherSoundT <= 0) {
        this._weatherSoundT = weather === "rain" ? 0.9 : 1.6;
        this.audio?.play("weather", {
          kind: weather,
          gain: weather === "fog" ? 0.4 : 0.7,
        });
      }
    }
    const bx = Math.floor(p.pos.x);
    const by = Math.floor(p.pos.y + p.eye);
    const bz = Math.floor(p.pos.z);
    const layer = layerAt(Math.floor(p.pos.y)).id;
    const biomeId = this.world.isLoadedAt(bx, bz)
      ? this.world.getBiome(bx, bz)
      : 2;
    const biome = biomes[biomeId]?.name ?? "plains";
    const sky = this.world.isLoadedAt(bx, bz)
      ? this.world.getSky(bx, by, bz)
      : 15;
    const cave = layer !== "altos" || (sky <= 4 && by < SEA_LEVEL - 2);
    let threat = 0;
    for (const m of this.entities.mobs) {
      if (m.dead || m.type.kind !== "hostile") continue;
      const dx = m.pos.x - p.pos.x;
      const dz = m.pos.z - p.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 18 * 18) threat = Math.max(threat, 1 - Math.sqrt(d2) / 18);
    }
    this.audio.update(dt, {
      active,
      dead: this.state === "dead" || this.survival.dead,
      layer,
      night: isNight(this.time, DAY_LENGTH),
      underwater: p.submerged,
      listening: this.listen.active,
      health: this.survival.health,
      biome,
      cave,
      threat,
      mobs: this.entities.mobs,
    });
  }

  _startEncounter(ev) {
    if (this._encounter && !this._encounter.done && !this._encounter.failed)
      return;
    const def = ENCOUNTER_DEFS[ev.id];
    if (!def) return;
    const a = Math.random() * Math.PI * 2;
    const d = 6 + Math.random() * 4;
    const x = this.player.pos.x + Math.cos(a) * d;
    const z = this.player.pos.z + Math.sin(a) * d;
    const y =
      (this.world.topSolid(Math.floor(x), Math.floor(z)) ||
        Math.floor(this.player.pos.y)) + 1;
    const mob = this.entities.spawnMob(def.mob, x, y, z);
    const enc = startEncounter(def.id, { x, y, z }, this.time);
    if (!enc) return;
    enc.mobId = mob?.id ?? null;
    this._encounter = enc;
    this.hud.toast(`${def.name}: un encuentro comienza.`);
  }

  _updateWeatherEffects(dt, p) {
    const w = this.renderer?.sky?.weather;
    if (!w || w === "clear") return;
    if (this.renderer?.sky?.lightning > 0.98 && !this._thundered) {
      this._thundered = true;
      this.audio?.play("weather", { kind: "rain", gain: 1.0 });
      this.hud?.subtitleAudio?.("[trueno]");
    }
    if ((this.renderer?.sky?.lightning ?? 0) < 0.2) this._thundered = false;

    if (w !== "snow") return;
    this._snowAccT = (this._snowAccT || 0) - dt;
    if (this._snowAccT > 0) return;
    this._snowAccT = 3.5;
    const px = Math.floor(p.pos.x);
    const pz = Math.floor(p.pos.z);
    const py = Math.floor(p.pos.y);
    if (py < SEA_LEVEL - 2) return; // no acumula bajo tierra
    const snowId = blockByName("snow_block")?.id;
    if (!snowId) return;
    for (let i = 0; i < 2; i++) {
      const x = px + Math.floor((Math.random() - 0.5) * 10);
      const z = pz + Math.floor((Math.random() - 0.5) * 10);
      if (!this.world.isLoadedAt(x, z)) continue;
      const top = this.world.topSolid(x, z);
      if (top < SEA_LEVEL - 1 || top > py + 8) continue;
      const id = this.world.getBlock(x, top, z);
      const name = getBlock(id)?.name;
      if (
        name !== "grass_block" &&
        name !== "dirt" &&
        name !== "stone" &&
        name !== "sand" &&
        name !== "gravel"
      )
        continue;
      const above = this.world.getBlock(x, top + 1, z);
      if (above !== 0) continue;
      this.chunks.applyBlockChange(x, top + 1, z, snowId);
    }
  }

  _updateEncounter(dt, p) {
    const enc = this._encounter;
    if (!enc || enc.done || enc.failed) return;
    const def = ENCOUNTER_DEFS[enc.type];
    if (!def) {
      this._encounter = null;
      return;
    }
    const mob = enc.mobId
      ? this.entities.mobs.find((m) => m.id === enc.mobId)
      : null;
    const near = mob
      ? Math.hypot(mob.pos.x - p.pos.x, mob.pos.z - p.pos.z) < 6
      : false;
    const ctx = {
      near,
      sprinting: !!p.sprinting,
      lit: (this._heldLight ?? 0) > 0 || hasNearbyLight(this.world, p.pos, 6),
    };
    if (def.kind === "feed" && near && mob && !mob.dead) {
      // consume una manzana del inventario
      let slot = -1;
      for (let i = 0; i < this.inventory.slots.length; i++)
        if (this.inventory.slots[i]?.id === "manzana") {
          slot = i;
          break;
        }
      if (slot >= 0) {
        this.inventory.take(slot, 1);
        ctx.fed = true;
      }
    }
    const next = tickEncounter(enc, dt, ctx);
    this._encounter = next;
    if (next.done) {
      this.story.journal.polvo =
        (Number(this.story.journal.polvo) || 0) + (def.rewardPolvo || 0);
      this.story.flags[`encuentro_${def.id}`] = true;
      this.hud.toast(
        `${def.name}: encuentro completado (+${def.rewardPolvo} polvo).`,
      );
      this.audio?.play("discover");
      this.events.emit("encuentro_completado", { id: def.id });
      this._encounter = null;
    } else if (next.failed) {
      this.hud.toast(`${def.name}: se aleja, sin prisa.`);
      this._encounter = null;
    }
  }

  _updateParallelStories(dt, p) {
    const layer = layerAt(Math.floor(p.pos.y)).id;
    const flags = this.story.flags;
    // XVII.5 Vigilia del primer pulso: esperar con luz encendida junto a veta durante latido.
    if (!flags.historia_vigilia) {
      const nearVein = nearVeins(
        this.world,
        p.pos.x,
        p.pos.y,
        p.pos.z,
        6,
        1,
      )[0];
      const pulse =
        inPulseWindow(this.time, layer, !!flags.ending) ||
        latidoActive(this.story, this.time);
      if (nearVein && pulse && (this._heldLight ?? 0) > 0) {
        this._vigiliaT = (this._vigiliaT || 0) + dt;
        if (this._vigiliaT >= 10) {
          flags.historia_vigilia = true;
          flags.veta_rebroto = true;
          this.hud.toast("Vigilia: el pulso vuelve a pasar por la veta.");
          this.audio?.play("discover");
        }
      } else {
        this._vigiliaT = Math.max(0, (this._vigiliaT || 0) - dt * 0.5);
      }
    }

    // XVII.10 Nido silencioso: iluminar zona de criaturas de cueva sin atacar.
    if (!flags.historia_nido && (layer === "raices" || layer === "mares")) {
      let hostileNear = false;
      for (const m of this.entities.mobs) {
        if (m.dead || !m.hostile) continue;
        const d = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z);
        if (d < 14) {
          hostileNear = true;
          break;
        }
      }
      const calm =
        hostileNear &&
        (this._heldLight ?? 0) > 0 &&
        this.interaction.attackCd <= 0;
      if (calm) {
        this._nidoT = (this._nidoT || 0) + dt;
        if (this._nidoT >= 12) {
          flags.historia_nido = true;
          this.hud.toast("Nido silencioso: la luz calma la zona.");
          this.audio?.play("discover");
        }
      } else {
        this._nidoT = Math.max(0, (this._nidoT || 0) - dt * 0.5);
      }
    }

    // XVII.8 Cuaderno mojado: lumita en Mares Huecos.
    if (!flags.historia_cuaderno && layer === "mares") {
      let hasLumita = false;
      for (const s of this.inventory.slots)
        if (s?.id === "lumita") {
          hasLumita = true;
          break;
        }
      if (hasLumita) {
        flags.historia_cuaderno = true;
        this.hud.toast("Cuaderno mojado: la lumita brilla entre el agua.");
        this.audio?.play("discover");
      }
    }

    // XVII.6 Eco del Corazón: pista al escuchar en Corazón.
    if (
      !flags.historia_eco_corazon_toast &&
      layer === "corazon" &&
      this.listen.active
    ) {
      flags.historia_eco_corazon_toast = true;
      this.hud.toast("Un pulso más lento resuena bajo tus pies.");
    }
  }

  /** Reloj de días, capas/biomas vistos, Director y bestiario. */
  _updateStory(dt, p) {
    if (this._endingSeq > 0) {
      this._endingSeq -= dt;
      if (this._endingSeq <= 0 && !this._endingLineShown) {
        this._endingLineShown = true;
        this.audio?.play("faro_lit");
        this.hud.toast(
          "El Corazón no se ha despertado. Ha recordado cómo latir. No estás solo en Tellura.",
        );
      }
    }
    this._updateEncounter(dt, p);
    this._updateWeatherEffects(dt, p);
    this._updateParallelStories(dt, p);
    const bx = Math.floor(p.pos.x),
      by = Math.floor(p.pos.y),
      bz = Math.floor(p.pos.z);
    const dawn = this.clock.update(dt, this.time, DAY_LENGTH);
    this.story.days = this.clock.days;
    if (dawn) this.events.emit("amanecer", { day: this.story.days });
    if (latidoDue(this.story, this.story.days)) this._triggerLatido();
    this._syncLatido();

    const layer = layerAt(by).id;
    if (layer !== this._layerSeen) {
      this._layerSeen = layer;
      this.events.emit("capa_vista", {
        layer,
        nueva: !this.story.stats.capasVistas.includes(layer),
      });
    }
    // Los Faros encendidos acumulan pulso con el tiempo (P6).
    for (const f of this.story.faros ?? []) advanceFaroPulse(f, dt);
    const nearFaro = nearestFaroWithin(
      this.story.faros,
      p.pos,
      FARO_PULSE_RADIUS,
    );

    // Pulso de la capa: ventana de 4 s en la que actuar da bonus.
    const pp = pulsePhase(this.time, layer, !!this.story.flags.ending);
    const pulseKey = `${layer}:${Math.floor(this.time / pp.period)}`;
    if (pp.inWindow) {
      if (this._pulseWindowKey !== pulseKey) {
        this._pulseWindowKey = pulseKey;
        this.events.emit("pulso", {
          layer,
          period: pp.period,
          remaining: pp.remaining,
          faro: !!nearFaro,
        });
        if (nearFaro) this.audio?.play("signal", { gain: 0.7 });
      }
      const faroNote = nearFaro ? " · el Faro resuena" : "";
      if (this._faroTravelHold <= 0)
        this.hud.setPulse?.(
          `Pulso de la capa · ${Math.ceil(pp.remaining)} s${faroNote}`,
        );
    } else {
      if (this._faroTravelHold <= 0) this.hud.setPulse?.("");
    }
    if (this.world.isLoadedAt(bx, bz)) {
      const biome = this.world.getBiome(bx, bz);
      if (biome !== this._biomeSeen) {
        this._biomeSeen = biome;
        this.events.emit("bioma_visto", {
          biome,
          nuevo: !this.story.stats.biomasVistos.includes(biome),
        });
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
      if (ev.type === "encuentro") {
        this.events.emit("encuentro_evento", ev);
        this._startEncounter(ev);
      }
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
          this.events.emit("criatura_vista", {
            mob: m.typeId,
            nueva: true,
          });
      }
    }

    // Las comodidades del Faro se reevalúan mientras el mundo esté cargado
    this._comfortTick += dt;
    if (this._comfortTick >= 2) {
      this._comfortTick = 0;
      for (const f of this.story.faros ?? []) {
        if (!this.world.isLoadedAt(f.x, f.z)) continue;
        const info = checkFaroComforts(this.world, f.x, f.y, f.z);
        if (info.count > this._comfortMax) {
          this._comfortMax = info.count;
          this.hud.toast(this._comfortText(info, "Faro"));
        }
        if (info.count > 0)
          this.events.emit("faro_comodidades", { count: info.count });
        if (info.all) this.story.flags.faro_completo = true;
      }
    }

    this._ruinTick += dt;
    if (this._ruinTick >= 0.8) {
      this._ruinTick = 0;
      this._updateRuins(p);
    }
  }

  /** Lectura de ruinas: al acercarse vibra la brújula y se añade al Códice. */
  _updateRuins(p) {
    const near = ruinsNear(this.seed, p.pos, RUIN_READ_RADIUS);
    for (const r of near) {
      if (this.story.ruinsRead.includes(r.id)) continue;
      this.events.emit("ruina_leida", {
        id: r.id,
        name: r.name,
        layer: r.layer,
      });
      this.hud.toast(`Ruina: ${r.name}`);
      this.audio?.play("discover");
    }
  }

  // ---------------------------------------------------------------- entrada

  _bindInput() {
    const inp = this.input;
    inp.callbacks.onLockChange = (locked) => {
      if (locked) this.audio?.unlock();
      if (locked && (this.state === "menu" || this.state === "paused"))
        this.state = "playing";
      else if (!locked && this.state === "playing") {
        this.state = "paused";
        this.listen.cancel();
        this.hud.setListen(this.listen);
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
      const kb = this.settings.get("keybinds") || {};
      const kListen = kb.listen || "KeyQ";
      const kJournal = kb.journal || "KeyJ";
      const kInv = kb.inventory || "KeyE";
      const kPhoto = kb.photo || "F2";
      const kDebug = kb.debug || "F3";
      const kFull = kb.fullscreen || "F11";
      if (code === kDebug) {
        e.preventDefault();
        this.settings.set("showFps", !this.settings.get("showFps"));
        return;
      }
      if (code === kFull) {
        e.preventDefault();
        this.toggleFullscreen();
        return;
      }
      if (code === kPhoto) {
        e.preventDefault();
        this.photoMode = !this.photoMode;
        document.body.classList.toggle("photo-mode", !!this.photoMode);
        this.hud.toast(this.photoMode ? "Modo foto" : "");
        return;
      }
      if (this.state === "inventory") {
        if (code === kInv || code === "Escape") this.closeInventory();
        return;
      }
      if (this.state === "journal") {
        if (code === kJournal || code === "Escape") this.closeJournal();
        return;
      }
      if (this.state !== "playing") return;
      const it = this.interaction,
        p = this.player;
      if (code.startsWith("Digit")) {
        const n = Number(code.slice(5));
        if (n >= 1 && n <= 9) it.select(n - 1);
      } else if (code === kInv) {
        this.openInventory(2);
      } else if (code === kJournal) {
        this.openJournal();
      } else if (code === kListen) {
        this._listenPressed = true;
      } else if (code === (kb.creative || "KeyG")) {
        this.setCreative(!it.creative);
      } else if (code === (kb.fly || "KeyF")) {
        this._setFlying(!p.flying);
      } else if (code === "Space") {
        const now = performance.now();
        if (now - this._lastSpaceTap < 280) this._setFlying(!p.flying);
        this._lastSpaceTap = now;
      } else if (code === (kb.time || "KeyT")) {
        this.timePreset = (this.timePreset + 1) % TIME_PRESETS.length;
        const [name, f] = TIME_PRESETS[this.timePreset];
        this.time = DAY_LENGTH * f;
        this.hud.toast(name);
      } else if (code === (kb.hostiles || "KeyH")) {
        const v = !this.settings.get("hostiles");
        this.settings.set("hostiles", v);
        this.hud.toast(v ? "Criaturas hostiles: sí" : "Criaturas hostiles: no");
      } else if (code === (kb.fastBreak || "KeyB")) {
        it.fastBreak = !it.fastBreak;
        this.hud.toast(it.fastBreak ? "Rotura rápida" : "Rotura normal");
      } else if (code === (kb.surface || "KeyR")) {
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
    this.listen.cancel();
    this.listenRenderer.hide();
    this.hud.setListen?.(this.listen);
    this.state = "inventory";
    this.input.exitLock();
    this.audio?.play("ui_open");
    this.invUI.open(kind);
    this.hud.sync();
  }

  openContainer(entity) {
    if (this.state !== "playing") return;
    this.listen.cancel();
    this.listenRenderer.hide();
    this.hud.setListen?.(this.listen);
    this.state = "inventory";
    this.input.exitLock();
    this.audio?.play("ui_open");
    this.invUI.openContainer(entity);
    this.events.emit("contenedor_abierto", { type: entity?.type });
    this.hud.sync();
  }

  closeInventory() {
    this.invUI.close();
    this.audio?.play("ui_close");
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

  /** Abre el Diario del Prospector (J): encargos, hitos y bestiario. */
  openJournal() {
    if (this.state !== "playing") return;
    this.listen.cancel();
    this.listenRenderer.hide();
    this.hud.setListen?.(this.listen);
    this.state = "journal";
    this.input.exitLock();
    this.audio?.play("ui_open");
    const res = syncJournal(this.story, this.seed ?? 0);
    this.journalUI.open();
    this._announceJournal(res);
    this.hud.sync();
  }

  closeJournal() {
    if (this.state !== "journal") return;
    this.journalUI.close();
    this.audio?.play("ui_close");
    this.state = "playing";
    this.hud.sync();
    this.input.requestLock();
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
    // Asegura apoyo real: baja hasta encontrar suelo sólido.
    let y = Math.floor(s.y);
    for (let i = 0; i < 24 && y > 1; i++) {
      const below = this.world.getBlock(Math.floor(s.x), y - 1, Math.floor(s.z));
      const here = this.world.getBlock(Math.floor(s.x), y, Math.floor(s.z));
      const belowDef = getBlock(below);
      const hereDef = getBlock(here);
      const belowSolid = below !== 0 && !belowDef.liquid && belowDef.collision !== false;
      const belowWater = below !== 0 && !!belowDef.liquid;
      const hereFree = here === 0 || hereDef.liquid || hereDef.collision === false || /^(leaves|log_)/.test(hereDef.name);
      if ((belowSolid || belowWater) && hereFree) break;
      y--;
    }
    this.player.setPosition(s.x + 0.5, y + 0.01, s.z + 0.5);
    this.player.vel.x = 0;
    this.player.vel.y = 0;
    this.player.vel.z = 0;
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
    this._updateAudio(dt, p);

    if (this.state === "create") {
      this.renderer.render(dt, this.time, {
        underwater: false,
        renderDistance: rd,
        heldLight: 0,
        world: this.world,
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
      const live =
        this.state === "playing" ||
        this.state === "inventory" ||
        this.state === "journal";
      if (live) {
        this.blockEntities.tick(dt);
        this._autoAcc += dt;
        if (this._autoAcc >= AUTOSAVE_SECONDS) {
          this._autoAcc = 0;
          this.saveWorld();
        }
      }
      if (this.state === "playing") {
        this._updateListen(dt, p);
        if (this.world.isLoadedAt(Math.floor(p.pos.x), Math.floor(p.pos.z))) {
          if (this._needSurfaceCheck) {
            this._needSurfaceCheck = false;
            this._placeAtSurface(Math.floor(p.pos.x), Math.floor(p.pos.z));
          }
          this._updateRopeBefore(p, dt);
          p.update(dt, this.input, this.world);
          this._updateRopeAfter(p);
          const bx = Math.floor(p.pos.x),
            by = Math.floor(p.pos.y + p.eye * 0.5),
            bz = Math.floor(p.pos.z);
          const rawLight = this.world.isLoadedAt(bx, bz)
            ? this.world.getLight(bx, by, bz)
            : 15;
          const heldStack = this.inventory.slots[this.interaction.slot];
          const held = heldStack ? heldLightOf(getItem(heldStack.id)) : 0;
          this._heldLight = held;
          const light = survivalLight(
            rawLight,
            this.renderer.sky.daylight ?? 1,
            held,
          );
          this.survival.update(dt, {
            x: p.pos.x,
            z: p.pos.z,
            sprinting: p.sprinting,
            submerged: p.submerged,
            inWater: p.inWater,
            exhaustionMul: this.listen.hungerMultiplier,
            light,
            darkMul: darknessRate(layerAt(by).id),
          });
          if (light <= 1 && !this.interaction.creative) {
            this._darkWarn = (this._darkWarn ?? 0) + dt;
            if (this._darkWarn >= 4) {
              this._darkWarn = 0;
              this.hud.toast(
                held > 0
                  ? "La penumbra te consume. Acerca la luz."
                  : "La penumbra te consume. Busca luz.",
              );
            }
          } else if (light <= 3 && !this.interaction.creative) {
            this._darkWarn = (this._darkWarn ?? 0) + dt;
            if (this._darkWarn >= 8) {
              this._darkWarn = 0;
              this.hud.toast(
                "La oscuridad es peligrosa. Enciende una antorcha.",
              );
            }
          } else {
            this._darkWarn = 0;
          }
        } else {
          this.input.consumeMouse(); // suelo aún sin cargar: no caer
        }
        if (this.state === "playing") {
          this.interaction.update(dt);
          this.chunks.updateFluids(dt);
          this._updateEntities(dt);
          this._updateFaroTravel(dt, p);
          this._updateCompass(dt, p);
          this.time += dt;
          this._updateStory(dt, p);
        }
      } else if (this.state === "inventory") {
        this.invUI.tick(dt);
      } else if (this.state === "journal") {
        /* Diario abierto: el mundo queda en pausa cortés */
      }
    }

    p.syncCamera();

    // Animación de agua y lava (repintado del atlas)
    this._animAcc += dt;
    const animEvery = this.fps < 35 ? 0.4 : 0.25;
    if (this._animAcc > animEvery) {
      this._animAcc = 0;
      const a =
        this.atlas.animate("water", this.time) |
        this.atlas.animate("lava", this.time);
      if (a) this.renderer.atlasTexture.needsUpdate = true;
    }

    const far = Math.max(24, rd * 16 - 2);
    this.entityRenderer.sync(this.entities, {
      world: this.world,
      daylight: this.renderer.sky.daylight,
      camera: this.renderer.camera,
      sky: this.renderer.sky,
      fogNear: far * 0.62,
      fogFar: far,
      dt,
      heldLight:
        this.state === "playing" ||
        this.state === "inventory" ||
        this.state === "journal"
          ? Math.min(1, this._heldLight / 12)
          : 0,
    });
    this.renderer.render(dt, this.time, {
      underwater: p.submerged,
      renderDistance: rd,
      world: this.world,
      heldLight:
        this.state === "playing" ||
        this.state === "inventory" ||
        this.state === "journal"
          ? Math.min(1, this._heldLight / 12)
          : 0,
    });
    this.hud.update(dt);
  }
}
