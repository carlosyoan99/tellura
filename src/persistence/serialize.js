// Serialización y validación de los datos guardados. Lógica pura (sin IndexedDB ni DOM).
import { getItem } from "../items/ItemRegistry.js";
import { blockCount } from "../blocks/BlockRegistry.js";
import {
  WORLD_HEIGHTS,
  LATIDO_MODES,
  CHUNK_SIZE,
  WORLD_HEIGHT,
} from "../config.js";
import { MOB_TYPES } from "../entities/EntityTypes.js";
import { INV_SIZE, stackMax } from "../inventory/Inventory.js";
import { createEntity, CHEST_SLOTS } from "../inventory/Containers.js";
import { sanitizeStory } from "../story/Story.js";

export const SAVE_VERSION = 1;

/** Devuelve una pila válida (copiada) o null: descarta objetos desconocidos y corrige cantidades. */
export function sanitizeStack(s) {
  if (!s || typeof s.id !== "string") return null;
  const item = getItem(s.id);
  if (!item) return null;
  const count = Math.floor(s.count);
  if (!(count >= 1)) return null;
  const out = { id: s.id, count: Math.min(count, stackMax(s.id)) };
  if (item.durability) {
    const dur = Number.isFinite(s.dur) ? Math.floor(s.dur) : item.durability;
    out.dur = Math.min(item.durability, Math.max(1, dur));
    out.count = 1;
  }
  return out;
}

const cleanSlots = (arr, n) =>
  Array.from({ length: n }, (_, i) => sanitizeStack(arr?.[i]));

/** `extra`: pilas sueltas (cursor y cuadrícula de fabricación) para no perderlas si se guarda con el inventario abierto. */
export function serializeInventory(inv, selected = 0, extra = []) {
  return {
    slots: cleanSlots(inv.slots, INV_SIZE),
    selected: Math.min(8, Math.max(0, selected | 0)),
    extra: extra.map(sanitizeStack).filter(Boolean),
  };
}

export function restoreInventory(inv, data) {
  inv.slots = cleanSlots(data?.slots, INV_SIZE);
  inv.cursor = null;
  inv.grid = new Array(inv.gridSize * inv.gridSize).fill(null);
  for (const e of data?.extra ?? []) {
    const s = sanitizeStack(e);
    if (s) inv.add(s.id, s.count, s.dur);
  }
  return Math.min(8, Math.max(0, (data?.selected ?? 0) | 0));
}

export function serializeBlockEntities(be) {
  return be.toJSON().map((e) => {
    const out = {
      key: e.key,
      type: e.type,
      slots: cleanSlots(e.slots, e.type === "chest" ? CHEST_SLOTS : 3),
    };
    if (e.type === "furnace") {
      out.burn = e.burn;
      out.burnMax = e.burnMax;
      out.cook = e.cook;
    }
    return out;
  });
}

export function restoreBlockEntities(be, list) {
  be.clear();
  for (const d of list ?? []) {
    if (typeof d?.key !== "string" || !/^-?\d+,-?\d+,-?\d+$/.test(d.key))
      continue;
    if (d.type !== "chest" && d.type !== "furnace") continue;
    const e = createEntity(d.type);
    e.slots = cleanSlots(d.slots, e.slots.length);
    if (d.type === "furnace") {
      e.burn = Math.max(0, +d.burn || 0);
      e.burnMax = Math.max(e.burn, +d.burnMax || 0);
      e.cook = Math.max(0, +d.cook || 0);
    }
    be.map.set(d.key, e);
  }
}

const finite = (v, def = 0) => (Number.isFinite(v) ? v : def);

const MAX_SAVED_MOBS = 60;
const MAX_SAVED_ITEMS = 200;
const MAX_BAG_STACKS = 60;
const coord = (v) => Number.isFinite(v) && Math.abs(v) < 3e7;

/** Valida y limpia las entidades guardadas: tipos conocidos, posiciones sensatas, pilas válidas. */
export function sanitizeEntities(d) {
  const mobs = [];
  for (const m of d?.mobs ?? []) {
    const t = m && MOB_TYPES[m.type];
    if (
      !t ||
      (t.kind !== "passive" && t.kind !== "guardian") ||
      !coord(m.x) ||
      !coord(m.z) ||
      !(m.y >= 0 && m.y <= WORLD_HEIGHT)
    )
      continue;
    const entry = {
      type: m.type,
      x: m.x,
      y: m.y,
      z: m.z,
      yaw: finite(m.yaw),
      health: Math.min(t.health, Math.max(1, finite(m.health, t.health))),
    };
    if (t.kind === "guardian") entry.surrendered = !!m.surrendered;
    mobs.push(entry);
    if (mobs.length >= MAX_SAVED_MOBS) break;
  }
  const items = [];
  for (const i of d?.items ?? []) {
    if (
      !i ||
      !coord(i.x) ||
      !coord(i.z) ||
      !(i.y >= -10 && i.y <= WORLD_HEIGHT)
    )
      continue;
    const kind = i.kind === "bag" ? "bag" : "item";
    let stacks = (i.stacks ?? []).map(sanitizeStack).filter(Boolean);
    stacks =
      kind === "bag" ? stacks.slice(0, MAX_BAG_STACKS) : stacks.slice(0, 1);
    if (!stacks.length) continue;
    items.push({
      kind,
      x: i.x,
      y: i.y,
      z: i.z,
      age: Math.max(0, finite(i.age)),
      stacks,
    });
    if (items.length >= MAX_SAVED_ITEMS) break;
  }
  return { mobs, items };
}

