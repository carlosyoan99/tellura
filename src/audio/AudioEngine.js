// Motor de audio procedural de Tellura (Web Audio): sin archivos externos.
// Sintetiza efectos, ambientes por capa y motivos musicales escasos; el estado
// y la mezcla espacial vienen de módulos puros (`Synth.js`, `Mix.js`).
import {
  BIRD_CALLS,
  DRIP_RECIPE,
  clampHz,
  cooldownFor,
  getRecipe,
  soundForEvent,
  spatialMix,
} from "./Synth.js";
import {
  AmbienceMix,
  LAYER_HUM,
  LAYER_PULSE_RATE,
  MusicDirector,
  ambienceTargets,
  pickVocalMob,
} from "./Mix.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const soundKey = (name, opts) => {
  if (name === "step" || name === "place" || name === "break")
    return `${name}:${opts.material ?? "stone"}`;
  if (name === "mob") return `mob:${opts.typeId ?? ""}:${opts.mode ?? "call"}`;
  return name;
};

// Asset CC0 (campana de faro). Se resuelve por URL para que Vite lo empaquete;
// la carga es diferida y segura: si falla, se usa fallback procedural.
const FARO_BELL_URL = (() => {
  try {
    return new URL("../assets/audio/faro-bell.ogg", import.meta.url);
  } catch {
    return null;
  }
})();

const SFX_URL = (name) => {
  try {
    return new URL(`../assets/audio/sfx/${name}.ogg`, import.meta.url);
  } catch {
    return null;
  }
};
const SFX_MANIFEST = {
  ui_click: SFX_URL("ui-click"),
  ui_toggle: SFX_URL("ui-toggle"),
  ui_confirm: SFX_URL("ui-confirm"),
  ui_error: SFX_URL("ui-error"),
  ui_open: SFX_URL("ui-open"),
  ui_close: SFX_URL("ui-close"),
  ui_select: SFX_URL("ui-select"),
  ui_scratch: SFX_URL("ui-scratch"),
  glass: SFX_URL("glass"),
  slice: SFX_URL("slice"),
  latch: SFX_URL("latch"),
  creak: SFX_URL("creak"),
  pickup: SFX_URL("pickup"),
  pickup_soft: SFX_URL("pickup-soft"),
  chest_open: SFX_URL("chest-open"),
  chest_close: SFX_URL("chest-close"),
  book_open: SFX_URL("book-open"),
  book_close: SFX_URL("book-close"),
  step_grass: SFX_URL("step-grass"),
  step_stone: SFX_URL("step-stone"),
  mine_hit: SFX_URL("mine-hit"),
  mine_hit2: SFX_URL("mine-hit2"),
  hit_soft: SFX_URL("hit-soft"),
  powerup: SFX_URL("powerup"),
  discover: SFX_URL("jingle-discover"),
  milestone: SFX_URL("jingle-milestone"),
  equip: SFX_URL("equip"),
  ui_scratch: SFX_URL("ui-scratch"),
};

const FARO_BELL_FALLBACK = {
  gain: 0.32,
  layers: [
    {
      type: "tone",
      freq: 784,
      to: 784,
      dur: 1.1,
      gain: 0.5,
      wave: "sine",
      attack: 0.004,
      delay: 0,
    },
    {
      type: "tone",
      freq: 1568,
      to: 1560,
      dur: 0.85,
      gain: 0.16,
      wave: "sine",
      attack: 0.004,
      delay: 0,
    },
    {
      type: "tone",
      freq: 2352,
      to: 2340,
      dur: 0.55,
      gain: 0.07,
      wave: "sine",
      attack: 0.004,
      delay: 0.01,
    },
  ],
};

