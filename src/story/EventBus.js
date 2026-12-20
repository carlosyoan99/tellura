// Bus de eventos del juego: desacopla sistemas (estadísticas, Diario, Director, audio).
export class EventBus {
  constructor() {
    this.handlers = new Map();
    this.history = [];
  }

  /** Suscribe una función a un tipo de evento (o "*" para todos). Devuelve la baja. */
  on(type, fn) {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    set.add(fn);
    return () => set.delete(fn);
  }

  off(type, fn) {
    this.handlers.get(type)?.delete(fn);
  }

  emit(type, data = {}) {
    const evt = { type, ...data };
    this.history.push(evt);
    if (this.history.length > 200) this.history.shift();
    for (const fn of this.handlers.get(type) ?? []) {
      try {
        fn(evt);
      } catch (err) {
        console.error(`Error en evento ${type}:`, err);
      }
    }
    for (const fn of this.handlers.get("*") ?? []) {
      try {
        fn(evt);
      } catch (err) {
        console.error("Error en evento global:", err);
      }
    }
    return evt;
  }

  clear() {
    this.history.length = 0;
  }
}
