#[inline]
pub fn clamp(v: f32, min: f32, max: f32) -> f32 {
    if v < min { min } else if v > max { max } else { v }
}

#[inline]
pub fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

#[inline]
pub fn smoothstep(t: f32) -> f32 {
    t * t * (3.0 - 2.0 * t)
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
