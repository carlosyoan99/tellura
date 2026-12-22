// HUD y pantallas (mundos, carga, menú, pausa, muerte), todo en DOM.
import { getItem } from "../items/ItemRegistry.js";
import { slotEl } from "./slotView.js";
import { biomes } from "../world/biomes.js";
import { layerAt, LATIDO_MODES } from "../config.js";
import { MAX_AIR } from "../survival/Survival.js";
import { nextOnboardingStep } from "../story/onboarding.js";

const $ = (id) => document.getElementById(id);

// Iconos de 9×9 dibujados por código (sin archivos externos).
const HEART = [
  ".XXX.XXX.",
  "XHRRXRRRX",
  "XRRRRRRRX",
  "XRRRRRRRX",
  ".XRRRRRX.",
  "..XRRRX..",
  "...XRX...",
  "....X....",
];
const MEAT = [
  ".....XXX.",
  "....XHBBX",
  "...XBBBBX",
  "..XBBBBX.",
  ".XBBBBX..",
  "XBBBBX...",
  "XWBBX....",
  ".XWX.....",
];
const BUBBLE = [
  "..XXXX...",
  ".XHHBBX..",
  "XHBBBBBX.",
  "XHBBBBBX.",
  "XBBBBBBX.",
  "XBBBBBBX.",
  ".XBBBBX..",
  "..XXXX...",
];

function iconURL(rows, colors) {
  const c = document.createElement("canvas");
  c.width = 9;
  c.height = rows.length;
  const ctx = c.getContext("2d");
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (colors[ch]) {
        ctx.fillStyle = colors[ch];
        ctx.fillRect(x, y, 1, 1);
      }
    }),
  );
  return `url(${c.toDataURL()})`;
}