export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.ready = false;
    this.master = null;
    this.sfxBus = null;
    this.ambBus = null;
    this.musicBus = null;
    this.noiseBuffer = null;
    this.voices = null;
    this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    this.ambience = new AmbienceMix();
    this.music = new MusicDirector();
    this._last = new Map();
    this._seq = 0;
    this._ambAcc = 0;
    this._layer = null;
    this._pref = null;
    this._timers = { birds: 1.6, drip: 0.8, vocal: 3.4 };
    this._cleanup = new Set();
    this._unlockHandler = null;
    // Campana de faro (asset CC0): buffer decodificado; carga única y segura.
    this._faroBellBuffer = null;
    this._faroBellPromise = null;
    this._faroBellFailed = false;
    // SFX CC0 (Kenney): carga diferida y fallback procedural.
    this._sfxBuffers = new Map();
    this._sfxPromises = new Map();
    this._sfxFailed = new Set();
    this._attachUnlock();
  }

  /** Crea el AudioContext solo tras un gesto del usuario (política del navegador). */
  _attachUnlock() {
    if (typeof window === "undefined" || !window.addEventListener) return;
    const handler = () => this.unlock();
    this._unlockHandler = handler;
    window.addEventListener("pointerdown", handler, {
      capture: true,
      passive: true,
    });
    window.addEventListener("keydown", handler, { capture: true });
    window.addEventListener("touchstart", handler, {
      capture: true,
      passive: true,
    });
  }

  unlock() {
    const AC =
      typeof window !== "undefined"
        ? window.AudioContext || window.webkitAudioContext
        : null;
    if (!AC) return false;
    if (!this.ctx) {
      let ctx = null;
      try {
        ctx = new AC({ latencyHint: "interactive" });
        this._buildGraph(ctx);
      } catch (err) {
        console.warn("Audio no disponible:", err);
        try {
          ctx?.close?.();
        } catch {
          /* sin audio */
        }
        this.ctx = null;
        this.ready = false;
        this.master = null;
        this.sfxBus = null;
        this.ambBus = null;
        this.musicBus = null;
        this.noiseBuffer = null;
        this.voices = null;
        return false;
      }
    }
    if (!this.ctx) return false;
    try {
      if (this.ctx.state === "suspended") {
        const p = this.ctx.resume?.();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
    } catch {
      /* contexto no disponible */
    }
    return this.ready;
  }

  _buildGraph(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this._volume();
    if (typeof ctx.createDynamicsCompressor === "function") {
      this.comp = ctx.createDynamicsCompressor();
      this.comp.threshold.value = -18;
      this.comp.knee.value = 18;
      this.comp.ratio.value = 4;
      this.master.connect(this.comp);
      this.comp.connect(ctx.destination);
    } else {
      this.comp = null;
      this.master.connect(ctx.destination);
    }
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 1;
    this.sfxBus.connect(this.master);
    this.ambBus = ctx.createGain();
    this.ambBus.gain.value = 0.72;
    this.ambBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.85;
    this.musicBus.connect(this.master);
    this.noiseBuffer = this._makeNoise(ctx, 4);
    this._buildVoices();
    this.ready = !!(
      this.ctx &&
      this.master &&
      this.sfxBus &&
      this.ambBus &&
      this.musicBus &&
      this.voices
    );
    if (this.ready) {
      this.applySettings();
      this._loadFaroBell();
      this.preloadSfxAssets();
    }
  }

  _makeNoise(ctx, seconds) {
    try {
      const rate = Math.max(8000, Number(ctx?.sampleRate) || 44100);
      const len = Math.max(
        1,
        Math.floor(rate * Math.max(0.1, Number(seconds) || 1)),
      );
      const buf = ctx.createBuffer(1, len, rate);
      const data = buf.getChannelData(0);
      // Ruido blanco determinista (xorshift): sin archivos ni Math.random.
      let s = 0x2f6e2b1;
      for (let i = 0; i < len; i++) {
        s ^= s << 13;
        s ^= s >>> 17;
        s ^= s << 5;
        data[i] = ((s >>> 0) / 4294967296) * 2 - 1;
      }
      return buf;
    } catch {
      return null;
    }
  }

  _buildVoices() {
    const ctx = this.ctx;
    const noiseVoice = (type, freq, q) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ambBus);
      src.start();
      return { src, filter, gain };
    };
    const wind = noiseVoice("bandpass", 420, 0.55);
    const water = noiseVoice("bandpass", 250, 0.85);

    const humGain = ctx.createGain();
    humGain.gain.value = 0;
    const humA = ctx.createOscillator();
    humA.type = "sine";
    humA.frequency.value = LAYER_HUM.altos;
    const humB = ctx.createOscillator();
    humB.type = "triangle";
    humB.frequency.value = LAYER_HUM.altos * 1.5;
    const humBLevel = ctx.createGain();
    humBLevel.gain.value = 0.32;
    humA.connect(humGain);
    humB.connect(humBLevel);
    humBLevel.connect(humGain);
    humGain.connect(this.ambBus);
    humA.start();
    humB.start();

    const pulseVoice = ctx.createGain();
    pulseVoice.gain.value = 0;
    const pulseShape = ctx.createGain();
    pulseShape.gain.value = 0.45;
    const pulseOsc = ctx.createOscillator();
    pulseOsc.type = "sine";
    pulseOsc.frequency.value = LAYER_HUM.altos * 0.75;
    const pulseLfo = ctx.createOscillator();
    pulseLfo.type = "sine";
    pulseLfo.frequency.value = LAYER_PULSE_RATE.altos;
    const pulseDepth = ctx.createGain();
    pulseDepth.gain.value = 0.38;
    pulseOsc.connect(pulseShape);
    pulseShape.connect(pulseVoice);
    pulseVoice.connect(this.ambBus);
    pulseLfo.connect(pulseDepth);
    pulseDepth.connect(pulseShape.gain);
    pulseOsc.start();
    pulseLfo.start();

    this.voices = {
      wind,
      water,
      hum: { gain: humGain, a: humA, b: humB },
      pulse: { gain: pulseVoice, osc: pulseOsc, lfo: pulseLfo },
    };
  }

  _volume() {
    const v = Number(this.settings?.get?.("volume"));
    return clamp(Number.isFinite(v) ? v : 0.7, 0, 1);
  }

  /** Aplica volumen y preferencia de música (llamado al cambiarlos en ajustes). */
  applySettings() {
    if (!this.ready || !this.ctx || !this.master || !this.musicBus) return;
    try {
      const now = this.ctx.currentTime;
      const vol = this._volume();
      const musicOn = !!this.settings?.get?.("music");
      this.master.gain.setTargetAtTime(vol, now, 0.03);
      this.musicBus.gain.setTargetAtTime(musicOn ? 0.85 : 0, now, 0.05);
      this._pref = `${vol}|${musicOn ? 1 : 0}`;
    } catch {
      /* sin audio */
    }
  }

  setListener(pos, yaw = 0) {
    this.listener.x = Number(pos?.x) || 0;
    this.listener.y = Number(pos?.y) || 0;
    this.listener.z = Number(pos?.z) || 0;
    this.listener.yaw = Number.isFinite(Number(yaw)) ? Number(yaw) : 0;
  }

  notify(cue) {
    try {
      this.music?.notify?.(cue);
    } catch {
      /* aviso opcional */
    }
  }

  /** Reacciona a un evento del bus: traduce y sintetiza (sin tocar la lógica). */
  handleEvent(evt) {
    if (!evt) return false;
    const type =
      typeof evt === "string" ? evt : (evt?.type ?? evt?.kind ?? evt?.name);
    try {
      if (type === "faro_encendido" || type === "faro_lit" || type === "faro") {
        this.music?.notify?.("faro");
        return this.playFaroEvent(evt);
      }
      // Campana de faro también en otros momentos convenientes.
      // Colocar/encender faro ya cubierto; aquí se suma viaje y se refuerza construcción.
      if (type === "faro_construido" || type === "faro_build") {
        // Campana suave adicional; se conserva además el sonido mapeado (faro_build).
        this.playFaroEvent(evt);
      }
      if (type === "faro_viaje" || type === "faro_travel") {
        this.music?.notify?.("faro");
        return this.playFaroEvent(evt);
      }
      // Cues seguros para UI/guardar/logro si el evento existe (sin romper fallback).
      const uiSaveAch = this._cueForUiSaveAchievement(evt);
      if (uiSaveAch) return this.play(uiSaveAch.sound, uiSaveAch.opts);

      const hit =
        typeof soundForEvent === "function" ? soundForEvent(evt) : null;
      if (!hit) return false;
      return this.play(hit.sound, hit.opts);
    } catch (err) {
      console.warn("No se pudo manejar evento de audio:", type, err);
      return false;
    }
  }

  /** Mapea eventos opcionales (UI/guardar/logro) a sonidos existentes, de forma segura. */
  _cueForUiSaveAchievement(evt) {
    const type =
      typeof evt === "string" ? evt : (evt?.type ?? evt?.kind ?? evt?.name);
    if (!type) return null;
    switch (type) {
      // UI (fallback por si llegan eventos no mapeados en Synth).
      case "ui_open":
      case "menu_abierto":
      case "diario_abierto":
        return { sound: "ui_open", opts: {} };
      case "ui_close":
      case "menu_cerrado":
      case "diario_cerrado":
        return { sound: "ui_close", opts: {} };
      // Guardado.
      case "guardar":
      case "guardado":
      case "partida_guardada":
      case "game_saved":
      case "save":
      case "saved":
        return { sound: "craft", opts: { gain: 0.45 } };
      // Logro.
      case "logro":
      case "logro_desbloqueado":
      case "achievement":
      case "achievement_unlocked":
        return { sound: "discover", opts: { gain: 0.9 } };
      default:
        return null;
    }
  }

  /**
   * Reproduce un sonido procedural. `opts.pos` lo hace espacial (ganancia por
   * distancia y paneo según la orientación de Runa).
   */
  play(name, opts = {}) {
    if (!name || !this.ctx || !this.ready) return false;
    let recipe = null;
    try {
      recipe = getRecipe(name, opts);
    } catch {
      return false;
    }
    if (!recipe) return false;
    if (this._volume() <= 0 && opts?.bus !== "music") return false;
    let gain = 1;
    let pan = 0;
    if (opts?.pos) {
      try {
        const mix = spatialMix({
          listener: this.listener,
          source: opts.pos,
          yaw: this.listener.yaw,
        });
        gain = Number.isFinite(Number(mix?.gain)) ? mix.gain : 1;
        pan = Number.isFinite(Number(mix?.pan)) ? mix.pan : 0;
      } catch {
        /* sin espacialización */
      }
    }
    if (Number.isFinite(Number(opts?.gain)))
      gain *= Math.max(0, Number(opts.gain));
    if (!Number.isFinite(gain) || gain <= 0.0005) return false;
    const now = Number(this.ctx?.currentTime) || 0;
    const key = soundKey(name, opts || {});
    const last = this._last.get(key);
    let cd = 0;
    try {
      cd = Number(cooldownFor(name)) || 0;
    } catch {
      cd = 0;
    }
    if (last !== undefined && now - last < cd) return false;
    this._last.set(key, now);
    try {
      this.onPlay?.(name, opts);
    } catch {
      /* callback opcional */
    }
    const bus =
      opts?.bus === "music"
        ? this.musicBus
        : opts?.bus === "ambient"
          ? this.ambBus
          : this.sfxBus;
    if (!bus) return false;
    try {
      if (this.ctx.state === "suspended") {
        const p = this.ctx.resume?.();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
      // SFX CC0 opcional (mejora real) con fallback procedural.
      const sfxName = this._sfxFor(name, opts);
      if (sfxName) {
        const buf = this._sfxBuffers.get(sfxName);
        if (buf) {
          this._playBuffer(buf, bus, gain, pan, { rate: Number.isFinite(Number(opts?.rate)) ? Number(opts.rate) : 1 });
          return true;
        }
        this.preloadSfx(sfxName);
      }
      this._render(recipe, bus, gain, pan);
      return true;
    } catch (err) {
      console.warn("No se pudo reproducir el sonido:", name, err);
      return false;
    }
  }

  playStep(material) {
    return this.play("step", { material });
  }

  playBlock(kind, material, pos = null) {
    return this.play(kind, { material, pos });
  }

  playMob(typeId, mode = "call", pos = null, gain = 1) {
    return this.play("mob", { typeId, mode, pos, gain });
  }

  /**
   * Precarga la campana de faro (CC0) de forma segura y con una sola carga en
   * vuelo. Si falla, deja activo el fallback procedural sin romper el motor.
   * @param {{force?: boolean}} [opts]
   * @returns {Promise<AudioBuffer|null>}
   */
  preloadFaroBell(opts = {}) {
    if (this._faroBellBuffer) return Promise.resolve(this._faroBellBuffer);
    if (this._faroBellPromise) return this._faroBellPromise;
    if (!opts?.force && this._faroBellFailed) return Promise.resolve(null);
    if (!this.ctx || !FARO_BELL_URL) {
      if (!FARO_BELL_URL) this._faroBellFailed = true;
      return Promise.resolve(null);
    }
    if (typeof fetch !== "function") {
      this._faroBellFailed = true;
      return Promise.resolve(null);
    }

    const ctx = this.ctx;
    this._faroBellFailed = false;
    this._faroBellPromise = (async () => {
      try {
        const res = await fetch(FARO_BELL_URL.href);
        if (!res || !res.ok) throw new Error(`HTTP ${res?.status ?? "?"}`);
        const arr = await res.arrayBuffer();
        // El contexto pudo cerrarse/cambiar mientras se descargaba.
        if (!this.ctx || this.ctx !== ctx || this.ctx.state === "closed") {
          throw new Error("AudioContext no disponible tras la carga");
        }
        // decodeAudioData: promesa en navegadores modernos; copia defensiva.
        const decode = ctx.decodeAudioData?.bind(ctx);
        if (typeof decode !== "function")
          throw new Error("decodeAudioData no disponible");
        const buf = await decode(arr.slice(0));
        if (!buf) throw new Error("Buffer de audio vacío");
        this._faroBellBuffer = buf;
        return buf;
      } catch (err) {
        this._faroBellFailed = true;
        console.warn("No se pudo cargar la campana de faro (fallback):", err);
        return null;
      } finally {
        this._faroBellPromise = null;
      }
    })();

    return this._faroBellPromise;
  }

  /** Alias interno/compat: dispara la precarga de la campana de faro. */
  _loadFaroBell(opts) {
    return this.preloadFaroBell(opts);
  }

  /** Alias público compat. */
  loadFaroBell(opts) {
    return this.preloadFaroBell(opts);
  }

  preloadSfx(name) {
    if (!this.ctx || !this.ready) return Promise.resolve(null);
    if (this._sfxBuffers.has(name)) return Promise.resolve(this._sfxBuffers.get(name));
    if (this._sfxFailed.has(name)) return Promise.resolve(null);
    if (this._sfxPromises.has(name)) return this._sfxPromises.get(name);
    const url = SFX_MANIFEST[name];
    if (!url) return Promise.resolve(null);
    const ctx = this.ctx;
    const p = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const arr = await res.arrayBuffer();
        if (!this.ctx || this.ctx !== ctx || this.ctx.state === "closed") throw new Error("ctx closed");
        const buf = await ctx.decodeAudioData(arr.slice(0));
        if (!buf) throw new Error("empty");
        this._sfxBuffers.set(name, buf);
        return buf;
      } catch {
        this._sfxFailed.add(name);
        return null;
      } finally {
        this._sfxPromises.delete(name);
      }
    })();
    this._sfxPromises.set(name, p);
    return p;
  }

  preloadSfxAssets() {
    for (const name of Object.keys(SFX_MANIFEST)) this.preloadSfx(name);
  }

  _sfxFor(name, opts = {}) {
    const mat = String(opts?.material || "");
    switch (name) {
      case "ui_open":
        return "ui_open";
      case "ui_close":
        return "ui_close";
      case "ui_click":
        return "ui_click";
      case "pickup":
        return "pickup_soft";
      case "craft":
      case "equip":
        return "equip";
      case "discover":
        return "discover";
      case "milestone":
      case "achievement":
        return "milestone";
      case "mine":
      case "break":
        return mat.includes("stone") || mat.includes("ore") ? "mine_hit" : "hit_soft";
      case "place":
        return "ui_toggle";
      case "chest_open":
        return "chest_open";
      case "chest_close":
        return "chest_close";
      case "step":
        if (mat.includes("grass") || mat.includes("dirt") || mat.includes("leaves")) return "step_grass";
        if (mat.includes("stone") || mat.includes("ore") || mat.includes("cobble")) return "step_stone";
        return null;
      case "powerup":
        return "powerup";
      case "error":
        return "ui_error";
      case "confirm":
        return "ui_confirm";
      default:
        return null;
    }
  }

  playSfx(name, opts = {}) {
    if (!this.ctx || !this.ready) return false;
    const options = typeof opts === "object" && opts ? opts : {};
    if (this._volume() <= 0 && options.bus !== "music") return false;
    let gain = Number.isFinite(Number(options.gain)) ? Math.max(0, Number(options.gain)) : 0.8;
    let pan = 0;
    const pos = options.pos ?? options.position ?? null;
    if (pos) {
      try {
        const mix = spatialMix({ listener: this.listener, source: pos, yaw: this.listener.yaw });
        gain *= Number.isFinite(Number(mix?.gain)) ? mix.gain : 1;
        pan = Number.isFinite(Number(mix?.pan)) ? mix.pan : 0;
      } catch { /* no spatial */ }
    }
    if (!Number.isFinite(gain) || gain <= 0.0005) return false;
    const bus = options.bus === "music" ? this.musicBus : options.bus === "ambient" ? this.ambBus : this.sfxBus;
    if (!bus) return false;
    const buf = this._sfxBuffers.get(name);
    const rate = Number.isFinite(Number(options.rate)) ? Number(options.rate) : 1;
    if (buf) {
      try {
        if (this.ctx.state === "suspended") { const p = this.ctx.resume?.(); if (p?.catch) p.catch(()=>{}); }
        this._playBuffer(buf, bus, gain, pan, { rate });
        return true;
      } catch { /* fallback */ }
    }
    if (!this._sfxPromises.has(name) && !this._sfxFailed.has(name)) this.preloadSfx(name);
    return false;
  }

  /**
   * Reproduce la campana de faro para un evento de faro ya soportado.
   * Acepta el objeto de evento ({type,x,y,z,pos}) o el tipo como string.
   * Mantiene fallback procedural si el asset no está disponible.
   */
  playFaroEvent(evt, extra = {}) {
    const type =
      typeof evt === "string"
        ? evt
        : (evt?.type ?? evt?.kind ?? evt?.name ?? null);
    const src = typeof evt === "object" && evt ? evt : {};
    const extraObj = typeof extra === "object" && extra ? extra : {};
    const rawPos =
      src.pos ?? src.position ?? extraObj.pos ?? extraObj.position ?? null;
    const pos =
      rawPos &&
      Number.isFinite(Number(rawPos.x)) &&
      Number.isFinite(Number(rawPos.y)) &&
      Number.isFinite(Number(rawPos.z))
        ? { x: Number(rawPos.x), y: Number(rawPos.y), z: Number(rawPos.z) }
        : Number.isFinite(Number(src.x)) &&
            Number.isFinite(Number(src.y)) &&
            Number.isFinite(Number(src.z))
          ? { x: Number(src.x), y: Number(src.y), z: Number(src.z) }
          : null;
    const base = {
      ...(typeof evt === "object" && evt ? evt : {}),
      ...extraObj,
    };
    switch (type) {
      case "faro_encendido":
      case "faro_lit":
      case "faro":
      case "bell":
      case "campana":
        return this.playFaroBell({ ...base, pos });
      case "faro_construido":
      case "faro_build":
        return this.playFaroBell({ gain: 0.45, rate: 0.94, ...base, pos });
      case "faro_viaje":
      case "faro_travel":
        return this.playFaroBell({ gain: 0.7, rate: 1.05, ...base, pos });
      default:
        return false;
    }
  }

  /**
   * Reproduce la campana de faro. Respeta volumen/ajustes y mezcla espacial.
   * Si el asset no está disponible, usa un fallback procedural (o silencio).
   */
  playFaroBell(opts = {}) {
    if (!this.ctx || !this.ready) return false;
    const options = typeof opts === "object" && opts ? opts : {};
    if (this._volume() <= 0 && options.bus !== "music") return false;
    let gain = 1;
    let pan = 0;
    const pos = options.pos ?? options.position ?? null;
    if (pos) {
      try {
        const mix = spatialMix({
          listener: this.listener,
          source: pos,
          yaw: this.listener.yaw,
        });
        gain = Number.isFinite(Number(mix?.gain)) ? mix.gain : 1;
        pan = Number.isFinite(Number(mix?.pan)) ? mix.pan : 0;
      } catch {
        /* sin espacialización */
      }
    }
    if (Number.isFinite(Number(options.gain)))
      gain *= Math.max(0, Number(options.gain));
    if (!Number.isFinite(gain) || gain <= 0.0005) return false;

    const now = Number(this.ctx?.currentTime) || 0;
    const key = "faro_bell";
    const last = this._last.get(key);
    if (last !== undefined && now - last < 0.35) return false;
    this._last.set(key, now);

    const rate = Number.isFinite(Number(options.rate))
      ? Number(options.rate)
      : 1;
    const bus =
      options.bus === "music"
        ? this.musicBus
        : options.bus === "ambient"
          ? this.ambBus
          : this.sfxBus;
    if (!bus) return false;

    try {
      if (this.ctx.state === "suspended") {
        const p = this.ctx.resume?.();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
      if (this._faroBellBuffer) {
        this._playBuffer(this._faroBellBuffer, bus, gain, pan, { rate });
        try {
          this.onPlay?.("faro_bell", { ...options, pos });
        } catch {
          /* callback opcional */
        }
        return true;
      }
      // Fallback procedural (asset ausente, cargando o falló la carga).
      if (!this._faroBellPromise && !this._faroBellFailed) {
        this.preloadFaroBell();
      }
      this._render(FARO_BELL_FALLBACK, bus, gain, pan);
      try {
        this.onPlay?.("faro_bell", { ...options, pos });
      } catch {
        /* callback opcional */
      }
      return true;
    } catch (err) {
      console.warn("No se pudo reproducir la campana de faro:", err);
      // Último recurso: intento procedural silencioso si el render falló.
      try {
        this._render(FARO_BELL_FALLBACK, bus || this.sfxBus, gain, pan);
        return true;
      } catch {
        return false;
      }
    }
  }

  /** Alias público de campana (compatibilidad de API). */
  playBell(opts = {}) {
    return this.playFaroBell(opts);
  }

  _playBuffer(buffer, bus, gain = 1, pan = 0, { rate = 1 } = {}) {
    const ctx = this.ctx;
    if (!ctx || !buffer || !bus) return false;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = clamp(Number(rate) || 1, 0.5, 2);
    const out = ctx.createGain();
    out.gain.value = Math.max(0.0001, Number(gain) || 0);
    const nodes = [src, out];
    if (typeof ctx.createStereoPanner === "function" && Math.abs(pan) > 0.001) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      src.connect(out);
      out.connect(p);
      p.connect(bus);
      nodes.push(p);
    } else {
      src.connect(out);
      out.connect(bus);
    }
    const dur = Math.max(0.05, Number(buffer.duration) || 0.5);
    const now = (Number(ctx.currentTime) || 0) + 0.002;
    src.start(now);
    try {
      src.stop(now + dur + 0.05);
    } catch {
      /* ya detenido */
    }
    const cleanup = () => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          /* ya desconectado */
        }
      }
    };
    const timer = setTimeout(
      () => {
        this._cleanup.delete(timer);
        cleanup();
      },
      (dur + 0.2) * 1000,
    );
    this._cleanup.add(timer);
    src.onended = () => {
      clearTimeout(timer);
      this._cleanup.delete(timer);
      cleanup();
    };
    return true;
  }

  _render(recipe, bus, gain = 1, pan = 0) {
    const ctx = this.ctx;
    if (!ctx || !bus || !recipe) return false;
    const when = (Number(ctx.currentTime) || 0) + 0.002;
    const nodes = [];
    let maxEnd = when + 0.05;
    const out = ctx.createGain();
    out.gain.value = Math.max(
      0.0001,
      (Number(gain) || 0) * (Number(recipe.gain) || 1),
    );
    nodes.push(out);
    if (typeof ctx.createStereoPanner === "function" && Math.abs(pan) > 0.001) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      out.connect(p);
      p.connect(bus);
      nodes.push(p);
    } else {
      out.connect(bus);
    }
    const layers = Array.isArray(recipe.layers) ? recipe.layers : [];
    for (const l of layers) {
      if (!l || typeof l !== "object") continue;
      const start = when + Math.max(0, Number(l.delay) || 0);
      const dur = Math.max(0.02, Number(l.dur) || 0.2);
      maxEnd = Math.max(maxEnd, start + dur + 0.08);
      const peak = Math.max(0.0002, Number(l.gain) || 0.5);
      const attack = Math.min(
        dur * 0.45,
        Math.max(0.002, Number(l.attack) || 0.004),
      );
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(peak, start + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      env.connect(out);
      nodes.push(env);
      if (l.kind === "noise") {
        if (!this.noiseBuffer) continue;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const noiseDur = Number(this.noiseBuffer?.duration) || 4;
        const span = Math.max(0.01, noiseDur - dur - 0.05);
        const offset = (this._seq++ * 0.173) % span;
        let node = src;
        nodes.push(src);
        if (l.filter) {
          const f = ctx.createBiquadFilter();
          f.type = l.filter;
          f.frequency.setValueAtTime(clampHz(l.f0 ?? 800), start);
          if (Number.isFinite(Number(l.f1)) && Number(l.f1) !== Number(l.f0))
            f.frequency.exponentialRampToValueAtTime(
              clampHz(l.f1),
              start + dur,
            );
          f.Q.value = Number.isFinite(Number(l.q)) ? Number(l.q) : 0.8;
          src.connect(f);
          node = f;
          nodes.push(f);
        }
        node.connect(env);
        try {
          src.start(start, offset);
          src.stop(start + dur + 0.04);
        } catch {
          /* nodo inválido */
        }
      } else {
        const osc = ctx.createOscillator();
        osc.type = l.wave ?? "sine";
        osc.frequency.setValueAtTime(clampHz(l.f0 ?? 440), start);
        if (Number.isFinite(Number(l.f1)) && Number(l.f1) !== Number(l.f0))
          osc.frequency.exponentialRampToValueAtTime(
            clampHz(l.f1),
            start + dur,
          );
        osc.connect(env);
        nodes.push(osc);
        try {
          osc.start(start);
          osc.stop(start + dur + 0.04);
        } catch {
          /* nodo inválido */
        }
      }
    }
    // Desconecta la voz al terminar para que el grafo no crezca sin límite.
    const delayMs = Math.max(
      40,
      (maxEnd - (Number(ctx.currentTime) || 0) + 0.05) * 1000,
    );
    const timer = setTimeout(() => {
      this._cleanup.delete(timer);
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          /* ya desconectado */
        }
      }
    }, delayMs);
    if (typeof timer === "object" && timer?.unref) timer.unref();
    this._cleanup.add(timer);
    return true;
  }

  /**
   * Avanza ambiente, programadores de sonidos y música reactiva. `state`:
   * { active, dead, layer, night, underwater, listening, health, mobs }
   */
  update(dt, state = {}) {
    const d = clamp(Number(dt) || 0, 0, 0.25);
    const active = !!state?.active && !state?.dead;
    try {
      this.ambience?.snap?.(
        ambienceTargets({ ...(state || {}), active }),
        d,
        1.5,
      );
    } catch {
      /* mezcla ambiente opcional */
    }
    const mix = this.ambience?.values || {
      wind: 0,
      water: 0,
      hum: 0,
      pulse: 0,
      birds: 0,
      drip: 0,
    };
    if (!this.ready || !this.ctx) {
      // Sin AudioContext aún: la lógica pura no necesita renderizar.
      return;
    }
    const pref = `${this._volume()}|${this.settings?.get?.("music") ? 1 : 0}`;
    if (pref !== this._pref) this.applySettings();

    this._ambAcc += d;
    if (this._ambAcc >= 0.08 && this.voices) {
      this._ambAcc = 0;
      try {
        const now = this.ctx.currentTime;
        const set = (param, value) => {
          if (param?.setTargetAtTime)
            param.setTargetAtTime(Math.max(0, Number(value) || 0), now, 0.12);
        };
        set(this.voices?.wind?.gain?.gain, (mix.wind || 0) * 0.5);
        set(this.voices?.water?.gain?.gain, (mix.water || 0) * 0.45);
        set(this.voices?.hum?.gain?.gain, (mix.hum || 0) * 0.11);
        set(this.voices?.pulse?.gain?.gain, (mix.pulse || 0) * 0.18);
        const layer = Object.hasOwn(LAYER_HUM, state?.layer)
          ? state.layer
          : "altos";
        if (layer !== this._layer) {
          this._layer = layer;
          const hum = LAYER_HUM[layer] ?? LAYER_HUM.altos;
          set(this.voices?.hum?.a?.frequency, hum);
          set(this.voices?.hum?.b?.frequency, hum * 1.5);
          set(this.voices?.pulse?.osc?.frequency, hum * 0.75);
          set(
            this.voices?.pulse?.lfo?.frequency,
            LAYER_PULSE_RATE[layer] ?? LAYER_PULSE_RATE.altos,
          );
        }
      } catch {
        /* sin actualización de ambiente */
      }
    }

    let running = false;
    try {
      running = this.ctx.state === "running";
    } catch {
      running = false;
    }
    if (active && running) {
      this._timers.birds -= d;
      this._timers.drip -= d;
      this._timers.vocal -= d;
      if (this._timers.birds <= 0 && (mix.birds || 0) > 0.05 && this.ambBus) {
        this._timers.birds = 2 + ((this._seq * 19) % 25) / 10;
        const call =
          Array.isArray(BIRD_CALLS) && BIRD_CALLS.length
            ? BIRD_CALLS[this._seq % BIRD_CALLS.length]
            : null;
        const pan = (((this._seq * 7) % 11) / 5 - 1) * 0.65;
        if (call) this._render(call, this.ambBus, (mix.birds || 0) * 0.62, pan);
      }
      if (this._timers.drip <= 0 && (mix.drip || 0) > 0.05 && this.ambBus) {
        this._timers.drip = 0.8 + ((this._seq * 13) % 19) / 10;
        const pan = (((this._seq * 5) % 9) / 4 - 1) * 0.7;
        if (DRIP_RECIPE)
          this._render(DRIP_RECIPE, this.ambBus, (mix.drip || 0) * 0.42, pan);
      }
      if (this._timers.vocal <= 0) {
        this._timers.vocal = 3.6 + ((this._seq * 29) % 31) / 10;
        if (Array.isArray(state?.mobs) && state.mobs.length) {
          try {
            const mob = pickVocalMob(state.mobs, this.listener, this._seq, 18);
            if (mob?.typeId) this.playMob(mob.typeId, "call", mob.pos, 0.8);
          } catch {
            /* vocal opcional */
          }
        }
      }
    }

    const danger =
      active &&
      Number.isFinite(Number(state?.health)) &&
      Number(state.health) <= 6;
    let cues = [];
    try {
      cues =
        this.music?.update?.(d, {
          enabled: !!this.settings?.get?.("music"),
          active,
          alive: !state?.dead,
          layer: state?.layer,
          night: !!state?.night,
          danger,
        }) || [];
    } catch {
      cues = [];
    }
    if (Array.isArray(cues)) {
      for (const cue of cues) {
        try {
          if (cue?.recipe) this._render(cue.recipe, this.musicBus, 1, 0);
        } catch (err) {
          console.warn(
            "No se pudo reproducir el motivo musical:",
            cue?.name,
            err,
          );
        }
      }
    }
  }

  /** Reinicia mezcla, enfriamientos y avisos al cambiar de mundo. */
  reset() {
    this.ambience.reset();
    this.music = new MusicDirector();
    this._last.clear();
    this._timers = { birds: 1.6, drip: 0.8, vocal: 3.4 };
    this._layer = null;
    this._ambAcc = 0;
    for (const timer of this._cleanup) clearTimeout(timer);
    this._cleanup.clear();
    if (this.ready && this.ctx && this.voices) {
      const now = this.ctx.currentTime;
      const v = this.voices;
      v.wind.gain.gain.setTargetAtTime(0, now, 0.08);
      v.water.gain.gain.setTargetAtTime(0, now, 0.08);
      v.hum.gain.gain.setTargetAtTime(0, now, 0.08);
      v.pulse.gain.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  dispose() {
    for (const timer of this._cleanup) clearTimeout(timer);
    this._cleanup.clear();
    if (this._unlockHandler && typeof window !== "undefined") {
      try {
        window.removeEventListener("pointerdown", this._unlockHandler, {
          capture: true,
        });
        window.removeEventListener("keydown", this._unlockHandler, {
          capture: true,
        });
        window.removeEventListener("touchstart", this._unlockHandler, {
          capture: true,
        });
      } catch {
        /* sin window */
      }
    }
    this._unlockHandler = null;
    this.ready = false;
    try {
      this.ctx?.close?.();
    } catch {
      /* ya cerrado */
    }
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.ambBus = null;
    this.musicBus = null;
    this.comp = null;
    this.noiseBuffer = null;
    this.voices = null;
  }
}
