// Entrada de teclado, ratón y Pointer Lock.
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

    window.addEventListener("keydown", (e) => {
      if (
        e.target &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)
      )
        return;
      if (e.code === "Space" || e.code === "Tab" || e.code.startsWith("Arrow"))
        e.preventDefault();
      if (!this.keys.has(e.code)) {
        this.keys.add(e.code);
        this.callbacks.onKeyDown?.(e.code, e);
      }
    });
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      this.callbacks.onKeyUp?.(e.code, e);
    });
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.buttons.clear();
    });

    document.addEventListener("pointerlockchange", () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) {
        this.buttons.clear();
        this.keys.clear();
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
      this.buttons.add(e.button);
      this.callbacks.onMouseDown?.(e.button, e);
    });
    window.addEventListener("mouseup", (e) => {
      if (!this.locked) return;
      this.buttons.delete(e.button);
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
    const d = { dx: this.mouseDX, dy: this.mouseDY };
    this.mouseDX = 0;
    this.mouseDY = 0;
    return d;
  }
}
