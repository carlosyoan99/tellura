//! Núcleo Rust/WASM (scaffold) para migrar cómputo pesado de Tellura.
//!
//! Objetivo: compartir generación de chunks, malla y luz entre web (WASM) y
//! escritorio (Tauri/nativo) manteniendo determinismo exacto por semilla.
//!
//! Estado: scaffold sin enlazar al runtime JS. El runtime actual sigue usando
//! `src/workers/chunkWorker.js` + módulos JS hasta que este crate se compile
//! y se conecte mediante un puente binario.

/// Versión de formato de buffer experimental (no usada aún por runtime).
pub const CORE_ABI_VERSION: u32 = 1;

/// Punto de entrada de humo para validar compilación futura.
pub fn abi_version() -> u32 {
    CORE_ABI_VERSION
}
