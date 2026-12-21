// Constantes globales del juego
export const GAME_NAME = "Tellura";
// Nombre canónico de la protagonista (ver docs/CRONICA.md).
export const PLAYER_NAME = "Runa";
export const CHUNK_SIZE = 16;
export const CHUNK_AREA = CHUNK_SIZE * CHUNK_SIZE;

// Altura del mundo: se elige al crear cada mundo. Todo lo vertical se mide
// desde el nivel del mar, que deja siempre 66 bloques de cielo por encima.
// Las exportaciones son `let` (enlaces vivos): setWorldHeight() las actualiza
// para todos los módulos, en el hilo principal y en cada worker.
export const WORLD_HEIGHTS = [128, 192, 256];
export const DEFAULT_WORLD_HEIGHT = 192;
export const SKY_BLOCKS = 66;
export let WORLD_HEIGHT = DEFAULT_WORLD_HEIGHT;
export let SEA_LEVEL = WORLD_HEIGHT - SKY_BLOCKS;
export let SNOW_LINE = SEA_LEVEL + 34;
export let CHUNK_VOLUME = CHUNK_AREA * WORLD_HEIGHT;

export function setWorldHeight(h) {
  if (!WORLD_HEIGHTS.includes(h)) {
    throw new Error(
      `Altura de mundo no válida: ${h} (permitidas: ${WORLD_HEIGHTS.join(", ")})`,
    );
  }
  WORLD_HEIGHT = h;
  SEA_LEVEL = h - SKY_BLOCKS;
  SNOW_LINE = SEA_LEVEL + 34;
  CHUNK_VOLUME = CHUNK_AREA * h;
}

/**
 * Capas verticales del mundo. Las tres capas subterráneas se reparten la
 * profundidad bajo el nivel del mar (≈35 % / 35 % / 30 %), así que crecen
 * con la altura del mundo.
 */
export function getLayers() {
  const d = SEA_LEVEL;
  const root = Math.round(d * 0.65);
  const heart = Math.round(d * 0.3);
  return [
    { id: "altos", name: "Altos", minY: SEA_LEVEL, maxY: WORLD_HEIGHT - 1 },
    { id: "raices", name: "Raíces", minY: root, maxY: SEA_LEVEL - 1 },
    { id: "mares", name: "Mares Huecos", minY: heart, maxY: root - 1 },
    { id: "corazon", name: "Corazón", minY: 0, maxY: heart - 1 },
  ];
}

export function layerAt(y) {
  const layers = getLayers();
  for (const l of layers) if (y >= l.minY && y <= l.maxY) return l;
  return y < 0 ? layers[3] : layers[0];
}

// Modos del Latido (evento periódico de las vetas). Ver docs/DISENO.md.
export const LATIDO_MODES = {
  explorador: "Explorador",
  prospector: "Prospector",
};
export const DEFAULT_LATIDO = "explorador";

// Física (metros / segundo)
export const GRAVITY = 28.0;
export const JUMP_SPEED = 8.6;
export const WALK_SPEED = 4.317;
export const SPRINT_SPEED = 5.612;
export const SNEAK_SPEED = 1.3;
export const SWIM_SPEED = 2.6;
export const TERMINAL_VELOCITY = 55;
export const PLAYER_WIDTH = 0.6;
export const PLAYER_HEIGHT = 1.8;
export const PLAYER_EYE = 1.62;
export const REACH = 5.5;

// Tiempo
export const DAY_LENGTH = 20 * 60; // segundos por día completo (20 min, como MC)
export const FIXED_DT = 1 / 60;

// Render
export const DEFAULT_RENDER_DISTANCE = 4; // perfil equilibrado (subir en Ajustes si el equipo aguanta)
export const MAX_RENDER_DISTANCE = 8;
export const FOV = 72;

// Guardado
// 45 s: balance entre no perder progreso y evitar picos frecuentes de guardado.
export const AUTOSAVE_SECONDS = 45;
export const DB_NAME = "tellura";
export const DB_VERSION = 1;
