// Almacenamiento de mundos: archivos en disco (escritorio, vía Tauri), IndexedDB (navegador)
// y una versión en memoria para pruebas. Las tres exponen la misma interfaz.
import { encodeSaveBundle, decodeChunkList } from "./binary.js";

const DB_NAME = "tellura";
const DB_VERSION = 1;
const chunkKey = (worldId, cx, cz) => `${worldId}|${cx},${cz}`;

export class MemoryStorage {
  constructor() {
    this.worlds = new Map();
    this.chunks = new Map();
  }
  async listWorlds() {
    return [...this.worlds.values()]
      .map((w) => structuredClone(w))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }
  async getWorld(id) {
    const w = this.worlds.get(id);
    return w ? structuredClone(w) : null;
  }
  async getChunks(id) {
    const out = new Map();
    for (const [k, v] of this.chunks)
      if (k.startsWith(`${id}|`))
        out.set(`${v.cx},${v.cz}`, structuredClone(v));
    return out;
  }
  /** Mundo y chunks se escriben juntos o no se escribe nada. */
  async save(world, chunkRecs = []) {
    const w = structuredClone(world);
    const cs = chunkRecs.map((c) => [
      chunkKey(world.id, c.cx, c.cz),
      structuredClone(c),
    ]);
    this.worlds.set(world.id, w);
    for (const [k, v] of cs) this.chunks.set(k, v);
  }
  async deleteWorld(id) {
    this.worlds.delete(id);
    for (const k of [...this.chunks.keys()])
      if (k.startsWith(`${id}|`)) this.chunks.delete(k);
  }
}

export class IDBStorage {
  constructor(db) {
    this.db = db;
  }

  static open() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(new Error("IndexedDB no disponible"));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("worlds"))
          db.createObjectStore("worlds", { keyPath: "id" });
        if (!db.objectStoreNames.contains("chunks"))
          db.createObjectStore("chunks");
      };
      req.onsuccess = () => resolve(new IDBStorage(req.result));
      req.onerror = () => reject(req.error);
      req.onblocked = () =>
        reject(new Error("Base de datos bloqueada por otra pestaña"));
    });
  }

  _tx(stores, mode, fn) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(stores, mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error("Transacción cancelada"));
      result = fn(tx);
    }).then((r) => (r && typeof r.then === "function" ? r : r));
  }

  _req(r) {
    return new Promise((res, rej) => {
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }

  async listWorlds() {
    const all = await this._req(
      this.db.transaction("worlds").objectStore("worlds").getAll(),
    );
    return all.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async getWorld(id) {
    return (
      (await this._req(
        this.db.transaction("worlds").objectStore("worlds").get(id),
      )) ?? null
    );
  }

  async getChunks(id) {
    const store = this.db.transaction("chunks").objectStore("chunks");
    const range = IDBKeyRange.bound(`${id}|`, `${id}|\uffff`);
    const out = new Map();
    await new Promise((resolve, reject) => {
      const cur = store.openCursor(range);
      cur.onsuccess = () => {
        const c = cur.result;
        if (!c) {
          resolve();
          return;
        }
        const v = c.value;
        out.set(`${v.cx},${v.cz}`, v);
        c.continue();
      };
      cur.onerror = () => reject(cur.error);
    });
    return out;
  }

  /** Una sola transacción: o se guarda todo (mundo + chunks) o nada. */
  save(world, chunkRecs = []) {
    return this._tx(["worlds", "chunks"], "readwrite", (tx) => {
      tx.objectStore("worlds").put(world);
      const cs = tx.objectStore("chunks");
      for (const c of chunkRecs) cs.put(c, chunkKey(world.id, c.cx, c.cz));
    });
  }

  deleteWorld(id) {
    return this._tx(["worlds", "chunks"], "readwrite", (tx) => {
      tx.objectStore("worlds").delete(id);
      tx.objectStore("chunks").delete(
        IDBKeyRange.bound(`${id}|`, `${id}|\uffff`),
      );
    });
  }
}

/** Escritorio: delega en los comandos Rust de `src-tauri` (archivos con escritura atómica). */
export class TauriStorage {
  constructor(invoke) {
    this.invoke = invoke;
  }

  async listWorlds() {
    const list = JSON.parse(await this.invoke("list_worlds"));
    return list.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  }

  async getWorld(id) {
    const text = await this.invoke("get_world", { id });
    return text ? JSON.parse(text) : null;
  }

  async getChunks(id) {
    const buf = await this.invoke("get_chunks", { id });
    const out = new Map();
    for (const c of decodeChunkList(new Uint8Array(buf)))
      out.set(`${c.cx},${c.cz}`, c);
    return out;
  }

  save(world, chunkRecs = []) {
    return this.invoke("save_world", encodeSaveBundle(world, chunkRecs));
  }
  deleteWorld(id) {
    return this.invoke("delete_world", { id });
  }
  /** Carpeta de los mundos, para mostrarla al jugador. */
  location() {
    return this.invoke("data_dir");
  }
  /** Cierra la app de escritorio (Tauri). */
  exitApp() {
    return this.invoke("exit_app");
  }
}

/**
 * Elige el almacén: archivos en disco si corre dentro de Tauri; si no, IndexedDB.
 * Si ninguno funciona devuelve null y el juego sigue sin guardar.
 */
export async function openStorage() {
  const invoke = globalThis.__TAURI__?.core?.invoke;
  if (invoke) {
    try {
      const st = new TauriStorage(invoke);
      await st.listWorlds(); // comprueba que el almacén responde
      return st;
    } catch (e) {
      console.warn("Guardado en disco no disponible, se prueba IndexedDB:", e);
    }
  }
  try {
    return await IDBStorage.open();
  } catch (e) {
    console.warn("Sin guardado persistente:", e);
    return null;
  }
}
