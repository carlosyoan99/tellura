#[inline]
pub fn clamp(v: f32, min: f32, max: f32) -> f32 {
    if v < min { min } else if v > max { max } else { v }
}

#[inline]
pub fn clamp_f64(v: f64, min: f64, max: f64) -> f64 {
    if v < min { min } else if v > max { max } else { v }
}

#[inline]
pub fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

#[inline]
pub fn lerp_f64(a: f64, b: f64, t: f64) -> f64 {
    a + (b - a) * t
}

#[inline]
pub fn smoothstep(t: f32) -> f32 {
    t * t * (3.0 - 2.0 * t)
}

#[inline]
pub fn smoothstep_f64(t: f64) -> f64 {
    t * t * (3.0 - 2.0 * t)
}

/// PRNG mulberry32: devuelve closure que produce f64 en [0,1) como JS.
pub fn mulberry32(seed: u32) -> impl FnMut() -> f64 {
    let mut a = seed;
    move || {
        a = a.wrapping_add(0x6D2B79F5);
        let mut t = imul((a ^ (a >> 15)) as i32, (a | 1) as i32) as u32;
        t ^= t.wrapping_add(imul((t ^ (t >> 7)) as i32, (t | 61) as i32) as u32);
        ((t ^ (t >> 14)) as f64) / 4_294_967_296.0
    }
}

#[inline]
pub(crate) fn imul(a: i32, b: i32) -> i32 {
    a.wrapping_mul(b)
}

#[inline]
pub fn hash2(x: i32, y: i32, seed: i32) -> f64 {
    let mut h = imul(x, 374761393) ^ imul(y, 668265263) ^ imul(seed, 2_246_822_519u32 as i32);
    h = imul(h ^ ((h as u32) >> 13) as i32, 1_274_126_177);
    h ^= ((h as u32) >> 16) as i32;
    (h as u32 as f64) / 4_294_967_296.0
}

#[inline]
pub fn hash3(x: i32, y: i32, z: i32, seed: i32) -> f64 {
    let mut h = imul(x, 374761393)
        ^ imul(y, 668265263)
        ^ imul(z, 1_440_662_683)
        ^ imul(seed, 2_246_822_519u32 as i32);
    h = imul(h ^ ((h as u32) >> 13) as i32, 1_274_126_177);
    h ^= ((h as u32) >> 16) as i32;
    (h as u32 as f64) / 4_294_967_296.0
}

#[inline]
pub fn mix_seed(a: i32, b: i32) -> u32 {
    let mut h = imul(a, 0x27d4eb2d_u32 as i32) ^ imul(b, 0x165667b1_u32 as i32);
    h = imul(h ^ ((h as u32) >> 15) as i32, 0x85ebca6b_u32 as i32);
    h ^= ((h as u32) >> 13) as i32;
    h as u32
}
