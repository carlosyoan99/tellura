// Panel del Diario del Prospector (tecla J): encargos, hitos y bestiario.
import {
  MILESTONES,
  bestiaryView,
  isTaskDone,
  selectTasks,
  taskProgress,
  taskReward,
} from "../story/Journal.js";
import { codexEntries } from "../gameplay/ruins.js";
import { computeEpilogue, EPILOGUE_TEXT } from "../story/Story.js";
import { achievementView } from "../story/achievements.js";

const $ = (id) => document.getElementById(id);

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
}

const KIND_LABEL = {
  passive: "pacífica",
  hostile: "hostil",
  neutral: "neutral",
};
const UNLOCK_LABEL = {
  receta_cosmetica: "receta cosmética",
  estandarte: "estandarte",
  receta_yunque_de_vetas: "receta del Yunque de vetas",
  mejora_brujula: "mejora de brújula",
  tinte_faro: "tinte de Faro",
};

const LATIDO_LABEL = {
  explorador: "Explorador",
  prospector: "Prospector",
};

function clamp01(n) {
  return Math.max(0, Math.min(1, n));
}

function fmtSeed(seed) {
  if (seed === null || seed === undefined) return "—";
  const s = String(seed);
  return s.length > 18 ? `${s.slice(0, 18)}…` : s;
}

