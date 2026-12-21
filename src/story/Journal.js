// Diario del Prospector: encargos deterministas, hitos permanentes y bestiario.
// Lógica pura (sin DOM ni Three.js), validable y compartida por Game y las pruebas.
import { eventRoll } from "./EventDirector.js";
import { MOB_TYPES, MOB_IDS } from "../entities/EntityTypes.js";
import { getLayers } from "../config.js";
import { biomeCount } from "../world/biomes.js";

export const DAILY_REWARD = 20;
export const WEEKLY_REWARD = 50;
export const DAILY_COUNT = 3;
export const WEEKLY_COUNT = 1;

const toolRe = /^(pico|hacha|pala|espada)_(piedra|hierro|lumita|telurita)$/;
const logName = (name) => String(name ?? "").startsWith("log_");
const layerCount = () => getLayers().length;
const knownCreatures = (story) =>
  MOB_IDS.filter((id) => (story?.stats?.criaturas?.[id] ?? 0) > 0);

/** Semana de juego (1..): los días 1–7 son la semana 1. */
export function weekOf(day) {
  const d = Math.max(1, Math.floor(Number(day) || 1));
  return Math.floor((d - 1) / 7) + 1;
}

/** Clave de ocurrencia diaria: `id@d<día>`. */
export function dailyKey(taskId, day) {
  return `${taskId}@d${Math.max(1, Math.floor(Number(day) || 1))}`;
}

/** Clave de ocurrencia semanal: `id@w<semana>`. */
export function weeklyKey(taskId, day) {
  return `${taskId}@w${weekOf(day)}`;
}

export function occurrenceKey(task, day) {
  return task.kind === "weekly"
    ? weeklyKey(task.id, day)
    : dailyKey(task.id, day);
}

/**
 * Catálogo de encargos. `parts` describe los objetivos verificables; `onEvent`
 * traduce un evento del bus en avance (nunca hay fallo ni caducidad).
 */
