// Líquidos dinámicos: agua y lava caen y se extienden por caras laterales e
// inferiores con niveles deterministas. Lógica pura (sin Three.js ni DOM).
//
// Los manantiales son `water` y `lava` (nivel 8, permanentes). Los niveles
// 1..7 y la caída (`water_falling` / `lava_falling`) son bloques al final de
// `blocks.js`, así que el guardado binario no necesita cambios.
import "../blocks/blocks.js";
import { blockByName, getBlock } from "../blocks/BlockRegistry.js";
import { WORLD_HEIGHT } from "../config.js";

export const FLUID_TICK = 0.25;
export const WATER_MAX_SPREAD = 7;
export const LAVA_MAX_SPREAD = 3;

const BASE_HEIGHT = { water: 0.875, lava: 0.9 };
const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const infoById = new Map();
const idByKey = new Map();

function registerLiquid(name, kind, props) {
  const def = blockByName(name);
  if (!def) throw new Error(`Líquido desconocido: ${name}`);
  const info = Object.freeze({ kind, ...props });
  infoById.set(def.id, info);
  const key = props.source
    ? `${kind}:source`
    : props.falling
      ? `${kind}:falling`
      : `${kind}:${props.amount}`;
  idByKey.set(key, def.id);
}
registerLiquid("water", "water", {
  amount: 8,
  source: true,
  falling: false,
});
registerLiquid("lava", "lava", {
  amount: 8,
  source: true,
  falling: false,
});
for (let lvl = 1; lvl <= 7; lvl++) {
  registerLiquid(`water_${lvl}`, "water", {
    amount: lvl,
    source: false,
    falling: false,
  });
  registerLiquid(`lava_${lvl}`, "lava", {
    amount: lvl,
    source: false,
    falling: false,
  });
}
registerLiquid("water_falling", "water", {
  amount: 8,
  source: false,
  falling: true,
});
registerLiquid("lava_falling", "lava", {
  amount: 8,
  source: false,
  falling: true,
});

/** Datos del bloque líquido o null si no es agua/lava (incluye niveles). */
export function liquidInfo(id) {
  return infoById.get(id) ?? null;
}

export const isLiquidOfKind = (id, kind) =>
  liquidInfo(id)?.kind === kind || false;

/** ID de bloque para un nivel (1..8), manantial o caída. */
export function liquidBlockId(
  kind,
  amount,
  { source = false, falling = false } = {},
) {
  if (source) return idByKey.get(`${kind}:source`) ?? 0;
  if (falling) return idByKey.get(`${kind}:falling`) ?? 0;
  const lvl = Math.max(1, Math.min(7, Math.floor(amount)));
  return idByKey.get(`${kind}:${lvl}`) ?? 0;
}

/** Altura visual de la superficie (0..1) dentro de la celda. */
export function liquidSurfaceHeight(idOrInfo) {
  const info = typeof idOrInfo === "number" ? liquidInfo(idOrInfo) : idOrInfo;
  if (!info) return 0;
  return BASE_HEIGHT[info.kind] * (info.amount / 8);
}

export function maxSpreadOf(kind) {
  return kind === "lava" ? LAVA_MAX_SPREAD : WATER_MAX_SPREAD;
}

const loaded = (world, x, z) =>
  typeof world.isLoadedAt === "function" ? world.isLoadedAt(x, z) : true;

function outgoing(info) {
  if (info.source || info.falling) return maxSpreadOf(info.kind);
  return Math.max(0, Math.min(info.amount - 1, maxSpreadOf(info.kind)));
}

/** ¿Se puede verter líquido en esta celda? (aire, planta u otro líquido) */
function canAccept(world, x, y, z, kind) {
  if (y < 0 || y >= WORLD_HEIGHT) return false;
  if (!loaded(world, x, z)) return false;
  const id = world.getBlock(x, y, z);
  if (id === 0) return true;
  const info = liquidInfo(id);
  if (info) return info.kind !== kind; // contacto agua/lava: reacción
  return getBlock(id).replaceable === true;
}

/**
 * Simulador determinista por ticks fijos. Mantiene una cola ordenada de celdas
 * pendientes y devuelve los cambios aplicados al mundo para que ChunkManager
 * actualice luz, malla y guardado.
 */
export class FluidSimulator {
  constructor({ interval = FLUID_TICK, maxPerTick = 64 } = {}) {
    this.interval = interval;
    this.maxPerTick = maxPerTick;
    this.pending = new Map();
    this.acc = 0;
  }

