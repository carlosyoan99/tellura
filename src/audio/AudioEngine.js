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
        return false;
      }
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    return true;
  }

  _buildGraph(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this._volume();
    if (ctx.createDynamicsCompressor) {
      this.comp = ctx.createDynamicsCompressor();
      this.comp.threshold.value = -18;
      this.comp.knee.value = 18;
      this.comp.ratio.value = 4;
      this.master.connect(this.comp);
      this.comp.connect(ctx.destination);
    } else {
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
    this.ready = true;
    this.applySettings();
  }

  _makeNoise(ctx, seconds) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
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
    if (!this.ready || !this.ctx) return;
    const now = this.ctx.currentTime;
    const vol = this._volume();
    const musicOn = !!this.settings.get("music");
    this.master.gain.setTargetAtTime(vol, now, 0.03);
    this.musicBus.gain.setTargetAtTime(musicOn ? 0.85 : 0, now, 0.05);
    this._pref = `${vol}|${musicOn ? 1 : 0}`;
  }

  setListener(pos, yaw = 0) {
    this.listener.x = Number(pos?.x) || 0;
    this.listener.y = Number(pos?.y) || 0;
    this.listener.z = Number(pos?.z) || 0;
    this.listener.yaw = Number.isFinite(Number(yaw)) ? Number(yaw) : 0;
  }

  notify(cue) {
    this.music.notify(cue);
  }

  /** Reacciona a un evento del bus: traduce y sintetiza (sin tocar la lógica). */
  handleEvent(evt) {
    if (!evt) return false;
    if (evt.type === "faro_encendido") this.music.notify("faro");
    const hit = soundForEvent(evt);
    if (!hit) return false;
    return this.play(hit.sound, hit.opts);
  }

  /**
   * Reproduce un sonido procedural. `opts.pos` lo hace espacial (ganancia por
   * distancia y paneo según la orientación de Runa).
   */
  play(name, opts = {}) {
    const recipe = getRecipe(name, opts);
    if (!recipe || !this.ctx || !this.ready) return false;
    if (this._volume() <= 0 && opts.bus !== "music") return false;
    let gain = 1;
    let pan = 0;
    if (opts.pos) {
      const mix = spatialMix({
        listener: this.listener,
        source: opts.pos,
        yaw: this.listener.yaw,
      });
      gain = mix.gain;
      pan = mix.pan;
    }
    if (Number.isFinite(Number(opts.gain)))
      gain *= Math.max(0, Number(opts.gain));
    if (gain <= 0.0005) return false;
    const now = this.ctx.currentTime;
    const key = soundKey(name, opts);
    const last = this._last.get(key);
    if (last !== undefined && now - last < cooldownFor(name)) return false;
    this._last.set(key, now);
    this.onPlay?.(name, opts);
    const bus =
      opts.bus === "music"
        ? this.musicBus
        : opts.bus === "ambient"
          ? this.ambBus
          : this.sfxBus;
    try {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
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

  _render(recipe, bus, gain = 1, pan = 0) {
    const ctx = this.ctx;
    const when = ctx.currentTime + 0.002;
    const nodes = [];
    let maxEnd = when + 0.05;
    const out = ctx.createGain();
    out.gain.value = Math.max(0.0001, gain * (recipe.gain ?? 1));
    nodes.push(out);
    if (ctx.createStereoPanner && Math.abs(pan) > 0.001) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      out.connect(p);
      p.connect(bus);
      nodes.push(p);
    } else {
      out.connect(bus);
    }
    for (const l of recipe.layers ?? []) {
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
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const noiseDur = this.noiseBuffer?.duration ?? 4;
        const span = Math.max(0.01, noiseDur - dur - 0.05);
        const offset = (this._seq++ * 0.173) % span;
        let node = src;
        nodes.push(src);
        if (l.filter) {
          const f = ctx.createBiquadFilter();
          f.type = l.filter;
          f.frequency.setValueAtTime(clampHz(l.f0 ?? 800), start);
          if (Number.isFinite(l.f1) && l.f1 !== l.f0)
            f.frequency.exponentialRampToValueAtTime(
              clampHz(l.f1),
              start + dur,
            );
          f.Q.value = Number.isFinite(l.q) ? l.q : 0.8;
          src.connect(f);
          node = f;
          nodes.push(f);
        }
        node.connect(env);
        src.start(start, offset);
        src.stop(start + dur + 0.04);
      } else {
        const osc = ctx.createOscillator();
        osc.type = l.wave ?? "sine";
        osc.frequency.setValueAtTime(clampHz(l.f0 ?? 440), start);
        if (Number.isFinite(l.f1) && l.f1 !== l.f0)
          osc.frequency.exponentialRampToValueAtTime(
            clampHz(l.f1),
            start + dur,
          );
        osc.connect(env);
        nodes.push(osc);
        osc.start(start);
        osc.stop(start + dur + 0.04);
      }
    }
    // Desconecta la voz al terminar para que el grafo no crezca sin límite.
    const delayMs = Math.max(40, (maxEnd - ctx.currentTime + 0.05) * 1000);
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
  }

  /**
   * Avanza ambiente, programadores de sonidos y música reactiva. `state`:
   * { active, dead, layer, night, underwater, listening, health, mobs }
   */
  update(dt, state = {}) {
    const d = clamp(Number(dt) || 0, 0, 0.25);
    const active = !!state.active && !state.dead;
    this.ambience.snap(ambienceTargets({ ...state, active }), d, 1.5);
    const mix = this.ambience.values;
    if (!this.ready) {
      // Sin AudioContext aún: la lógica pura no necesita renderizar.
      return;
    }
    const pref = `${this._volume()}|${this.settings.get("music") ? 1 : 0}`;
    if (pref !== this._pref) this.applySettings();

    this._ambAcc += d;
    if (this._ambAcc >= 0.08) {
      this._ambAcc = 0;
      const now = this.ctx.currentTime;
      const set = (param, value) =>
        param.setTargetAtTime(Math.max(0, value), now, 0.12);
      set(this.voices.wind.gain.gain, mix.wind * 0.5);
      set(this.voices.water.gain.gain, mix.water * 0.45);
      set(this.voices.hum.gain.gain, mix.hum * 0.11);
      set(this.voices.pulse.gain.gain, mix.pulse * 0.18);
      const layer = Object.hasOwn(LAYER_HUM, state.layer)
        ? state.layer
        : "altos";
      if (layer !== this._layer) {
        this._layer = layer;
        const hum = LAYER_HUM[layer] ?? LAYER_HUM.altos;
        set(this.voices.hum.a.frequency, hum);
        set(this.voices.hum.b.frequency, hum * 1.5);
        set(this.voices.pulse.osc.frequency, hum * 0.75);
        set(
          this.voices.pulse.lfo.frequency,
          LAYER_PULSE_RATE[layer] ?? LAYER_PULSE_RATE.altos,
        );
      }
    }

    const running = this.ctx.state === "running";
    if (active && running) {
      this._timers.birds -= d;
      this._timers.drip -= d;
      this._timers.vocal -= d;
      if (this._timers.birds <= 0 && mix.birds > 0.05) {
        this._timers.birds = 2 + ((this._seq * 19) % 25) / 10;
        const call = BIRD_CALLS[this._seq % BIRD_CALLS.length];
        const pan = (((this._seq * 7) % 11) / 5 - 1) * 0.65;
        this._render(call, this.ambBus, mix.birds * 0.62, pan);
      }
      if (this._timers.drip <= 0 && mix.drip > 0.05) {
        this._timers.drip = 0.8 + ((this._seq * 13) % 19) / 10;
        const pan = (((this._seq * 5) % 9) / 4 - 1) * 0.7;
        this._render(DRIP_RECIPE, this.ambBus, mix.drip * 0.42, pan);
      }
      if (this._timers.vocal <= 0) {
        this._timers.vocal = 3.6 + ((this._seq * 29) % 31) / 10;
        if (Array.isArray(state.mobs) && state.mobs.length) {
          const mob = pickVocalMob(state.mobs, this.listener, this._seq, 18);
          if (mob) this.playMob(mob.typeId, "call", mob.pos, 0.8);
        }
      }
    }

    const danger =
      active && Number.isFinite(Number(state.health)) && state.health <= 6;
    const cues = this.music.update(d, {
      enabled: !!this.settings.get("music"),
      active,
      alive: !state.dead,
      layer: state.layer,
      night: !!state.night,
      danger,
    });
    for (const cue of cues) {
      try {
        this._render(cue.recipe, this.musicBus, 1, 0);
      } catch (err) {
        console.warn("No se pudo reproducir el motivo musical:", cue.name, err);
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
      window.removeEventListener("pointerdown", this._unlockHandler, {
        capture: true,
      });
      window.removeEventListener("keydown", this._unlockHandler, {
        capture: true,
      });
      window.removeEventListener("touchstart", this._unlockHandler, {
        capture: true,
      });
    }
    this._unlockHandler = null;
    try {
      this.ctx?.close?.();
    } catch {
      /* ya cerrado */
    }
    this.ctx = null;
    this.ready = false;
  }
}
