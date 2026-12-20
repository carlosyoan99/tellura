// Pantalla de inventario: fabricación 2×2 / 3×3 y contenedores (horno y cofre).
import { slotEl } from "./slotView.js";
import {
  clickSlot,
  HOTBAR,
  INV_SIZE,
  stackMax,
} from "../inventory/Inventory.js";
import {
  SMELTING,
  FUEL,
  COOK_TIME,
  addToSlots,
} from "../inventory/Containers.js";

const $ = (id) => document.getElementById(id);

export class InventoryUI {
  constructor(game) {
    this.game = game;
    this.isOpen = false;
    this.entity = null;
    this._acc = 0;
    this.root = $("inv");
    this.title = $("inv-title");
    this.craftBox = $("inv-craft");
    this.craftGrid = $("craft-grid");
    this.craftResult = $("craft-result");
    this.contBox = $("inv-cont");
    this.main = $("inv-main");
    this.hot = $("inv-hotbar");
    this.cursorEl = $("cursor-stack");
    this.root.addEventListener("contextmenu", (e) => e.preventDefault());
    this.root.addEventListener("mousedown", (e) => this._down(e));
    window.addEventListener("mousemove", (e) => {
      this.cursorEl.style.transform = `translate(${e.clientX + 6}px, ${e.clientY + 6}px)`;
    });
    game.inventory.onChange = () => {
      if (this.isOpen) this.refresh();
      game.hud.updateHotbar(false);
    };
  }

  /** size: 2 (inventario) o 3 (banco de trabajo). */
  open(size) {
    this.game.inventory.setGridSize(size);
    this.entity = null;
    this.title.textContent = size === 3 ? "Banco de trabajo" : "Inventario";
    this._show();
  }

  openContainer(entity) {
    this.game.inventory.setGridSize(2);
    this.entity = entity;
    this.title.textContent = entity.type === "furnace" ? "Horno" : "Cofre";
    this._show();
  }

  _show() {
    this.isOpen = true;
    this.root.classList.remove("hide");
    this.refresh();
  }

  close() {
    this.game.inventory.returnGrid();
    this.isOpen = false;
    this.entity = null;
    this.root.classList.add("hide");
    this.game.hud.updateHotbar(false);
  }

  /** El horno avanza con el tiempo: se redibuja unas cuantas veces por segundo. */
  tick(dt) {
    if (!this.isOpen || this.entity?.type !== "furnace") return;
    this._acc += dt;
    if (this._acc >= 0.2) {
      this._acc = 0;
      this.refresh();
    }
  }

  refresh() {
    const inv = this.game.inventory;
    const showCraft = !this.entity;
    this.craftBox.hidden = !showCraft;
    this.contBox.hidden = showCraft;
    if (showCraft) {
      this.craftGrid.style.gridTemplateColumns = `repeat(${inv.gridSize}, 52px)`;
      this.craftGrid.style.setProperty("--n", String(inv.gridSize));
      this.craftGrid.replaceChildren(
        ...inv.grid.map((s, i) => slotEl(s, { area: "grid", index: i })),
      );
      const r = inv.craftResult();
      this.craftResult.replaceChildren(
        slotEl(r ? inv.newStack(r.id, r.count) : null, { area: "result" }),
      );
    } else {
      this._renderContainer();
    }
    this.main.replaceChildren(
      ...Array.from({ length: INV_SIZE - HOTBAR }, (_, k) =>
        slotEl(inv.slots[HOTBAR + k], { area: "inv", index: HOTBAR + k }),
      ),
    );
    this.hot.replaceChildren(
      ...Array.from({ length: HOTBAR }, (_, k) =>
        slotEl(inv.slots[k], { area: "inv", index: k }),
      ),
    );
    this.cursorEl.replaceChildren(...(inv.cursor ? [slotEl(inv.cursor)] : []));
  }