export class Hud {
  constructor(game) {
    this.game = game;
    this.overlay = $("overlay");
    this.sub = $("ov-sub");
    this.bar = $("ov-bar");
    this.btn = $("ov-btn");
    this.btnSave = $("ov-save");
    this.btnNew = $("ov-new");
    this.btnQuit = $("ov-quit");
    this.debug = $("debug");
    this.toastEl = $("toast");
    this.hotbar = $("hotbar");
    this.form = $("create");
    this.worlds = $("worlds");
    this.worldsEmpty = $("worlds-empty");
    this.menuTabs = $("menu-tabs");
    this.tabButtons = Array.from(document.querySelectorAll("button[data-tab]"));
    this.tabPanels = Array.from(document.querySelectorAll("[data-tab-panel]"));
    this.optName = $("opt-name");
    this.optSeed = $("opt-seed");
    this.optHeight = $("opt-height");
    this.optLatido = $("opt-latido");
    this.stats = $("stats");
    this.hearts = $("hearts");
    this.hunger = $("hunger");
    this.air = $("air");
    this.compass = $("compass");
    this._compassText = "";
    this.pulseEl = $("pulse");
    this._pulseText = "";
    this.veinEl = $("vein-health");
    this._veinText = "";
    this.listenEl = $("listen");
    this.listenVignette = $("listen-vignette");
    this.optListenToggle = $("opt-listen-toggle");
    this._listenKey = "";
    this.objectiveEl = null;
    this._objectiveKey = "";
    this._objectiveTimer = 0;
    this.optVolume = $("opt-volume");
    this.optVolumeVal = $("opt-volume-val");
    this.optMusic = $("opt-music");
    this.optRenderDistance = $("opt-render-distance");
    this.optRenderDistanceVal = $("opt-render-distance-val");
    this.optFps = $("opt-fps");
    this.btnExportWorld = $("btn-export-world");
    this.btnImportWorld = $("btn-import-world");
    this.importWorldFile = $("import-world-file");
    this.optReducedMotion = $("opt-reduced-motion");
    this.optPhotosensitive = $("opt-photosensitive");
    this.optSubtitles = $("opt-subtitles");
    this.optUiScale = $("opt-ui-scale");
    this.optColorblind = $("opt-colorblind");
    this.bindListen = $("bind-listen");
    this.bindJournal = $("bind-journal");
    this.bindInv = $("bind-inv");
    this.bindPhoto = $("bind-photo");
    this.bindDebug = $("bind-debug");
    this.bindFullscreen = $("bind-fullscreen");
    this.bindCreative = $("bind-creative");
    this.bindFly = $("bind-fly");
    this.bindHostiles = $("bind-hostiles");
    this.bindFastBreak = $("bind-fastBreak");
    this.bindSurface = $("bind-surface");
    this.bindTime = $("bind-time");
    this.bindHint = $("bind-hint");
    if (this.optVolume) {
      const raw = Number(this.game.settings.get("volume"));
      const pct = Math.round(
        Math.max(0, Math.min(1, Number.isFinite(raw) ? raw : 0.7)) * 100,
      );
      this.optVolume.value = String(pct);
      if (this.optVolumeVal) this.optVolumeVal.textContent = `${pct} %`;
      this.optVolume.addEventListener("input", () => {
        const p = Math.max(0, Math.min(100, Number(this.optVolume.value) || 0));
        this.game.settings.set("volume", p / 100);
        if (this.optVolumeVal) this.optVolumeVal.textContent = `${p} %`;
        this.game.audio?.applySettings();
      });
    }
    if (this.optMusic) {
      this.optMusic.checked = !!this.game.settings.get("music");
      this.optMusic.addEventListener("change", () => {
        this.game.settings.set("music", this.optMusic.checked);
        this.game.audio?.applySettings();
        this.game.hud.toast(
          this.optMusic.checked
            ? "Música reactiva activada"
            : "Música reactiva silenciada",
        );
      });
    }
    if (this.optListenToggle) {
      this.optListenToggle.checked = !!this.game.settings.get("listenToggle");
      this.optListenToggle.addEventListener("change", () => {
        this.game.settings.set("listenToggle", this.optListenToggle.checked);
        this.game.hud.toast(
          this.optListenToggle.checked
            ? "Escuchar: pulsar Q para alternar"
            : "Escuchar: mantener Q",
        );
      });
    }
    if (this.optRenderDistance) {
      const rd = Math.max(2, Math.min(12, Number(this.game.settings.get("renderDistance")) || 6));
      this.optRenderDistance.value = String(rd);
      if (this.optRenderDistanceVal) this.optRenderDistanceVal.textContent = `${rd} chunks`;
      this.optRenderDistance.addEventListener("input", () => {
        const v = Math.max(2, Math.min(12, Number(this.optRenderDistance.value) || 6));
        this.game.settings.set("renderDistance", v);
        if (this.optRenderDistanceVal) this.optRenderDistanceVal.textContent = `${v} chunks`;
      });
    }
    if (this.optFps) {
      this.optFps.checked = !!this.game.settings.get("showFps");
      this.optFps.addEventListener("change", () => {
        this.game.settings.set("showFps", this.optFps.checked);
      });
    }
    if (this.btnExportWorld) {
      this.btnExportWorld.addEventListener("click", () =>
        this.game.exportCurrentWorld?.(),
      );
    }
    if (this.btnImportWorld && this.importWorldFile) {
      this.btnImportWorld.addEventListener("click", () =>
        this.importWorldFile.click(),
      );
      this.importWorldFile.addEventListener("change", async () => {
        const file = this.importWorldFile.files?.[0];
        if (file) await this.game.importWorldFile?.(file);
        this.importWorldFile.value = "";
      });
    }
    this._bindAccessibility();
    this.hurtEl = $("hurt");
    this.deathMsg = "";
    this._toastTimer = 0;
    this._debugTimer = 0;
    this._statsKey = "";

    const root = $("hud").style;
    root.setProperty(
      "--heart",
      iconURL(HEART, { X: "#3a0d0d", R: "#d83a3a", H: "#ff9a9a" }),
    );
    root.setProperty(
      "--heart-empty",
      iconURL(HEART, { X: "#3a0d0d", R: "#2a1414", H: "#2a1414" }),
    );
    root.setProperty(
      "--meat",
      iconURL(MEAT, { X: "#3b2410", B: "#c9803a", H: "#e8b06a", W: "#efe6d0" }),
    );
    root.setProperty(
      "--meat-empty",
      iconURL(MEAT, { X: "#3b2410", B: "#2a2118", H: "#2a2118", W: "#4a4438" }),
    );
    root.setProperty(
      "--bubble",
      iconURL(BUBBLE, { X: "#1c3a5c", B: "#4aa8e8", H: "#bfe6ff" }),
    );

    this.form.addEventListener("submit", (e) => {
      e.preventDefault();
      game.createWorld({
        name: this.optName.value,
        seed: this.optSeed.value.trim(),
        height: Number(this.optHeight.value),
        latido: this.optLatido.value,
      });
    });
    this.btn.addEventListener("click", () => game.primaryAction());
    this.btnSave.addEventListener("click", () => game.saveWorld(true));
    this.btnNew.addEventListener("click", () => game.exitToMenu());
    if (this.btnQuit) {
      this.btnQuit.addEventListener("click", async () => {
        try {
          await game.saveWorld?.();
        } catch {}
        if (game.storage?.exitApp) {
          try {
            await game.storage.exitApp();
          } catch {}
          return;
        }
        // Web: intenta cerrar la pestaña; si no, vuelve al menú.
        try {
          window.close();
        } catch {}
        if (!window.closed) game.exitToMenu?.();
      });
    }
    this.overlay.addEventListener("click", (e) => {
      if (
        !this.btn.hidden &&
        e.target === this.overlay &&
        game.state !== "dead"
      )
        game.primaryAction();
    });
    this._activeTab = "worlds";
    for (const btn of this.tabButtons)
      btn.addEventListener("click", () => this.showTab(btn.dataset.tab));
    this.showTab("worlds");

    this.updateHotbar(false);
  }