export class JournalUI {
  constructor(game) {
    this.game = game;
    this.isOpen = false;
    this.root = $("journal");
    this.meta = $("journal-meta");
    this.daily = $("journal-daily");
    this.weekly = $("journal-weekly");
    this.milestonesEl = $("journal-milestones");
    this.bestiary = $("journal-bestiary");
    this.codex = $("journal-codex");
    this.achievements = $("journal-achievements");
    this.chronicle = $("journal-chronicle");
    this.closeBtn = $("journal-close");
    if (this.root) {
      this.root.addEventListener("contextmenu", (e) => e.preventDefault());
      // Cerrar al tocar el fondo (fuera del panel) en móvil/desktop.
      this.root.addEventListener("pointerdown", (e) => {
        if (e.target === this.root) this.game.closeJournal?.();
      });
    }
    if (this.closeBtn) {
      this.closeBtn.addEventListener("click", () => this.game.closeJournal());
      this.closeBtn.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
      });
    }
  }

  open() {
    if (!this.root) return;
    this.isOpen = true;
    this.root.classList.remove("hide");
    this.refresh();
  }

  close() {
    if (!this.root) return;
    this.isOpen = false;
    this.root.classList.add("hide");
  }

  refresh() {
    if (!this.root) return;
    const g = this.game;
    const story = g.story;
    if (!story) return;
    const seed = g.seed ?? 0;
    const j = story.journal ?? {};
    const sel = selectTasks(story, seed);
    const done = j.completed?.length ?? 0;
    const milestonesCount = j.milestones?.length ?? 0;
    const mode =
      LATIDO_LABEL[g.settings?.get?.("latido")] ??
      LATIDO_LABEL[g.worldMeta?.latido] ??
      "—";
    const worldName = g.worldMeta?.name || "Mundo";

    this._renderMeta({
      day: story.days ?? 0,
      week: sel.week,
      polvo: j.polvo ?? 0,
      done,
      milestonesCount,
      milestonesTotal: MILESTONES.length,
      mode,
      worldName,
      seed: fmtSeed(g.worldMeta?.seed ?? seed),
    });

    this._renderTasks(this.daily, sel.daily, story, sel.day);
    this._renderTasks(this.weekly, sel.weekly, story, sel.day);

    if (this.milestonesEl) {
      this.milestonesEl.replaceChildren(
        ...MILESTONES.map((m) => {
          const earned = j.milestones?.includes(m.id);
          const card = el("div", `j-card j-milestone${earned ? " done" : ""}`);
          const head = el("div", "j-card-head");
          head.append(
            el("strong", null, m.name),
            el("span", "j-tag", earned ? "Conseguido" : "Pendiente"),
          );
          card.append(
            head,
            el("p", "j-desc", m.condition),
            el("p", "j-reward", m.reward),
          );
          return card;
        }),
      );
    }

    const best = bestiaryView(story);
    const seen = best.filter((b) => b.seen).length;
    if (this.bestiary) {
      this.bestiary.replaceChildren(
        el("p", "j-sub", `Registradas ${seen}/${best.length} criaturas.`),
        ...best.map((b) => {
          const card = el("div", `j-card j-beast${b.seen ? " done" : ""}`);
          if (b.seen) {
            card.append(
              el("strong", null, b.name),
              el(
                "span",
                "j-tag",
                `${KIND_LABEL[b.kind] ?? b.kind} · ${b.count} ${
                  b.count === 1 ? "avistamiento" : "avistamientos"
                }`,
              ),
              el("p", "j-desc", b.note),
            );
          } else {
            card.append(
              el("strong", null, "Criatura por descubrir"),
              el(
                "p",
                "j-desc",
                "Acércate a un ser vivo para anotarlo en el bestiario.",
              ),
            );
          }
          return card;
        }),
      );

      if (j.unlocks?.length) {
        const list = j.unlocks.map((u) => UNLOCK_LABEL[u] ?? u).join(" · ");
        this.bestiary.append(el("p", "j-sub", `Desbloqueos: ${list}.`));
      }
    }

    if (this.codex) {
      const entries = codexEntries(story.ruinsRead);
      const read = entries.filter((e) => e.read).length;
      this.codex.replaceChildren(
        el("p", "j-sub", `Fragmentos: ${read}/${entries.length}.`),
        ...entries.map((e) => {
          const card = el("div", `j-card${e.read ? " done" : ""}`);
          if (e.read) {
            card.append(
              el("strong", null, `${e.id}. ${e.name}`),
              el("span", "j-tag", e.layer),
              el("p", "j-desc", e.text),
            );
          } else {
            card.append(
              el("strong", null, `${e.id}. Fragmento perdido`),
              el(
                "p",
                "j-desc",
                "La brújula vibra cerca de las ruinas antiguas.",
              ),
            );
          }
          return card;
        }),
      );
    }

    if (this.achievements) {
      const ach = achievementView(story);
      const unlocked = ach.filter((a) => a.unlocked).length;
      this.achievements.replaceChildren(
        el("p", "j-sub", `Logros: ${unlocked}/${ach.length}.`),
        ...ach.map((a) => {
          const card = el("div", `j-card${a.unlocked ? " done" : ""}`);
          card.append(
            el("strong", null, a.name),
            el(
              "span",
              "j-tag",
              a.unlocked ? `día ${a.day ?? "?"}` : "pendiente",
            ),
            el("p", "j-desc", a.desc),
          );
          return card;
        }),
      );
    }

    if (this.chronicle) {
      const ending = !!story.flags?.ending;
      const ep = computeEpilogue(story.decisions ?? {});
      const title =
        {
          farera: "La Farera",
          escucha: "La Escucha",
          sembradora: "La Sembradora",
          "ultima-prospectora": "La Última Prospectora",
        }[ep] ?? ep;
      const lines = [
        `Faros encendidos: ${story.decisions?.faros?.lit ?? 0} · comodidades: ${
          story.decisions?.hogar ?? 0
        }/5`,
        `Escuchas: ${Object.values(story.decisions?.listen ?? {}).reduce(
          (a, b) => a + (+b || 0),
          0,
        )} · ruinas: ${story.ruinsRead?.length ?? 0}/5`,
        `Lazos: ${story.decisions?.vinculo?.length ?? 0} · guardianes rendidos: ${
          Object.values(story.guardians ?? {}).filter(
            (gv) => gv?.state === "rendido" || gv === "rendido",
          ).length
        }/3`,
      ];
      const card = el("div", `j-card${ending ? " done" : ""}`);
      card.append(
        el("strong", null, ending ? `Epílogo: ${title}` : "Crónica en curso"),
        el(
          "p",
          "j-desc",
          ending
            ? (EPILOGUE_TEXT[ep] ?? "")
            : "El Corazón aún espera. Tus huellas decidirán cómo se contará esta bajada.",
        ),
        ...lines.map((l) => el("p", "j-sub", l)),
      );

      const status = el("div", "j-card");
      status.style.marginTop = "8px";
      status.append(
        el("strong", null, "Estado"),
        el(
          "p",
          "j-desc",
          `Mundo: ${worldName} · Semilla: ${fmtSeed(
            g.worldMeta?.seed ?? seed,
          )} · Latido: ${mode}`,
        ),
        el("p", "j-sub", "Tellura · Una historia de Runa, prospectora."),
      );

      this.chronicle.replaceChildren(card, status);
    }
  }

  _renderMeta({
    day,
    week,
    polvo,
    done,
    milestonesCount,
    milestonesTotal,
    mode,
    worldName,
    seed,
  }) {
    if (!this.meta) return;
    // Render estructurado para legibilidad móvil/desktop (evita una línea densa).
    this.meta.replaceChildren();
    this.meta.style.display = "flex";
    this.meta.style.flexWrap = "wrap";
    this.meta.style.gap = "6px 14px";
    this.meta.style.alignItems = "center";

    const items = [
      ["Día", String(day)],
      ["Semana", String(week)],
      ["Polvo de Veta", String(polvo)],
      ["Encargos", String(done)],
      ["Hitos", `${milestonesCount}/${milestonesTotal}`],
      ["Modo", mode],
      ["Mundo", worldName],
      ["Semilla", seed],
    ];

    for (const [label, value] of items) {
      const chip = el("span", "j-meta-item");
      chip.style.display = "inline-flex";
      chip.style.gap = "6px";
      chip.style.alignItems = "baseline";
      chip.style.padding = "2px 0";
      chip.style.whiteSpace = "nowrap";
      const k = el("span", null, `${label}:`);
      k.style.color = "#f0dca8";
      k.style.opacity = "0.9";
      const v = el("span", null, value);
      v.style.color = "#fff3d8";
      v.style.textShadow = "1px 1px 0 #000";
      chip.append(k, v);
      this.meta.append(chip);
    }
  }

  _renderTasks(box, tasks, story, day) {
    if (!box) return;
    const list = Array.isArray(tasks) ? tasks : [];
    if (list.length === 0) {
      box.replaceChildren(
        el("p", "j-desc", "No hay encargos disponibles por ahora."),
      );
      return;
    }
    box.replaceChildren(
      ...list.map((task) => {
        const done = isTaskDone(story, task, day);
        const card = el("div", `j-card j-task${done ? " done" : ""}`);
        const head = el("div", "j-card-head");
        head.append(
          el("strong", null, task.name),
          el(
            "span",
            "j-tag",
            done ? "Completado" : `+${taskReward(story, task)} Polvo`,
          ),
        );
        card.append(head, el("p", "j-desc", task.desc));
        const parts = taskProgress(story, task, day);
        for (const p of parts) {
          const goal = Math.max(1, Number(p.goal) || 1);
          const value = Math.max(0, Math.min(goal, Number(p.value) || 0));
          const pct = clamp01(value / goal);
          const row = el("div", "j-progress");
          const bar = el("div", "j-bar");
          const fill = el("i");
          fill.style.width = `${Math.round(pct * 100)}%`;
          bar.append(fill);
          row.append(
            el("span", "j-progress-label", `${p.label} ${value}/${goal}`),
            bar,
          );
          row.title = `${p.label}: ${value} de ${goal}`;
          card.append(row);
        }
        return card;
      }),
    );
  }
}
