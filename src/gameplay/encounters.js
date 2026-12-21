// Encuentros opcionales (0.3): lógica pura de estado y progreso.
// Sin DOM/Three.js.
export const ENCOUNTER_DEFS = {
  trufo: {
    id: "trufo",
    name: "Trufo",
    duration: 90,
    kind: "feed",
    mob: "trufero",
    rewardPolvo: 25,
  },
  zorro_guia: {
    id: "zorro_guia",
    name: "Zorro guía",
    duration: 75,
    kind: "follow",
    mob: "zorro_cuarzo",
    rewardPolvo: 30,
  },
  fanal_perdida: {
    id: "fanal_perdida",
    name: "Fanal perdida",
    duration: 75,
    kind: "light",
    mob: "fanal",
    rewardPolvo: 30,
  },
};

export function startEncounter(type, pos, now = 0) {
  const def = ENCOUNTER_DEFS[type];
  if (!def || !pos) return null;
  return {
    type: def.id,
    startedAt: now,
    timeLeft: def.duration,
    progress: 0,
    done: false,
    failed: false,
    x: pos.x,
    y: pos.y,
    z: pos.z,
    mobId: null,
  };
}

export function tickEncounter(enc, dt, ctx = {}) {
  if (!enc || enc.done || enc.failed) return enc;
  const def = ENCOUNTER_DEFS[enc.type];
  if (!def) return { ...enc, failed: true };
  const next = { ...enc, timeLeft: Math.max(0, enc.timeLeft - dt) };
  if (def.kind === "follow") {
    if (ctx.near && !ctx.sprinting)
      next.progress = Math.min(30, next.progress + dt);
    else if (ctx.near && ctx.sprinting)
      next.progress = Math.max(0, next.progress - dt * 0.5);
  } else if (def.kind === "feed") {
    if (ctx.fed) next.progress = 1;
  } else if (def.kind === "light") {
    if (ctx.lit && ctx.near) next.progress = Math.min(8, next.progress + dt);
  }
  const goal = def.kind === "follow" ? 30 : def.kind === "feed" ? 1 : 8;
  if (next.progress >= goal) {
    next.done = true;
    next.timeLeft = 0;
  } else if (next.timeLeft <= 0) {
    next.failed = true;
  }
  return next;
}