  showTab(name) {
    this._activeTab = name;
    for (const btn of this.tabButtons) {
      const on = btn.dataset.tab === name;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    }
    for (const panel of this.tabPanels) {
      const on = panel.dataset.tabPanel === name;
      panel.hidden = !on;
    }
  }

  setLoading(text, fraction = null) {
    this.sub.textContent = text;
    this.bar.style.display = fraction === null ? "none" : "";
    if (fraction !== null)
      this.bar.firstElementChild.style.width = `${Math.round(fraction * 100)}%`;
    for (const el of [this.btn, this.btnSave, this.btnNew, this.btnQuit].filter(
      Boolean,
    ))
      el.hidden = true;
    const mainActions = this.btn.closest(".menu-actions-main");
    if (mainActions) mainActions.hidden = true;
    if (this.menuTabs) this.menuTabs.hidden = true;
    for (const panel of this.tabPanels ?? []) panel.hidden = true;
    this.overlay.classList.remove("hide");
  }

  /** Rellena el formulario de nuevo mundo con las últimas elecciones. */
  showCreate(prefill = {}) {
    const s = this.game.settings;
    this.optName.value = "";
    this.optSeed.value = prefill.seed ?? "";
    this.optHeight.value = String(prefill.height ?? s.get("worldHeight"));
    this.optLatido.value = prefill.latido ?? s.get("latido");
  }

  /** Lista de mundos guardados con Jugar y Borrar (con confirmación). */
  showWorlds(list, canSave, where = null) {
    this.worlds.replaceChildren();
    if (!canSave) {
      const n = document.createElement("p");
      n.className = "note";
      n.textContent =
        "Este navegador no permite guardar mundos: la partida se perderá al cerrar.";
      this.worlds.append(n);
    }
    for (const w of list) {
      const row = document.createElement("div");
      row.className = "world";
      const info = document.createElement("div");
      info.className = "winfo";
      const name = document.createElement("b");
      name.textContent = w.name;
      const meta = document.createElement("span");
      const when = new Date(w.updatedAt).toLocaleString("es", {
        dateStyle: "medium",
        timeStyle: "short",
      });
      meta.textContent = `Altura ${w.height} · ${LATIDO_MODES[w.latido] ?? "Explorador"} · ${when}`;
      info.append(name, meta);
      const play = document.createElement("button");
      play.textContent = "Jugar";
      play.addEventListener("click", () => this.game.loadWorld(w.id));
      const del = document.createElement("button");
      del.className = "ghost";
      del.textContent = "Borrar";
      let armed = 0;
      del.addEventListener("click", () => {
        if (armed) {
          clearTimeout(armed);
          this.game.deleteWorld(w.id);
          return;
        }
        del.textContent = "¿Seguro?";
        armed = setTimeout(() => {
          armed = 0;
          del.textContent = "Borrar";
        }, 3000);
      });
      row.append(info, play, del);
      this.worlds.append(row);
    }
    if (where) {
      const n = document.createElement("p");
      n.className = "note where";
      n.textContent = `Mundos guardados en: ${where}`;
      this.worlds.append(n);
    }
    this.worlds.hidden = false;
    if (this.worldsEmpty)
      this.worldsEmpty.hidden = this.worlds.childElementCount > 0;
  }

