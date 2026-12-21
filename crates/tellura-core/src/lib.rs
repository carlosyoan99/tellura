//! Núcleo Rust/WASM (base ABI) para migrar cómputo pesado de Tellura.
//!
//! Objetivo: compartir generación de chunks, malla y luz entre web (WASM) y
//! escritorio (Tauri/nativo) manteniendo determinismo exacto por semilla.
//!
//! Estado: math/hash/noise portados; generación/meshing/luz pendientes.

pub mod math;
pub mod noise;

pub const CORE_ABI_VERSION: u32 = 1;

pub fn abi_version() -> u32 {
    CORE_ABI_VERSION
}

#[cfg(test)]
mod tests {
    use super::{math, noise::Noise};

    fn approx(a: f64, b: f64) {
        let d = (a - b).abs();
        assert!(d < 1e-9, "{} != {} (diff {})", a, b, d);
    }

    #[test]
    fn parity_hash_noise() {
        approx(math::hash2(10, 20, 99) as f64, 0.22340658167377114);
        approx(math::hash3(1, 2, 3, 4) as f64, 0.7386667795944959);
        assert_eq!(math::mix_seed(123, 456), 1_922_749_631);
        let n = Noise::new(12345);
        approx(n.noise3(12.34, 56.78, 9.01), -0.2770684650394999);
        approx(n.noise2(12.34, 56.78), -0.1276049601313049);
        approx(n.fbm2(0.1, 0.2, 4, 2.0, 0.5), -0.14020506036906666);
        approx(n.ridged2(0.3, 0.7, 4), 0.5154826630586974);
    }
}
