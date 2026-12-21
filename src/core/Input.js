// Entrada de teclado, ratón, Pointer Lock y gamepad (básico).
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.locked = false;
    this.enabled = true;
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
    this.buttons = new Set();
    this.callbacks = {
      onKeyDown: null,
      onKeyUp: null,
      onMouseDown: null,
      onMouseUp: null,
      onLockChange: null,
      onWheel: null,
    };

    // Estado de gamepad (sintético, separado para no pisar teclado/ratón/táctil)
    this._kbdKeys = new Set();
    this._gpKeys = new Set();
    this._mouseButtons = new Set();
    this._gpButtons = new Set();
    this._gpPrevButtons = [];
    this._gpPrevAxesKeys = new Set();
    this._gpLookSpeed = 20; // px de mirada por frame a deflexión máxima
    this._gpDeadzone = 0.25;

    window.addEventListener("keydown", (e) => {
      if (
        e.target &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)
      )
        return;
      if (e.code === "Space" || e.code === "Tab" || e.code.startsWith("Arrow"))
        e.preventDefault();
      this._kbdKeys.add(e.code);
      if (!this.keys.has(e.code)) {
        this.keys.add(e.code);
        this.callbacks.onKeyDown?.(e.code, e);
      }
    });
    window.addEventListener("keyup", (e) => {
      this._kbdKeys.delete(e.code);
      if (!this._gpKeys.has(e.code)) this.keys.delete(e.code);
      this.callbacks.onKeyUp?.(e.code, e);
    });
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.buttons.clear();
      this._kbdKeys.clear();
      this._gpKeys.clear();
      this._mouseButtons.clear();
      this._gpButtons.clear();
      this._gpPrevAxesKeys.clear();
      this._gpPrevButtons = [];
    });

    document.addEventListener("pointerlockchange", () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) {
        this.buttons.clear();
        this.keys.clear();
        this._kbdKeys.clear();
        this._gpKeys.clear();
        this._mouseButtons.clear();
        this._gpButtons.clear();
        this._gpPrevAxesKeys.clear();
      }
      this.callbacks.onLockChange?.(this.locked);
    });
    document.addEventListener("pointerlockerror", () => {
      this.locked = false;
      this.callbacks.onLockChange?.(false);
    });

    document.addEventListener("mousemove", (e) => {
      if (!this.locked) return;
      this.mouseDX += e.movementX || 0;
      this.mouseDY += e.movementY || 0;
    });
    this.canvas.addEventListener("mousedown", (e) => {
      if (!this.locked) return;
      this._mouseButtons.add(e.button);
      this.buttons.add(e.button);
      this.callbacks.onMouseDown?.(e.button, e);
    });
    window.addEventListener("mouseup", (e) => {
      if (!this.locked) return;
      this._mouseButtons.delete(e.button);
      if (!this._gpButtons.has(e.button)) this.buttons.delete(e.button);
      this.callbacks.onMouseUp?.(e.button, e);
    });
    window.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener(
      "wheel",
      (e) => {
        if (!this.locked) return;
        this.wheel += Math.sign(e.deltaY);
        this.callbacks.onWheel?.(Math.sign(e.deltaY));
      },
      { passive: true },
    );
  }

  requestLock() {
    if (document.pointerLockElement === this.canvas) return;
    const p = this.canvas.requestPointerLock?.({ unadjustedMovement: true });
    if (p && p.catch)
      p.catch(() => {
        this.canvas.requestPointerLock?.();
      });
  }

  exitLock() {
    if (document.pointerLockElement === this.canvas)
      document.exitPointerLock?.();
  }

  down(code) {
    return this.keys.has(code);
  }

  consumeMouse() {
    this._pollGamepads();
    const d = { dx: this.mouseDX, dy: this.mouseDY };
    this.mouseDX = 0;
    this.mouseDY = 0;
    return d;
  }

  // ---------------------------------------------------------------- gamepad

  _fakeEvent() {
    return { preventDefault() {}, target: null };
  }

  _fireKey(code) {
    if (this.keys.has(code)) {
      // Ya estaba pulsada (p. ej. por teclado): no duplicar onKeyDown.
      this._gpKeys.add(code);
      return;
    }
    const e = this._fakeEvent();
    this.keys.add(code);
    this._gpKeys.add(code);
    this.callbacks.onKeyDown?.(code, e);
  }

  _setKeyHeld(code, held) {
    const active = this._gpKeys.has(code);
    if (held && !active) {
      this._gpKeys.add(code);
      this.keys.add(code);
    } else if (!held && active) {
      this._gpKeys.delete(code);
      if (!this._kbdKeys.has(code)) this.keys.delete(code);
    }
  }

  _setButtonHeld(btn, held) {
    const active = this._gpButtons.has(btn);
    if (held && !active) {
      this._gpButtons.add(btn);
      this.buttons.add(btn);
      this.callbacks.onMouseDown?.(btn, this._fakeEvent());
    } else if (!held && active) {
      this._gpButtons.delete(btn);
      if (!this._mouseButtons.has(btn)) this.buttons.delete(btn);
      this.callbacks.onMouseUp?.(btn, this._fakeEvent());
    }
  }

  _pollGamepads() {
    if (!this.enabled) return;
    const gps =
      typeof navigator !== "undefined" && navigator.getGamepads
        ? navigator.getGamepads()
        : null;
    if (!gps) return;

    // Agregar entradas de todos los gamepads conectados (conservador: unión).
    let any = false;
    let ax0 = 0,
      ax1 = 0,
      ax2 = 0,
      ax3 = 0;
    const pressed = [];
    for (let i = 0; i < gps.length; i++) {
      const gp = gps[i];
      if (!gp || !gp.connected) continue;
      any = true;
      const a = gp.axes || [];
      if (Math.abs(a[0] || 0) > Math.abs(ax0)) ax0 = a[0] || 0;
      if (Math.abs(a[1] || 0) > Math.abs(ax1)) ax1 = a[1] || 0;
      if (Math.abs(a[2] || 0) > Math.abs(ax2)) ax2 = a[2] || 0;
      if (Math.abs(a[3] || 0) > Math.abs(ax3)) ax3 = a[3] || 0;
      const b = gp.buttons || [];
      for (let j = 0; j < b.length; j++) {
        const btn = b[j];
        const down = !!(btn && (btn.pressed || btn.value > 0.5));
        if (down) pressed[j] = true;
      }
    }

    if (!any) {
      // Sin gamepad: soltar lo sintético que hubiera quedado.
      if (this._gpKeys.size) {
        for (const code of [...this._gpKeys]) this._releaseKeySilent(code);
      }
      if (this._gpButtons.size) {
        for (const btn of [...this._gpButtons]) this._setButtonHeld(btn, false);
      }
      this._gpPrevButtons = [];
      this._gpPrevAxesKeys.clear();
      return;
    }

    const dz = this._gpDeadzone;
    const dead = (v) => (Math.abs(v) < dz ? 0 : v);

    // Stick izquierdo -> movimiento (WASD)
    const mx = dead(ax0);
    const my = dead(ax1);
    this._setAxisKey("KeyA", mx < -dz);
    this._setAxisKey("KeyD", mx > dz);
    this._setAxisKey("KeyW", my < -dz);
    this._setAxisKey("KeyS", my > dz);

    // Stick derecho -> mirada (solo aporta delta; Player la consume cuando locked)
    const rx = dead(ax2);
    const ry = dead(ax3);
    if (this.locked) {
      this.mouseDX += rx * this._gpLookSpeed;
      this.mouseDY += ry * this._gpLookSpeed;
    }

    const prev = this._gpPrevButtons;
    const was = (i) => !!prev[i];
    const is = (i) => !!pressed[i];
    const edge = (i) => is(i) && !was(i);

    // A (0) -> salto (Space). Edge para respetar doble toque de vuelo.
    if (edge(0)) this._fireKey("Space");
    if (!is(0) && was(0)) this._releaseKeySilent("Space");

    // B (1) -> agacharse (ControlLeft), mantener.
    this._setKeyHeld("ControlLeft", is(1));

    // Y (3) -> inventario (KeyE), edge.
    if (edge(3)) this._fireKey("KeyE");
    if (!is(3) && was(3)) this._releaseKeySilent("KeyE");

    // LB (4) / D-pad izq (14) -> ranura anterior (rueda), edge.
    if (edge(4) || edge(14)) this._fireWheel(-1);
    // RB (5) / D-pad der (15) -> ranura siguiente (rueda), edge.
    if (edge(5) || edge(15)) this._fireWheel(1);

    // LT (6) / X (2) -> usar/colocar (clic derecho), mantener.
    // RT (7) -> atacar/romper (clic izquierdo), mantener.
    const wantUse = this.locked && (is(6) || is(2));
    const wantAttack = this.locked && is(7);
    this._setButtonHeld(2, wantUse);
    this._setButtonHeld(0, wantAttack);

    // Back (8) / Start (9) -> pausa/menú (Escape), edge.
    if (edge(8) || edge(9)) {
      if (this.locked) this.exitLock();
      else this._fireKey("Escape");
      // Soltar Escape sintético inmediatamente si se disparó en modo no locked.
      if (!this.locked && this._gpKeys.has("Escape"))
        this._releaseKeySilent("Escape");
    }

    // L3 (10) -> correr (ShiftLeft), mantener.
    this._setKeyHeld("ShiftLeft", is(10));

    // D-pad arriba/abajo: sin mapeo conservador (evita acciones sorpresa).

    this._gpPrevButtons = pressed;
  }

  _setAxisKey(code, held) {
    // Ejes se tratan como "mantenidos": no disparan onKeyDown repetido.
    const active = this._gpPrevAxesKeys.has(code);
    if (held && !active) {
      this._gpPrevAxesKeys.add(code);
      this._gpKeys.add(code);
      this.keys.add(code);
    } else if (!held && active) {
      this._gpPrevAxesKeys.delete(code);
      this._gpKeys.delete(code);
      if (!this._kbdKeys.has(code)) this.keys.delete(code);
    }
  }

  _releaseKeySilent(code) {
    this._gpKeys.delete(code);
    if (!this._kbdKeys.has(code)) this.keys.delete(code);
  }

  _fireWheel(dir) {
    if (!this.locked) return;
    this.wheel += dir;
    this.callbacks.onWheel?.(dir);
  }
}
