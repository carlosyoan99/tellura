// Ruinas del Códice: datos canónicos, posición determinista y lectura.
// Lógica pura (sin DOM ni Three.js).
import { hash2 } from "../core/MathUtils.js";
import { SEA_LEVEL } from "../config.js";

export const RUIN_READ_RADIUS = 5;

export const RUINS = [
  {
    id: 1,
    layer: "altos",
    name: "El primer Faro",
    text: "Encendimos este Faro para oír hasta dónde llegaba la tierra. Llegaba más hondo que cualquier cuerda. Dejamos la lámpara lista: quien baje, que no baje con prisa.",
    ring: [120, 250],
    symbol: "faro",
  },
  {
    id: 2,
    layer: "altos",
    name: "Cuaderno de escucha",
    text: "Pegué la oreja a la piedra tres noches seguidas. No es un temblor: es un ritmo. Cada vez que lo cuento, mis compañeros bajan la voz.",
    ring: [250, 450],
    symbol: "eco",
  },
  {
    id: 3,
    layer: "raices",
    name: "La grieta del musgo",
    text: "El primero que encontró el Corazón no volvió a hablarnos: volvió a escuchar. Se quedó en el umbral para que nadie bajara a la carrera.",
    ring: [300, 600],
    symbol: "musgo",
  },
  {
    id: 4,
    layer: "mares",
    name: "El embarcadero",
    text: "El agua repite el pulso con retraso. Hay quien jura que contesta. Aprendimos a callar para que terminara la frase.",
    ring: [400, 700],
    symbol: "onda",
  },
  {
    id: 5,
    layer: "corazon",
    name: "La última lámpara",
    text: "No lo despertamos: lo forzamos, y se partió en tres ritmos. Si estás leyendo esto, la brújula te trajo a mí. No te pido que me despiertes. Te pido que decidas.",
    ring: [500, 800],
    symbol: "extrano", // gancho de expansión: no coincide con los demás
  },
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/** Posición determinista de una ruina a partir de la semilla del mundo. */
export function ruinAnchor(seed, ruin) {
  const a = hash2(ruin.id * 97, seed ^ 0x51a7, seed ^ 0xa11c) * Math.PI * 2;
  const t = hash2(seed ^ 0x00d1, ruin.id * 131, ruin.id * 17);
  const r = ruin.ring[0] + t * (ruin.ring[1] - ruin.ring[0]);
  return {
    id: ruin.id,
    x: Math.round(Math.cos(a) * r),
    z: Math.round(Math.sin(a) * r),
  };
}

export function ruinLayout(seed) {
  return RUINS.map((r) => ({ ...r, ...ruinAnchor(seed, r) }));
}

export function ruinById(id) {
  return RUINS.find((r) => r.id === id) ?? null;
}

export function nearestRuin(seed, pos, maxDist = 99999) {
  let best = null;
  let bestD = Infinity;
  for (const r of ruinLayout(seed)) {
    const d = Math.hypot(r.x - pos.x, r.z - pos.z);
    if (d <= maxDist && d < bestD) {
      bestD = d;
      best = { ...r, distance: d };
    }
  }
  return best;
}

export function ruinsNear(seed, pos, radius) {
  return ruinLayout(seed)
    .map((r) => ({ ...r, distance: Math.hypot(r.x - pos.x, r.z - pos.z) }))
    .filter((r) => r.distance <= radius)
    .sort((a, b) => a.distance - b.distance);
}

/** ¿El chunk (cx,cz) intersecta el área de una ruina? */
export function ruinsForChunk(seed, cx, cz, chunkSize = 16, pad = 6) {
  const minX = cx * chunkSize - pad;
  const maxX = cx * chunkSize + chunkSize - 1 + pad;
  const minZ = cz * chunkSize - pad;
  const maxZ = cz * chunkSize + chunkSize - 1 + pad;
  return ruinLayout(seed).filter(
    (r) => r.x >= minX && r.x <= maxX && r.z >= minZ && r.z <= maxZ,
  );
}

/**
 * Huella pequeña de ruina: lista de bloques relativos al ancla.
 * Devuelve [{dx,dy,dz,block}] donde dy es relativo a la altura de superficie.
 * Estructura pequeña (cabe en ~5x5) para evitar problemas de chunks.
 */
export function ruinBlocks(ruin) {
  // base: plataforma de piedra musgosa con un pilar y una "lámpara"/señal.
  const out = [];
  const B = {
    stone: "stone_bricks",
    moss: "mossy_cobblestone",
    lamp: "farol_de_cristal",
    book: "bookshelf",
    base: "cobblestone",
  };
  // plataforma 3x3
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++)
      out.push({
        dx,
        dy: 0,
        dz,
        block: (dx + dz) % 2 === 0 ? B.moss : B.stone,
      });
  // pilar central
  for (let dy = 1; dy <= 3; dy++)
    out.push({ dx: 0, dy, dz: 0, block: B.stone });
  // señal superior: lámpara normal; la ruina 5 lleva símbolo distinto (obsidiana)
  out.push({
    dx: 0,
    dy: 4,
    dz: 0,
    block: ruin.symbol === "extrano" ? "obsidian" : B.lamp,
  });
  // detalle lateral
  out.push({ dx: 1, dy: 1, dz: 0, block: B.book });
  out.push({ dx: -1, dy: 1, dz: 0, block: B.base });
  // marca en el suelo (gancho visual distinto para la ruina extraña)
  if (ruin.symbol === "extrano") {
    out.push({ dx: 1, dy: 0, dz: 1, block: "obsidian" });
    out.push({ dx: -1, dy: 0, dz: -1, block: "obsidian" });
  } else {
    out.push({ dx: 1, dy: 0, dz: 1, block: B.base });
  }
  return out;
}

export function codexEntries(readIds = []) {
  const set = new Set(readIds);
  return RUINS.map((r) => ({
    id: r.id,
    name: r.name,
    layer: r.layer,
    text: r.text,
    symbol: r.symbol,
    read: set.has(r.id),
  }));
}
