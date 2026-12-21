// Guardianes de capa (0.5): datos puros, ofrendas y mensajes.
// Sin DOM/Three.js.
import { getItem } from "../items/ItemRegistry.js";

export const GUARDIANS = {
  golem_de_musgo: {
    id: "golem_de_musgo",
    name: "Gólem de musgo",
    altar: "altar_guardian_raices",
    seed: "semilla_vena_1",
    offers: { farol_portatil: 1, polvo_espora: 6 },
    first:
      "Recuerdo la tierra antes del primer paso. Tómala con cuidado: es lo único que no se repone.",
    again: "Vuelves. La tierra también.",
  },
  tejedora_madre: {
    id: "tejedora_madre",
    name: "Tejedora madre",
    altar: "altar_guardian_mares",
    seed: "semilla_vena_2",
    offers: { hilo: 8, lumita: 1 },
    first:
      "Escuché al sueño y el sueño me escuchó. Llévate su ritmo; que no se te enrede.",
    again: "Aún guardo el eco de tu pisada.",
  },
  coloso_de_cuarzo: {
    id: "coloso_de_cuarzo",
    name: "Coloso de cuarzo",
    altar: "altar_guardian_corazon",
    seed: "semilla_vena_3",
    offers: { fragmento_cuarzo: 4, esencia_raiz: 3, telurita: 1 },
    first:
      "Quise que latiera a mi paso. Aprende de mi error: el fuego no se manda.",
    again: "No me pidas perdón. Pídeselo a él, cuando lata.",
  },
};

export function guardianDef(id) {
  return GUARDIANS[id] ?? null;
}

export function guardianByAltar(blockName) {
  for (const d of Object.values(GUARDIANS)) if (d.altar === blockName) return d;
  return null;
}

export function guardianOfferText(def) {
  return Object.entries(def.offers)
    .map(([k, v]) => `${v} ${getItem(k)?.name ?? k}`)
    .join(" + ");
}

export function hasOffer(inventory, def) {
  for (const [id, n] of Object.entries(def.offers)) {
    let count = 0;
    for (const s of inventory.slots) if (s && s.id === id) count += s.count;
    if (count < n) return false;
  }
  return true;
}

export function takeOffer(inventory, def) {
  for (const [id, n] of Object.entries(def.offers)) {
    let left = n;
    for (let i = 0; i < inventory.slots.length && left > 0; i++) {
      const s = inventory.slots[i];
      if (!s || s.id !== id) continue;
      const take = Math.min(left, s.count);
      inventory.take(i, take);
      left -= take;
    }
    if (left > 0) return false;
  }
  return true;
}