  showDeath(message) {
    this.deathMsg = message;
  }

  /** Muestra u oculta el overlay según el estado del juego. */
  sync() {
    const s = this.game.state;
    if (s === "playing" || s === "inventory" || s === "journal") {
      this.overlay.classList.add("hide");
      return;
    }
    this.overlay.classList.remove("hide");
    const canSave = !!this.game.storage;
    const inCreate = s === "create";
    const inMenu = s === "menu" || s === "paused" || s === "dead";

    // Pestañas disponibles según contexto.
    const allow = {
      worlds: inCreate,
      create: inCreate,
      settings: true,
      help: true,
      about: inCreate || s === "menu" || s === "paused",
      credits: inCreate || s === "menu" || s === "paused",
    };
    if (this.menuTabs) this.menuTabs.hidden = false;
    for (const btn of this.tabButtons) {
      const ok = !!allow[btn.dataset.tab];
      btn.hidden = !ok;
    }
    if (!allow[this._activeTab]) {
      this.showTab(inCreate ? "worlds" : "settings");
    } else {
      this.showTab(this._activeTab);
    }

    this.form.hidden = !inCreate;
    if (this.worldsEmpty)
      this.worldsEmpty.hidden = !inCreate || this.worlds.childElementCount > 0;

    if (inCreate) {
      this.sub.textContent = "Elige un mundo o crea uno nuevo";
      this.bar.style.display = "none";
      this.btn.hidden = this.btnSave.hidden = this.btnNew.hidden = true;
      if (this.btnQuit) this.btnQuit.hidden = false;
    } else if (s === "dead") {
      this.sub.textContent = this.deathMsg || "Has muerto.";
      this.btn.textContent = "Reaparecer";
      this.bar.style.display = "none";
      this.btn.hidden = false;
      this.btnSave.hidden = this.btnNew.hidden = true;
      if (this.btnQuit) this.btnQuit.hidden = false;
    } else if (s === "menu" || s === "paused") {
      this.sub.textContent =
        s === "menu"
          ? "Mundo listo. Haz clic para jugar."
          : "Pausa — el mundo sigue latiendo.";
      this.btn.textContent = s === "menu" ? "Jugar" : "Continuar";
      this.bar.style.display = "none";
      this.btn.hidden = false;
      this.btnSave.hidden = !(s === "paused" && canSave);
      this.btnNew.hidden = false;
      if (this.btnQuit) this.btnQuit.hidden = false;
    }
    const mainActions = this.btn.closest(".menu-actions-main");
    if (mainActions) {
      mainActions.hidden =
        this.btn.hidden && this.btnSave.hidden && this.btnNew.hidden;
    }
  }

