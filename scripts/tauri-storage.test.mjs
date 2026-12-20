import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import "../src/blocks/blocks.js";
import { WorldGenerator } from "../src/terrain/WorldGenerator.js";
import { setWorldHeight, DEFAULT_WORLD_HEIGHT } from "../src/config.js";
import {
  encodeSaveBundle,
  encodeChunkList,
  decodeChunkList,
  decodeSaveBundle,
} from "../src/persistence/binary.js";
import {
  TauriStorage,
  MemoryStorage,
  openStorage,
} from "../src/persistence/Storage.js";
import {
  validateChunkRecord,
  buildRecord,
  validateRecord,
} from "../src/persistence/serialize.js";
import {
  buildFixtures,
  FIXTURE_WORLD,
  FIXTURE_CHUNKS,
} from "./make-fixture.mjs";

const fixture = (name) =>
  new Uint8Array(
    readFileSync(
      new URL(`../src-tauri/tests/fixtures/${name}`, import.meta.url),
    ),
  );

test("contrato: los archivos compartidos con Rust están al día", () => {
  for (const [name, data] of Object.entries(buildFixtures())) {
    assert.deepEqual(
      fixture(name),
      data,
      `${name} desactualizado: ejecuta node scripts/make-fixture.mjs`,
    );
  }
});

test("formato binario: ida y vuelta con chunks reales", () => {
  setWorldHeight(192);
  try {
    const c = new WorldGenerator(99).generateChunk(5, -7);
    const rec = {
      cx: 5,
      cz: -7,
      blocks: c.blocks,
      biomes: c.biomes,
      heights: c.heights,
    };
    const { world, chunks } = decodeSaveBundle(
      encodeSaveBundle({ id: "a", n: "ñandú" }, [rec]),
    );
    assert.deepEqual(world, { id: "a", n: "ñandú" });
    assert.deepEqual([chunks[0].cx, chunks[0].cz], [5, -7]);
    assert.deepEqual(chunks[0].blocks, c.blocks);
    assert.ok(
      chunks[0].blocks instanceof Uint8Array &&
        chunks[0].heights instanceof Uint8Array,
    );
    assert.equal(
      validateChunkRecord(chunks[0], 192),
      true,
      "tras el viaje sigue siendo un chunk válido",
    );
  } finally {
    setWorldHeight(DEFAULT_WORLD_HEIGHT);
  }
});

test("formato binario: se rechazan datos truncados, sobrantes o absurdos", () => {
  const ok = encodeChunkList(FIXTURE_CHUNKS);
  assert.equal(decodeChunkList(ok).length, 2);
  assert.throws(() => decodeChunkList(ok.slice(0, ok.length - 1)), /truncados/);
  assert.throws(() => decodeChunkList(Uint8Array.of(...ok, 0)), /sobrantes/);
  assert.throws(() => decodeChunkList(new Uint8Array(0)), /truncados/);
  const huge = ok.slice();
  new DataView(huge.buffer).setUint32(0, 4_000_000_000, true);
  assert.throws(() => decodeChunkList(huge), /demasiados/);
  const big = ok.slice();
  new DataView(big.buffer).setUint32(12, 5_000_000, true);
  assert.throws(() => decodeChunkList(big), /demasiado grande/);
  assert.throws(() => decodeSaveBundle(Uint8Array.of(1, 2, 3)), /inválido/);
  assert.throws(
    () =>
      decodeSaveBundle(
        encodeSaveBundle({}, []).map((b, i) => (i === 0 ? 0 : b)),
      ),
    /inválido/,
  );
});

/** Simula los comandos de Rust con el mismo contrato (paquete binario dentro, respuesta binaria fuera). */
function fakeRust() {
  const mem = new MemoryStorage();
  const calls = [];
  const invoke = async (cmd, args) => {
    calls.push(cmd);
    switch (cmd) {
      case "list_worlds":
        return JSON.stringify(await mem.listWorlds());
      case "get_world": {
        const w = await mem.getWorld(args.id);
        return w ? JSON.stringify(w) : null;
      }
      case "get_chunks": {
        const chunks = [...(await mem.getChunks(args.id)).values()].sort(
          (a, b) => a.cx - b.cx || a.cz - b.cz,
        );
        return encodeChunkList(chunks).buffer; // Tauri entrega un ArrayBuffer
      }
      case "save_world": {
        const { world, chunks } = decodeSaveBundle(args);
        await mem.save(world, chunks);
        return null;
      }
      case "delete_world":
        await mem.deleteWorld(args.id);
        return null;
      case "data_dir":
        return "/datos/tellura/worlds";
      default:
        throw new Error(`comando desconocido: ${cmd}`);
    }
  };
  return { invoke, calls };
}

test("TauriStorage: mismo comportamiento que los demás almacenes", async () => {
  const { invoke, calls } = fakeRust();
  const st = new TauriStorage(invoke);
  const rec = (id, name, t) =>
    buildRecord({
      id,
      name,
      seed: 1,
      height: 192,
      latido: "explorador",
      createdAt: 1,
      time: 0,
      spawn: { x: 0, y: 130, z: 0 },
      player: { x: 0, y: 130, z: 0, yaw: 0, pitch: 0 },
      survival: {},
      inventory: { slots: [] },
      blockEntities: [],
    });
  const a = rec("a", "Uno"),
    b = { ...rec("b", "Dos"), updatedAt: a.updatedAt + 1000 };
  await st.save(a, [
    {
      cx: 0,
      cz: 0,
      blocks: Uint8Array.of(1, 2),
      biomes: Uint8Array.of(3),
      heights: Uint8Array.of(4),
    },
  ]);
  await st.save(b, []);
  const list = await st.listWorlds();
  assert.deepEqual(
    list.map((w) => w.id),
    ["b", "a"],
    "más reciente primero",
  );
  assert.equal((await st.getWorld("a")).name, "Uno");
  assert.equal(await st.getWorld("nope"), null);
  const chunks = await st.getChunks("a");
  assert.deepEqual([...chunks.keys()], ["0,0"]);
  assert.deepEqual([...chunks.get("0,0").blocks], [1, 2]);
  assert.equal(validateRecord(await st.getWorld("a")) !== null, true);
  assert.equal(await st.location(), "/datos/tellura/worlds");
  await st.deleteWorld("a");
  assert.equal(await st.getWorld("a"), null);
  assert.equal((await st.getChunks("a")).size, 0);
  assert.ok(calls.includes("save_world") && calls.includes("delete_world"));
});

test("almacén: dentro de Tauri se usan archivos y si falla se cae a lo siguiente", async () => {
  const prev = globalThis.__TAURI__;
  try {
    globalThis.__TAURI__ = { core: { invoke: fakeRust().invoke } };
    assert.ok((await openStorage()) instanceof TauriStorage);
    globalThis.__TAURI__ = {
      core: {
        invoke: async () => {
          throw new Error("sin backend");
        },
      },
    };
    assert.equal(
      await openStorage(),
      null,
      "sin Tauri útil ni IndexedDB: sin guardado",
    );
  } finally {
    if (prev === undefined) delete globalThis.__TAURI__;
    else globalThis.__TAURI__ = prev;
  }
  assert.equal(FIXTURE_WORLD.id, "fixture");
});
