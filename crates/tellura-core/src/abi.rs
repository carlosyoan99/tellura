//! ABI estable (WASM/FFI) para el núcleo de Tellura.
//!
//! Las funciones exportadas a JS existen detrás de la feature `wasm`.
//! El diseño es seguro: validan entradas y devuelven `null`/códigos de estado
//! cuando una ruta aún no está implementada en Rust, permitiendo fallback JS.

use crate::worldgen::{CHUNK_SIZE, CHUNK_VOLUME, WORLD_HEIGHT};

/// Versión del ABI. Debe coincidir con el loader JS.
pub const ABI_VERSION: u32 = 1;

/// Resultado genérico de operaciones ABI (lado Rust, testeable sin wasm).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AbiStatus {
    Ok = 0,
    NotImplemented = 1,
    InvalidInput = 2,
}

/// Tamaño esperado del buffer de bloques de un chunk (u16 por voxel).
pub const fn chunk_blocks_len() -> usize {
    CHUNK_VOLUME
}

/// Tamaño esperado del heightmap/biome de un chunk (una celda por columna).
pub const fn chunk_column_len() -> usize {
    (CHUNK_SIZE as usize) * (CHUNK_SIZE as usize)
}

/// Valida dimensiones básicas de un buffer de chunk.
pub fn validate_chunk_blocks_len(len: usize) -> AbiStatus {
    if len == CHUNK_VOLUME {
        AbiStatus::Ok
    } else {
        AbiStatus::InvalidInput
    }
}

/// Valida un buffer de luz local (dos nibbles por voxel empaquetados en u8).
pub fn validate_chunk_light_len(len: usize) -> AbiStatus {
    if len == CHUNK_VOLUME {
        AbiStatus::Ok
    } else {
        AbiStatus::InvalidInput
    }
}

/// Generación de chunk en Rust (núcleo puro).
/// La exportación WASM devuelve los buffers; este status indica disponibilidad.
pub fn generate_chunk(_seed: u32, _cx: i32, _cz: i32) -> AbiStatus {
    AbiStatus::Ok
}

/// Meshing de chunk en Rust (núcleo puro).
///
/// `blocks_len`/`light_len` se validan para mantener diseño seguro; la ruta de
/// meshing real todavía no está portada.
pub fn mesh_chunk(blocks_len: usize, light_len: usize) -> AbiStatus {
    let b = validate_chunk_blocks_len(blocks_len);
    if b != AbiStatus::Ok {
        return b;
    }
    let l = validate_chunk_light_len(light_len);
    if l != AbiStatus::Ok {
        return l;
    }
    AbiStatus::NotImplemented
}

/// Cómputo de luz local en Rust (núcleo puro).
///
/// Valida el tamaño del buffer; la implementación real se portará después.
pub fn compute_light(blocks_len: usize) -> AbiStatus {
    let b = validate_chunk_blocks_len(blocks_len);
    if b != AbiStatus::Ok {
        return b;
    }
    AbiStatus::NotImplemented
}

/// Información de layout útil para el host JS/WASM.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ChunkLayout {
    pub chunk_size: i32,
    pub world_height: i32,
    pub blocks_len: usize,
    pub column_len: usize,
}

pub const fn chunk_layout() -> ChunkLayout {
    ChunkLayout {
        chunk_size: CHUNK_SIZE,
        world_height: WORLD_HEIGHT,
        blocks_len: CHUNK_VOLUME,
        column_len: (CHUNK_SIZE as usize) * (CHUNK_SIZE as usize),
    }
}

#[cfg(feature = "wasm")]
mod wasm_exports {
    use super::*;
    use js_sys::{Object, Reflect, Uint16Array, Uint8Array};
    use wasm_bindgen::prelude::*;

    fn make_layout_object() -> JsValue {
        let l = chunk_layout();
        let obj = Object::new();
        let _ = Reflect::set(&obj, &"chunkSize".into(), &JsValue::from(l.chunk_size));
        let _ = Reflect::set(&obj, &"worldHeight".into(), &JsValue::from(l.world_height));
        let _ = Reflect::set(
            &obj,
            &"blocksLen".into(),
            &JsValue::from(l.blocks_len as u32),
        );
        let _ = Reflect::set(
            &obj,
            &"columnLen".into(),
            &JsValue::from(l.column_len as u32),
        );
        obj.into()
    }

    #[wasm_bindgen]
    pub fn abi_version() -> u32 {
        ABI_VERSION
    }

    /// Devuelve el layout esperado de buffers de chunk.
    #[wasm_bindgen]
    pub fn chunk_layout_info() -> JsValue {
        make_layout_object()
    }