export const TASKS = [
  {
    id: "muestra_mineral",
    name: "Muestra mineral",
    kind: "daily",
    desc: "Romper 16 bloques de mineral o veta.",
    parts: [{ key: "bloques", label: "bloques", goal: 16 }],
    onEvent: (e) =>
      e.type === "bloque_roto" && e.ore ? { part: "bloques", amount: 1 } : null,
  },
  {
    id: "lena_y_lumbre",
    name: "Leña y lumbre",
    kind: "daily",
    desc: "Talar 4 troncos y fabricar 8 palos.",
    parts: [
      { key: "troncos", label: "troncos", goal: 4 },
      { key: "palos", label: "palos", goal: 8 },
    ],
    onEvent: (e) => {
      if (e.type === "bloque_roto" && logName(e.name))
        return { part: "troncos", amount: 1 };
      if (e.type === "receta" && e.id === "palo")
        return {
          part: "palos",
          amount: Math.max(1, Math.floor(Number(e.count) || 1)),
        };
      return null;
    },
  },
  {
    id: "cosecha_serena",
    name: "Cosecha serena",
    kind: "daily",
    desc: "Recoger 6 manzanas.",
    parts: [{ key: "manzanas", label: "manzanas", goal: 6 }],
    onEvent: (e) =>
      e.type === "objeto_recogido" && e.id === "manzana"
        ? {
            part: "manzanas",
            amount: Math.max(1, Math.floor(Number(e.count) || 1)),
          }
        : null,
  },
  {
    id: "sendero_de_luz",
    name: "Sendero de luz",
    kind: "daily",
    desc: "Colocar 8 antorchas nuevas en una cueva (bajo el nivel del mar).",
    parts: [{ key: "antorchas", label: "antorchas", goal: 8 }],
    onEvent: (e) =>
      e.type === "bloque_colocado" && e.name === "torch" && e.underground
        ? { part: "antorchas", amount: 1 }
        : null,
  },
  {
    id: "observacion_natural",
    name: "Observación natural",
    kind: "daily",
    desc: "Avistar 3 tipos distintos de criatura.",
    parts: [
      { key: "tipos", label: "tipos avistados", goal: 3, distinct: true },
    ],
    onEvent: (e) =>
      e.type === "criatura_vista" && e.mob
        ? { part: "tipos", sub: String(e.mob), amount: 1 }
        : null,
  },
  {
    id: "descenso_sereno",
    name: "Descenso sereno",
    kind: "daily",
    desc: "Visitar una capa distinta a la última visitada.",
    parts: [{ key: "capas", label: "cambio de capa", goal: 1 }],
    onEvent: (e) =>
      e.type === "capa_vista" ? { part: "capas", amount: 1 } : null,
  },
  {
    id: "escucha_atenta",
    name: "Escucha atenta",
    kind: "daily",
    desc: "Acumular 10 s de Escuchar (Q).",
    parts: [{ key: "segundos", label: "segundos", goal: 10 }],
    onEvent: (e) =>
      e.type === "escuchar" && Number(e.seconds) > 0
        ? { part: "segundos", amount: Number(e.seconds) }
        : null,
  },
  {
    id: "manos_habiles",
    name: "Manos hábiles",
    kind: "daily",
    desc: "Fabricar una herramienta de piedra o superior.",
    parts: [{ key: "herramientas", label: "herramientas", goal: 1 }],
    onEvent: (e) =>
      e.type === "receta" && toolRe.test(String(e.id))
        ? { part: "herramientas", amount: 1 }
        : null,
  },
  {
    id: "hogar_calido",
    name: "Hogar cálido",
    kind: "daily",
    desc: "Colocar un horno y un cofre.",
    parts: [
      { key: "horno", label: "horno", goal: 1 },
      { key: "cofre", label: "cofre", goal: 1 },
    ],
    onEvent: (e) => {
      if (e.type !== "bloque_colocado") return null;
      if (e.name === "furnace") return { part: "horno", amount: 1 };
      if (e.name === "chest") return { part: "cofre", amount: 1 };
      return null;
    },
  },
  {
    id: "ofrenda_al_altar",
    name: "Ofrenda al Altar",
    kind: "daily",
    desc: "Canjear 20 Polvo de Veta en un Altar.",
    parts: [{ key: "polvo", label: "Polvo canjeado", goal: 20 }],
    // Reservado para 0.4 (Altar menor); no se ofrece hasta que exista.
    available: (s) => !!s.flags.altar_menor,
    onEvent: (e) =>
      e.type === "altar_canje" && Number(e.polvo) > 0
        ? { part: "polvo", amount: Number(e.polvo) }
        : null,
  },
  {
    id: "cartografia",
    name: "Cartografía",
    kind: "weekly",
    desc: "Visitar 3 biomas distintos.",
    parts: [{ key: "biomas", label: "biomas", goal: 3, distinct: true }],
    available: (s) => (s.stats?.biomasVistos?.length ?? 0) < biomeCount,
    onEvent: (e) =>
      e.type === "bioma_visto" && Number.isInteger(Number(e.biome))
        ? { part: "biomas", sub: String(e.biome), amount: 1 }
        : null,
  },
  {
    id: "expedicion_vertical",
    name: "Expedición vertical",
    kind: "weekly",
    desc: "Visitar una capa nueva.",
    parts: [{ key: "capa_nueva", label: "capa nueva", goal: 1 }],
    available: (s) => (s.stats?.capasVistas?.length ?? 0) < layerCount(),
    onEvent: (e) =>
      e.type === "capa_vista" && e.nueva
        ? { part: "capa_nueva", amount: 1 }
        : null,
  },
  {
    id: "gran_obra",
    name: "Gran obra",
    kind: "weekly",
    desc: "Añadir una comodidad a un Faro.",
    parts: [{ key: "comodidad", label: "comodidad añadida", goal: 1 }],
    available: (s) => !s.flags.faro_completo,
    onEvent: (e) =>
      e.type === "faro_comodidades" && Number(e.count) > 0
        ? { part: "comodidad", amount: 1 }
        : null,
  },
  {
    id: "bestiario_semanal",
    name: "Bestiario",
    kind: "weekly",
    desc: "Registrar una criatura nueva en el bestiario.",
    parts: [{ key: "criatura", label: "criatura nueva", goal: 1 }],
    available: (s) => knownCreatures(s).length < MOB_IDS.length,
    onEvent: (e) =>
      e.type === "criatura_vista" && e.mob && e.nueva !== false
        ? { part: "criatura", amount: 1 }
        : null,
  },
  {
    id: "vigilia",
    name: "Vigilia",
    kind: "weekly",
    desc: "Presenciar un Pulso o un Latido mayor.",
    parts: [{ key: "latido", label: "Latido presenciado", goal: 1 }],
    // Reservado para 0.4 (Pulso/Latido mayor); no se ofrece hasta que exista.
    available: (s) => !!(s.flags.pulso_visto || s.flags.latido_mayor),
    onEvent: (e) =>
      e.type === "latido_mayor" || e.type === "pulso"
        ? { part: "latido", amount: 1 }
        : null,
  },
];

