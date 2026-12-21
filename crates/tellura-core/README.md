# tellura-core (Rust/WASM scaffold)

Scaffold para migrar cómputo pesado del motor de Tellura a Rust/WASM:

- generación de chunks (noise/biomas/cuevas/vegetación)
- meshing (greedy meshing)
- luz (propagación)

## Estado

No conectado al juego todavía. El runtime JS sigue siendo la fuente de verdad.

## Siguiente paso

1. Añadir `wasm-bindgen` y API binaria estable (buffers tipados).
2. Portar generación determinista desde JS con pruebas de paridad.
3. Portar meshing/luz.
4. Cargar WASM desde `WorkerPool`/`chunkWorker` con fallback JS.