    /// Genera un chunk y devuelve {blocks, heights, biomes, veins} como typed arrays.
    /// Devuelve null ante entrada inválida o altura no soportada (fallback JS).
    #[wasm_bindgen]
    pub fn generate_chunk(seed: u32, cx: i32, cz: i32, world_height: Option<i32>) -> JsValue {
        let h = world_height.unwrap_or(crate::worldgen::WORLD_HEIGHT);
        if h != crate::worldgen::WORLD_HEIGHT {
            return JsValue::NULL;
        }
        let mut g = crate::worldgen::WorldGenerator::new(seed);
        let out = g.generate_chunk(cx, cz);
        // JS runtime usa Uint8Array para bloques (IDs < 256). Convertimos para compatibilidad.
        let blocks_u8: Vec<u8> = out.blocks.iter().map(|&v| v as u8).collect();
        let obj = Object::new();
        let _ = Reflect::set(&obj, &"blocks".into(), &Uint8Array::from(blocks_u8.as_slice()).into());
        let _ = Reflect::set(&obj, &"heights".into(), &Uint8Array::from(out.heights.as_slice()).into());
        let _ = Reflect::set(&obj, &"biomes".into(), &Uint8Array::from(out.biomes.as_slice()).into());
        let _ = Reflect::set(&obj, &"veins".into(), &Uint16Array::from(out.veins.as_slice()).into());
        obj.into()
    }

    /// Mesh de chunk desde buffers planos.
    ///
    /// Devuelve `null` si los tamaños son inválidos o la ruta no está portada.
    /// Firma preparada para recibir bloques y luz empaquetada.
    #[wasm_bindgen]
    pub fn mesh_chunk(blocks: &[u16], light: &[u8]) -> JsValue {
        let status = super::mesh_chunk(blocks.len(), light.len());
        if status != AbiStatus::Ok {
            return JsValue::NULL;
        }
        // Ruta de meshing no portada aún: fallback seguro.
        JsValue::NULL
    }

    /// Calcula luz local para un buffer de bloques.
    ///
    /// Devuelve `null` si el tamaño es inválido o la ruta no está portada.
    #[wasm_bindgen]
    pub fn compute_light(blocks: &[u16]) -> JsValue {
        let status = super::compute_light(blocks.len());
        if status != AbiStatus::Ok {
            return JsValue::NULL;
        }
        JsValue::NULL
    }

    /// Utilidad exportada: crea un buffer de bloques vacío del tamaño correcto.
    /// Útil para pruebas de humo del ABI desde JS.
    #[wasm_bindgen]
    pub fn empty_chunk_blocks() -> Uint16Array {
        let buf = vec![0u16; chunk_blocks_len()];
        Uint16Array::from(buf.as_slice())
    }

    /// Utilidad exportada: crea un buffer de luz vacío del tamaño correcto.
    #[wasm_bindgen]
    pub fn empty_chunk_light() -> Uint8Array {
        let buf = vec![0u8; chunk_blocks_len()];
        Uint8Array::from(buf.as_slice())
    }
}

#[cfg(feature = "wasm")]
pub use wasm_exports::*;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn abi_version_is_stable() {
        assert_eq!(ABI_VERSION, 1);
    }

    #[test]
    fn chunk_layout_matches_worldgen() {
        let l = chunk_layout();
        assert_eq!(l.chunk_size, CHUNK_SIZE);
        assert_eq!(l.world_height, WORLD_HEIGHT);
        assert_eq!(l.blocks_len, CHUNK_VOLUME);
        assert_eq!(l.column_len, (CHUNK_SIZE as usize) * (CHUNK_SIZE as usize));
        assert_eq!(l.blocks_len, l.column_len * (WORLD_HEIGHT as usize));
    }

    #[test]
    fn validates_buffer_lengths() {
        assert_eq!(validate_chunk_blocks_len(CHUNK_VOLUME), AbiStatus::Ok);
        assert_eq!(validate_chunk_blocks_len(0), AbiStatus::InvalidInput);
        assert_eq!(validate_chunk_light_len(CHUNK_VOLUME), AbiStatus::Ok);
        assert_eq!(
            validate_chunk_light_len(CHUNK_VOLUME - 1),
            AbiStatus::InvalidInput
        );
    }

    #[test]
    fn pure_functions_return_safe_status() {
        assert_eq!(generate_chunk(123, 0, 0), AbiStatus::Ok);
        assert_eq!(
            mesh_chunk(CHUNK_VOLUME, CHUNK_VOLUME),
            AbiStatus::NotImplemented
        );
        assert_eq!(mesh_chunk(1, CHUNK_VOLUME), AbiStatus::InvalidInput);
        assert_eq!(compute_light(CHUNK_VOLUME), AbiStatus::NotImplemented);
        assert_eq!(compute_light(10), AbiStatus::InvalidInput);
    }
}
