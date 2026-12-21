// Sitios deterministas de historias paralelas (XVII): anclas puras.
import { hash2 } from "../core/MathUtils.js";
import { SEA_LEVEL } from "../config.js";

export const STORY_SITES = [
  {
    id: "linterna_apagada",
    layer: "altos",
    name: "La linterna que no se apagó",
    ring: [180, 320],
  },
  {
    id: "faro_caido",
    layer: "raices",
    name: "El Faro caído",
    ring: [320, 520],
  },
  {
    id: "cuaderno_mojado",
    layer: "mares",
    name: "El cuaderno mojado",
    ring: [420, 680],
  },
];

export function storySiteAnchor(seed, site) {
  const a =
    hash2(site.id.length * 97, seed ^ 0x7a17, seed ^ 0x51c3) * Math.PI * 2;
  const t = hash2(seed ^ 0x00d1, site.id.length * 131, 77);
  const r = site.ring[0] + t * (site.ring[1] - site.ring[0]);
  return {
    id: site.id,
    name: site.name,
    layer: site.layer,
    x: Math.round(Math.cos(a) * r),
    z: Math.round(Math.sin(a) * r),
  };
}

export function storySites(seed) {
  return STORY_SITES.map((s) => storySiteAnchor(seed, s));
}

export function storySiteById(seed, id) {
  return storySites(seed).find((s) => s.id === id) ?? null;
}
