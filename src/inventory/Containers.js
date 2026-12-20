// Contenedores con estado (horno y cofre) y su gestor. Lógica pura, sin DOM.
import { stackMax } from "./Inventory.js";

export const CHEST_SLOTS = 27;
export const COOK_TIME = 10; // segundos por objeto

export const SMELTING = {
  iron_ore: { id: "lingote_hierro", count: 1 },
  gold_ore: { id: "lingote_oro", count: 1 },
  sand: { id: "glass", count: 1 },
  cobblestone: { id: "stone", count: 1 },
  log_oak: { id: "carbon", count: 1 },
  log_birch: { id: "carbon", count: 1 },
  log_spruce: { id: "carbon", count: 1 },
  log_jungle: { id: "carbon", count: 1 },
  carne_cruda: { id: "carne_asada", count: 1 },
};

// Segundos de combustión por unidad (el carbón alcanza para 8 objetos).
export const FUEL = {
  carbon: 80,
  log_oak: 15,
  log_birch: 15,
  log_spruce: 15,
  log_jungle: 15,
  planks_oak: 15,
  planks_birch: 15,
  planks_spruce: 15,
  palo: 5,
  banco_de_trabajo: 15,
  chest: 15,
};

export function createEntity(type) {
  if (type === "chest")
    return { type: "chest", slots: new Array(CHEST_SLOTS).fill(null) };
  if (type === "furnace")
    return {
      type: "furnace",
      slots: [null, null, null],
      burn: 0,
      burnMax: 0,
      cook: 0,
    };
  throw new Error(`Contenedor desconocido: ${type}`);
}

/** Receta que se puede fundir ahora mismo en este horno, o null. */
export function canSmelt(f) {
  const input = f.slots[0];
  const r = input && SMELTING[input.id];
  if (!r) return null;
  const out = f.slots[2];
  if (
    out &&
    (out.id !== r.id ||
      out.dur !== undefined ||
      out.count + r.count > stackMax(r.id))
  )
    return null;
  return r;
}

export function tickFurnace(f, dt) {
  let r = canSmelt(f);
  // Encender: consume una unidad de combustible solo si hay algo que fundir
  if (f.burn <= 0 && r && f.slots[1] && FUEL[f.slots[1].id]) {
    f.burn = f.burnMax = FUEL[f.slots[1].id];
    if (--f.slots[1].count <= 0) f.slots[1] = null;
  }
  if (f.burn > 0) {
    f.burn = Math.max(0, f.burn - dt);
    if (r) {
      f.cook += dt;
      if (f.cook >= COOK_TIME) {
        f.cook -= COOK_TIME;
        if (--f.slots[0].count <= 0) f.slots[0] = null;
        if (f.slots[2]) f.slots[2].count += r.count;
        else f.slots[2] = { id: r.id, count: r.count };
        r = canSmelt(f);
        if (!r) f.cook = 0;
      }
    } else f.cook = Math.max(0, f.cook - dt * 2);
  } else {
    f.cook = Math.max(0, f.cook - dt * 2);
    if (f.burn <= 0) f.burnMax = 0;
  }
}

/** Reparte una pila en un array de casillas (fusiona y luego rellena vacías). Devuelve lo que no cupo. */
export function addToSlots(slots, stack) {
  let left = stack.count;
  const max = stackMax(stack.id);
  if (max > 1 && stack.dur === undefined) {
    for (const s of slots) {
      if (
        left > 0 &&
        s &&
        s.id === stack.id &&
        s.dur === undefined &&
        s.count < max
      ) {
        const n = Math.min(left, max - s.count);
        s.count += n;
        left -= n;
      }
    }
  }
  for (let i = 0; i < slots.length && left > 0; i++) {
    if (!slots[i]) {
      const n = Math.min(left, max);
      slots[i] = { ...stack, count: n };
      left -= n;
    }
  }
  return left;
}

/** Contenedores por posición de bloque. */
export class BlockEntities {
  constructor() {
    this.map = new Map();
  }
  static key(x, y, z) {
    return `${x},${y},${z}`;
  }
  get(x, y, z) {
    return this.map.get(BlockEntities.key(x, y, z)) ?? null;
  }
  getOrCreate(x, y, z, type) {
    const k = BlockEntities.key(x, y, z);
    let e = this.map.get(k);
    if (!e) {
      e = createEntity(type);
      this.map.set(k, e);
    }
    return e;
  }
  remove(x, y, z) {
    const k = BlockEntities.key(x, y, z);
    const e = this.map.get(k) ?? null;
    this.map.delete(k);
    return e;
  }
  clear() {
    this.map.clear();
  }
  tick(dt) {
    for (const e of this.map.values())
      if (e.type === "furnace") tickFurnace(e, dt);
  }
  toJSON() {
    return [...this.map.entries()].map(([key, e]) => ({ key, ...e }));
  }
}
