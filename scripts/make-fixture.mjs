// Genera los archivos que comparten las pruebas de JavaScript y de Rust (contrato del formato binario).
// Uso: node scripts/make-fixture.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import {
  encodeSaveBundle,
  encodeChunkList,
} from "../src/persistence/binary.js";

export const FIXTURE_WORLD = { id: "fixture", name: "Fixture", updatedAt: 1 };
export const FIXTURE_CHUNKS = [
  {
    cx: 3,
    cz: -2,
    blocks: Uint8Array.of(1, 2, 3, 4, 5),
    biomes: Uint8Array.of(9, 8),
    heights: Uint8Array.of(7),
  },
  {
    cx: -1,
    cz: 0,
    blocks: Uint8Array.of(),
    biomes: Uint8Array.of(),
    heights: Uint8Array.of(),
  },
];

export function buildFixtures() {
  const sorted = [...FIXTURE_CHUNKS].sort((a, b) => a.cx - b.cx || a.cz - b.cz);
  return {
    "bundle.bin": encodeSaveBundle(FIXTURE_WORLD, FIXTURE_CHUNKS),
    "chunks_response.bin": encodeChunkList(sorted),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = new URL("../src-tauri/tests/fixtures/", import.meta.url);
  mkdirSync(dir, { recursive: true });
  for (const [name, data] of Object.entries(buildFixtures()))
    writeFileSync(new URL(name, dir), data);
  console.log("Archivos de contrato generados en src-tauri/tests/fixtures/");
}