export const TASK_BY_ID = Object.fromEntries(TASKS.map((t) => [t.id, t]));
export const MILESTONE_IDS = [
  "cartografo",
  "bestiario",
  "arquitecto",
  "veta_viva",
  "sin_luz",
  "codice_completo",
];

/** Hitos permanentes (una sola vez por mundo). */
export const MILESTONES = [
  {
    id: "cartografo",
    name: "Cartógrafo",
    condition: "6 biomas y 4 capas",
    reward: "Título + 200 Polvo de Veta",
    polvo: 200,
    unlocks: [],
    check: (s) =>
      s.stats.biomasVistos.length >= 6 &&
      s.stats.capasVistas.length >= layerCount(),
  },
  {
    id: "bestiario",
    name: "Bestiario",
    condition: "8 criaturas registradas",
    reward: "Título + receta cosmética",
    polvo: 0,
    unlocks: ["receta_cosmetica"],
    check: (s) => knownCreatures(s).length >= 8,
  },
  {
    id: "arquitecto",
    name: "Arquitecto",
    condition: "Faro con todas las comodidades",
    reward: "Título + estandarte",
    polvo: 0,
    unlocks: ["estandarte"],
    check: (s) => !!s.flags.faro_completo || s.decisions.hogar >= 5,
  },
  {
    id: "veta_viva",
    name: "Veta viva",
    condition: "Presenciar un Latido mayor",
    reward: "Título + 100 Polvo de Veta",
    polvo: 100,
    unlocks: [],
    check: (s) => !!s.flags.veta_viva || !!s.flags.latido_mayor,
  },
  {
    id: "sin_luz",
    name: "Sin luz",
    condition: "50 bloques de caverna sin antorchas",
    reward: "Título + 50 Polvo de Veta",
    polvo: 50,
    unlocks: [],
    check: (s) => s.stats.cavernaSinLuz >= 50,
  },
  {
    id: "codice_completo",
    name: "Códice completo",
    condition: "Leer las 5 ruinas",
    reward: "Receta del Yunque de vetas",
    polvo: 0,
    unlocks: ["receta_yunque_de_vetas"],
    check: (s) => s.ruinsRead.length >= 5 || s.decisions.ruinsRead >= 5,
  },
  {
    id: "trufo",
    name: "Trufo",
    kind: "parallel",
    condition:
      "Encontrar al trufero solitario, ofrecerle comida y darle tiempo",
    reward: "Historia paralela + 30 Polvo de Veta",
    polvo: 30,
    unlocks: [],
    note: "Trufo no busca dueño ni pelea. Aparece de noche, cerca de un Faro, y confía solo si la comida llega sin prisa.",
    check: (s) => !!s.flags.encuentro_trufo,
  },
  {
    id: "zorro_guia",
    name: "Zorro de cuarzo guía",
    kind: "parallel",
    condition: "Seguir al zorro de cuarzo sin correr hasta que confíe",
    reward: "Historia paralela + 30 Polvo de Veta",
    polvo: 30,
    unlocks: [],
    note: "El zorro de cuarzo no huye por miedo ciego: prueba tu ritmo. Si no lo persigues, te deja ver a dónde mira la piedra.",
    check: (s) => !!s.flags.encuentro_zorro_guia,
  },
  {
    id: "fanal_perdida",
    name: "Fanal perdida",
    kind: "parallel",
    condition: "Guiar a una fanal perdida manteniendo una luz cerca",
    reward: "Historia paralela + 30 Polvo de Veta",
    polvo: 30,
    unlocks: [],
    note: "En cuevas someras, una fanal perdida no ataca: se desorienta. Una luz constante le devuelve el camino hacia el agua.",
    check: (s) => !!s.flags.encuentro_fanal_perdida,
  },
  {
    id: "linterna_no_apagada",
    name: "La linterna que no se apagó",
    kind: "parallel",
    condition:
      "Encontrar la linterna olvidada en los Altos o fabricar un farol portátil",
    reward: "Historia paralela (ruta segura y oficio de luz)",
    polvo: 0,
    unlocks: [],
    note: "Alguien dejó una luz encendida en un cofre cubierto de musgo. No quedó un nombre, pero sí una ruta hacia la cueva iluminada.",
    check: (s) => !!s.flags.historia_linterna,
  },
  {
    id: "vigilia_pulso",
    name: "Vigilia del primer pulso",
    kind: "parallel",
    condition:
      "Esperar junto a una veta con luz encendida cuando llega el pulso",
    reward: "Historia paralela + 20 Polvo de Veta",
    polvo: 20,
    unlocks: [],
    note: "Tras agotar una veta, la paciencia puede ver su regreso. El farol no fuerza el rebrote: solo acompaña el latido.",
    check: (s) => !!s.flags.historia_vigilia || !!s.flags.veta_rebroto,
  },
  {
    id: "eco_corazon",
    name: "El eco del Corazón",
    kind: "parallel",
    condition: "Quedarte quieto y escuchar en el Corazón",
    reward: "Historia paralela (pista de calma profunda)",
    polvo: 0,
    unlocks: [],
    note: "En el Corazón, el latido más lento no responde a la prisa. Si te quedas, la piedra deja una pista antes que una recompensa.",
    check: (s) => !!s.flags.historia_eco_corazon,
  },
  {
    id: "faro_caido",
    name: "El Faro caído",
    kind: "parallel",
    condition:
      "Encontrar el rastro de un Faro caído y encender un segundo Faro",
    reward: "Historia paralela + 25 Polvo de Veta",
    polvo: 25,
    unlocks: [],
    note: "En las Raíces queda un Faro que ya no arde. No se arregla con nostalgia: se responde encendiendo otro fuego.",
    check: (s) =>
      (s.decisions?.faros?.lit ?? 0) >= 2 || !!s.flags.historia_faro_caido,
  },
  {
    id: "cuaderno_mojado",
    name: "El cuaderno mojado",
    kind: "parallel",
    condition:
      "Leer la ruina de los Mares Huecos o recuperar sus notas mojadas",
    reward: "Historia paralela (memoria del eco)",
    polvo: 0,
    unlocks: [],
    note: "Las páginas se hincharon de agua, pero aún enseñan algo: esperar, escuchar y no confundir el eco con la voz.",
    check: (s) =>
      !!s.flags.historia_cuaderno || (s.ruinsRead || []).includes(4),
  },
  {
    id: "marca_no_coincide",
    name: "La marca que no coincide",
    kind: "parallel",
    condition: "Leer la última lámpara y notar su símbolo extraño",
    reward: "Historia paralela (misterio abierto)",
    polvo: 0,
    unlocks: [],
    note: "La quinta lámpara no habla como las otras. Su marca no coincide y la brújula vibra raro: no todo eco viene del mismo origen.",
    check: (s) => !!s.flags.historia_marca || (s.ruinsRead || []).includes(5),
  },
  {
    id: "nido_silencioso",
    name: "El nido silencioso",
    kind: "parallel",
    condition:
      "Encender una luz cerca de criaturas de cueva y elegir no atacarlas",
    reward: "Historia paralela (confianza en la oscuridad)",
    polvo: 0,
    unlocks: [],
    note: "No toda criatura de cueva responde al golpe. A veces la luz basta para descubrir que también estaban esperando espacio.",
    check: (s) => !!s.flags.historia_nido,
  },
];

