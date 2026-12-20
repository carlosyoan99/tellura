import "../src/blocks/blocks.js";
import { allBlocks } from "../src/blocks/BlockRegistry.js";
import { tileIndex } from "../src/textures/TextureList.js";
let bad = 0;
for (const b of allBlocks()) {
  const t = b.textures || {};
  for (const [face, name] of Object.entries(t)) {
    try {
      tileIndex(name);
    } catch {
      console.log("FALTA", b.name, face, name);
      bad++;
    }
  }
}
console.log(bad ? `${bad} texturas faltantes` : "todas las texturas existen");
