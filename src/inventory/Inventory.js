// Inventario del jugador: 36 casillas (0-8 barra rápida), cursor y cuadrícula de fabricación.
import { getItem } from "../items/ItemRegistry.js";
import { matchRecipe } from "../crafting/recipes.js";

export const INV_SIZE = 36;
export const HOTBAR = 9;
export const stackMax = (id) => getItem(id)?.stack ?? 64;

/** Clic de ratón sobre una casilla de `slots`; `holder.cursor` es la pila en el cursor. */
export function clickSlot(slots, i, button, holder) {
  const s = slots[i],
    c = holder.cursor;
  const stackable = (a, b) =>
    a.id === b.id &&
    stackMax(a.id) > 1 &&
    a.dur === undefined &&
    b.dur === undefined;
  if (button === 0) {
    if (!c) {
      holder.cursor = s;
      slots[i] = null;
    } else if (!s) {
      slots[i] = c;
      holder.cursor = null;
    } else if (stackable(s, c)) {
      const n = Math.min(c.count, stackMax(s.id) - s.count);
      s.count += n;
      c.count -= n;
      if (c.count === 0) holder.cursor = null;
    } else {
      slots[i] = c;
      holder.cursor = s;
    }
  } else if (button === 2) {
    if (!c) {
      if (s) {
        const take = Math.ceil(s.count / 2);
        holder.cursor = { ...s, count: take };
        s.count -= take;
        if (s.count === 0) slots[i] = null;
      }
    } else if (!s) {
      slots[i] = { ...c, count: 1 };
      if (--c.count === 0) holder.cursor = null;
    } else if (stackable(s, c) && s.count < stackMax(s.id)) {
      s.count++;
      if (--c.count === 0) holder.cursor = null;
    } else {
      slots[i] = c;
      holder.cursor = s;
    }
  }
}

export class Inventory {
  constructor() {
    this.slots = new Array(INV_SIZE).fill(null);
    this.cursor = null;
    this.gridSize = 2;
    this.grid = new Array(4).fill(null);
    this.onChange = null;
  }

  _changed() {
    this.onChange?.();
  }

  newStack(id, count = 1, dur) {
    const s = { id, count };
    const d = dur ?? getItem(id)?.durability;
    if (d) s.dur = d;
    return s;
  }

  clear() {
    this.slots.fill(null);
    this.cursor = null;
    this.grid = new Array(this.gridSize * this.gridSize).fill(null);
    this._changed();
  }

  /** Añade objetos (barra rápida primero). Devuelve lo que no cupo. */
  add(id, count = 1, dur) {
    return this._addRange(id, count, dur, 0, INV_SIZE);
  }

  _addRange(id, count, dur, from, to) {
    const max = stackMax(id);
    if (max > 1) {
      for (let i = from; i < to && count > 0; i++) {
        const s = this.slots[i];
        if (s && s.id === id && s.dur === undefined && s.count < max) {
          const n = Math.min(count, max - s.count);
          s.count += n;
          count -= n;
        }
      }
    }
    for (let i = from; i < to && count > 0; i++) {
      if (!this.slots[i]) {
        const n = Math.min(count, max);
        this.slots[i] = this.newStack(id, n, dur);
        count -= n;
      }
    }
    this._changed();
    return count;
  }

  canFit(id, count) {
    const max = stackMax(id);
    let room = 0;
    for (const s of this.slots) {
      if (!s) room += max;
      else if (s.id === id && s.dur === undefined) room += max - s.count;
    }
    return room >= count;
  }

  count(id) {
    return this.slots.reduce((n, s) => n + (s && s.id === id ? s.count : 0), 0);
  }

  take(i, n = 1) {
    const s = this.slots[i];
    if (!s) return;
    s.count -= n;
    if (s.count <= 0) this.slots[i] = null;
    this._changed();
  }

  /** Gasta un uso de la herramienta; devuelve true si se rompió. */
  useTool(i) {
    const s = this.slots[i];
    if (!s || s.dur === undefined) return false;
    s.dur--;
    const broke = s.dur <= 0;
    if (broke) this.slots[i] = null;
    this._changed();
    return broke;
  }

  /** Mayús+clic: mueve la pila entre barra rápida (0-8) e inventario (9-35). */
  quickMove(i) {
    const s = this.slots[i];
    if (!s) return;
    this.slots[i] = null;
    const [from, to] = i < HOTBAR ? [HOTBAR, INV_SIZE] : [0, HOTBAR];
    const left = this._addRange(s.id, s.count, s.dur, from, to);
    if (left > 0) this.slots[i] = { ...s, count: left };
    this._changed();
  }

  // --- Fabricación ---
  setGridSize(n) {
    this.returnGrid();
    this.gridSize = n;
    this.grid = new Array(n * n).fill(null);
  }

  craftResult() {
    return matchRecipe(
      this.grid.map((s) => (s ? s.id : null)),
      this.gridSize,
    );
  }

  /** Recoge el resultado (Mayús: fabrica todo lo posible directo al inventario). */
  takeResult(shift = false) {
    let crafted = 0;
    for (let guard = 0; guard < 600; guard++) {
      const r = this.craftResult();
      if (!r) break;
      if (shift) {
        if (!this.canFit(r.id, r.count)) break;
        this.add(r.id, r.count);
      } else {
        const c = this.cursor,
          max = stackMax(r.id);
        if (
          c &&
          (c.id !== r.id || c.dur !== undefined || c.count + r.count > max)
        )
          break;
        if (c) c.count += r.count;
        else this.cursor = this.newStack(r.id, r.count);
      }
      for (let i = 0; i < this.grid.length; i++) {
        const g = this.grid[i];
        if (g && --g.count <= 0) this.grid[i] = null;
      }
      crafted++;
      if (!shift) break;
    }
    this._changed();
    return crafted;
  }

  /** Devuelve al inventario lo que quede en la cuadrícula y el cursor. */
  returnGrid() {
    let lost = 0;
    for (let i = 0; i < this.grid.length; i++) {
      const s = this.grid[i];
      if (s) {
        lost += this.add(s.id, s.count, s.dur);
        this.grid[i] = null;
      }
    }
    if (this.cursor) {
      lost += this.add(this.cursor.id, this.cursor.count, this.cursor.dur);
      this.cursor = null;
    }
    return lost;
  }
}