/** Notas breves del bestiario (texto propio, sin recursos externos). */
export const BESTIARY_NOTES = {
  lanudo: "Pacífico de superficie. Huye al ser golpeado; da lana y carne.",
  trufero: "Pacífico de bosques y selvas. Huye al ser golpeado; da carne.",
  pico: "Ave planeadora de praderas y sabanas; suelta plumas y carne.",
  zorro_cuarzo: "Tímido de tierras frías: huye si te acercas a menos de 9.",
  espora:
    "Hostil de cueva. Estalla si te acercas o la provocas; al morir fecunda una veta.",
  tejedor: "Hostil que patrulla y salta. Si esquivas su salto, deja hilo.",
  espectro_raiz:
    "Hostil atraído por tu luz; sin ella se marcha. Golpear agota.",
  fanal:
    "Neutral flotante de cueva. Si lo iluminas, te guía y suelta Luz de fanal.",
  cangrejo_lacustre:
    "Neutral de agua subterránea en Mares Huecos. Huye al ser herido.",
  pez_brillo: "Pez pasivo de aguas y pantanos. Nada en cardúmenes pequeños.",
  caracol_musgo: "Criatura lenta de cuevas húmedas. Deja restos de musgo.",
  medusa_bruma:
    "Medusa acuática de Mares Huecos. Brilla suave y deja luz de fanal.",
  salamandra_luma: "Lagarto cálido de zonas secas. Rápido y tímido.",
};

