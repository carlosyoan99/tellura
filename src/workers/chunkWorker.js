// Worker de chunks: generación procedural y meshing fuera del hilo principal.
import "../blocks/blocks.js";
import { setWorldHeight } from "../config.js";
import { WorldGenerator } from "../terrain/WorldGenerator.js";
import { meshChunk } from "../rendering/Mesher.js";
import { computeLocalLight } from "../lighting/LightEngine.js";
import { WORLD_HEIGHT } from "../config.js";
import { generateChunkWithCore, loadWasmCore } from "./wasmCore.js";

let generator = null;
let wasmCore = null;

self.onmessage = async (e) => {
  const msg = e.data;
  try {
    if (msg.type === "init") {
      if (msg.height) setWorldHeight(msg.height);
      generator = new WorldGenerator(msg.seed, msg.dimension ?? "overworld");
      wasmCore = await loadWasmCore();
      self.postMessage({ type: "inited", id: msg.id, wasm: !!wasmCore });
      return;
    }
    if (msg.type === "generate") {
      if (!generator) throw new Error("Worker sin inicializar");
      // WASM opcional: si no hay núcleo o el shape no es válido, fallback JS.
      let r = null;
      if (wasmCore) {
        r = await generateChunkWithCore(
          wasmCore,
          generator.seed,
          msg.cx,
          msg.cz,
          WORLD_HEIGHT,
        );
      }
      if (!r) r = generator.generateChunk(msg.cx, msg.cz);
      const light = computeLocalLight(r.blocks);
      self.postMessage(
        {
          type: "generated",
          id: msg.id,
          cx: msg.cx,
          cz: msg.cz,
          blocks: r.blocks,
          light,
          heights: r.heights,
          biomes: r.biomes,
          veins: r.veins,
        },
        [
          r.blocks.buffer,
          light.buffer,
          r.heights.buffer,
          r.biomes.buffer,
          r.veins.buffer,
        ],
      );
      return;
    }
    if (msg.type === "mesh") {
      const r = meshChunk(msg);
      const transfer = [];
      for (const layer of [r.solid, r.water]) {
        transfer.push(
          layer.positions.buffer,
          layer.uvs.buffer,
          layer.light.buffer,
          layer.tint.buffer,
          layer.normals.buffer,
          layer.indices.buffer,
        );
        if (layer.tile) transfer.push(layer.tile.buffer);
      }
      self.postMessage(
        {
          type: "meshed",
          id: msg.id,
          cx: msg.cx,
          cz: msg.cz,
          version: msg.version,
          solid: r.solid,
          water: r.water,
        },
        transfer,
      );
      return;
    }
  } catch (err) {
    self.postMessage({
      type: "error",
      id: msg.id,
      error: String(err && err.stack ? err.stack : err),
    });
  }
};
