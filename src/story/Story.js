// Estado narrativo y de progreso del mundo (`story`). Lógica pura y validable.
import { LATIDO_MODES, DEFAULT_LATIDO, getLayers } from "../config.js";

export const STORY_VERSION = 1;

const DIMENSION_DEFAULT = "overworld";
const DIMENSION_RE = /^[a-z0-9_-]{1,32}$/;
const sanitizeDimension = (v) =>
  typeof v === "string" && DIMENSION_RE.test(v) ? v : DIMENSION_DEFAULT;

function sanitizeExpansion(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  let n = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (n++ >= 64) break;
    if (typeof k !== "string" || k.length > 48) continue;
    if (v === null || typeof v === "boolean") out[k] = v;
    else if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "string") out[k] = str(v, 120);
  }
  return out;
}

export function createStory(latido = DEFAULT_LATIDO) {
  return {
    v: STORY_VERSION,
    days: 1,
    lastLatidoDay: 0,
    latidoUntil: 0,
    dimension: DIMENSION_DEFAULT,
    flags: {},
    ruinsRead: [],
    guardians: {},
    seedsPlaced: [],
    faros: [], // [{ x, y, z }] Faros encendidos
    ropes: [], // [{ x, y, z, uses, maxUses }] anclajes de cuerda
    bedSpawn: null, // { x, y, z } de la cama usada por última vez
    fertilizadas: [], // vetas fertilizadas por esporas [{x,y,z}]
    veins: {}, // estado por veta global: { viva, raizRota, ultimoRebrote }
    // Hooks reservados para expansión 1.1–1.4 (inactivos en 1.0).
    origin: null,
    crystals: [],
    expansion: {},
    journal: {
      dailySeed: 0,
      completed: [],
      progress: {},
      polvo: 0,
      week: 0,
      milestones: [],
      unlocks: [],
    },
    achievements: [],
    stats: {
      bloquesRotos: {},
      minerales: 0,
      antorchas: 0,
      criaturas: {}, // tipo → veces vistas/abatidas
      capasVistas: [],
      biomasVistos: [],
      escuchaSegundos: 0,
      cavernaSinLuz: 0,
      crafteos: {},
      colocados: {},
    },
    decisions: {
      listen: { altos: 0, raices: 0, mares: 0, corazon: 0 },
      ruinsRead: 0,
      codice: 0,
      faros: { built: 0, lit: 0, comforts: 0 },
      hogar: 0,
      vinculo: [],
      latido: latido in LATIDO_MODES ? latido : DEFAULT_LATIDO,
      epilogue: null,
    },
  };
}

const num = (v, def = 0) => (Number.isFinite(+v) ? +v : def);
const str = (v, max) => String(v ?? "").slice(0, max);
const coord = (v) => Number.isFinite(+v) && Math.abs(+v) < 3e7;
const point = (p) =>
  p && coord(p.x) && coord(p.y) && coord(p.z)
    ? { x: Math.floor(+p.x), y: Math.floor(+p.y), z: Math.floor(+p.z) }
    : null;

function sanitizeCounts(obj, maxKeys = 400) {
  const out = {};
  if (!obj || typeof obj !== "object") return out;
  let n = 0;
  for (const [k, v] of Object.entries(obj)) {
    if (n++ >= maxKeys) break;
    if (typeof k !== "string" || k.length > 64) continue;
    const c = Math.max(0, Math.floor(num(v)));
    if (c > 0) out[k] = c;
  }
  return out;
}

function sanitizeList(arr, max, fn) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const v of arr.slice(0, max)) {
    const c = fn(v);
    if (c !== null && c !== undefined) out.push(c);
  }
  return out;
}

const unique = (arr) => [...new Set(arr)];

