// Logros/medallas locales de Tellura (0.10). Lógica pura, sin DOM/Three.js.
// Se desbloquean por huellas reales y se guardan como IDs (aditivo).
import { MOB_IDS } from "../entities/EntityTypes.js";

export const ACHIEVEMENTS = [
  {
    id: "primer_faro",
    name: "Primera luz",
    desc: "Enciende tu primer Faro.",
    check: (s) => (s.decisions?.faros?.lit ?? 0) >= 1 || !!s.flags?.faro,
  },
  {
    id: "hogar_calido",
    name: "Hogar cálido",
    desc: "Completa las comodidades de un Faro.",
    check: (s) => (s.decisions?.hogar ?? 0) >= 5 || !!s.flags?.faro_completo,
  },
  {
    id: "oido_atento",
    name: "Oído atento",
    desc: "Escucha la tierra por primera vez.",
    check: (s) => (s.stats?.listenUses ?? 0) >= 1 || !!s.flags?.first_listen,
  },
  {
    id: "codice_completo",
    name: "Códice completo",
    desc: "Lee las 5 ruinas del Códice.",
    check: (s) => (s.ruinsRead?.length ?? 0) >= 5 || !!s.flags?.codice_completo,
  },
  {
    id: "primer_vinculo",
    name: "Primer vínculo",
    desc: "Gana la confianza de una criatura.",
    check: (s) => (s.decisions?.vinculo?.length ?? 0) >= 1,
  },
  {
    id: "guardian_rendido",
    name: "La guardia baja",
    desc: "Un guardián se rinde ante Runa.",
    check: (s) =>
      Object.values(s.guardians ?? {}).some(
        (g) => g?.state === "rendido" || g === "rendido",
      ),
  },
  {
    id: "tres_semillas",
    name: "Tres semillas",
    desc: "Reúne las tres Semillas de Vena.",
    check: (s) => (s.seedsPlaced?.length ?? 0) >= 3 || hasAllSeeds(s),
  },
  {
    id: "corazon_recuerda",
    name: "El Corazón recuerda",
    desc: "Completa el final canónico.",
    check: (s) => !!s.flags?.ending,
  },
  {
    id: "bestiario_completo",
    name: "Bestiario completo",
    desc: "Registra todas las criaturas del mundo.",
    check: (s) => MOB_IDS.every((id) => (s.stats?.criaturas?.[id] ?? 0) > 0),
  },
];

function hasAllSeeds(s) {
  const have = new Set(s.seedsPlaced ?? []);
  return ["semilla_vena_1", "semilla_vena_2", "semilla_vena_3"].every((id) =>
    have.has(id),
  );
}

export function ensureAchievements(story) {
  if (!story) return null;
  if (!Array.isArray(story.achievements)) story.achievements = [];
  return story.achievements;
}

/** Evalúa logros y devuelve los recién desbloqueados. No duplica. */
export function evaluateAchievements(story) {
  const list = ensureAchievements(story);
  if (!list) return [];
  const have = new Set(list.map((a) => a?.id));
  const earned = [];
  for (const a of ACHIEVEMENTS) {
    if (have.has(a.id)) continue;
    if (!a.check(story)) continue;
    const entry = { id: a.id, day: Math.max(0, Math.floor(story.days ?? 0)) };
    list.push(entry);
    have.add(a.id);
    earned.push({ ...entry, name: a.name, desc: a.desc });
  }
  return earned;
}

export function achievementView(story) {
  const have = new Set((story?.achievements ?? []).map((a) => a?.id));
  return ACHIEVEMENTS.map((a) => ({
    id: a.id,
    name: a.name,
    desc: a.desc,
    unlocked: have.has(a.id),
    day: (story?.achievements ?? []).find((e) => e?.id === a.id)?.day ?? null,
  }));
}
