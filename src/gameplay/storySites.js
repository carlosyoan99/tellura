// Sitios deterministas de historias paralelas (XVII): anclas puras.
import { hash2 } from "../core/MathUtils.js";
import { SEA_LEVEL } from "../config.js";

export const STORY_SITES = [
  {
    id: "linterna_apagada",
    layer: "altos",
    name: "La linterna que no se apagó",
    ring: [180, 320],
    radius: 30,
    item: "farol_portatil",
    reward: "Ruta segura y el oficio de llevar luz (hallarla o fabricarla)",
    hint: "En los Altos, busca un sendero de piedra con un cofre junto a una antorcha aún encendida. Si no lo encuentras, Runa puede responder con sus manos: fabrica un farol portátil.",
    text: "Alguien dejó una luz encendida y no volvió. Runa reconoce el gesto: cuidar el camino también es una forma de reparar.",
  },
  {
    id: "faro_caido",
    layer: "raices",
    name: "El Faro caído",
    ring: [320, 520],
    radius: 40,
    item: "faro",
    reward: "Una ruta segura y 25 Polvo de Veta al devolverle la luz",
    hint: "En las Raíces, busca un Faro caído entre escombros. No hace falta moverlo: enciende otro Faro y devuélvele compañía a la ruta (el segundo Faro basta).",
    text: "El metal frío guarda el calor de una vieja vigilia. Runa no responde con nostalgia: responde encendiendo otro fuego.",
  },
  {
    id: "cuaderno_mojado",
    layer: "mares",
    name: "El cuaderno mojado",
    ring: [420, 680],
    radius: 36,
    item: "cuaderno_mojado",
    reward: "Notas legibles sobre paciencia, escucha y el eco",
    hint: "En los Mares Huecos, busca un campamento hundido con cofre o lee la lámpada de esa capa. El agua borró la tinta, no el mensaje.",
    text: "Las páginas se hincharon, pero la idea sigue clara: esperar, escuchar y no confundir el eco con la voz. Runa guarda la lección antes que el botín.",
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
    radius: site.radius,
    item: site.item ?? null,
    reward: site.reward ?? "",
    hint: site.hint ?? "",
    text: site.text ?? "",
  };
}

export function storySites(seed) {
  return STORY_SITES.map((s) => storySiteAnchor(seed, s));
}

export function storySiteById(seed, id) {
  return storySites(seed).find((s) => s.id === id) ?? null;
}