  reset() {
    this.pending.clear();
    this.acc = 0;
  }

  _key(x, y, z) {
    return `${x},${y},${z}`;
  }

  schedule(x, y, z) {
    const k = this._key(x, y, z);
    if (!this.pending.has(k)) this.pending.set(k, [x, y, z]);
  }

  /** Programa una celda y sus seis vecinas (útil tras romper/colocar). */
  scheduleAround(x, y, z) {
    this.schedule(x, y, z);
    this.schedule(x + 1, y, z);
    this.schedule(x - 1, y, z);
    this.schedule(x, y + 1, z);
    this.schedule(x, y - 1, z);
    this.schedule(x, y, z + 1);
    this.schedule(x, y, z - 1);
  }

  /**
   * Marca las celdas de un chunk recién generado que pueden cambiar:
   * manantiales con algún hueco/reacción al lado y líquidos en movimiento.
   */
  seedChunk(world, chunk) {
    const baseX = chunk.cx * 16,
      baseZ = chunk.cz * 16;
    for (let y = 0; y < WORLD_HEIGHT; y++) {
      for (let z = 0; z < 16; z++) {
        for (let x = 0; x < 16; x++) {
          const id = chunk.blocks[(y << 8) | (z << 4) | x];
          if (!id) continue;
          const info = liquidInfo(id);
          if (!info) continue;
          if (this._needsUpdate(world, baseX + x, y, baseZ + z, info))
            this.schedule(baseX + x, y, baseZ + z);
        }
      }
    }
  }

  /** Revisa el borde de un chunk vecino cuando se carga un chunk nuevo. */
  seedChunkBorder(world, chunk) {
    const baseX = chunk.cx * 16,
      baseZ = chunk.cz * 16;
    const visit = (x, z) => {
      const wx = baseX + x,
        wz = baseZ + z;
      for (let y = 0; y < WORLD_HEIGHT; y++) {
        const id = world.getBlock(wx, y, wz);
        if (!id) continue;
        const info = liquidInfo(id);
        if (info && this._needsUpdate(world, wx, y, wz, info))
          this.schedule(wx, y, wz);
      }
    };
    for (let t = 0; t < 16; t++) {
      visit(t, 0);
      visit(t, 15);
      visit(0, t);
      visit(15, t);
    }
  }

  _needsUpdate(world, x, y, z, info) {
    if (!info.source) return true;
    if (y > 0) {
      const below = world.getBlock(x, y - 1, z);
      const bi = liquidInfo(below);
      if (bi && bi.kind === info.kind && !bi.source && !bi.falling) return true;
      if (canAccept(world, x, y - 1, z, info.kind)) return true;
    }
    for (const [dx, dz] of SIDES) {
      if (!loaded(world, x + dx, z + dz)) continue;
      const nid = world.getBlock(x + dx, y, z + dz);
      const ni = liquidInfo(nid);
      if (ni && ni.kind === info.kind && !ni.source && !ni.falling) return true;
      if (canAccept(world, x + dx, y, z + dz, info.kind)) return true;
    }
    return false;
  }

  _set(world, x, y, z, newId, changes) {
    const old = world.getBlock(x, y, z);
    if (old === newId) return false;
    world.setBlock(x, y, z, newId);
    changes.push({ x, y, z, old, id: newId });
    this.scheduleAround(x, y, z);
    return true;
  }

  _solidReactionId(a, b) {
    // El manantial de lava en contacto con agua forma obsidiana; el lava
    // que fluye forma piedra. Determinista y sin ambigüedad de orden.
    const lava = a.kind === "lava" ? a : b;
    return lava.source ? blockByName("obsidian").id : blockByName("stone").id;
  }

