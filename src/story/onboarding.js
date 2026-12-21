// Siguiente paso diegético del onboarding (lógica pura, sin DOM).
// Enseña el bucle de Tellura: escuchar, reparar/cuidar y conectar.

/**
 * Devuelve el siguiente objetivo diegético breve según el estado de `story`,
 * o `null` cuando no hay guía que mostrar.
 *
 * @param {object|null|undefined} story
 * @returns {{ id: string, text: string } | null}
 */
export function nextOnboardingStep(story) {
  if (!story || typeof story !== "object") return null;

  const flags =
    story.flags && typeof story.flags === "object" ? story.flags : {};
  const faros = Array.isArray(story.faros) ? story.faros : [];
  const ruinsRead = Array.isArray(story.ruinsRead) ? story.ruinsRead : [];
  const guardians =
    story.guardians && typeof story.guardians === "object"
      ? story.guardians
      : {};

  if (flags.ending || flags.final_abierto) return null;

  const guardianKnown = Object.values(guardians).some((g) => {
    if (!g || typeof g !== "object") return false;
    return (
      g.state === "invocado" ||
      g.state === "rendido" ||
      (Number(g.invocations) || 0) > 0
    );
  });

  if (!flags.escuchado && (Number(story.stats?.escuchaSegundos) || 0) < 1) {
    return {
      id: "escuchar",
      text: "Detente y escucha: la roca tiene un pulso. (Q)",
    };
  }

  if (!flags.veta_vista) {
    return {
      id: "veta",
      text: "Sigue el eco: una veta cercana responde cuando escuchas.",
    };
  }

  if (!flags.primer_faro && faros.length === 0) {
    return {
      id: "faro",
      text: "Una lumita puede encender un Faro y conectar tu camino.",
    };
  }

  if (ruinsRead.length === 0) {
    return {
      id: "ruina",
      text: "Las ruinas guardan voces antiguas bajo la piedra.",
    };
  }

  if (!flags.faro_completo) {
    return {
      id: "hogar",
      text: "Cuida un Faro: luz, calor, agua y abrigo lo vuelven hogar.",
    };
  }

  if (!guardianKnown) {
    return {
      id: "guardian",
      text: "En lo profundo, algo antiguo responde a una ofrenda serena.",
    };
  }

  return null;
}
