//! Núcleo Rust/WASM (scaffold + base ABI) para migrar cómputo pesado de Tellura.
//!
//! Objetivo: compartir generación de chunks, malla y luz entre web (WASM) y
//! escritorio (Tauri/nativo) manteniendo determinismo exacto por semilla.
//!
//! Estado: base de math/hash y ABI inicial; no conectado al runtime JS.
//! El runtime actual sigue usando JS hasta que este crate se compile y se
//! conecte mediante un puente binario con fallback JS.

pub mod math;

pub const CORE_ABI_VERSION: u32 = 1;

pub fn abi_version() -> u32 {
    CORE_ABI_VERSION
}