  _bindAccessibility() {
    const s = this.game.settings;
    const apply = () => {
      document.body.classList.toggle(
        "reduced-motion",
        !!s.get("reducedMotion"),
      );
      document.body.classList.toggle(
        "photosensitive",
        !!s.get("photosensitive"),
      );
      document.body.classList.toggle("subtitles-on", !!s.get("subtitles"));
      document.documentElement.style.setProperty(
        "--ui-scale",
        String(s.get("uiScale") || 1),
      );
      const cb = s.get("colorblind") || "none";
      document.body.dataset.colorblind = cb;
    };
    if (this.optReducedMotion) {
      this.optReducedMotion.checked = !!s.get("reducedMotion");
      this.optReducedMotion.addEventListener("change", () => {
        s.set("reducedMotion", this.optReducedMotion.checked);
        apply();
      });
    }
    if (this.optPhotosensitive) {
      this.optPhotosensitive.checked = !!s.get("photosensitive");
      this.optPhotosensitive.addEventListener("change", () => {
        s.set("photosensitive", this.optPhotosensitive.checked);
        apply();
      });
    }
    if (this.optSubtitles) {
      this.optSubtitles.checked = !!s.get("subtitles");
      this.optSubtitles.addEventListener("change", () => {
        s.set("subtitles", this.optSubtitles.checked);
        apply();
      });
    }
    if (this.optUiScale) {
      this.optUiScale.value = String(Math.round((s.get("uiScale") || 1) * 100));
      this.optUiScale.addEventListener("input", () => {
        s.set("uiScale", Number(this.optUiScale.value) / 100);
        apply();
      });
    }
    if (this.optColorblind) {
      this.optColorblind.value = s.get("colorblind") || "none";
      this.optColorblind.addEventListener("change", () => {
        s.set("colorblind", this.optColorblind.value);
        apply();
      });
    }
    this._bindKeyRemap();
    apply();
  }

  _bindKeyRemap() {
    const s = this.game.settings;
    const pretty = (code) =>
      String(code || "")
        .replace("Key", "")
        .replace("Digit", "");
    const refresh = () => {
      const kb = s.get("keybinds") || {};
      const set = (el, label, key, def) => {
        if (el) el.textContent = `${label}: ${pretty(kb[key] || def)}`;
      };
      set(this.bindListen, "Escuchar", "listen", "KeyQ");
      set(this.bindJournal, "Diario", "journal", "KeyJ");
      set(this.bindInv, "Inventario", "inventory", "KeyE");
      set(this.bindPhoto, "Foto", "photo", "F2");
      set(this.bindDebug, "FPS", "debug", "F3");
      set(this.bindFullscreen, "Pantalla", "fullscreen", "F11");
      set(this.bindCreative, "Creativo", "creative", "KeyG");
      set(this.bindFly, "Volar", "fly", "KeyF");
      set(this.bindHostiles, "Hostiles", "hostiles", "KeyH");
      set(this.bindFastBreak, "Rotura", "fastBreak", "KeyB");
      set(this.bindSurface, "Superficie", "surface", "KeyR");
      set(this.bindTime, "Hora", "time", "KeyT");
    };
    const capture = (action) => {
      if (this.bindHint)
        this.bindHint.textContent = "Pulsa una tecla (Esc cancela)...";
      const onKey = (e) => {
        e.preventDefault();
        window.removeEventListener("keydown", onKey, true);
        if (e.code === "Escape") {
          if (this.bindHint) this.bindHint.textContent = "";
          return;
        }
        const kb = { ...(s.get("keybinds") || {}) };
        kb[action] = e.code;
        s.set("keybinds", kb);
        if (this.bindHint) this.bindHint.textContent = "";
        refresh();
      };
      window.addEventListener("keydown", onKey, true);
    };
    const bind = (el, action) =>
      el?.addEventListener("click", () => capture(action));
    bind(this.bindListen, "listen");
    bind(this.bindJournal, "journal");
    bind(this.bindInv, "inventory");
    bind(this.bindPhoto, "photo");
    bind(this.bindDebug, "debug");
    bind(this.bindFullscreen, "fullscreen");
    bind(this.bindCreative, "creative");
    bind(this.bindFly, "fly");
    bind(this.bindHostiles, "hostiles");
    bind(this.bindFastBreak, "fastBreak");
    bind(this.bindSurface, "surface");
    bind(this.bindTime, "time");
    refresh();
  }

  subtitleAudio(text) {
    if (!this.game.settings?.get("subtitles")) return;
    let el = document.getElementById("subtitle");
    if (!el) {
      el = document.createElement("div");
      el.id = "subtitle";
      document.body.appendChild(el);
    }
    el.textContent = text || "";
    el.classList.toggle("show", !!text);
    clearTimeout(this._subtitleTimer);
    this._subtitleTimer = setTimeout(() => el.classList.remove("show"), 1200);
  }

