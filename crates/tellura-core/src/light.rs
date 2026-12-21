// Motor de iluminación por voxels: luz del cielo y luz de bloques.
// Formato por celda: nibble alto = sky (0..15), nibble bajo = block (0..15).
// Port de `src/lighting/LightEngine.js` (computeLocalLight/propagate básico).

use crate::worldgen::{CHUNK_SIZE, WORLD_HEIGHT};

pub const H: i32 = WORLD_HEIGHT;
pub const CHUNK_SIDE: i32 = CHUNK_SIZE;
pub const CHUNK_VOLUME: usize = (CHUNK_SIZE as usize) * (CHUNK_SIZE as usize) * (WORLD_HEIGHT as usize);

const DIRS: [(i32, i32, i32); 6] = [
    (1, 0, 0),
    (-1, 0, 0),
    (0, 1, 0),
    (0, -1, 0),
    (0, 0, 1),
    (0, 0, -1),
];

#[inline]
fn sky_of(v: u8) -> u8 {
    v >> 4
}
#[inline]
fn blk_of(v: u8) -> u8 {
    v & 15
}
#[inline]
fn with_sky(v: u8, s: u8) -> u8 {
    (v & 15) | (s << 4)
}
#[inline]
fn with_blk(v: u8, b: u8) -> u8 {
    (v & 0xF0) | (b & 15)
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct LightProps {
    pub light: u8,
    pub light_opacity: u8,
    pub opaque: bool,
}

/// Propiedades mínimas por ID de bloque, equivalente a getBlock(id) para luz.
pub trait BlockLight {
    fn light_props(&self, id: u16) -> LightProps;
}

impl<F> BlockLight for F
where
    F: Fn(u16) -> LightProps,
{
    fn light_props(&self, id: u16) -> LightProps {
        (self)(id)
    }
}

/// Acceso mínimo a chunks para propagación global.
pub trait LightAccess {
    /// Devuelve (blocks, light) mutables del chunk (cx, cz) si está cargado.
    fn chunk_mut(&mut self, cx: i32, cz: i32) -> Option<(&[u16], &mut [u8])>;
    fn mark_dirty(&mut self, _cx: i32, _cz: i32) {}
}

#[derive(Clone, Copy, Debug)]
struct Seed {
    cx: i32,
    cz: i32,
    lx: i32,
    y: i32,
    lz: i32,
}

fn idx(y: i32, z: i32, x: i32) -> usize {
    ((y << 8) | (z << 4) | x) as usize
}

/// BFS local dentro de un chunk recién generado (rápido, sin lookups globales).
fn local_bfs(blocks: &[u16], light: &mut [u8], qx: &mut Vec<i32>, qy: &mut Vec<i32>, qz: &mut Vec<i32>, props: &impl BlockLight) {
    let mut head: usize = 0;
    while head < qx.len() {
        let x = qx[head];
        let y = qy[head];
        let z = qz[head];
        head += 1;
        let i = idx(y, z, x);
        let v = light[i];
        let sky = sky_of(v);
        let blk = blk_of(v);
        if sky == 0 && blk == 0 {
            continue;
        }
        for (dx, dy, dz) in DIRS {
            let nx = x + dx;
            let ny = y + dy;
            let nz = z + dz;
            if nx < 0 || nx > 15 || nz < 0 || nz > 15 || ny < 0 || ny >= H {
                continue;
            }
            let ni = idx(ny, nz, nx);
            let nid = blocks[ni];
            let def = props.light_props(nid);
            let op = def.light_opacity;
            if op >= 15 {
                continue;
            }
            let nv = light[ni];
            let mut changed = false;
            if sky > 0 {
                let decay = 1u8.max(op);
                let ns = sky.saturating_sub(decay);
                if ns > sky_of(nv) {
                    light[ni] = with_sky(nv, ns);
                    changed = true;
                }
            }
            if blk > 0 {
                let decay = if def.opaque { 15u8 } else { 1u8 };
                let nb = blk.saturating_sub(decay);
                if nb > blk_of(nv) {
                    // base on current light[ni] to preserve sky nibble possibly updated above
                    light[ni] = with_blk(light[ni], nb);
                    changed = true;
                }
            }
            if changed {
                qx.push(nx);
                qy.push(ny);
                qz.push(nz);
            }
        }
    }
}

/// Calcula la luz local de un chunk (cielo, emisores y BFS interno).
/// No toca vecinos: apta para ejecutarse en el worker de chunks.
pub fn compute_local_light(blocks: &[u16], props: &impl BlockLight) -> Vec<u8> {
    let mut light = vec![0u8; blocks.len()];

    // 1. Luz del cielo por columna
    for z in 0..CHUNK_SIDE {
        for x in 0..CHUNK_SIDE {
            let mut l: i32 = 15;
            let mut y = H - 1;
            while y >= 0 {
                let i = idx(y, z, x);
                let def = props.light_props(blocks[i]);
                let op = def.light_opacity as i32;
                if op > 0 {
                    l = (l - op).max(0);
                }
                if l > 0 {
                    light[i] = (l as u8) << 4;
                }
                if l == 0 {
                    break; // todo lo que queda debajo es 0
                }
                y -= 1;
            }
        }
    }

    // 2. Emisores de luz de bloque y semillas de BFS local
    let mut qx: Vec<i32> = Vec::new();
    let mut qy: Vec<i32> = Vec::new();
    let mut qz: Vec<i32> = Vec::new();
    for i in 0..blocks.len() {
        let def = props.light_props(blocks[i]);
        if def.light > 0 {
            light[i] = with_blk(light[i], def.light);
            let ii = i as i32;
            qx.push(ii & 15);
            qy.push(ii >> 8);
            qz.push((ii >> 4) & 15);
        }
    }

    // 3. Sembrar solo los bordes donde la luz del cielo puede difundirse
    //    lateralmente (diferencia > 1); el resto de columnas ya es uniforme.
    for z in 0..CHUNK_SIDE {
        for x in 0..CHUNK_SIDE {
            if x < 15 {
                for y in 0..H {
                    let i = idx(y, z, x);
                    let a = sky_of(light[i]);
                    let b = sky_of(light[i + 1]);
                    if a > b + 1 {
                        qx.push(x);
                        qy.push(y);
                        qz.push(z);
                    } else if b > a + 1 {
                        qx.push(x + 1);
                        qy.push(y);
                        qz.push(z);
                    }
                }
            }
            if z < 15 {
                for y in 0..H {
                    let i = idx(y, z, x);
                    let a = sky_of(light[i]);
                    let b = sky_of(light[i + 16]);
                    if a > b + 1 {
                        qx.push(x);
                        qy.push(y);
                        qz.push(z);
                    } else if b > a + 1 {
                        qx.push(x);
                        qy.push(y);
                        qz.push(z + 1);
                    }
                }
            }
        }
    }

    local_bfs(blocks, &mut light, &mut qx, &mut qy, &mut qz, props);
    light
}

/// Propagación básica de luz a través de chunks cargados.
/// `seeds` son coordenadas de mundo [x,y,z,...].
/// Devuelve cuántas semillas quedaron pendientes (0 si drenó completo).
pub fn propagate_light(
    world: &mut impl LightAccess,
    seeds_xyz: &[i32],
    props: &impl BlockLight,
    budget: usize,
) -> usize {
    let mut queue: Vec<Seed> = Vec::with_capacity(seeds_xyz.len() / 3);
    for s in seeds_xyz.chunks_exact(3) {
        let x = s[0];
        let y = s[1];
        let z = s[2];
        if y < 0 || y >= H {
            continue;
        }
        let cx = x.div_euclid(16);
        let cz = z.div_euclid(16);
        // Solo encolar si el chunk existe.
        if world.chunk_mut(cx, cz).is_none() {
            continue;
        }
        queue.push(Seed {
            cx,
            cz,
            lx: x.rem_euclid(16),
            y,
            lz: z.rem_euclid(16),
        });
    }

    let mut head: usize = 0;
    let mut steps: usize = 0;
    // Rastrear chunks sucios por (cx,cz) sin depender de alloc extra compleja.
    let mut dirty: Vec<(i32, i32)> = Vec::new();

    while head < queue.len() && steps < budget {
        let Seed { cx, cz, lx, y, lz } = queue[head];
        head += 1;
        steps += 1;

        let (sky, blk) = {
            let Some((_blocks, light)) = world.chunk_mut(cx, cz) else {
                continue;
            };
            let v = light[idx(y, lz, lx)];
            (sky_of(v), blk_of(v))
        };
        if sky == 0 && blk == 0 {
            continue;
        }

        for (dx, dy, dz) in DIRS {
            let ny = y + dy;
            if ny < 0 || ny >= H {
                continue;
            }
            let mut nlx = lx + dx;
            let mut nlz = lz + dz;
            let mut ncx = cx;
            let mut ncz = cz;
            if nlx < 0 || nlx > 15 || nlz < 0 || nlz > 15 {
                ncx = cx + if nlx < 0 { -1 } else if nlx > 15 { 1 } else { 0 };
                ncz = cz + if nlz < 0 { -1 } else if nlz > 15 { 1 } else { 0 };
                nlx = (nlx + 16) & 15;
                nlz = (nlz + 16) & 15;
            }

            let Some((nblocks, nlight)) = world.chunk_mut(ncx, ncz) else {
                continue;
            };
            let ni = idx(ny, nlz, nlx);
            let nid = nblocks[ni];
            let def = props.light_props(nid);
            let op = def.light_opacity;
            if op >= 15 {
                continue;
            }
            let nv = nlight[ni];
            let mut changed = false;
            if sky > 0 {
                let decay = 1u8.max(op);
                let ns = sky.saturating_sub(decay);
                if ns > sky_of(nv) {
                    nlight[ni] = with_sky(nv, ns);
                    if !dirty.contains(&(ncx, ncz)) {
                        dirty.push((ncx, ncz));
                    }
                    changed = true;
                }
            }
            if blk > 0 {
                let decay = if def.opaque { 15u8 } else { 1u8 };
                let nb = blk.saturating_sub(decay);
                if nb > blk_of(nv) {
                    nlight[ni] = with_blk(nlight[ni], nb);
                    if !dirty.contains(&(ncx, ncz)) {
                        dirty.push((ncx, ncz));
                    }
                    changed = true;
                }
            }
            if changed {
                queue.push(Seed {
                    cx: ncx,
                    cz: ncz,
                    lx: nlx,
                    y: ny,
                    lz: nlz,
                });
            }
        }
    }

    for (cx, cz) in dirty {
        world.mark_dirty(cx, cz);
    }

    // Compactación simple (equivalente al slice del JS)
    if head > 1024 && head > queue.len() / 2 {
        queue.drain(0..head);
        // head effectively 0 now, but we return remaining
        return queue.len();
    }
    queue.len().saturating_sub(head)
}

/// Calcula la luz local y la escribe en el buffer de luz del chunk.
/// Conveniencia: equivalente a `computeChunkLight` en modo local.
pub fn compute_local_light_into(blocks: &[u16], out_light: &mut [u8], props: &impl BlockLight) {
    let light = compute_local_light(blocks, props);
    let n = out_light.len().min(light.len());
    out_light[..n].copy_from_slice(&light[..n]);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::worldgen::CHUNK_VOLUME;

    fn props_air(_id: u16) -> LightProps {
        LightProps { light: 0, light_opacity: 0, opaque: false }
    }

    fn props_mixed(id: u16) -> LightProps {
        match id {
            0 => LightProps { light: 0, light_opacity: 0, opaque: false },      // air
            1 => LightProps { light: 0, light_opacity: 15, opaque: true },     // stone
            2 => LightProps { light: 14, light_opacity: 0, opaque: false },    // lamp
            3 => LightProps { light: 0, light_opacity: 2, opaque: false },     // water/ice-like
            _ => LightProps { light: 0, light_opacity: 15, opaque: true },
        }
    }

    #[test]
    fn sky_full_for_all_air() {
        let blocks = vec![0u16; CHUNK_VOLUME];
        let light = compute_local_light(&blocks, &props_air);
        // Every cell should have sky=15, block=0
        for y in 0..H {
            for z in 0..CHUNK_SIDE {
                for x in 0..CHUNK_SIDE {
                    let v = light[idx(y, z, x)];
                    assert_eq!(sky_of(v), 15, "sky at ({x},{y},{z})");
                    assert_eq!(blk_of(v), 0, "blk at ({x},{y},{z})");
                }
            }
        }
    }

    #[test]
    fn sky_blocked_by_stone_floor() {
        let mut blocks = vec![0u16; CHUNK_VOLUME];
        // Stone floor at y=10 across whole chunk
        for z in 0..CHUNK_SIDE {
            for x in 0..CHUNK_SIDE {
                blocks[idx(10, z, x)] = 1;
            }
        }
        let light = compute_local_light(&blocks, &props_mixed);
        for z in 0..CHUNK_SIDE {
            for x in 0..CHUNK_SIDE {
                // above floor: sky 15
                assert_eq!(sky_of(light[idx(11, z, x)]), 15);
                // floor itself: opaque => op 15 reduces to 0, so no sky set
                assert_eq!(sky_of(light[idx(10, z, x)]), 0);
                // below floor: sky 0
                assert_eq!(sky_of(light[idx(9, z, x)]), 0);
                assert_eq!(sky_of(light[idx(0, z, x)]), 0);
            }
        }
    }

    #[test]
    fn emitter_spreads_block_light() {
        let mut blocks = vec![0u16; CHUNK_VOLUME];
        // Solid stone ceiling/floor so sky doesn't interfere much, place lamp in middle.
        // Make everything stone except a small air pocket.
        for i in 0..blocks.len() { blocks[i] = 1; }
        // carve air pocket
        for y in 50..=54 {
            for z in 6..=10 {
                for x in 6..=10 {
                    blocks[idx(y, z, x)] = 0;
                }
            }
        }
        // place lamp at center
        blocks[idx(52, 8, 8)] = 2;
        let light = compute_local_light(&blocks, &props_mixed);
        let center = light[idx(52, 8, 8)];
        assert_eq!(blk_of(center), 14);
        // neighbor should be 13
        assert_eq!(blk_of(light[idx(52, 8, 9)]), 13);
        assert_eq!(blk_of(light[idx(53, 8, 8)]), 13);
        // two away 12
        assert_eq!(blk_of(light[idx(52, 8, 10)]), 12);
        // stone outside pocket should remain 0 block light
        assert_eq!(blk_of(light[idx(52, 8, 5)]), 0);
    }

    #[test]
    fn local_bfs_propagates_sky_into_side_cave() {
        let mut blocks = vec![0u16; CHUNK_VOLUME];
        // Fill with stone
        for i in 0..blocks.len() { blocks[i] = 1; }
        // Air column at x=0 from top down to y=50 (open sky)
        for y in 50..H { blocks[idx(y, 5, 0)] = 0; }
        // Horizontal tunnel at y=55 from x=0 to x=5
        for x in 0..=5 { blocks[idx(55, 5, x)] = 0; }
        let light = compute_local_light(&blocks, &props_mixed);
        // Open sky at entrance
        assert_eq!(sky_of(light[idx(55, 5, 0)]), 15);
        // Tunnel should receive some sky light decreasing inward
        let s1 = sky_of(light[idx(55, 5, 1)]);
        let s2 = sky_of(light[idx(55, 5, 2)]);
        assert!(s1 > 0, "sky should propagate into tunnel");
        assert!(s1 >= s2, "sky should decay inward");
    }
}
