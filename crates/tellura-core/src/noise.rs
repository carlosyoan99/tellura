use crate::math::imul;

const GRAD3: [[f64; 3]; 12] = [
    [1.0, 1.0, 0.0],
    [-1.0, 1.0, 0.0],
    [1.0, -1.0, 0.0],
    [-1.0, -1.0, 0.0],
    [1.0, 0.0, 1.0],
    [-1.0, 0.0, 1.0],
    [1.0, 0.0, -1.0],
    [-1.0, 0.0, -1.0],
    [0.0, 1.0, 1.0],
    [0.0, -1.0, 1.0],
    [0.0, 1.0, -1.0],
    [0.0, -1.0, -1.0],
];

#[inline]
fn fade(t: f64) -> f64 {
    t * t * t * (t * (t * 6.0 - 15.0) + 10.0)
}

fn mulberry32(seed: u32) -> impl FnMut() -> f64 {
    let mut a = seed;
    move || {
        a = a.wrapping_add(0x6D2B79F5);
        let mut t = imul((a ^ (a >> 15)) as i32, (a | 1) as i32) as u32;
        t ^= t.wrapping_add(imul((t ^ (t >> 7)) as i32, (t | 61) as i32) as u32);
        ((t ^ (t >> 14)) as f64) / 4_294_967_296.0
    }
}

pub struct Noise {
    perm: [u8; 512],
}

impl Noise {
    pub fn new(seed: u32) -> Self {
        let mut rand = mulberry32(seed);
        let mut p = [0u8; 256];
        for i in 0..256 { p[i] = i as u8; }
        for i in (1..256).rev() {
            let j = (rand() * ((i + 1) as f64)).floor() as usize;
            p.swap(i, j);
        }
        let mut perm = [0u8; 512];
        for i in 0..512 { perm[i] = p[i & 255]; }
        Self { perm }
    }

    #[inline]
    fn grad(hash: u8, dx: f64, dy: f64, dz: f64) -> f64 {
        let g = GRAD3[(hash % 12) as usize];
        g[0] * dx + g[1] * dy + g[2] * dz
    }

    pub fn noise3(&self, x: f64, y: f64, z: f64) -> f64 {
        let x_floor = x.floor();
        let y_floor = y.floor();
        let z_floor = z.floor();
        let xi = (x_floor as i32) & 255;
        let yi = (y_floor as i32) & 255;
        let zi = (z_floor as i32) & 255;
        let xf = x - x_floor;
        let yf = y - y_floor;
        let zf = z - z_floor;
        let u = fade(xf);
        let v = fade(yf);
        let w = fade(zf);
        let p = &self.perm;
        let a = (p[xi as usize] as usize) + (yi as usize);
        let aa = (p[a] as usize) + (zi as usize);
        let ab = (p[a + 1] as usize) + (zi as usize);
        let b = (p[(xi + 1) as usize] as usize) + (yi as usize);
        let ba = (p[b] as usize) + (zi as usize);
        let bb = (p[b + 1] as usize) + (zi as usize);

        let x1 = Self::grad(p[aa], xf, yf, zf);
        let x2 = Self::grad(p[ba], xf - 1.0, yf, zf);
        let x3 = Self::grad(p[ab], xf, yf - 1.0, zf);
        let x4 = Self::grad(p[bb], xf - 1.0, yf - 1.0, zf);
        let y1 = x1 + u * (x2 - x1);
        let y2 = x3 + u * (x4 - x3);
        let z1 = y1 + v * (y2 - y1);

        let x5 = Self::grad(p[aa + 1], xf, yf, zf - 1.0);
        let x6 = Self::grad(p[ba + 1], xf - 1.0, yf, zf - 1.0);
        let x7 = Self::grad(p[ab + 1], xf, yf - 1.0, zf - 1.0);
        let x8 = Self::grad(p[bb + 1], xf - 1.0, yf - 1.0, zf - 1.0);
        let y3 = x5 + u * (x6 - x5);
        let y4 = x7 + u * (x8 - x7);
        let z2 = y3 + v * (y4 - y3);

        (z1 + w * (z2 - z1)) * 0.8
    }

    pub fn noise2(&self, x: f64, y: f64) -> f64 {
        self.noise3(x, y, 0.5)
    }

    pub fn fbm2(&self, x: f64, y: f64, octaves: i32, lacunarity: f64, gain: f64) -> f64 {
        let mut amp = 1.0;
        let mut freq = 1.0;
        let mut sum = 0.0;
        let mut norm = 0.0;
        for _ in 0..octaves {
            sum += self.noise2(x * freq, y * freq) * amp;
            norm += amp;
            amp *= gain;
            freq *= lacunarity;
        }
        sum / norm
    }

    pub fn fbm3(&self, x: f64, y: f64, z: f64, octaves: i32, lacunarity: f64, gain: f64) -> f64 {
        let mut amp = 1.0;
        let mut freq = 1.0;
        let mut sum = 0.0;
        let mut norm = 0.0;
        for _ in 0..octaves {
            sum += self.noise3(x * freq, y * freq, z * freq) * amp;
            norm += amp;
            amp *= gain;
            freq *= lacunarity;
        }
        sum / norm
    }

    pub fn ridged2(&self, x: f64, y: f64, octaves: i32) -> f64 {
        let mut amp = 1.0;
        let mut freq = 1.0;
        let mut sum = 0.0;
        let mut norm = 0.0;
        for _ in 0..octaves {
            let n = 1.0 - self.noise2(x * freq, y * freq).abs();
            sum += n * n * amp;
            norm += amp;
            amp *= 0.5;
            freq *= 2.0;
        }
        sum / norm
    }
}
