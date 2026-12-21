// Recetas de fabricación (con forma y sin forma) y su comprobación.
// Ingredientes: id de objeto o etiqueta '#planks' / '#logs'.

export const RECIPES = [];

const shaped = (rows, key, id, count = 1) =>
  RECIPES.push({ type: "shaped", rows, key, result: { id, count } });
const shapeless = (ingredients, id, count = 1) =>
  RECIPES.push({ type: "shapeless", ingredients, result: { id, count } });

export function hasTag(id, tag) {
  if (tag === "planks") return id.startsWith("planks_");
  if (tag === "logs") return id.startsWith("log_");
  return false;
}
const matches = (ing, id) =>
  !!id && (ing.startsWith("#") ? hasTag(id, ing.slice(1)) : ing === id);

// Madera y básicos
shapeless(["log_oak"], "planks_oak", 4);
shapeless(["log_birch"], "planks_birch", 4);
shapeless(["log_spruce"], "planks_spruce", 4);
shapeless(["log_jungle"], "planks_jungle", 4);
shaped(["P", "P"], { P: "#planks" }, "palo", 4);
shaped(["PP", "PP"], { P: "#planks" }, "banco_de_trabajo");
shaped(["C", "S"], { C: "carbon", S: "palo" }, "torch", 4);
shaped(["CCC", "C C", "CCC"], { C: "cobblestone" }, "furnace");
shaped(["PPP", "P P", "PPP"], { P: "#planks" }, "chest");
shaped(["WWW", "PPP"], { W: "wool_white", P: "#planks" }, "cama");
shaped(
  [" L ", "SCS", "SSS"],
  { L: "lumita", S: "cobblestone", C: "cobre" },
  "altar_menor",
);
shaped(
  ["TTT", " P ", "PPP"],
  { T: "telurita", P: "piedra_palida" },
  "yunque_de_vetas",
);
shaped(["PP", "PP", "PP"], { P: "#planks" }, "puerta", 3);
shapeless(["hilo", "hilo"], "cuerda", 1);
shapeless(["cuerda", "cuerda", "cobre"], "cuerda_reforzada", 1);
shaped([" C ", "CGC", " C "], { C: "cobre", G: "glass" }, "farol_portatil");
shaped(
  [" C ", "CFC", " C "],
  { C: "cobre", F: "fragmento_cuarzo" },
  "brujula_de_veta",
);

// Herramientas por material
for (const [mat, ing] of [
  ["madera", "#planks"],
  ["piedra", "cobblestone"],
  ["hierro", "lingote_hierro"],
  ["lumita", "lumita"],
  ["telurita", "telurita"],
]) {
  const key = { M: ing, S: "palo" };
  shaped(["MMM", " S ", " S "], key, `pico_${mat}`);
  shaped(["MM", "MS", " S"], key, `hacha_${mat}`);
  shaped(["M", "S", "S"], key, `pala_${mat}`);
  shaped(["M", "M", "S"], key, `espada_${mat}`);
}

function bounds(cells, size) {
  let x0 = size,
    y0 = size,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      if (cells[y * size + x]) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    }
  return x1 < 0 ? null : { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function matchShaped(r, cells, size, bb) {
  const rh = r.rows.length,
    rw = r.rows[0].length;
  if (bb.w !== rw || bb.h !== rh) return false;
  for (const mirror of [false, true]) {
    let ok = true;
    for (let y = 0; y < rh && ok; y++)
      for (let x = 0; x < rw && ok; x++) {
        const ch = r.rows[y][mirror ? rw - 1 - x : x];
        const cell = cells[(bb.y0 + y) * size + bb.x0 + x];
        ok = ch === " " ? !cell : matches(r.key[ch], cell);
      }
    if (ok) return true;
  }
  return false;
}

function matchShapeless(r, cells) {
  const present = cells.filter(Boolean);
  if (present.length !== r.ingredients.length) return false;
  const used = new Array(present.length).fill(false);
  return r.ingredients.every((ing) => {
    const i = present.findIndex((id, k) => !used[k] && matches(ing, id));
    if (i < 0) return false;
    used[i] = true;
    return true;
  });
}

/** cells: array size×size de ids (o null). Devuelve { id, count } o null. */
export function matchRecipe(cells, size) {
  const bb = bounds(cells, size);
  if (!bb) return null;
  for (const r of RECIPES) {
    const ok =
      r.type === "shaped"
        ? matchShaped(r, cells, size, bb)
        : matchShapeless(r, cells);
    if (ok) return { ...r.result };
  }
  return null;
}