/** Normaliza un `story` guardado (o nulo en mundos antiguos) sin perder el mundo. */
export function sanitizeStory(raw, fallbackLatido = DEFAULT_LATIDO) {
  const base = createStory(
    raw?.decisions?.latido ?? raw?.latido ?? fallbackLatido,
  );
  if (!raw || typeof raw !== "object") return base;
  const s = base;
  s.days = Math.max(1, Math.floor(num(raw.days, 1)));
  s.lastLatidoDay = Math.max(0, Math.floor(num(raw.lastLatidoDay, 0)));
  s.latidoUntil = Math.max(
    0,
    Math.min(1e7, Number.isFinite(+raw.latidoUntil) ? +raw.latidoUntil : 0),
  );
  s.dimension = sanitizeDimension(raw.dimension);
  s.origin =
    typeof raw.origin === "string" && /^[a-z0-9_-]{1,48}$/.test(raw.origin)
      ? raw.origin
      : null;
  s.crystals = sanitizeList(raw.crystals, 64, (c) => {
    if (typeof c === "string") {
      const id = str(c, 48);
      return id || null;
    }
    if (c && typeof c === "object" && !Array.isArray(c)) {
      const id = typeof c.id === "string" ? str(c.id, 48) : "";
      if (!id) return null;
      const out = { id };
      if (typeof c.state === "string") out.state = str(c.state, 24);
      if (Number.isFinite(+c.count))
        out.count = Math.max(0, Math.floor(+c.count));
      return out;
    }
    return null;
  });
  s.expansion = sanitizeExpansion(raw.expansion);
  if (raw.flags && typeof raw.flags === "object" && !Array.isArray(raw.flags)) {
    for (const [k, v] of Object.entries(raw.flags).slice(0, 500))
      if (typeof k === "string" && k.length <= 80)
        // Los números finitos importan (Director: día de evento y enfriamiento).
        s.flags[k] = typeof v === "number" && Number.isFinite(v) ? v : !!v;
  }
  s.ruinsRead = unique(
    sanitizeList(raw.ruinsRead, 16, (v) =>
      Number.isInteger(v) && v >= 1 && v <= 5 ? v : null,
    ),
  );
  if (raw.guardians && typeof raw.guardians === "object") {
    for (const [k, v] of Object.entries(raw.guardians).slice(0, 16)) {
      if (typeof k !== "string") continue;
      if (typeof v === "string") {
        s.guardians[k] = {
          state: str(v, 32),
          invocations: v === "rendido" ? 1 : 0,
          seedGiven: v === "rendido",
        };
      } else if (v && typeof v === "object") {
        const state = str(v.state ?? "dormido", 32);
        s.guardians[k] = {
          state,
          invocations: Math.max(0, Math.floor(num(v.invocations, 0))),
          seedGiven: !!v.seedGiven,
        };
      }
    }
  }
  s.seedsPlaced = unique(
    sanitizeList(raw.seedsPlaced, 8, (v) =>
      typeof v === "string" && /^semilla_vena_[123]$/.test(v) ? v : null,
    ),
  );
  s.achievements = sanitizeList(raw.achievements, 32, (a) => {
    const id = typeof a === "string" ? a : a?.id;
    if (typeof id !== "string" || id.length > 64) return null;
    const day = Math.max(0, Math.floor(num(a?.day, s.days)));
    return { id: str(id, 64), day };
  }).filter((a, i, arr) => arr.findIndex((x) => x.id === a.id) === i);
  s.faros = sanitizeList(raw.faros, 64, (f) => {
    const p = point(f);
    if (!p) return null;
    return {
      ...p,
      pulso: Math.max(
        0,
        Math.min(100, Number.isFinite(+f.pulso) ? +f.pulso : 0),
      ),
    };
  });
  s.ropes = sanitizeList(raw.ropes, 128, (r) => {
    const p = point(r);
    if (!p) return null;
    const maxUses = Math.max(1, Math.min(200, Math.floor(num(r.maxUses, 20))));
    return {
      ...p,
      maxUses,
      uses: Math.max(1, Math.min(maxUses, Math.floor(num(r.uses, maxUses)))),
    };
  });
  s.bedSpawn = point(raw.bedSpawn);
  s.fertilizadas = sanitizeList(raw.fertilizadas, 64, point);
  if (raw.veins && typeof raw.veins === "object" && !Array.isArray(raw.veins)) {
    let n = 0;
    for (const [k, val] of Object.entries(raw.veins)) {
      if (n++ >= 400) break;
      if (typeof k !== "string" || k.length > 40) continue;
      if (!/^-?\d+,-?\d+,-?\d+$/.test(k)) continue;
      const o = val && typeof val === "object" ? val : {};
      s.veins[k] = {
        viva: o.viva === undefined ? true : !!o.viva,
        raizRota: !!o.raizRota,
        ultimoRebrote: Math.max(0, Math.floor(num(o.ultimoRebrote, 0))),
      };
    }
  }

  const j = raw.journal ?? {};
  s.journal = {
    dailySeed: Math.floor(num(j.dailySeed)),
    completed: sanitizeList(j.completed, 64, (v) =>
      typeof v === "string" ? str(v, 48) : null,
    ),
    progress: sanitizeCounts(j.progress, 600),
    polvo: Math.max(0, Math.floor(num(j.polvo))),
    week: Math.max(0, Math.floor(num(j.week))),
    milestones: unique(
      sanitizeList(j.milestones, 32, (v) =>
        typeof v === "string" ? str(v, 32) : null,
      ),
    ),
    unlocks: unique(
      sanitizeList(j.unlocks, 32, (v) =>
        typeof v === "string" ? str(v, 48) : null,
      ),
    ),
  };

  const st = raw.stats ?? {};
  s.stats = {
    bloquesRotos: sanitizeCounts(st.bloquesRotos),
    minerales: Math.max(0, Math.floor(num(st.minerales))),
    antorchas: Math.max(0, Math.floor(num(st.antorchas))),
    criaturas: sanitizeCounts(st.criaturas, 64),
    capasVistas: unique(
      sanitizeList(st.capasVistas, 8, (v) => {
        const id = typeof v === "string" ? v : v?.id;
        return getLayers().some((l) => l.id === id) ? id : null;
      }),
    ),
    biomasVistos: unique(
      sanitizeList(st.biomasVistos, 64, (v) =>
        Number.isInteger(v) && v >= 0 && v < 32 ? v : null,
      ),
    ),
    escuchaSegundos: Math.max(0, num(st.escuchaSegundos)),
    cavernaSinLuz: Math.max(0, Math.floor(num(st.cavernaSinLuz))),
    crafteos: sanitizeCounts(st.crafteos),
    colocados: sanitizeCounts(st.colocados),
  };

  const d = raw.decisions ?? {};
  const li = d.listen ?? {};
  const faros = d.faros ?? {};
  const layerIds = getLayers().map((l) => l.id);
  const listen = {};
  for (const id of layerIds)
    listen[id] = Math.max(0, num(li[id], s.stats.escuchaSegundos ? 0 : 0));
  s.decisions = {
    listen,
    ruinsRead: Math.min(
      5,
      Math.max(0, Math.floor(num(d.ruinsRead)), s.ruinsRead.length),
    ),
    codice: Math.min(
      5,
      Math.max(0, Math.floor(num(d.codice)), s.ruinsRead.length),
    ),
    faros: {
      built: Math.max(0, Math.floor(num(faros.built))),
      lit: Math.max(0, Math.floor(num(faros.lit))),
      comforts: Math.max(0, Math.floor(num(faros.comforts))),
    },
    hogar: Math.min(5, Math.max(0, Math.floor(num(d.hogar)))),
    vinculo: unique(
      sanitizeList(d.vinculo, 16, (v) =>
        typeof v === "string" ? str(v, 32) : null,
      ),
    ),
    latido:
      d.latido in LATIDO_MODES
        ? d.latido
        : raw.latido in LATIDO_MODES
          ? raw.latido
          : fallbackLatido in LATIDO_MODES
            ? fallbackLatido
            : DEFAULT_LATIDO,
    epilogue:
      typeof d.epilogue === "string" && d.epilogue.length <= 24
        ? d.epilogue
        : null,
  };
  // El Faro encendido es la fuente de verdad de los Faros activos
  s.decisions.faros.lit = s.faros.length;
  if (s.decisions.faros.built < s.decisions.faros.lit)
    s.decisions.faros.built = s.decisions.faros.lit;
  return s;
}

