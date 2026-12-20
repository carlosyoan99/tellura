// Reglas de recolección: tiempo de rotura y si el bloque suelta su objeto.
import { getItem } from "./ItemRegistry.js";

/**
 * def: definición del bloque; stack: pila que se sostiene (o null).
 * - Los bloques de pico (piedra, minerales...) exigen al menos un pico para soltar objeto.
 * - minTier exige un nivel mínimo de herramienta (carbón 1, hierro 2, oro y gemas 3).
 * - La herramienta adecuada acelera la rotura; sin herramienta adecuada es mucho más lenta.
 */
export function harvestInfo(def, stack) {
  if (def.hardness === Infinity)
    return { time: Infinity, canHarvest: false, usesTool: false };
  const tool = stack ? getItem(stack.id)?.tool : null;
  const matches = !!tool && !!def.tool && tool.type === def.tool;
  const tier = matches ? tool.tier : 0;
  const required =
    def.tool === "pickaxe" ? Math.max(def.minTier, 1) : def.minTier;
  const canHarvest = required === 0 || tier >= required;
  const speed = matches ? tool.speed : 1;
  const time = Math.max(0.05, (def.hardness * (canHarvest ? 1.5 : 5)) / speed);
  return { time, canHarvest, usesTool: matches, speed };
}

// Objetos extra con probabilidad al romper ciertos bloques (p. ej. manzanas en las hojas).
export const BONUS_DROPS = {
  leaves_oak: [["manzana", 0.08]],
  leaves_birch: [["manzana", 0.04]],
  leaves_jungle: [["manzana", 0.04]],
};

export function rollBonusDrops(def, rnd = Math.random) {
  const out = [];
  for (const [id, p] of BONUS_DROPS[def.name] ?? [])
    if (rnd() < p) out.push(id);
  return out;
}
