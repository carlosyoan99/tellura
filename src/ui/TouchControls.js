// Controles táctiles mínimos para evaluación Android (no reemplaza teclado/ratón).
export class TouchControls {
  constructor(game) {
    this.game = game;
    this.el = null;
    this.enabled = false;
  }

  mount() {
    if (typeof window === "undefined") return;
    const coarse = window.matchMedia?.("(pointer: coarse)")?.matches;
    if (!coarse) return;
    this.enabled = true;
    const el = document.createElement("div");
    el.id = "touch-controls";
    el.innerHTML = `
      <div class="tc-row tc-left">
        <button data-act="listen">Escuchar</button>
        <button data-act="journal">Diario</button>
        <button data-act="inv">Inv</button>
      </div>
      <div class="tc-row tc-right">
        <button data-act="break">Romper</button>
        <button data-act="place">Poner</button>
        <button data-act="jump">Saltar</button>
      </div>`;
    document.body.appendChild(el);
    this.el = el;
    const inp = this.game.input;
    const bindHold = (act, onDown, onUp) => {
      const b = el.querySelector(`[data-act="${act}"]`);
      if (!b) return;
      const down = (e) => {
        e.preventDefault();
        onDown();
      };
      const up = (e) => {
        e.preventDefault();
        onUp?.();
      };
      b.addEventListener("pointerdown", down);
      b.addEventListener("pointerup", up);
      b.addEventListener("pointercancel", up);
      b.addEventListener("pointerleave", up);
    };
    bindHold(
      "jump",
      () => inp.keys.add("Space"),
      () => inp.keys.delete("Space"),
    );
    bindHold(
      "listen",
      () => {
        this.game._listenPressed = true;
        inp.keys.add(this.game.settings.get("keybinds")?.listen || "KeyQ");
      },
      () =>
        inp.keys.delete(this.game.settings.get("keybinds")?.listen || "KeyQ"),
    );
    bindHold("inv", () => {
      if (this.game.state === "playing") this.game.openInventory(2);
      else if (this.game.state === "inventory") this.game.closeInventory();
    });
    bindHold("journal", () => {
      if (this.game.state === "playing") this.game.openJournal();
      else if (this.game.state === "journal") this.game.closeJournal();
    });
    bindHold(
      "break",
      () => {
        inp.buttons.add(0);
      },
      () => {
        inp.buttons.delete(0);
      },
    );
    bindHold(
      "place",
      () => {
        inp.buttons.add(2);
        this.game.interaction.placeCooldown = 0;
      },
      () => {
        inp.buttons.delete(2);
      },
    );
  }
}