  _updateCell(world, x, y, z, changes) {
    if (y < 0 || y >= WORLD_HEIGHT || !loaded(world, x, z)) return;
    const id = world.getBlock(x, y, z);
    let info = liquidInfo(id);
    if (!info) return;
    const kind = info.kind;

    // 1) Los bloques en movimiento recalculan su nivel según su suministro.
    if (!info.source) {
      const above = liquidInfo(world.getBlock(x, y + 1, z));
      let desired;
      if (above && above.kind === kind) {
        desired = liquidBlockId(kind, 8, { falling: true });
      } else {
        let supply = 0;
        let unknownEdge = false;
        for (const [dx, dz] of SIDES) {
          if (!loaded(world, x + dx, z + dz)) {
            // Vecino fuera de chunks cargados: no asumimos "aire" para evitar
            // borrar líquido que en realidad sigue alimentado al otro lado.
            unknownEdge = true;
            continue;
          }
          const ni = liquidInfo(world.getBlock(x + dx, y, z + dz));
          if (!ni || ni.kind !== kind) continue;
          supply = Math.max(supply, outgoing(ni));
        }
        if (supply <= 0) {
          if (unknownEdge) {
            // Borde descargado: no borrar (puede estar alimentado fuera), pero
            // seguir con caída/extensión para no congelar el flujo.
            desired = null;
          } else {
            this._set(world, x, y, z, 0, changes);
            return;
          }
        } else {
          desired = liquidBlockId(kind, supply);
        }
      }
      if (desired && desired !== id) {
        this._set(world, x, y, z, desired, changes);
        info = liquidInfo(desired);
      }
    }

    // 2) Caída: si debajo hay hueco u otro líquido, se vierte hacia abajo.
    let openBelow = false;
    if (y > 0 && loaded(world, x, z)) {
      const belowId = world.getBlock(x, y - 1, z);
      const belowInfo = liquidInfo(belowId);
      if (belowInfo && belowInfo.kind !== kind) {
        const hard = this._solidReactionId(info, belowInfo);
        this._set(world, x, y - 1, z, hard, changes);
      } else if (belowInfo && belowInfo.kind === kind) {
        if (!belowInfo.source && !belowInfo.falling) {
          const fallId = liquidBlockId(kind, 8, { falling: true });
          if (belowId !== fallId)
            this._set(world, x, y - 1, z, fallId, changes);
        } else {
          this.schedule(x, y - 1, z);
        }
      } else if (
        belowId === 0 ||
        (getBlock(belowId).replaceable && !getBlock(belowId).liquid)
      ) {
        openBelow = true;
        const fallId = liquidBlockId(kind, 8, { falling: true });
        if (belowId !== fallId) this._set(world, x, y - 1, z, fallId, changes);
      }
    }

    // 3) Extensión lateral solo si está apoyado (abajo sólido o mismo líquido).
    if (openBelow) return;
    const out = outgoing(info);
    if (out < 1) return;
    for (const [dx, dz] of SIDES) {
      const nx = x + dx,
        nz = z + dz;
      if (!loaded(world, nx, nz)) continue;
      const nid = world.getBlock(nx, y, nz);
      const ni = liquidInfo(nid);
      if (ni) {
        if (ni.kind !== kind) {
          const hard = this._solidReactionId(info, ni);
          this._set(world, nx, y, nz, hard, changes);
          continue;
        }
        if (ni.source || ni.falling) continue;
        if (ni.amount < out) {
          const desired = liquidBlockId(kind, out);
          if (desired !== nid) this._set(world, nx, y, nz, desired, changes);
        }
        continue;
      }
      if (nid === 0 || getBlock(nid).replaceable) {
        const desired = liquidBlockId(kind, out);
        if (nid !== desired) this._set(world, nx, y, nz, desired, changes);
      }
    }
  }

  /** Ejecuta un tick fijo de simulación y devuelve los cambios aplicados. */
  tick(world) {
    const changes = [];
    const current = this.pending;
    this.pending = new Map();
    let processed = 0;
    for (const [key, pos] of current) {
      if (processed >= this.maxPerTick) {
        if (!this.pending.has(key)) this.pending.set(key, pos);
        continue;
      }
      processed++;
      this._updateCell(world, pos[0], pos[1], pos[2], changes);
    }
    return changes;
  }

  /** Avanza el reloj interno en pasos fijos; devuelve los cambios del mundo. */
  update(dt, world) {
    if (this.pending.size === 0) {
      this.acc = 0;
      return [];
    }
    this.acc += dt;
    const changes = [];
    let steps = 0;
    while (this.acc >= this.interval && steps < 4) {
      this.acc -= this.interval;
      steps++;
      changes.push(...this.tick(world));
      if (this.pending.size === 0) {
        this.acc = 0;
        break;
      }
    }
    if (steps === 4) this.acc = Math.min(this.acc, this.interval);
    return changes;
  }

  /** Número de celdas pendientes (para pruebas y depuración). */
  get pendingCount() {
    return this.pending.size;
  }
}
