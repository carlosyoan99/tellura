// Controles táctiles para jugabilidad móvil básica (no reemplaza teclado/ratón).
export class TouchControls {
  constructor(game) {
    this.game = game;
    this.el = null;
    this.playBtn = null;
    this.enabled = false;
    this._lookId = null;
    this._lookX = 0;
    this._lookY = 0;
    this._syncTimer = 0;
    this._mounted = false;
    this._playGuardUntil = 0;
    this._activeKeys = new Set();
    this._activeButtons = new Set();
  }

  mount() {
    if (typeof window === "undefined" || this._mounted) return;
    const coarse = window.matchMedia?.("(pointer: coarse)")?.matches;
    const touchPoints = (navigator.maxTouchPoints || 0) > 0;
    if (!coarse && !touchPoints) return;
    this._mounted = true;
    this.enabled = true;

    const style = document.createElement("style");
    style.textContent = `
      #touch-controls {
        position: fixed;
        inset: 0;
        display: block;
        z-index: 40;
        pointer-events: none;
        user-select: none;
        -webkit-user-select: none;
        touch-action: none;
      }
      #touch-controls .tc-cluster {
        position: absolute;
        display: flex;
        gap: 8px;
        pointer-events: none;
      }
      #touch-controls .tc-cluster > * { pointer-events: auto; }
      #touch-controls .tc-top {
        top: max(10px, calc(env(safe-area-inset-top) + 6px));
        left: max(10px, env(safe-area-inset-left));
        right: max(10px, env(safe-area-inset-right));
        justify-content: space-between;
        align-items: flex-start;
      }
      #touch-controls .tc-top .tc-group {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        max-width: 48vw;
      }
      #touch-controls .tc-left {
        left: max(12px, env(safe-area-inset-left));
        bottom: max(14px, calc(env(safe-area-inset-bottom) + 10px));
        flex-direction: column;
        align-items: flex-start;
      }
      #touch-controls .tc-right {
        right: max(12px, env(safe-area-inset-right));
        bottom: max(14px, calc(env(safe-area-inset-bottom) + 10px));
        flex-direction: column;
        align-items: flex-end;
      }
      #touch-controls .tc-dpad {
        display: grid;
        grid-template-columns: 54px 54px 54px;
        grid-template-rows: 54px 54px 54px;
        gap: 6px;
        pointer-events: none;
      }
      #touch-controls .tc-dpad > * { pointer-events: auto; }
      #touch-controls .tc-actions {
        display: grid;
        grid-template-columns: repeat(2, minmax(72px, auto));
        gap: 8px;
        justify-items: stretch;
        pointer-events: none;
      }
      #touch-controls .tc-actions > * { pointer-events: auto; }
      #touch-controls button {
        background: rgba(0, 0, 0, 0.48);
        color: #fff;
        border: 1px solid rgba(255, 255, 255, 0.28);
        border-radius: 12px;
        padding: 10px 12px;
        font: inherit;
        font-size: 14px;
        line-height: 1.2;
        min-width: 52px;
        min-height: 48px;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        -webkit-tap-highlight-color: transparent;
        box-shadow: 0 2px 8px rgba(0,0,0,0.22);
      }
      #touch-controls button.tc-active,
      #touch-controls button:active {
        background: rgba(214, 168, 87, 0.38);
        border-color: rgba(255, 230, 170, 0.75);
        transform: translateY(1px);
      }
      #touch-controls .tc-look {
        position: absolute;
        right: max(12px, env(safe-area-inset-right));
        bottom: max(200px, calc(env(safe-area-inset-bottom) + 196px));
        width: min(42vw, 220px);
        height: min(28vh, 180px);
        border-radius: 16px;
        border: 1px solid rgba(255,255,255,0.16);
        background: rgba(0,0,0,0.16);
        color: rgba(255,255,255,0.72);
        display: flex;
        align-items: center;
        justify-content: center;
        text-align: center;
        padding: 10px;
        font-size: 12px;
        line-height: 1.4;
        pointer-events: auto;
        touch-action: none;
        box-shadow: inset 0 0 0 1px rgba(255,255,255,0.03);
      }
      #touch-controls .tc-look.tc-active {
        background: rgba(255,255,255,0.10);
        border-color: rgba(255,255,255,0.32);
        color: #fff;
      }
      #touch-controls .tc-spacer { visibility: hidden; pointer-events: none; }
      body.tc-playing #touch-controls .tc-play { display: none !important; }
      body.tc-overlay #touch-controls .tc-left,
      body.tc-overlay #touch-controls .tc-right,
      body.tc-overlay #touch-controls .tc-look,
      body.tc-overlay #touch-controls .tc-top,
      body.tc-menu #touch-controls .tc-left,
      body.tc-menu #touch-controls .tc-right,
      body.tc-menu #touch-controls .tc-look,
      body.tc-menu #touch-controls .tc-top { display: none !important; }
      #tc-play-mobile {
        position: fixed;
        left: 50%;
        bottom: max(16px, calc(env(safe-area-inset-bottom) + 16px));
        transform: translateX(-50%);
        padding: 14px 20px;
        min-height: 48px;
        font-size: 15px;
        background: rgba(40, 28, 16, 0.94);
        color: #f6e7c8;
        border: 1px solid rgba(215, 168, 87, 0.72);
        border-radius: 12px;
        z-index: 60;
        display: none;
        pointer-events: auto;
        touch-action: manipulation;
        font: inherit;
        box-shadow: 0 8px 24px rgba(0,0,0,0.35);
      }
      #tc-play-mobile:active { background: rgba(214, 168, 87, 0.35); }
      @media (pointer: fine) {
        #touch-controls, #tc-play-mobile { display: none !important; }
      }
      @media (max-width: 700px) {
        #touch-controls .tc-look {
          width: min(40vw, 170px);
          height: min(22vh, 130px);
          bottom: max(190px, calc(env(safe-area-inset-bottom) + 186px));
        }
        #touch-controls button { min-height: 46px; padding: 9px 10px; font-size: 13px; }
        #touch-controls .tc-top { top: max(58px, calc(env(safe-area-inset-top) + 54px)); }
        #touch-controls .tc-top .tc-group { max-width: 46vw; gap: 6px; }
      }
      @media (max-height: 520px) and (pointer: coarse) {
        #touch-controls .tc-look {
          width: min(28vw, 150px);
          height: min(24vh, 110px);
          bottom: max(120px, calc(env(safe-area-inset-bottom) + 118px));
        }
        #touch-controls .tc-dpad {
          grid-template-columns: 48px 48px 48px;
          grid-template-rows: 48px 48px 48px;
        }
      }
    `;
    document.head.appendChild(style);

    const el = document.createElement("div");
    el.id = "touch-controls";
    el.innerHTML = `
      <div class="tc-cluster tc-top">
        <div class="tc-group">
          <button type="button" data-act="listen" aria-label="Escuchar">Escuchar</button>
          <button type="button" data-act="journal" aria-label="Abrir diario">Diario</button>
          <button type="button" data-act="inv" aria-label="Abrir inventario">Inv</button>
        </div>
        <div class="tc-group">
          <button type="button" data-act="pause" aria-label="Pausa">Pausa</button>
        </div>
      </div>
      <div class="tc-look" data-act="look" aria-label="Arrastra para mirar">Mirar<br><span style="opacity:.75;font-size:11px">arrastra</span></div>
      <div class="tc-cluster tc-left">
        <div class="tc-dpad" aria-label="Movimiento">
          <span class="tc-spacer"></span>
          <button type="button" data-act="forward" aria-label="Avanzar">▲</button>
          <span class="tc-spacer"></span>
          <button type="button" data-act="left" aria-label="Izquierda">◀</button>
          <button type="button" data-act="back" aria-label="Atrás">▼</button>
          <button type="button" data-act="right" aria-label="Derecha">▶</button>
          <span class="tc-spacer"></span>
          <span class="tc-spacer"></span>
          <span class="tc-spacer"></span>
        </div>
      </div>
      <div class="tc-cluster tc-right">
        <div class="tc-actions" aria-label="Acciones">
          <button type="button" data-act="break" aria-label="Romper">Romper</button>
          <button type="button" data-act="place" aria-label="Poner">Poner</button>
          <button type="button" data-act="jump" aria-label="Saltar">Saltar</button>
          <button type="button" data-act="use" aria-label="Usar">Usar</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    this.el = el;

    const playBtn = document.createElement("button");
    playBtn.id = "tc-play-mobile";
    playBtn.type = "button";
    playBtn.textContent = "▶ Tocar para jugar";
    document.body.appendChild(playBtn);
    this.playBtn = playBtn;

    const inp = this.game.input;
    const key = (name) => this.game.settings?.get?.("keybinds")?.[name];

    const syncPlayButton = () => {
      const s = this.game.state;
      const playing = s === "playing";
      const overlay = s === "inventory" || s === "journal";
      const menuLike = s === "menu" || s === "paused" || s === "dead";
      document.body.classList.toggle("tc-playing", playing);
      document.body.classList.toggle("tc-overlay", overlay);
      document.body.classList.toggle("tc-menu", menuLike);
      const btn = this.playBtn;
      if (!btn) return;
      const show =
        s === "paused" ||
        s === "dead" ||
        overlay ||
        (s === "menu" && !!this.game.worldMeta);
      btn.style.display = show ? "block" : "none";
      if (s === "dead") btn.textContent = "↺ Reaparecer";
      else if (s === "paused") btn.textContent = "▶ Reanudar";
      else if (s === "inventory") btn.textContent = "✕ Cerrar inventario";
      else if (s === "journal") btn.textContent = "✕ Cerrar diario";
      else btn.textContent = "▶ Tocar para jugar";
    };

    const releaseLook = () => {
      this._lookId = null;
      const look = this.el?.querySelector('[data-act="look"]');
      look?.classList.remove("tc-active");
    };

    const releaseAllInputs = () => {
      for (const code of this._activeKeys) inp?.keys?.delete(code);
      for (const btn of this._activeButtons) inp?.buttons?.delete(btn);
      this._activeKeys.clear();
      this._activeButtons.clear();
      releaseLook();
      // Limpiar estados visuales.
      this.el
        ?.querySelectorAll(".tc-active")
        .forEach((n) => n.classList.remove("tc-active"));
    };

    const enterPlaying = () => {
      if (!this.enabled) return;
      const now = Date.now();
      if (now < this._playGuardUntil) return;
      this._playGuardUntil = now + 180;

      const s = this.game.state;
      if (s === "inventory") this.game.closeInventory?.();
      if (s === "journal") this.game.closeJournal?.();
      if (s === "dead") {
        this.game.primaryAction?.(); // reaparecer -> paused
      }
      if (this.game.state === "menu") {
        // Solo entrar si ya hay un mundo cargado; si no, dejar que el menú actúe.
        if (!this.game.worldMeta) {
          syncPlayButton();
          return;
        }
        this.game.state = "playing";
      } else if (this.game.state === "paused") {
        this.game.state = "playing";
      } else if (
        this.game.state === "inventory" ||
        this.game.state === "journal"
      ) {
        // Ya se cerró arriba; asegurar estado jugable si quedó en pausa.
        if (this.game.state === "paused") this.game.state = "playing";
      }
      // En móvil no hay pointer lock fiable: simulamos lock para que el
      // movimiento de cámara (Player.update) y la lógica de juego funcionen.
      inp.locked = true;
      this.game.audio?.unlock?.();
      this.game.hud?.sync?.();
      syncPlayButton();
    };

    // Si el navegador sale de pointer lock, restaurar lock simulado en táctil
    // mientras estemos jugando (evita que la cámara quede muerta en móvil).
    const origLockChange = inp?.callbacks?.onLockChange;
    if (inp?.callbacks) {
      inp.callbacks.onLockChange = (locked) => {
        const wasPlaying = this.game.state === "playing";
        if (this.enabled && !locked && wasPlaying) {
          // En táctil no hay pointer lock real: no pausar por pérdida espuria.
          inp.locked = true;
          this.game.hud?.sync?.();
          syncPlayButton();
          return;
        }
        origLockChange?.(locked);
        syncPlayButton();
      };
    }

    const ensurePlayingForAction = () => {
      if (this.game.state === "menu" || this.game.state === "paused") {
        enterPlaying();
        return false; // primer toque solo reanuda/entra
      }
      return this.game.state === "playing";
    };

    const bindHold = (act, onDown, onUp, opts = {}) => {
      const b = el.querySelector(`[data-act="${act}"]`);
      if (!b) return;
      let activePointer = null;
      const down = (e) => {
        if (activePointer !== null) return;
        e.preventDefault();
        e.stopPropagation();
        activePointer = e.pointerId;
        b.classList.add("tc-active");
        try {
          b.setPointerCapture?.(e.pointerId);
        } catch {}
        if (opts.requirePlaying && !ensurePlayingForAction()) {
          activePointer = null;
          b.classList.remove("tc-active");
          return;
        }
        if (opts.enterPlay) enterPlaying();
        onDown(e);
        syncPlayButton();
      };
      const up = (e) => {
        if (activePointer !== null && e.pointerId !== activePointer) return;
        e.preventDefault();
        e.stopPropagation();
        activePointer = null;
        b.classList.remove("tc-active");
        try {
          b.releasePointerCapture?.(e.pointerId);
        } catch {}
        onUp?.(e);
        syncPlayButton();
      };
      b.addEventListener("pointerdown", down, { passive: false });
      b.addEventListener("pointerup", up, { passive: false });
      b.addEventListener("pointercancel", up, { passive: false });
      b.addEventListener("lostpointercapture", up, { passive: false });
      b.addEventListener("contextmenu", (e) => e.preventDefault());
    };

    const pressKey = (code) => {
      if (!code) return;
      inp.keys.add(code);
      this._activeKeys.add(code);
    };
    const releaseKey = (code) => {
      if (!code) return;
      inp.keys.delete(code);
      this._activeKeys.delete(code);
    };
    const pressButton = (btn) => {
      inp.buttons.add(btn);
      this._activeButtons.add(btn);
    };
    const releaseButton = (btn) => {
      inp.buttons.delete(btn);
      this._activeButtons.delete(btn);
    };

    // Movimiento (WASD)
    const bindKey = (act, code) =>
      bindHold(
        act,
        () => pressKey(code),
        () => releaseKey(code),
        { requirePlaying: true },
      );
    bindKey("forward", "KeyW");
    bindKey("back", "KeyS");
    bindKey("left", "KeyA");
    bindKey("right", "KeyD");

    // Salto
    bindHold(
      "jump",
      () => pressKey("Space"),
      () => releaseKey("Space"),
      { requirePlaying: true },
    );

    // Atacar / romper (clic izquierdo)
    bindHold(
      "break",
      () => {
        pressButton(0);
      },
      () => {
        releaseButton(0);
      },
      { requirePlaying: true },
    );

    // Usar / colocar (clic derecho). "Usar" dispara la misma acción para
    // mantener controles simples pero explícitos en móvil.
    const placeDown = () => {
      pressButton(2);
      this.game.interaction.placeCooldown = 0;
    };
    const placeUp = () => {
      releaseButton(2);
    };
    bindHold("place", placeDown, placeUp, { requirePlaying: true });
    bindHold("use", placeDown, placeUp, { requirePlaying: true });

    // Inventario
    bindHold("inv", () => {
      if (this.game.state === "menu") {
        enterPlaying();
        return;
      }
      if (this.game.state === "playing") this.game.openInventory?.(2);
      else if (this.game.state === "inventory") this.game.closeInventory?.();
    });

    // Diario
    bindHold("journal", () => {
      if (this.game.state === "menu") {
        enterPlaying();
        return;
      }
      if (this.game.state === "playing") this.game.openJournal?.();
      else if (this.game.state === "journal") this.game.closeJournal?.();
    });

    // Escuchar (Q): respeta mantener/alternar porque Game lee key + pressed.
    bindHold(
      "listen",
      () => {
        if (this.game.state !== "playing") {
          ensurePlayingForAction();
          return;
        }
        this.game._listenPressed = true;
        pressKey(key("listen") || "KeyQ");
      },
      () => {
        releaseKey(key("listen") || "KeyQ");
      },
    );

    // Pausa / menú
    bindHold("pause", () => {
      if (this.game.state === "playing") {
        this.game.state = "paused";
        inp.locked = false;
        releaseAllInputs();
        this.game.listen?.cancel?.();
        this.game.hud?.setListen?.(this.game.listen);
        this.game.saveWorld?.();
        this.game.hud?.sync?.();
      } else {
        enterPlaying();
      }
      syncPlayButton();
    });

    // Botón explícito de jugar/reanudar/cerrar overlays.
    const bindPlay = (b) => {
      if (!b) return;
      const down = (e) => {
        e.preventDefault();
        e.stopPropagation();
        enterPlaying();
      };
      b.addEventListener("pointerdown", down, { passive: false });
      b.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      b.addEventListener("contextmenu", (e) => e.preventDefault());
    };
    bindPlay(playBtn);

    // Pad de mirada: arrastrar para mover cámara.
    const look = el.querySelector('[data-act="look"]');
    if (look) {
      const endLook = (e) => {
        if (this._lookId !== e.pointerId) return;
        this._lookId = null;
        look.classList.remove("tc-active");
        try {
          look.releasePointerCapture?.(e.pointerId);
        } catch {}
      };
      look.addEventListener(
        "pointerdown",
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (this.game.state !== "playing") enterPlaying();
          this._lookId = e.pointerId;
          this._lookX = e.clientX;
          this._lookY = e.clientY;
          look.classList.add("tc-active");
          try {
            look.setPointerCapture?.(e.pointerId);
          } catch {}
        },
        { passive: false },
      );
      look.addEventListener(
        "pointermove",
        (e) => {
          if (this._lookId !== e.pointerId) return;
          if (this.game.state !== "playing") return;
          e.preventDefault();
          const dx = e.clientX - this._lookX;
          const dy = e.clientY - this._lookY;
          this._lookX = e.clientX;
          this._lookY = e.clientY;
          // Escala suave para pantalla táctil; Player aplica sensibilidad.
          inp.mouseDX += dx * 1.6;
          inp.mouseDY += dy * 1.6;
        },
        { passive: false },
      );
      look.addEventListener("pointerup", endLook, { passive: false });
      look.addEventListener("pointercancel", endLook, { passive: false });
      look.addEventListener("lostpointercapture", endLook, { passive: false });
      look.addEventListener("contextmenu", (e) => e.preventDefault());
    }

    // Evitar scroll/gestos del navegador sobre el control táctil.
    el.addEventListener(
      "touchmove",
      (e) => {
        e.preventDefault();
      },
      { passive: false },
    );

    // Seguridad: liberar entradas atascadas al perder foco/visibilidad.
    const onBlur = () => releaseAllInputs();
    const onVis = () => {
      if (document.hidden) releaseAllInputs();
      syncPlayButton();
    };
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onBlur);

    // Estado inicial visible.
    syncPlayButton();
    // Re-sincronizar cuando cambie el estado por otros medios.
    this._syncTimer = window.setInterval(syncPlayButton, 250);
  }
}