function ensureJournal(story) {
  if (!story || typeof story !== "object") return null;
  const j = (story.journal ??= {
    dailySeed: 0,
    completed: [],
    polvo: 0,
    week: 0,
  });
  if (!Array.isArray(j.completed)) j.completed = [];
  if (
    !j.progress ||
    typeof j.progress !== "object" ||
    Array.isArray(j.progress)
  )
    j.progress = {};
  if (!Array.isArray(j.milestones)) j.milestones = [];
  if (!Array.isArray(j.unlocks)) j.unlocks = [];
  j.polvo = Math.max(0, Math.floor(Number(j.polvo) || 0));
  if (story.flags && typeof story.flags !== "object") story.flags = {};
  return j;
}

function rollPick(ids, seed, salt, day, count) {
  return ids
    .map((id) => ({
      id,
      roll: eventRoll(seed, day, `${salt}:${id}`),
    }))
    .sort((a, b) => a.roll - b.roll || a.id.localeCompare(b.id))
    .slice(0, count)
    .map((x) => x.id);
}

/**
 * Encargos vigentes para el día actual del mundo: 3 diarios y 1 semanal,
 * deterministas por `(semilla, día)`. Los que no tienen sentido no se ofrecen.
 */
export function selectTasks(story, seed = 0) {
  const day = Math.max(1, Math.floor(Number(story?.days) || 1));
  const week = weekOf(day);
  const available = TASKS.filter((t) => !t.available || t.available(story));
  const dailyIds = rollPick(
    available.filter((t) => t.kind === "daily").map((t) => t.id),
    seed,
    "daily",
    day,
    DAILY_COUNT,
  );
  const weeklyIds = rollPick(
    available.filter((t) => t.kind === "weekly").map((t) => t.id),
    seed,
    "weekly",
    week,
    WEEKLY_COUNT,
  );
  const daily = dailyIds.map((id) => TASK_BY_ID[id]);
  const weekly = weeklyIds.map((id) => TASK_BY_ID[id]);
  return { day, week, daily, weekly, tasks: [...daily, ...weekly] };
}

function partProgress(story, occ, part) {
  const p = story.journal.progress;
  if (part.distinct) {
    const prefix = `${occ}:${part.key}:`;
    let n = 0;
    for (const [k, v] of Object.entries(p))
      if (k.startsWith(prefix) && Number(v) > 0) n++;
    return n;
  }
  return Math.max(0, Number(p[`${occ}:${part.key}`] || 0));
}

/** Progreso visible de una tarea: [{ key, label, value, goal, done }]. */
export function taskProgress(story, task, day = story.days) {
  const j = ensureJournal(story);
  const occ = occurrenceKey(task, day);
  return task.parts.map((part) => {
    const value = Math.min(part.goal, partProgress(story, occ, part));
    return {
      key: part.key,
      label: part.label,
      value,
      goal: part.goal,
      done: value >= part.goal,
    };
  });
}

export function isTaskDone(story, task, day = story.days) {
  const j = ensureJournal(story);
  return j.completed.includes(occurrenceKey(task, day));
}

export function taskComplete(story, task, day = story.days) {
  const j = ensureJournal(story);
  const occ = occurrenceKey(task, day);
  return (
    j.completed.includes(occ) ||
    taskProgress(story, task, day).every((p) => p.done)
  );
}

export function taskReward(story, task) {
  const base = task.kind === "weekly" ? WEEKLY_REWARD : DAILY_REWARD;
  // Durante un Latido mayor los encargos dan el doble (se activa en 0.4).
  return base * (story.flags?.latido_mayor ? 2 : 1);
}

/**
 * Evalúa hitos y devuelve los nuevos. No duplica recompensas.
 */
