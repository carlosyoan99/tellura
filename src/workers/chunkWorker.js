// Worker de chunks: generación procedural y meshing fuera del hilo principal.
import "../blocks/blocks.js";
import { setWorldHeight } from "../config.js";
import { WorldGenerator } from "../terrain/WorldGenerator.js";
import { meshChunk } from "../rendering/Mesher.js";
import { computeLocalLight } from "../lighting/LightEngine.js";

let generator = null;

self.onmessage = (e) => {
  const msg = e.data;
  try {
    if (msg.type === "init") {
      if (msg.height) setWorldHeight(msg.height);
      generator = new WorldGenerator(msg.seed, msg.dimension ?? "overworld");
      self.postMessage({ type: "inited", id: msg.id });
      return;
    }
    if (msg.type === "generate") {
      if (!generator) throw new Error("Worker sin inicializar");
      const r = generator.generateChunk(msg.cx, msg.cz);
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