/** Copia serializable (los datos ya son JSON puro). */
export function serializeStory(story) {
  return {
    ...story,
    lastLatidoDay: story.lastLatidoDay ?? 0,
    latidoUntil: story.latidoUntil ?? 0,
    dimension: sanitizeDimension(story.dimension),
    origin:
      typeof story.origin === "string" &&
      /^[a-z0-9_-]{1,48}$/.test(story.origin)
        ? story.origin
        : null,
    crystals: Array.isArray(story.crystals)
      ? story.crystals.map((c) =>
          typeof c === "string" ? c : c && typeof c === "object" ? { ...c } : c,
        )
      : [],
    expansion:
      story.expansion &&
      typeof story.expansion === "object" &&
      !Array.isArray(story.expansion)
        ? { ...story.expansion }
        : {},
    flags: { ...story.flags },
    ruinsRead: [...story.ruinsRead],
    guardians: Object.fromEntries(
      Object.entries(story.guardians ?? {}).map(([k, v]) => [
        k,
        v && typeof v === "object" ? { ...v } : v,
      ]),
    ),
    seedsPlaced: [...(story.seedsPlaced ?? [])],
    faros: story.faros.map((f) => ({ ...f })),
    ropes: story.ropes.map((r) => ({ ...r })),
    bedSpawn: story.bedSpawn ? { ...story.bedSpawn } : null,
    fertilizadas: story.fertilizadas.map((f) => ({ ...f })),
    veins: Object.fromEntries(
      Object.entries(story.veins ?? {}).map(([k, v]) => [k, { ...v }]),
    ),
    journal: {
      ...story.journal,
      completed: [...story.journal.completed],
      progress: { ...story.journal.progress },
      milestones: [...story.journal.milestones],
      unlocks: [...story.journal.unlocks],
    },
    stats: {
      ...story.stats,
      bloquesRotos: { ...story.stats.bloquesRotos },
      criaturas: { ...story.stats.criaturas },
      capasVistas: [...story.stats.capasVistas],
      biomasVistos: [...story.stats.biomasVistos],
      crafteos: { ...story.stats.crafteos },
      colocados: { ...story.stats.colocados },
    },
    decisions: {
      ...story.decisions,
      listen: { ...story.decisions.listen },
      faros: { ...story.decisions.faros },
      vinculo: [...story.decisions.vinculo],
    },
  };
}