  toast(text) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add("on");
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(
      () => this.toastEl.classList.remove("on"),
      1600,
    );
    // Subtítulos (accesibilidad): espejo del mensaje en pantalla.
    if (this.game.settings?.get("subtitles")) {
      this.subtitleAudio(String(text || ""));
      clearTimeout(this._subtitleTimer);
      this._subtitleTimer = setTimeout(() => {
        const el = document.getElementById("subtitle");
        el?.classList.remove("show");
      }, 1800);
    }
  }

  hurt() {
    this.hurtEl.classList.add("on");
    clearTimeout(this._hurtTimer);
    this._hurtTimer = setTimeout(() => this.hurtEl.classList.remove("on"), 120);
  }

  updateHotbar(showToast = true) {
    const it = this.game.interaction;
    const inv = this.game.inventory;
    this.hotbar.replaceChildren(
      ...Array.from({ length: 9 }, (_, i) =>
        slotEl(inv.slots[i], { selected: i === it.slot, label: i + 1 }),
      ),
    );
    const s = inv.slots[it.slot];
    if (showToast && s && this.game.state === "playing")
      this.toast(getItem(s.id)?.name ?? s.id);
  }

  /** Estado de Escuchar (Q): viñeta, etiqueta y cuenta atrás de reposo. */
  setListen(m) {
    const active = !!m?.active;
    const cd = !active ? Math.ceil(m?.cooldown ?? 0) : 0;
    const rem = active ? Math.ceil(m?.remaining ?? 0) : 0;
    const key = active ? `a${rem}` : cd > 0 ? `c${cd}` : "";
    if (key === this._listenKey) return;
    this._listenKey = key;
    this.listenVignette?.classList.toggle("on", active);
    if (!this.listenEl) return;
    if (active) {
      this.listenEl.hidden = false;
      this.listenEl.textContent = `Escuchando · ${rem} s`;
    } else if (cd > 0) {
      this.listenEl.hidden = false;
      this.listenEl.textContent = `Eco en reposo · ${cd} s`;
    } else this.listenEl.hidden = true;
  }

  /** Salud de la veta apuntada ("" la oculta). */
  setVeinHealth(text) {
    if (!this.veinEl) return;
    const t = text ?? "";
    if (t === this._veinText && this.veinEl.hidden === !t) return;
    this._veinText = t;
    this.veinEl.hidden = !t;
    if (t) this.veinEl.textContent = t;
  }

  /** Etiqueta del Pulso de la capa ("" la oculta). */
  setPulse(text) {
    if (!this.pulseEl) return;
    const t = text ?? "";
    if (t === this._pulseText && this.pulseEl.hidden === !t) return;
    this._pulseText = t;
    this.pulseEl.hidden = !t;
    if (t) this.pulseEl.textContent = t;
  }

  /** Línea de la brújula de veta (null la oculta). */
  setCompass(text) {
    if (!this.compass) return;
    if (!text) {
      if (!this.compass.hidden) this.compass.hidden = true;
      this._compassText = "";
      return;
    }
    if (text === this._compassText && !this.compass.hidden) return;
    this._compassText = text;
    this.compass.hidden = false;
    this.compass.textContent = text;
  }

  /** Corazones, hambre y burbujas de aire (solo se redibuja si cambian). */
  updateStats() {
    const g = this.game,
      sv = g.survival;
    const creative = g.interaction.creative;
    const air = Math.ceil(sv.air);
    const key = `${sv.health}|${sv.food}|${air}|${creative}|${g.state}`;
    if (key === this._statsKey) return;
    this._statsKey = key;
    const visible = !creative && g.state !== "create" && g.state !== "loading";
    this.stats.hidden = !visible;
    this.air.hidden = !visible || sv.air >= MAX_AIR;
    this.stats.classList.toggle("low", visible && sv.health <= 6);
    if (!visible) return;
    const icons = (value, full, empty) =>
      Array.from({ length: 10 }, (_, i) => {
        const v = value - i * 2;
        const el = document.createElement("span");
        el.className = "ic";
        el.style.backgroundImage = `var(${empty})`;
        const f = document.createElement("i");
        f.style.backgroundImage = `var(${full})`;
        f.style.width = v >= 2 ? "100%" : v === 1 ? "50%" : "0";
        el.append(f);
        return el;
      });
    this.hearts.replaceChildren(
      ...icons(sv.health, "--heart", "--heart-empty"),
    );
    this.hunger.replaceChildren(...icons(sv.food, "--meat", "--meat-empty"));
    this.air.replaceChildren(
      ...Array.from({ length: Math.max(0, air) }, () => {
        const el = document.createElement("span");
        el.className = "ic bubble";
        return el;
      }),
    );
  }

  /** Objetivo diegético breve (onboarding), discreto y contextual. */
  updateObjective(dt = 0) {
    this._objectiveTimer = (this._objectiveTimer ?? 0) - dt;
    if (this._objectiveTimer > 0) return;
    this._objectiveTimer = 0.5;
    const g = this.game;
    const show =
      g?.story &&
      (g.state === "playing" ||
        g.state === "pause" ||
        g.state === "inventory" ||
        g.state === "journal");
    if (!this.objectiveEl) {
      this.objectiveEl = document.getElementById("objective");
      if (!this.objectiveEl) {
        this.objectiveEl = document.createElement("div");
        this.objectiveEl.id = "objective";
        this.objectiveEl.className = "objective";
        document.getElementById("hud")?.appendChild(this.objectiveEl);
      }
    }
    if (!show) {
      this.objectiveEl.hidden = true;
      this._objectiveKey = "";
      return;
    }
    const step = nextOnboardingStep(g.story);
    if (!step) {
      this.objectiveEl.hidden = true;
      this._objectiveKey = "";
      return;
    }
    const key = `${g.state}|${step.id}`;
    if (key === this._objectiveKey) return;
    this._objectiveKey = key;
    this.objectiveEl.hidden = false;
    this.objectiveEl.textContent = step.text;
  }

  update(dt) {
    this.updateStats();
    this.updateObjective(dt);
    if (!this.game.settings.get("showFps")) {
      this.debug.hidden = true;
      return;
    }
    this._debugTimer -= dt;
    if (this._debugTimer > 0) return;
    this._debugTimer = 0.2;
    const g = this.game,
      p = g.player,
      w = g.world,
      sv = g.survival;
    const bx = Math.floor(p.pos.x),
      by = Math.floor(p.pos.y),
      bz = Math.floor(p.pos.z);
    const biome = biomes[w.getBiome(bx, bz)]?.name ?? w.getBiome(bx, bz);
    const light = w.getLight(bx, by, bz);
    const layer = layerAt(by).name;
    const ec = g.entities.counts({ x: p.pos.x, z: p.pos.z });
    this.debug.hidden = false;
    this.debug.textContent =
      `Tellura  ${g.fps.toFixed(0)} FPS\n` +
      `XYZ ${p.pos.x.toFixed(1)} ${p.pos.y.toFixed(1)} ${p.pos.z.toFixed(1)}\n` +
      `Chunk ${bx >> 4},${bz >> 4}  Bioma ${biome}\n` +
      `Luz cielo ${light >> 4}  bloque ${light & 15}\n` +
      `Vida ${sv.health}  Hambre ${sv.food}  Sat ${sv.saturation.toFixed(1)}  Aire ${sv.air.toFixed(1)}\n` +
      `Capa ${layer}  Altura mundo ${w.height}  Latido ${w.latido}\n` +
      `Chunks ${g.chunks.loadedCount()} (mallados ${g.chunks.meshedCount()})  RD ${g.settings.get("renderDistance")}  Sin guardar ${w.dirtySave.size}\n` +
      `Criaturas ${ec.passive} pacíficas / ${ec.hostile} hostiles${g.settings.get("hostiles") ? "" : " (desactivadas)"}  Objetos ${ec.items}\n` +
      `Semilla ${g.seed}  ${p.flying ? "VUELO " : ""}${g.interaction.creative ? "CREATIVO " : ""}${g.interaction.fastBreak ? "rotura rápida" : "rotura normal"}`;
  }
}
