use crate::math::{clamp, lerp, smoothstep};
use crate::noise::Noise;

pub const CHUNK_SIZE: i32 = 16;
pub const WORLD_HEIGHT: i32 = 192;
pub const SEA_LEVEL: i32 = 115;
pub const CHUNK_VOLUME: usize = (CHUNK_SIZE as usize) * (CHUNK_SIZE as usize) * (WORLD_HEIGHT as usize);

pub struct GenChunk {
    pub blocks: Vec<u16>,
    pub heights: Vec<u8>,
    pub biomes: Vec<u8>,
    pub veins: Vec<u16>,
}

pub struct WorldGenerator {
    pub seed: u32,
    n_continent: Noise,
    n_erosion: Noise,
    n_peaks: Noise,
    n_temp: Noise,
    n_humid: Noise,
    n_cave1: Noise,
    n_cave2: Noise,
    n_detail: Noise,
    n_ore: Noise,
}

impl WorldGenerator {
    pub fn new(seed: u32) -> Self {
        let s = seed as i32;
        Self {
            seed,
            n_continent: Noise::new((s ^ 0x11) as u32),
            n_erosion: Noise::new((s ^ 0x22) as u32),
            n_peaks: Noise::new((s ^ 0x33) as u32),
            n_temp: Noise::new((s ^ 0x44) as u32),
            n_humid: Noise::new((s ^ 0x55) as u32),
            n_cave1: Noise::new((s ^ 0x66) as u32),
            n_cave2: Noise::new((s ^ 0x77) as u32),
            n_detail: Noise::new((s ^ 0x88) as u32),
            n_ore: Noise::new((s ^ 0x99) as u32),
        }
    }

    fn base_height(&self, x: f64, z: f64) -> i32 {
        let cont = self.n_continent.fbm2(x * 0.0025, z * 0.0025, 4, 2.0, 0.5);
        let erosion = self.n_erosion.fbm2(x * 0.004, z * 0.004, 4, 2.0, 0.5);
        let peaks = self.n_peaks.ridged2(x * 0.008, z * 0.008, 4);
        let detail = self.n_detail.fbm2(x * 0.02, z * 0.02, 3, 2.0, 0.5);
        let continental = lerp(62.0, 140.0, ((cont + 1.0) * 0.5) as f32) as f64;
        let erosion_factor = clamp(((erosion + 1.0) * 0.5) as f32, 0.0, 1.0) as f64;
        let peak_h = peaks * 42.0 * erosion_factor;
        let h = continental + peak_h + detail * 6.0;
        (h.round() as i32).clamp(20, WORLD_HEIGHT - 20)
    }
}
