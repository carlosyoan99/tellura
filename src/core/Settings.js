// Ajustes persistentes en localStorage
const KEY = "tellura.settings";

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
};

export class Settings {
  constructor() {
    this.data = { ...DEFAULTS };
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) Object.assign(this.data, JSON.parse(raw));
    } catch {
      /* ignorar */
    }
  }

  get(key) {
    return this.data[key];
  }

  set(key, value) {
    this.data[key] = value;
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