/** Aplica un evento del bus al estado `story` (estadísticas y huellas de decisión). */
export function applyStoryEvent(story, evt) {
  const t = evt?.type;
  const s = story;
  if (!s || !t) return;
  if (t === "bloque_roto") {
    const name = evt.name ?? "desconocido";
    s.stats.bloquesRotos[name] = (s.stats.bloquesRotos[name] ?? 0) + 1;
    if (evt.ore) s.stats.minerales++;
    if (evt.underground && !evt.lit) s.stats.cavernaSinLuz++;
  } else if (t === "bloque_colocado") {
    const name = evt.name ?? "desconocido";
    s.stats.colocados[name] = (s.stats.colocados[name] ?? 0) + 1;
    if (name === "torch" && evt.underground) s.stats.antorchas++;
  } else if (t === "criatura_vista" || t === "criatura_muerta") {
    if (evt.mob) {
      const prev = s.stats.criaturas[evt.mob] ?? 0;
      s.stats.criaturas[evt.mob] =
        t === "criatura_muerta" ? prev + 1 : Math.max(1, prev);
    }
  } else if (t === "capa_vista") {
    if (evt.layer && !s.stats.capasVistas.includes(evt.layer))
      s.stats.capasVistas.push(evt.layer);
  } else if (t === "bioma_visto") {
    if (
      Number.isInteger(evt.biome) &&
      !s.stats.biomasVistos.includes(evt.biome)
    )
      s.stats.biomasVistos.push(evt.biome);
  } else if (t === "escuchar") {
    const secs = Math.max(0, +evt.seconds || 0);
    s.stats.escuchaSegundos += secs;
    if (evt.layer && s.decisions.listen[evt.layer] !== undefined)
      s.decisions.listen[evt.layer] += secs;
  } else if (t === "receta") {
    if (evt.id) s.stats.crafteos[evt.id] = (s.stats.crafteos[evt.id] ?? 0) + 1;
  } else if (t === "faro_construido") {
    s.decisions.faros.built++;
  } else if (t === "faro_encendido") {
    s.decisions.faros.lit = Math.max(s.decisions.faros.lit, s.faros.length);
    s.flags.primer_faro = true;
  } else if (t === "faro_apagado") {
    s.decisions.faros.lit = Math.max(0, s.faros.length);
  } else if (t === "faro_comodidades") {
    const n = Math.max(0, Math.min(5, Math.floor(evt.count ?? 0)));
    s.decisions.hogar = Math.max(s.decisions.hogar, n);
    s.decisions.faros.comforts = Math.max(s.decisions.faros.comforts, n);
    if (n >= 5) s.flags.faro_completo = true;
  } else if (t === "latido_mayor") {
    s.flags.veta_viva = true;
  } else if (t === "pulso") {
    s.flags.pulso_visto = true;
  } else if (t === "encuentro") {
    if (evt.id && !s.decisions.vinculo.includes(evt.id))
      s.decisions.vinculo.push(evt.id);
  } else if (t === "noche_uno") {
    s.flags.noche_uno = true;
  } else if (t === "ruina_leida") {
    const id = Math.floor(Number(evt.id) || 0);
    if (id >= 1 && id <= 5 && !s.ruinsRead.includes(id)) s.ruinsRead.push(id);
    s.decisions.ruinsRead = Math.max(s.decisions.ruinsRead, s.ruinsRead.length);
    s.decisions.codice = s.decisions.ruinsRead;
    if (s.ruinsRead.length >= 5) s.flags.codice_completo = true;
  } else if (t === "guardian_invocado") {
    const id = String(evt.id ?? "");
    if (id) {
      const g = (s.guardians[id] =
        s.guardians[id] && typeof s.guardians[id] === "object"
          ? s.guardians[id]
          : { state: "dormido", invocations: 0, seedGiven: false });
      g.invocations = Math.max(0, Math.floor(Number(g.invocations) || 0)) + 1;
      if (g.state !== "rendido") g.state = "invocado";
    }
  } else if (t === "guardian_rendido") {
    const id = String(evt.id ?? "");
    if (id) {
      const g = (s.guardians[id] =
        s.guardians[id] && typeof s.guardians[id] === "object"
          ? s.guardians[id]
          : { state: "dormido", invocations: 0, seedGiven: false });
      g.state = "rendido";
      if (evt.seedGiven) g.seedGiven = true;
      if (g.invocations <= 0) g.invocations = 1;
    }
  } else if (t === "semilla_colocada") {
    const id = String(evt.id ?? "");
    if (/^semilla_vena_[123]$/.test(id) && !s.seedsPlaced.includes(id))
      s.seedsPlaced.push(id);
  } else if (t === "final_abierto") {
    s.flags.ending = true;
    s.flags.final_abierto = true;
  }
}

