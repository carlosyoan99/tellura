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
    if (this.root)
      this.root.addEventListener("contextmenu", (e) => e.preventDefault());
    if (this.closeBtn)
      this.closeBtn.addEventListener("click", () => this.game.closeJournal());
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
    const seed = g.seed ?? 0;
    const j = story.journal;
    const sel = selectTasks(story, seed);
    const done = story.journal.completed?.length ?? 0;
    this.meta.textContent =
      `Día ${story.days} · Semana ${sel.week} · Polvo de Veta: ${j.polvo} · ` +
      `Encargos cobrados: ${done} · Hitos: ${j.milestones?.length ?? 0}/${MILESTONES.length}`;

    this._renderTasks(this.daily, sel.daily, story, sel.day);
    this._renderTasks(this.weekly, sel.weekly, story, sel.day);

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

    const best = bestiaryView(story);
    const seen = best.filter((b) => b.seen).length;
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
              `${KIND_LABEL[b.kind] ?? b.kind} · ${b.count} ${b.count === 1 ? "avistamiento" : "avistamientos"}`,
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
        `Faros encendidos: ${story.decisions?.faros?.lit ?? 0} · comodidades: ${story.decisions?.hogar ?? 0}/5`,
        `Escuchas: ${Object.values(story.decisions?.listen ?? {}).reduce((a, b) => a + (+b || 0), 0)} · ruinas: ${story.ruinsRead?.length ?? 0}/5`,
        `Lazos: ${story.decisions?.vinculo?.length ?? 0} · guardianes rendidos: ${Object.values(story.guardians ?? {}).filter((g) => g?.state === "rendido" || g === "rendido").length}/3`,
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
      this.chronicle.replaceChildren(card);
    }
  }

  _renderTasks(box, tasks, story, day) {
    box.replaceChildren(
      ...tasks.map((task) => {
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
          const row = el("div", "j-progress");
          const bar = el("div", "j-bar");
          const fill = el("i");
          fill.style.width = `${Math.round((p.value / p.goal) * 100)}%`;
          bar.append(fill);
          row.append(
            el("span", "j-progress-label", `${p.label} ${p.value}/${p.goal}`),
            bar,
          );
          card.append(row);
        }
        return card;
      }),
    );
  }
}
