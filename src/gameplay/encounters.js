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
    item: "minerales_raros",
    hint: "Noche, cerca del Faro, sin manada. Dale comida y espera sin apurarlo.",
    desc: "Un trufero solitario husmea la tierra blanda. No quiere pelea: quiere paciencia.",
    steps: [
      "Acércate despacio, sin correr.",
      "Ofrécele una manzana cuando esté cerca.",
      "Espera a que confíe; la calma también es una respuesta.",
    ],
    startText: "Trufo aparece entre raíces y olfatea el aire.",
    doneText:
      "Trufo acepta la ofrenda y deja una pista tranquila entre la tierra.",
    failText: "Trufo se aleja, sin prisa. Tal vez vuelva otra noche.",
  },
  zorro_guia: {
    id: "zorro_guia",
    name: "Zorro guía",
    duration: 75,
    kind: "follow",
    mob: "zorro_cuarzo",
    rewardPolvo: 30,
    item: "geoda_cuarzo",
    hint: "Sigue al zorro de cuarzo ~30 s sin correr ni asustarlo.",
    desc: "Un zorro de cuarzo mira hacia atrás, como esperando que alguien lo entienda.",
    steps: [
      "Sigue al zorro a distancia.",
      "No corras: si te apresuras, se aparta.",
      "Mantén la calma hasta que te muestre su nido.",
    ],
    startText: "Un zorro de cuarzo te mira y echa a andar, lento.",
    doneText:
      "El zorro guía se detiene junto a un brillo de cuarzo y desaparece en calma.",
    failText: "El zorro guía se pierde entre los riscos.",
  },
  fanal_perdida: {
    id: "fanal_perdida",
    name: "Fanal perdida",
    duration: 75,
    kind: "light",
    mob: "fanal",
    rewardPolvo: 30,
    item: "luz_fanal",
    hint: "En una cueva somera, ilumina a la fanal con una luz cercana (3 bloques).",
    desc: "Una pequeña luz viva tiembla en la oscuridad, lejos de su lago.",
    steps: [
      "Acércate con una antorcha o farol encendido.",
      "Mantén la luz cerca sin perderla de vista.",
      "Guíala con calma hasta que su brillo se estabilice.",
    ],
    startText: "Una fanal perdida parpadea, buscando un camino.",
    doneText:
      "La fanal se orienta con tu luz y deja un rastro suave hacia el agua.",
    failText: "La fanal se apaga un momento y se pierde en la cueva.",
  },
};

function goalFor(def) {
  if (!def) return 1;
  if (def.kind === "follow") return 30;
  if (def.kind === "feed") return 1;
  if (def.kind === "light") return 8;
  return 1;
}

function stageFor(def, progress, goal, ctx = {}) {
  if (!def) return "perdido";
  if (progress >= goal) return "completado";
  if (def.kind === "feed") {
    if (ctx.fed) return "ofrenda";
    return ctx.near ? "confianza" : "acercamiento";
  }
  if (def.kind === "follow") {
    if (ctx.sprinting && ctx.near) return "asustado";
    if (progress > 0) return "siguiendo";
    return ctx.near ? "encuentro" : "busqueda";
  }
  if (def.kind === "light") {
    if (ctx.lit && ctx.near) return "guiando";
    if (ctx.near) return "cerca";
    return "busqueda";
  }
  return "encuentro";
}

function messageFor(def, stage) {
  if (!def) return "";
  const byStage = {
    acercamiento: "Acércate despacio. Trufo todavía duda.",
    confianza: "Trufo huele la comida. No lo apresures.",
    ofrenda: "Trufo acepta la ofrenda con calma.",
    encuentro: "El zorro guía te ha visto. Camina, no corras.",
    siguiendo: "El zorro guía sigue adelante. Mantén el paso.",
    asustado: "El zorro se tensa si corres. Baja el ritmo.",
    busqueda:
      def.kind === "light"
        ? "La fanal busca una luz constante."
        : "El encuentro aún no se define.",
    cerca: "La fanal te siente cerca. Enciende una luz.",
    guiando: "La luz la calma. Sigue guiándola.",
    completado: def.doneText || "Encuentro completado.",
    perdido: def.failText || "El encuentro se desvanece.",
  };
  return byStage[stage] || def.desc || "";
}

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
    stage: "encuentro",
    message: def.startText || "",
    hint: def.hint || "",
    patience: 0,
  };
}

export function tickEncounter(enc, dt, ctx = {}) {
  if (!enc || enc.done || enc.failed) return enc;
  const def = ENCOUNTER_DEFS[enc.type];
  if (!def)
    return {
      ...enc,
      failed: true,
      stage: "perdido",
      message: "El encuentro se desvanece.",
    };
  const next = { ...enc, timeLeft: Math.max(0, enc.timeLeft - dt) };
  if (def.kind === "follow") {
    if (ctx.near && !ctx.sprinting)
      next.progress = Math.min(30, next.progress + dt);
    else if (ctx.near && ctx.sprinting)
      next.progress = Math.max(0, next.progress - dt * 0.5);
  } else if (def.kind === "feed") {
    if (ctx.fed) next.progress = 1;
    if (ctx.near && !ctx.sprinting) next.patience = (next.patience || 0) + dt;
  } else if (def.kind === "light") {
    if (ctx.lit && ctx.near) next.progress = Math.min(8, next.progress + dt);
  }
  const goal = goalFor(def);
  const stage = stageFor(def, next.progress, goal, ctx);
  next.stage = stage;
  next.message = messageFor(def, stage);
  next.goal = goal;
  if (next.progress >= goal) {
    next.done = true;
    next.timeLeft = 0;
    next.stage = "completado";
    next.message = def.doneText || next.message;
  } else if (next.timeLeft <= 0) {
    next.failed = true;
    next.stage = "perdido";
    next.message = def.failText || next.message;
  }
  return next;
}

export function encounterProgress(enc) {
  const def = ENCOUNTER_DEFS[enc?.type];
  const goal = goalFor(def);
  if (!enc || goal <= 0) return 0;
  return Math.max(0, Math.min(1, (Number(enc.progress) || 0) / goal));
}