export const EPILOGUE_TEXT = {
  farera:
    "Runa encendió Faros hasta que la oscuridad tuvo camino. Donde otros vieron profundidad, ella dejó hogar.",
  escucha:
    "Runa aprendió el ritmo del mundo antes de pedirle nada. El Códice no la hizo dueña: la hizo testigo.",
  sembradora:
    "Runa no bajó sola. Dejó lazos, nombres y cuidado; y Tellura respondió con vida.",
  "ultima-prospectora":
    "Runa bajó hasta donde nadie quería escuchar. No reclamó el Corazón: lo acompañó.",
};

/** Epílogo orientativo según las huellas acumuladas (ver docs/CRONICA.md §5). */
export function computeEpilogue(decisions = {}) {
  const faros = decisions.faros ?? {};
  const listen = decisions.listen ?? {};
  const listenTotal = Object.values(listen).reduce((a, b) => a + (+b || 0), 0);
  const hogar = +decisions.hogar || 0;
  const lit = +faros.lit || 0;
  const vinculo = decisions.vinculo?.length ?? 0;
  if (hogar >= 4 && lit >= 2) return "farera";
  if (listenTotal >= 60 && (+decisions.ruinsRead || 0) >= 3) return "escucha";
  if (vinculo >= 3) return "sembradora";
  return "ultima-prospectora";
}
