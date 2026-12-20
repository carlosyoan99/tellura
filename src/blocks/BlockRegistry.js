// Registro central de bloques. Los IDs numéricos se asignan por orden de
// definición y son idénticos en el hilo principal y en los workers.

export const RENDER = { CUBE: "cube", CROSS: "cross", LIQUID: "liquid" };

const defs = [];
const byName = new Map();

const pretty = (n) =>
  n.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export function defineBlock(name, props = {}) {
  if (byName.has(name)) throw new Error(`Bloque duplicado: ${name}`);
  const opaque = props.opaque ?? true;
  const def = {
    id: defs.length,
    name,
    displayName: props.displayName ?? pretty(name),
    solid: props.solid ?? true,
    opaque,
    render: props.render ?? RENDER.CUBE,
    textures: props.textures ?? { all: name },
    hardness: props.hardness ?? 1,
    tool: props.tool ?? null,
    minTier: props.minTier ?? 0,
    drops: props.drops === undefined ? name : props.drops,
    light: props.light ?? 0,
    lightOpacity: props.lightOpacity ?? (opaque ? 15 : 0),
    liquid: props.liquid ?? false,
    gravity: props.gravity ?? false,
    tint: props.tint ?? null,
    interact: props.interact ?? null,
    flammable: props.flammable ?? false,
    sound: props.sound ?? "stone",
    replaceable: props.replaceable ?? false,
    collision: props.collision ?? props.solid ?? true,
    hurt: props.hurt ?? 0,
    ...props,
  };
  defs.push(def);
  byName.set(name, def);
  return def.id;
}

export const getBlock = (id) => defs[id] ?? defs[0];
export const blockByName = (name) => byName.get(name);
export const blockCount = () => defs.length;
export const allBlocks = () => defs;
export const isOpaque = (id) => defs[id]?.opaque === true;
export const isSolid = (id) => defs[id]?.collision === true;
export const isLiquid = (id) => defs[id]?.liquid === true;

/** Textura de una cara concreta: face = 'top'|'bottom'|'side'|'north'... */
export function faceTexture(def, face) {
  const t = def.textures;
  if (typeof t === "string") return t;
  if (t[face]) return t[face];
  if (face === "top" || face === "bottom") return t[face] ?? t.all ?? t.side;
  return t.side ?? t.all ?? t.top;
}
