// Estructuras especiales deterministas: cámaras de guardianes y Altar del Latido.
// Sin DOM/Three.js.
import { hash2 } from "../core/MathUtils.js";
import { SEA_LEVEL } from "../config.js";

export const GUARDIAN_CHAMBERS = [
  {
    id: "golem_de_musgo",
    layer: "raices",
    altar: "altar_guardian_raices",
    ring: [260, 520],
    yMin: 28,
    yMax: 52,
  },
  {
    id: "tejedora_madre",
    layer: "mares",
    altar: "altar_guardian_mares",
    ring: [320, 620],
    yMin: -5,
    yMax: 18,
  },
  {
    id: "coloso_de_cuarzo",
    layer: "corazon",
    altar: "altar_guardian_corazon",
    ring: [420, 760],
    yMin: -70,
    yMax: -30,
  },
];

export const LATIDO_ALTAR = {
  id: "altar_del_latido",
  layer: "corazon",
  altar: "altar_del_latido",
  ring: [520, 820],
  yMin: -95,
  yMax: -60,
};

function anchorFor(seed, key, ring) {
  const a = hash2(key * 97, seed ^ 0x7a11, seed ^ 0x33d) * Math.PI * 2;
  const t = hash2(seed ^ 0x00d5, key * 131, key * 17);
  const r = ring[0] + t * (ring[1] - ring[0]);
  return { x: Math.round(Math.cos(a) * r), z: Math.round(Math.sin(a) * r) };
}

export function chamberAnchor(seed, chamber) {
  const key =
    chamber.id === "golem_de_musgo"
      ? 1
      : chamber.id === "tejedora_madre"
        ? 2
        : 3;
  return { ...chamber, ...anchorFor(seed, key, chamber.ring) };
}

export function latidoAltarAnchor(seed) {
  return { ...LATIDO_ALTAR, ...anchorFor(seed, 4, LATIDO_ALTAR.ring) };
}

export function specialStructuresForChunk(
  seed,
  cx,
  cz,
  chunkSize = 16,
  pad = 8,
) {
  const minX = cx * chunkSize - pad;
  const maxX = cx * chunkSize + chunkSize - 1 + pad;
  const minZ = cz * chunkSize - pad;
  const maxZ = cz * chunkSize + chunkSize - 1 + pad;
  const list = [
    ...GUARDIAN_CHAMBERS.map((c) => chamberAnchor(seed, c)),
    latidoAltarAnchor(seed),
  ];
  return list.filter(
    (s) => s.x >= minX && s.x <= maxX && s.z >= minZ && s.z <= maxZ,
  );
}

export function structureBlocks(structure) {
  const out = [];
  const floor =
    structure.altar === "altar_del_latido" ? "stone_bricks" : "cobblestone";
  const trim =
    structure.altar === "altar_del_latido" ? "obsidian" : "mossy_cobblestone";
  // small platform 5x5
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
      out.push({ dx, dy: 0, dz, block: edge ? trim : floor });
    }
  }
  // pillars at corners
  for (const [dx, dz] of [
    [-2, -2],
    [2, -2],
    [-2, 2],
    [2, 2],
  ]) {
    for (let dy = 1; dy <= 3; dy++)
      out.push({ dx, dy, dz, block: "stone_bricks" });
    out.push({ dx, dy: 4, dz, block: "farol_de_cristal" });
  }
  // altar in center
  out.push({ dx: 0, dy: 1, dz: 0, block: structure.altar });
  // clear some air above platform
  for (let dy = 1; dy <= 4; dy++) {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0 && dy === 1) continue; // altar
        out.push({ dx, dy, dz, block: "air" });
      }
    }
  }
  return out;
}
