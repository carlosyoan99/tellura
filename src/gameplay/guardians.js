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

/** Definición del guardián por id, o null si no existe. */
export function guardianDef(id) {
  return id ? (GUARDIANS[id] ?? null) : null;
}

/** Definición del guardián asociado a un bloque-altar, o null. */
export function guardianByAltar(blockName) {
  if (!blockName) return null;
  for (const d of Object.values(GUARDIANS)) if (d.altar === blockName) return d;
  return null;
}

/** Texto legible de la ofrenda requerida (para UX, sin marcadores). */
export function guardianOfferText(def) {
  const offers = def?.offers;
  if (!offers || typeof offers !== "object") return "";
  return Object.entries(offers)
    .filter(([, n]) => Number(n) > 0)
    .map(([id, n]) => `${n} ${getItem(id)?.name ?? id}`)
    .join(" + ");
}

/** Comprueba si el inventario contiene la ofrenda completa. */
export function hasOffer(inventory, def) {
  const offers = def?.offers;
  if (!offers || typeof offers !== "object") return false;
  const slots = inventory?.slots ?? [];
  for (const [id, n] of Object.entries(offers)) {
    const need = Math.max(0, Number(n) || 0);
    if (need <= 0) continue;
    let count = 0;
    for (const s of slots) if (s && s.id === id) count += s.count;
    if (count < need) return false;
  }
  return true;
}

/**
 * Consume la ofrenda del inventario. Atómica: solo descuenta si está completa.
 * Devuelve true si se consumió.
 */
export function takeOffer(inventory, def) {
  if (!hasOffer(inventory, def)) return false;
  const offers = def.offers;
  for (const [id, n] of Object.entries(offers)) {
    let left = Math.max(0, Number(n) || 0);
    if (left <= 0) continue;
    for (let i = 0; i < inventory.slots.length && left > 0; i++) {
      const s = inventory.slots[i];
      if (!s || s.id !== id) continue;
      const take = Math.min(left, s.count);
      inventory.take(i, take);
      left -= take;
    }
  }
  return true;
}