export function serializeEntities(manager, player) {
  return sanitizeEntities(manager.toJSON(player));
}

const DIMENSION_DEFAULT = "overworld";
const sanitizeDimension = (v) =>
  typeof v === "string" && /^[a-z0-9_-]{1,32}$/.test(v) ? v : DIMENSION_DEFAULT;

function sanitizeSurvivalData(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return {};
  const out = {};
  for (const k of ["health", "food", "saturation", "exhaustion", "air"]) {
    const v = data[k];
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

function sanitizeInventoryData(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const selected = Math.min(8, Math.max(0, (data.selected ?? 0) | 0));
  return {
    slots: Array.isArray(data.slots) ? data.slots : [],
    selected,
    extra: Array.isArray(data.extra) ? data.extra : [],
  };
}

function sanitizeBlockEntitiesData(data) {
  if (!Array.isArray(data)) return [];
  return data
    .filter(
      (e) =>
        e &&
        typeof e === "object" &&
        typeof e.key === "string" &&
        typeof e.type === "string",
    )
    .slice(0, 8000)
    .map((e) => ({ ...e, key: e.key, type: e.type }));
}

export function buildRecord(src) {
  return {
    version: SAVE_VERSION,
    id: src.id,
    name: src.name,
    seed: src.seed,
    height: src.height,
    latido: src.latido,
    dimension: sanitizeDimension(src.dimension ?? src.story?.dimension),
    createdAt: src.createdAt,
    updatedAt: Date.now(),
    time: src.time,
    spawn: { ...src.spawn },
    player: {
      x: src.player.x,
      y: src.player.y,
      z: src.player.z,
      yaw: src.player.yaw,
      pitch: src.player.pitch,
      flying: !!src.player.flying,
    },
    survival: sanitizeSurvivalData(src.survival),
    inventory: sanitizeInventoryData(src.inventory),
    blockEntities: sanitizeBlockEntitiesData(src.blockEntities),
    entities: src.entities ?? { mobs: [], items: [] },
    story: src.story ?? null,
  };
}

/** Comprueba un registro de mundo y lo normaliza; devuelve null si es inutilizable. */
export function validateRecord(rec) {
  if (!rec || typeof rec.id !== "string") return null;
  if (rec.version !== SAVE_VERSION) return null;
  if (!WORLD_HEIGHTS.includes(rec.height)) return null;
  if (!Number.isFinite(rec.seed)) return null;
  const p = rec.player ?? {};
  const latido = rec.latido in LATIDO_MODES ? rec.latido : "explorador";
  return {
    ...rec,
    name: String(rec.name ?? "Mundo").slice(0, 40),
    latido,
    dimension: sanitizeDimension(rec.dimension ?? rec.story?.dimension), // aditivo: guardados antiguos -> overworld
    createdAt:
      typeof rec.createdAt === "number" && Number.isFinite(rec.createdAt)
        ? rec.createdAt
        : Date.now(),
    updatedAt:
      typeof rec.updatedAt === "number" && Number.isFinite(rec.updatedAt)
        ? rec.updatedAt
        : Date.now(),
    entities: sanitizeEntities(rec.entities), // los guardados antiguos no tienen entidades
    story: sanitizeStory(rec.story, latido), // aditivo: los guardados antiguos no tienen story
    survival: sanitizeSurvivalData(rec.survival),
    inventory: sanitizeInventoryData(rec.inventory),
    blockEntities: sanitizeBlockEntitiesData(rec.blockEntities),
    time: finite(rec.time),
    spawn: {
      x: finite(rec.spawn?.x),
      y: finite(rec.spawn?.y, 100),
      z: finite(rec.spawn?.z),
    },
    player: {
      x: finite(p.x),
      y: finite(p.y, 100),
      z: finite(p.z),
      yaw: finite(p.yaw),
      pitch: finite(p.pitch),
      flying: !!p.flying,
    },
  };
}

/** Un chunk guardado solo es válido si sus arrays tienen el tamaño exacto y bloques existentes. */
export function validateChunkRecord(c, height) {
  if (!c || !Number.isInteger(c.cx) || !Number.isInteger(c.cz)) return false;
  const area = CHUNK_SIZE * CHUNK_SIZE;
  if (!(c.blocks instanceof Uint8Array) || c.blocks.length !== area * height)
    return false;
  if (c.biomes && c.biomes.length !== area) return false;
  if (c.heights && c.heights.length !== area) return false;
  const n = blockCount();
  for (let i = 0; i < c.blocks.length; i++) if (c.blocks[i] >= n) return false;
  return true;
}
