// Elemento DOM de una casilla (icono, cantidad y barra de durabilidad).
import { getItem } from "../items/ItemRegistry.js";
import { getIcon } from "../items/ItemIcons.js";

export function slotEl(
  stack,
  { selected = false, label = null, area = null, index = 0 } = {},
) {
  const el = document.createElement("div");
  el.className = "slot" + (selected ? " sel" : "");
  if (area) {
    el.dataset.area = area;
    el.dataset.index = String(index);
  }
  if (stack) {
    const item = getItem(stack.id);
    const c = document.createElement("canvas");
    c.width = 16;
    c.height = 16;
    c.getContext("2d").drawImage(getIcon(stack.id), 0, 0);
    el.append(c);
    if (stack.count > 1) {
      const n = document.createElement("span");
      n.className = "cnt";
      n.textContent = String(stack.count);
      el.append(n);
    }
    if (
      stack.dur !== undefined &&
      item?.durability &&
      stack.dur < item.durability
    ) {
      const bar = document.createElement("i");
      bar.className = "dur";
      const f = stack.dur / item.durability;
      bar.style.width = `${Math.round(f * 100)}%`;
      bar.style.background =
        f > 0.5 ? "#6bd05a" : f > 0.25 ? "#e8b04a" : "#d85a4a";
      el.append(bar);
    }
    el.title = item?.name ?? stack.id;
  }
  if (label !== null) {
    const n = document.createElement("span");
    n.className = "num";
    n.textContent = String(label);
    el.append(n);
  }
  return el;
}
