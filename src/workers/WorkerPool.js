// Pool de workers con cola de peticiones y promesas.
export class WorkerPool {
  constructor(size) {
    const hc =
      typeof navigator !== "undefined" && navigator.hardwareConcurrency
        ? navigator.hardwareConcurrency
        : 4;
    this.size = Math.max(1, Math.min(size ?? Math.min(4, hc), 6));
    this.workers = [];
    this.rr = 0;
    this.nextId = 1;
    this.inflight = new Map();
    for (let i = 0; i < this.size; i++) {
      const w = new Worker(
        new URL("../workers/chunkWorker.js", import.meta.url),
        { type: "module" },
      );
      w.onmessage = (e) => {
        const msg = e.data;
        const entry = this.inflight.get(msg.id);
        if (!entry) return;
        this.inflight.delete(msg.id);
        if (msg.type === "error") entry.reject(new Error(msg.error));
        else entry.resolve(msg);
      };
      w.onerror = (err) => {
        console.error("Error en worker:", err.message);
      };
      this.workers.push(w);
    }
    this.ready = Promise.all(
      this.workers.map((w, i) =>
        this._callRaw(i, { type: "init", seed: 0, dimension: "overworld" }),
      ),
    );
    this.ready = this.ready.then(() => true);
  }

  _callRaw(index, msg) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.inflight.set(id, { resolve, reject });
      this.workers[index].postMessage({ ...msg, id });
    });
  }

  call(msg, transfer) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const idx = this.rr++ % this.size;
      this.inflight.set(id, { resolve, reject });
      this.workers[idx].postMessage({ ...msg, id }, transfer ?? []);
    });
  }

  /** Reinicializa todos los workers con una nueva semilla/dimensión. */
  async reset(seed, dimension = "overworld", height) {
    this.generation = (this.generation ?? 0) + 1;
    const gen = this.generation;
    await Promise.all(
      this.workers.map((w, i) =>
        this._callRaw(i, { type: "init", seed, dimension, height }),
      ),
    );
    if (gen !== this.generation) return false;
    return true;
  }

  terminate() {
    for (const w of this.workers) w.terminate();
    this.workers = [];
  }
}