export function evaluateMilestones(story) {
  const j = ensureJournal(story);
  const earned = [];
  for (const m of MILESTONES) {
    if (j.milestones.includes(m.id)) continue;
    if (!m.check(story)) continue;
    j.milestones.push(m.id);
    j.polvo += m.polvo;
    for (const u of m.unlocks ?? [])
      if (!j.unlocks.includes(u)) j.unlocks.push(u);
    earned.push({
      id: m.id,
      name: m.name,
      polvo: m.polvo,
      unlocks: [...(m.unlocks ?? [])],
    });
  }
  return earned;
}

function pruneProgress(story, sel) {
  const j = ensureJournal(story);
  const active = new Set(sel.tasks.map((t) => occurrenceKey(t, sel.day)));
  for (const key of Object.keys(j.progress)) {
    const occ = key.split(":")[0];
    if (!active.has(occ)) delete j.progress[key];
  }
  // La lista de completados puede crecer con los días; conserva los recientes.
  if (j.completed.length > 64) j.completed = j.completed.slice(-64);
}

function awardPendingTasks(story, sel) {
  const j = ensureJournal(story);
  const earned = [];
  for (const task of sel.tasks) {
    const occ = occurrenceKey(task, sel.day);
    if (j.completed.includes(occ)) continue;
    if (!taskProgress(story, task, sel.day).every((p) => p.done)) continue;
    j.completed.push(occ);
    const reward = taskReward(story, task);
    j.polvo += reward;
    earned.push({
      id: task.id,
      name: task.name,
      kind: task.kind,
      reward,
      key: occ,
    });
  }
  return earned;
}

/**
 * Sincroniza el Diario con el estado actual: selecciona encargos del día,
 * limpia progreso viejo, cobra tareas listas y evalúa hitos.
 * Devuelve { selection, completed, milestones } con lo nuevo de esta llamada.
 */
export function syncJournal(story, seed = 0) {
  const j = ensureJournal(story);
  if (!j) return { selection: null, completed: [], milestones: [] };
  const sel = selectTasks(story, seed);
  j.dailySeed = sel.day;
  j.week = sel.week;
  pruneProgress(story, sel);
  const completed = awardPendingTasks(story, sel);
  const milestones = evaluateMilestones(story);
  return { selection: sel, completed, milestones };
}

function mergeResult(a, b) {
  const completed = [...a.completed, ...b.completed].filter(
    (v, i, arr) => arr.findIndex((x) => x.key === v.key) === i,
  );
  const milestones = [...a.milestones, ...b.milestones].filter(
    (v, i, arr) => arr.findIndex((x) => x.id === v.id) === i,
  );
  return { selection: b.selection ?? a.selection, completed, milestones };
}

/**
 * Aplica un evento del bus al Diario (avance de encargos, cobro y hitos).
 * Devuelve lo completado o desbloqueado en esta llamada.
 */
export function updateJournal(story, evt, seed = 0) {
  const j = ensureJournal(story);
  if (!j || !evt) return { selection: null, completed: [], milestones: [] };
  const before = syncJournal(story, seed);
  const sel = before.selection;
  for (const task of sel.tasks) {
    const occ = occurrenceKey(task, sel.day);
    if (j.completed.includes(occ)) continue;
    const up = task.onEvent?.(evt);
    if (!up) continue;
    const part = task.parts.find((p) => p.key === up.part);
    if (!part) continue;
    const amount = Math.max(0, Number(up.amount) || 0);
    if (amount <= 0) continue;
    if (part.distinct) {
      if (up.sub === undefined || up.sub === null) continue;
      const key = `${occ}:${part.key}:${String(up.sub).slice(0, 48)}`;
      j.progress[key] = 1;
    } else {
      const key = `${occ}:${part.key}`;
      const prev = Math.max(0, Number(j.progress[key]) || 0);
      j.progress[key] = Math.min(part.goal, prev + amount);
    }
  }
  const after = syncJournal(story, seed);
  return mergeResult(before, after);
}

/** Resumen del bestiario: [{ id, name, note, kind, seen, count }]. */
export function bestiaryView(story) {
  return MOB_IDS.map((id) => {
    const count = Math.max(
      0,
      Math.floor(Number(story?.stats?.criaturas?.[id]) || 0),
    );
    return {
      id,
      name: MOB_TYPES[id].name,
      note: BESTIARY_NOTES[id] ?? "",
      kind: MOB_TYPES[id].kind,
      seen: count > 0,
      count,
    };
  });
}

export function knownCreatureCount(story) {
  return knownCreatures(story).length;
}