  _renderContainer() {
    const e = this.entity;
    if (e.type === "chest") {
      const grid = document.createElement("div");
      grid.className = "chest-grid";
      e.slots.forEach((s, i) =>
        grid.append(slotEl(s, { area: "cont", index: i })),
      );
      this.contBox.replaceChildren(grid);
      return;
    }
    const bar = (cls, f) => {
      const b = document.createElement("div");
      b.className = cls;
      const i = document.createElement("i");
      i.style.setProperty(
        "--f",
        `${Math.round(Math.max(0, Math.min(1, f)) * 100)}%`,
      );
      b.append(i);
      return b;
    };
    const left = document.createElement("div");
    left.className = "furn-col";
    left.append(
      slotEl(e.slots[0], { area: "cont", index: 0 }),
      bar("flame", e.burnMax > 0 ? e.burn / e.burnMax : 0),
      slotEl(e.slots[1], { area: "cont", index: 1 }),
    );
    const furn = document.createElement("div");
    furn.className = "furnace";
    furn.append(
      left,
      bar("cook", e.cook / COOK_TIME),
      slotEl(e.slots[2], { area: "cont", index: 2 }),
    );
    this.contBox.replaceChildren(furn);
  }

  _down(e) {
    const el = e.target.closest(".slot");
    if (!el || !el.dataset.area) return;
    e.preventDefault();
    const inv = this.game.inventory;
    const btn = e.button === 2 ? 2 : e.button === 0 ? 0 : -1;
    if (btn < 0) return;
    const i = Number(el.dataset.index);
    switch (el.dataset.area) {
      case "result": {
        const made = inv.craftResult();
        const times = inv.takeResult(e.shiftKey);
        if (made && times > 0)
          this.game.events.emit("receta", {
            id: made.id,
            count: made.count * times,
          });
        break;
      }
      case "grid":
        if (e.shiftKey) this._toInventory(inv.grid, i);
        else clickSlot(inv.grid, i, btn, inv);
        break;
      case "cont":
        this._contClick(i, btn, e.shiftKey);
        break;
      default:
        if (e.shiftKey && this.entity) this._toContainer(i);
        else if (e.shiftKey) inv.quickMove(i);
        else clickSlot(inv.slots, i, btn, inv);
    }
    inv._changed();
  }

  /** Mueve una pila de `slots[i]` al inventario; lo que no cabe se queda. */
  _toInventory(slots, i) {
    const s = slots[i];
    if (!s) return;
    const left = this.game.inventory.add(s.id, s.count, s.dur);
    slots[i] = left > 0 ? { ...s, count: left } : null;
  }

  _contClick(i, btn, shift) {
    const inv = this.game.inventory,
      e = this.entity;
    if (shift) {
      this._toInventory(e.slots, i);
      return;
    }
    if (e.type === "furnace" && i === 2) {
      // La salida del horno solo se puede recoger
      const out = e.slots[2],
        c = inv.cursor;
      if (!out) return;
      if (!c) {
        inv.cursor = out;
        e.slots[2] = null;
      } else if (
        c.id === out.id &&
        c.dur === undefined &&
        c.count + out.count <= stackMax(out.id)
      ) {
        c.count += out.count;
        e.slots[2] = null;
      }
      return;
    }
    clickSlot(e.slots, i, btn, inv);
  }

  /** Mayús+clic en el inventario con un contenedor abierto: envía la pila al contenedor. */
  _toContainer(i) {
    const inv = this.game.inventory,
      e = this.entity,
      s = inv.slots[i];
    if (!s) return;
    if (e.type === "furnace") {
      const slot = SMELTING[s.id] ? 0 : FUEL[s.id] ? 1 : -1;
      if (slot < 0) {
        inv.quickMove(i);
        return;
      }
      const cur = e.slots[slot];
      if (!cur) {
        e.slots[slot] = { ...s };
        inv.slots[i] = null;
      } else if (cur.id === s.id && cur.dur === undefined) {
        const n = Math.min(s.count, stackMax(s.id) - cur.count);
        cur.count += n;
        s.count -= n;
        if (s.count <= 0) inv.slots[i] = null;
      }
      return;
    }
    const left = addToSlots(e.slots, s);
    inv.slots[i] = left > 0 ? { ...s, count: left } : null;
  }
}
