// Ajustes persistentes en localStorage (datos no confiables: se validan y acotan).
const KEY = "tellura.settings";
const WORLD_HEIGHTS = new Set([128, 192, 256]);
const LATIDOS = new Set(["explorador", "prospector"]);

const COLORBLIND = new Set([
  "none",
  "protanopia",
  "deuteranopia",
  "tritanopia",
]);

const DEFAULTS = {
  renderDistance: 6,
  fov: 72,
  sensitivity: 0.0022,
  volume: 0.7,
  music: true,
  antialias: true,
  shadows: true,
  smoothLighting: true,
  showFps: false,
  listenToggle: false,
  worldHeight: 192,
  latido: "explorador",
  hostiles: true,
  // Accesibilidad
  reducedMotion: false,
  photosensitive: false,
  subtitles: true,
  uiScale: 1,
  colorblind: "none",
  keybinds: {
    listen: "KeyQ",
    journal: "KeyJ",
    inventory: "KeyE",
  },
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const bool = (v, fallback) => (typeof v === "boolean" ? v : fallback);

export function sanitizeSettings(raw) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const out = { ...DEFAULTS };
  out.renderDistance = Math.round(
    clamp(num(src.renderDistance, DEFAULTS.renderDistance), 2, 10),
  );
  out.fov = Math.round(clamp(num(src.fov, DEFAULTS.fov), 50, 100));
  out.sensitivity = clamp(
    num(src.sensitivity, DEFAULTS.sensitivity),
    0.0005,
    0.01,
  );
  out.volume = clamp(num(src.volume, DEFAULTS.volume), 0, 1);
  out.music = bool(src.music, DEFAULTS.music);
  out.antialias = bool(src.antialias, DEFAULTS.antialias);
  out.shadows = bool(src.shadows, DEFAULTS.shadows);
  out.smoothLighting = bool(src.smoothLighting, DEFAULTS.smoothLighting);
  out.showFps = bool(src.showFps, DEFAULTS.showFps);
  out.listenToggle = bool(src.listenToggle, DEFAULTS.listenToggle);
  const h = Math.round(num(src.worldHeight, DEFAULTS.worldHeight));
  out.worldHeight = WORLD_HEIGHTS.has(h) ? h : DEFAULTS.worldHeight;
  out.latido = LATIDOS.has(src.latido) ? src.latido : DEFAULTS.latido;
  out.hostiles = bool(src.hostiles, DEFAULTS.hostiles);
  out.reducedMotion = bool(src.reducedMotion, DEFAULTS.reducedMotion);
  out.photosensitive = bool(src.photosensitive, DEFAULTS.photosensitive);
  out.subtitles = bool(src.subtitles, DEFAULTS.subtitles);
  out.uiScale = clamp(num(src.uiScale, DEFAULTS.uiScale), 0.85, 1.3);
  out.colorblind = COLORBLIND.has(src.colorblind)
    ? src.colorblind
    : DEFAULTS.colorblind;
  const kb =
    src.keybinds && typeof src.keybinds === "object" ? src.keybinds : {};
  out.keybinds = {
    listen:
      typeof kb.listen === "string" && kb.listen
        ? kb.listen
        : DEFAULTS.keybinds.listen,
    journal:
      typeof kb.journal === "string" && kb.journal
        ? kb.journal
        : DEFAULTS.keybinds.journal,
    inventory:
      typeof kb.inventory === "string" && kb.inventory
        ? kb.inventory
        : DEFAULTS.keybinds.inventory,
  };
  return out;
}

export class Settings {
  constructor() {
    this.data = { ...DEFAULTS };
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.data = sanitizeSettings(JSON.parse(raw));
    } catch {
      this.data = { ...DEFAULTS };
    }
  }

  get(key) {
    return this.data[key];
  }

  set(key, value) {
    if (!Object.hasOwn(DEFAULTS, key)) return;
    this.data[key] = sanitizeSettings({ ...this.data, [key]: value })[key];
    this.save();
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* cuota llena */
    }
  }
}
