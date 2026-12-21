//! Mesher de chunks: genera geometría (posiciones, UV, luz, tinte, índices)
//! para las capas sólida (alpha-cutout) y de agua (transparente).
//! Port de `src/rendering/Mesher.js` (greedy meshing cubos + cross + liquid).

pub const CHUNK_SIZE: i32 = 16;
pub const WORLD_HEIGHT: i32 = 192;
pub const CS: i32 = CHUNK_SIZE;
pub const H: i32 = WORLD_HEIGHT;
/// Epsilon para evitar fract(entero)==0 en bordes de quads fusionados.
pub const UV_EPS: f32 = 0.001;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RenderKind {
    Cube,
    Cross,
    Liquid,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TintKind {
    None,
    Grass,
    Foliage,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LiquidKind {
    None,
    Water,
    Lava,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Face {
    East,
    West,
    Top,
    Bottom,
    South,
    North,
}

impl Face {
    pub const ALL: [Face; 6] = [
        Face::East,
        Face::West,
        Face::Top,
        Face::Bottom,
        Face::South,
        Face::North,
    ];
}

#[derive(Clone, Copy, Debug)]
pub struct BlockDef {
    pub id: u16,
    pub opaque: bool,
    pub render: RenderKind,
    pub tint: TintKind,
    pub liquid: LiquidKind,
    pub liquid_amount: u8,  // 0-8
    pub liquid_source: bool,
    pub liquid_falling: bool,
    /// Texturas por cara. Si una cara específica es None se usa la regla de faceTexture.
    pub tex_all: Option<&'static str>,
    pub tex_top: Option<&'static str>,
    pub tex_bottom: Option<&'static str>,
    pub tex_side: Option<&'static str>,
    pub tex_north: Option<&'static str>,
    pub tex_south: Option<&'static str>,
    pub tex_east: Option<&'static str>,
    pub tex_west: Option<&'static str>,
}

impl BlockDef {
    pub const AIR: BlockDef = BlockDef {
        id: 0,
        opaque: false,
        render: RenderKind::Cube,
        tint: TintKind::None,
        liquid: LiquidKind::None,
        liquid_amount: 0,
        liquid_source: false,
        liquid_falling: false,
        tex_all: None,
        tex_top: None,
        tex_bottom: None,
        tex_side: None,
        tex_north: None,
        tex_south: None,
        tex_east: None,
        tex_west: None,
    };

    /// Equivalente a faceTexture(def, face) de JS.
    pub fn face_texture(&self, face: Face) -> &'static str {
        let specific = match face {
            Face::Top => self.tex_top,
            Face::Bottom => self.tex_bottom,
            Face::North => self.tex_north,
            Face::South => self.tex_south,
            Face::East => self.tex_east,
            Face::West => self.tex_west,
        };
        if let Some(t) = specific {
            return t;
        }
        match face {
            Face::Top | Face::Bottom => self.tex_all.or(self.tex_side).unwrap_or(""),
            _ => self.tex_side.or(self.tex_all).or(self.tex_top).unwrap_or(""),
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct BiomeTint {
    pub grass: [f32; 3],
    pub foliage: [f32; 3],
}

impl Default for BiomeTint {
    fn default() -> Self {
        // plains-ish fallback (biome 2 in JS): #91bd59, #77ab2f
        Self {
            grass: [145.0 / 255.0, 189.0 / 255.0, 89.0 / 255.0],
            foliage: [119.0 / 255.0, 171.0 / 255.0, 47.0 / 255.0],
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct TexRef {
    pub name: &'static str,
    pub uv: [f32; 4], // u0,v0,u1,v1
}

/// Proveedor de datos que el mesher necesita (bloques, biomas, UV).
pub trait MeshAssets {
    fn block_def(&self, id: u16) -> &BlockDef;
    fn biome_tint(&self, biome: u8) -> BiomeTint;
    fn tile_uv(&self, texture_name: &str) -> [f32; 4];
}

#[derive(Clone, Debug, Default)]
pub struct MeshBuffers {
    pub pos: Vec<f32>,
    pub uv: Vec<f32>,
    pub tile: Vec<f32>,
    pub light: Vec<f32>, // sky, block, shade
    pub tint: Vec<f32>,
    pub norm: Vec<f32>,
    pub idx: Vec<u32>,
    pub count: u32,
}

impl MeshBuffers {
    pub fn new() -> Self {
        Self::default()
    }

    #[allow(clippy::too_many_arguments)]
    pub fn vertex(
        &mut self,
        x: f32,
        y: f32,
        z: f32,
        lu: f32,
        lv: f32,
        u0: f32,
        v0: f32,
        u1: f32,
        v1: f32,
        sky: f32,
        blk: f32,
        shade: f32,
        tr: f32,
        tg: f32,
        tb: f32,
        nx: f32,
        ny: f32,
        nz: f32,
    ) -> u32 {
        self.pos.extend_from_slice(&[x, y, z]);
        self.uv.extend_from_slice(&[lu, lv]);
        self.tile.extend_from_slice(&[u0, v0, u1, v1]);
        self.light.extend_from_slice(&[sky, blk, shade]);
        self.tint.extend_from_slice(&[tr, tg, tb]);
        self.norm.extend_from_slice(&[nx, ny, nz]);
        let i = self.count;
        self.count += 1;
        i
    }

    pub fn quad(&mut self, a: u32, b: u32, c: u32, d: u32, flip: bool) {
        if flip {
            self.idx.extend_from_slice(&[b, c, d, b, d, a]);
        } else {
            self.idx.extend_from_slice(&[a, b, c, a, c, d]);
        }
    }
}

#[derive(Clone, Debug, Default)]
pub struct MeshOutput {
    pub solid: MeshBuffers,
    pub water: MeshBuffers,
}

#[derive(Clone, Copy, Debug)]
struct FaceDef {
    face: Face,
    dir: [i32; 3],
    corners: [[i32; 3]; 4],
    uvs: [[f32; 2]; 4],
    shade: f32,
}

const FACES: [FaceDef; 6] = [
    FaceDef {
        face: Face::East,
        dir: [1, 0, 0],
        corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
        uvs: [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]],
        shade: 0.82,
    },
    FaceDef {
        face: Face::West,
        dir: [-1, 0, 0],
        corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
        uvs: [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]],
        shade: 0.82,
    },
    FaceDef {
        face: Face::Top,
        dir: [0, 1, 0],
        corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]],
        uvs: [[0.0, 1.0], [0.0, 0.0], [1.0, 0.0], [1.0, 1.0]],
        shade: 1.0,
    },
    FaceDef {
        face: Face::Bottom,
        dir: [0, -1, 0],
        corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
        uvs: [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]],
        shade: 0.55,
    },
    FaceDef {
        face: Face::South,
        dir: [0, 0, 1],
        corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
        uvs: [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]],
        shade: 0.72,
    },
    FaceDef {
        face: Face::North,
        dir: [0, 0, -1],
        corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
        uvs: [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]],
        shade: 0.72,
    },
];

#[derive(Clone, Copy, Debug)]
struct FaceUvMap {
    u_dim: u8, // 0 => tamaño de merge en ta, 1 => en tb
    v_dim: u8,
}

const FACE_UV_MAP: [FaceUvMap; 6] = [
    FaceUvMap { u_dim: 1, v_dim: 0 }, // east
    FaceUvMap { u_dim: 1, v_dim: 0 }, // west
    FaceUvMap { u_dim: 0, v_dim: 1 }, // top
    FaceUvMap { u_dim: 0, v_dim: 1 }, // bottom
    FaceUvMap { u_dim: 0, v_dim: 1 }, // south
    FaceUvMap { u_dim: 0, v_dim: 1 }, // north
];

const AO_LEVELS: [f32; 4] = [0.5, 0.68, 0.84, 1.0];

#[derive(Clone, Copy, Debug)]
struct FaceRec {
    id: u16,
    tex: &'static str,
    tr: f32,
    tg: f32,
    tb: f32,
    u0: f32,
    v0: f32,
    u1: f32,
    v1: f32,
    s0: f32,
    b0: f32,
    a0: u8,
    s1: f32,
    b1: f32,
    a1: u8,
    s2: f32,
    b2: f32,
    a2: u8,
    s3: f32,
    b3: f32,
    a3: u8,
    flip: bool,
}

fn same_face(a: &FaceRec, b: &FaceRec) -> bool {
    a.id == b.id
        && a.tex == b.tex
        && a.tr == b.tr
        && a.tg == b.tg
        && a.tb == b.tb
        && a.u0 == b.u0
        && a.v0 == b.v0
        && a.u1 == b.u1
        && a.v1 == b.v1
        && a.s0 == b.s0
        && a.b0 == b.b0
        && a.a0 == b.a0
        && a.s1 == b.s1
        && a.b1 == b.b1
        && a.a1 == b.a1
        && a.s2 == b.s2
        && a.b2 == b.b2
        && a.a2 == b.a2
        && a.s3 == b.s3
        && a.b3 == b.b3
        && a.a3 == b.a3
}

#[inline]
fn axis_size(axis: i32) -> i32 {
    if axis == 1 { H } else { CS }
}

#[inline]
fn idx3(x: i32, y: i32, z: i32) -> usize {
    ((y << 8) | ((z & 15) << 4) | (x & 15)) as usize
}

pub struct NeighborData<'a> {
    /// 9 entries indexed as (dx+1) + (dz+1)*3, each Option of block slice (CHUNK_VOLUME).
    pub blocks: [Option<&'a [u16]>; 9],
    /// 9 entries indexed as (dx+1) + (dz+1)*3, each Option of light slice (CHUNK_VOLUME).
    pub light: [Option<&'a [u8]>; 9],
}

impl<'a> NeighborData<'a> {
    pub const fn empty() -> Self {
        Self {
            blocks: [None; 9],
            light: [None; 9],
        }
    }
}

pub struct ChunkMeshInput<'a> {
    pub blocks: &'a [u16],
    pub light: &'a [u8],
    pub biomes: &'a [u8],
    pub neighbors: NeighborData<'a>,
}

#[inline]
fn block_at(data: &ChunkMeshInput<'_>, x: i32, y: i32, z: i32) -> i32 {
    if y < 0 {
        return -1; // sólido fuera del mundo
    }
    if y >= H {
        return 0;
    }
    let dx = x >> 4;
    let dz = z >> 4;
    if dx == 0 && dz == 0 {
        return data.blocks[idx3(x, y, z)] as i32;
    }
    let ni = (dx + 1 + (dz + 1) * 3) as usize;
    if ni >= 9 {
        return -1;
    }
    match data.neighbors.blocks[ni] {
        Some(nb) => nb[idx3(x & 15, y, z & 15)] as i32,
        None => -1,
    }
}

#[inline]
fn light_at(data: &ChunkMeshInput<'_>, x: i32, y: i32, z: i32) -> u8 {
    if y < 0 {
        return 0;
    }
    if y >= H {
        return 0xf0;
    }
    let dx = x >> 4;
    let dz = z >> 4;
    if dx == 0 && dz == 0 {
        return data.light[idx3(x, y, z)];
    }
    let ni = (dx + 1 + (dz + 1) * 3) as usize;
    if ni >= 9 {
        return 0xf0;
    }
    match data.neighbors.light[ni] {
        Some(nl) => nl[idx3(x & 15, y, z & 15)],
        None => 0xf0,
    }
}

#[inline]
fn opaque_at<A: MeshAssets + ?Sized>(assets: &A, data: &ChunkMeshInput<'_>, x: i32, y: i32, z: i32) -> bool {
    let id = block_at(data, x, y, z);
    if id < 0 {
        return true;
    }
    assets.block_def(id as u16).opaque
}

pub fn mesh_chunk<A: MeshAssets + ?Sized>(assets: &A, data: &ChunkMeshInput<'_>) -> MeshOutput {
    let mut solid = MeshBuffers::new();
    let mut water = MeshBuffers::new();

    // Pase 1: cross y líquidos (sin cambios de comportamiento).
    let mut y = 0;
    while y < H {
        let mut z = 0;
        while z < CS {
            let mut x = 0;
            while x < CS {
                let id = data.blocks[idx3(x, y, z)];
                if id != 0 {
                    let def = *assets.block_def(id);
                    match def.render {
                        RenderKind::Cross => {
                            emit_cross(&mut solid, assets, &def, x, y, z, data);
                        }
                        RenderKind::Liquid => {
                            emit_liquid(&mut solid, &mut water, assets, &def, id, x, y, z, data);
                        }
                        RenderKind::Cube => {}
                    }
                }
                x += 1;
            }
            z += 1;
        }
        y += 1;
    }

    // Pase 2: greedy meshing para cubos sólidos/opacos/translúcidos tipo cubo.
    mesh_cubes_greedy(assets, data, &mut solid);

    MeshOutput { solid, water }
}

fn mesh_cubes_greedy<A: MeshAssets + ?Sized>(
    assets: &A,
    data: &ChunkMeshInput<'_>,
    solid: &mut MeshBuffers,
) {
    for fi in 0..6 {
        let f = FACES[fi];
        let dir = f.dir;
        let d_axis: i32 = if dir[0] != 0 { 0 } else if dir[1] != 0 { 1 } else { 2 };
        let _d_sign = dir[d_axis as usize];
        let ta: i32 = if d_axis == 0 { 1 } else { 0 };
        let tb: i32 = if d_axis == 2 { 1 } else { 2 };
        let u_size = axis_size(ta);
        let v_size = axis_size(tb);
        let d_size = axis_size(d_axis);
        let uv_map = FACE_UV_MAP[fi];
        let plane_size = (u_size * v_size) as usize;
        let mut mask: Vec<Option<FaceRec>> = vec![None; plane_size];

        let mut d = 0;
        while d < d_size {
            // Limpiar máscara del plano.
            for i in 0..plane_size {
                mask[i] = None;
            }

            let mut v = 0;
            while v < v_size {
                let mut u = 0;
                while u < u_size {
                    // Coordenadas del bloque en el chunk (ta/tb son los ejes del plano).
                    let (x, y, z);
                    if d_axis == 0 {
                        x = d;
                        y = u;
                        z = v;
                    } else if d_axis == 1 {
                        y = d;
                        x = u;
                        z = v;
                    } else {
                        z = d;
                        x = u;
                        y = v;
                    }

                    let id = data.blocks[idx3(x, y, z)];
                    if id == 0 {
                        u += 1;
                        continue;
                    }
                    let def = *assets.block_def(id);
                    match def.render {
                        RenderKind::Cross | RenderKind::Liquid => {
                            u += 1;
                            continue;
                        }
                        RenderKind::Cube => {}
                    }

                    let nx = x + dir[0];
                    let ny = y + dir[1];
                    let nz = z + dir[2];
                    if ny < 0 {
                        u += 1;
                        continue; // nunca se ve la cara inferior del mundo
                    }
                    let nid = block_at(data, nx, ny, nz);
                    let show = if nid == 0 {
                        true
                    } else if nid < 0 {
                        false
                    } else {
                        let ndef = assets.block_def(nid as u16);
                        if ndef.opaque {
                            false
                        } else if ndef.render == RenderKind::Liquid {
                            true
                        } else if nid as u16 == id {
                            false // cristal/hojas contiguas
                        } else {
                            true
                        }
                    };
                    if !show {
                        u += 1;
                        continue;
                    }

                    let tex_name = def.face_texture(f.face);
                    let uv_rect = assets.tile_uv(tex_name);
                    let (u0, v0, u1r, v1r) = (uv_rect[0], uv_rect[1], uv_rect[2], uv_rect[3]);
                    let mut tr = 1.0f32;
                    let mut tg = 1.0f32;
                    let mut tb_col = 1.0f32;
                    if def.tint != TintKind::None && tex_name != "grass_side" {
                        let biome_idx = data.biomes[((z << 4) | x) as usize];
                        let b = assets.biome_tint(biome_idx);
                        let tint = match def.tint {
                            TintKind::Foliage => b.foliage,
                            TintKind::Grass => b.grass,
                            TintKind::None => [1.0, 1.0, 1.0],
                        };
                        tr = tint[0];
                        tg = tint[1];
                        tb_col = tint[2];
                    }

                    let mut rec = FaceRec {
                        id,
                        tex: tex_name,
                        tr,
                        tg,
                        tb: tb_col,
                        u0,
                        v0,
                        u1: u1r,
                        v1: v1r,
                        s0: 0.0,
                        b0: 0.0,
                        a0: 0,
                        s1: 0.0,
                        b1: 0.0,
                        a1: 0,
                        s2: 0.0,
                        b2: 0.0,
                        a2: 0,
                        s3: 0.0,
                        b3: 0.0,
                        a3: 0,
                        flip: false,
                    };

                    // Calcular AO/luz por vértice (mismo orden que F.corners).
                    let mut a0: u8 = 0;
                    let mut a1: u8 = 0;
                    let mut a2: u8 = 0;
                    let mut a3: u8 = 0;
                    let mut c = 0;
                    while c < 4 {
                        let corner = f.corners[c];
                        // offsets tangentes hacia la esquina
                        let off_a0 = if corner[ta as usize] == 1 { 1 } else { -1 };
                        let off_b0 = if corner[tb as usize] == 1 { 1 } else { -1 };

                        let mut s1x = nx;
                        let mut s1y = ny;
                        let mut s1z = nz;
                        let mut s2x = nx;
                        let mut s2y = ny;
                        let mut s2z = nz;
                        let mut scx = nx;
                        let mut scy = ny;
                        let mut scz = nz;

                        if ta == 0 {
                            s1x += off_a0;
                            scx += off_a0;
                        } else if ta == 1 {
                            s1y += off_a0;
                            scy += off_a0;
                        } else {
                            s1z += off_a0;
                            scz += off_a0;
                        }
                        if tb == 0 {
                            s2x += off_b0;
                            scx += off_b0;
                        } else if tb == 1 {
                            s2y += off_b0;
                            scy += off_b0;
                        } else {
                            s2z += off_b0;
                            scz += off_b0;
                        }

                        let o1 = if opaque_at(assets, data, s1x, s1y, s1z) { 1i32 } else { 0i32 };
                        let o2 = if opaque_at(assets, data, s2x, s2y, s2z) { 1i32 } else { 0i32 };
                        let o3 = if opaque_at(assets, data, scx, scy, scz) { 1i32 } else { 0i32 };
                        let ao_level: u8 = if o1 == 1 && o2 == 1 { 0 } else { (3 - (o1 + o2 + o3)) as u8 };

                        let mut sum_sky: i32 = 0;
                        let mut sum_blk: i32 = 0;
                        let mut cnt: i32 = 0;
                        // sample front
                        if !opaque_at(assets, data, nx, ny, nz) {
                            let lv2 = light_at(data, nx, ny, nz);
                            sum_sky += (lv2 >> 4) as i32;
                            sum_blk += (lv2 & 15) as i32;
                            cnt += 1;
                        }
                        if !opaque_at(assets, data, s1x, s1y, s1z) {
                            let lv2 = light_at(data, s1x, s1y, s1z);
                            sum_sky += (lv2 >> 4) as i32;
                            sum_blk += (lv2 & 15) as i32;
                            cnt += 1;
                        }
                        if !opaque_at(assets, data, s2x, s2y, s2z) {
                            let lv2 = light_at(data, s2x, s2y, s2z);
                            sum_sky += (lv2 >> 4) as i32;
                            sum_blk += (lv2 & 15) as i32;
                            cnt += 1;
                        }
                        if !opaque_at(assets, data, scx, scy, scz) {
                            let lv2 = light_at(data, scx, scy, scz);
                            sum_sky += (lv2 >> 4) as i32;
                            sum_blk += (lv2 & 15) as i32;
                            cnt += 1;
                        }
                        if cnt == 0 {
                            let lv2 = light_at(data, nx, ny, nz);
                            sum_sky = (lv2 >> 4) as i32;
                            sum_blk = (lv2 & 15) as i32;
                            cnt = 1;
                        }
                        let sky = (sum_sky as f32) / (cnt as f32) / 15.0;
                        let blk = (sum_blk as f32) / (cnt as f32) / 15.0;

                        match c {
                            0 => { rec.s0 = sky; rec.b0 = blk; rec.a0 = ao_level; a0 = ao_level; }
                            1 => { rec.s1 = sky; rec.b1 = blk; rec.a1 = ao_level; a1 = ao_level; }
                            2 => { rec.s2 = sky; rec.b2 = blk; rec.a2 = ao_level; a2 = ao_level; }
                            _ => { rec.s3 = sky; rec.b3 = blk; rec.a3 = ao_level; a3 = ao_level; }
                        }
                        c += 1;
                    }
                    rec.flip = (a0 as i32 + a2 as i32) < (a1 as i32 + a3 as i32);

                    mask[(v * u_size + u) as usize] = Some(rec);
                    u += 1;
                }
                v += 1;
            }

            // Greedy merge del plano.
            let mut j: i32 = 0;
            while j < v_size {
                let mut i: i32 = 0;
                while i < u_size {
                    let m = match mask[(j * u_size + i) as usize] {
                        Some(m) => m,
                        None => { i += 1; continue; }
                    };
                    let mut w: i32 = 1;
                    while i + w < u_size {
                        match mask[(j * u_size + i + w) as usize] {
                            Some(n) if same_face(&m, &n) => { w += 1; }
                            _ => break,
                        }
                    }
                    let mut hgt: i32 = 1;
                    let mut grow = true;
                    while j + hgt < v_size && grow {
                        let mut k: i32 = 0;
                        while k < w {
                            match mask[((j + hgt) * u_size + i + k) as usize] {
                                Some(n) if same_face(&m, &n) => { k += 1; }
                                _ => { grow = false; break; }
                            }
                        }
                        if grow { hgt += 1; }
                    }

                    emit_greedy_quad(solid, &f, uv_map, d_axis, ta, tb, d, i, j, w, hgt, &m);

                    let mut dj: i32 = 0;
                    while dj < hgt {
                        let row = ((j + dj) * u_size) as usize;
                        let mut di: i32 = 0;
                        while di < w {
                            mask[row + (i + di) as usize] = None;
                            di += 1;
                        }
                        dj += 1;
                    }
                    i += w;
                }
                j += 1;
            }

            d += 1;
        }
    }
}

fn emit_greedy_quad(
    solid: &mut MeshBuffers,
    f: &FaceDef,
    uv_map: FaceUvMap,
    d_axis: i32,
    ta: i32,
    tb: i32,
    d: i32,
    u0p: i32,
    v0p: i32,
    wu: i32,
    wv: i32,
    m: &FaceRec,
) {
    // Tamaños de repetición UV según mapeo de la cara.
    let rep_u = if uv_map.u_dim == 0 { wu } else { wv } as f32;
    let rep_v = if uv_map.v_dim == 0 { wu } else { wv } as f32;
    let lu_end = rep_u - UV_EPS;
    let lv_end = rep_v - UV_EPS;

    let mut vtx: [u32; 4] = [0; 4];
    let mut c: usize = 0;
    while c < 4 {
        let corner = f.corners[c];
        let mut pos = [0i32; 3];
        pos[d_axis as usize] = d + corner[d_axis as usize];
        pos[ta as usize] = u0p + if corner[ta as usize] != 0 { wu } else { 0 };
        pos[tb as usize] = v0p + if corner[tb as usize] != 0 { wv } else { 0 };

        let lu = if f.uvs[c][0] != 0.0 { lu_end } else { 0.0 };
        let lv = if f.uvs[c][1] != 0.0 { lv_end } else { 0.0 };
        let (sky, blk, ao) = match c {
            0 => (m.s0, m.b0, m.a0),
            1 => (m.s1, m.b1, m.a1),
            2 => (m.s2, m.b2, m.a2),
            _ => (m.s3, m.b3, m.a3),
        };
        let shade = f.shade * AO_LEVELS[ao as usize];

        vtx[c] = solid.vertex(
            pos[0] as f32,
            pos[1] as f32,
            pos[2] as f32,
            lu,
            lv,
            m.u0,
            m.v0,
            m.u1,
            m.v1,
            sky,
            blk,
            shade,
            m.tr,
            m.tg,
            m.tb,
            f.dir[0] as f32,
            f.dir[1] as f32,
            f.dir[2] as f32,
        );
        c += 1;
    }

    solid.quad(vtx[0], vtx[1], vtx[2], vtx[3], m.flip);
}

fn emit_cross<A: MeshAssets + ?Sized>(
    builder: &mut MeshBuffers,
    assets: &A,
    def: &BlockDef,
    x: i32,
    y: i32,
    z: i32,
    data: &ChunkMeshInput<'_>,
) {
    let tex_name = def.tex_all.or(def.tex_side).unwrap_or("");
    let uv_rect = assets.tile_uv(tex_name);
    let (u0, v0, u1r, v1r) = (uv_rect[0], uv_rect[1], uv_rect[2], uv_rect[3]);
    let lv = light_at(data, x, y, z);
    let sky = ((lv >> 4) as f32) / 15.0;
    let blk = ((lv & 15) as f32) / 15.0;
    let mut tint = [1.0f32, 1.0, 1.0];
    if def.tint != TintKind::None {
        let biome_idx = data.biomes[((z << 4) | x) as usize];
        let b = assets.biome_tint(biome_idx);
        tint = match def.tint {
            TintKind::Foliage => b.foliage,
            TintKind::Grass => b.grass,
            TintKind::None => [1.0, 1.0, 1.0],
        };
    }
    let lo = 0.15f32;
    let hi = 0.85f32;
    let u_end = 1.0 - UV_EPS;
    let v_end = 1.0 - UV_EPS;
    // two diagonal planes
    let planes: [[[f32; 3]; 4]; 2] = [
        [
            [lo, 0.0, lo],
            [hi, 0.0, hi],
            [hi, 1.0, hi],
            [lo, 1.0, lo],
        ],
        [
            [hi, 0.0, lo],
            [lo, 0.0, hi],
            [lo, 1.0, hi],
            [hi, 1.0, lo],
        ],
    ];
    let shade = 0.95f32;
    for p in &planes {
        let mut side = 0;
        while side < 2 {
            // lado frontal
            let a = builder.vertex(
                x as f32 + p[0][0], y as f32 + p[0][1], z as f32 + p[0][2],
                0.0, 0.0,
                u0, v0, u1r, v1r,
                sky, blk, shade,
                tint[0], tint[1], tint[2],
                0.0, 1.0, 0.0,
            );
            let b = builder.vertex(
                x as f32 + p[1][0], y as f32 + p[1][1], z as f32 + p[1][2],
                u_end, 0.0,
                u0, v0, u1r, v1r,
                sky, blk, shade,
                tint[0], tint[1], tint[2],
                0.0, 1.0, 0.0,
            );
            let c = builder.vertex(
                x as f32 + p[2][0], y as f32 + p[2][1], z as f32 + p[2][2],
                u_end, v_end,
                u0, v0, u1r, v1r,
                sky, blk, shade,
                tint[0], tint[1], tint[2],
                0.0, 1.0, 0.0,
            );
            let d = builder.vertex(
                x as f32 + p[3][0], y as f32 + p[3][1], z as f32 + p[3][2],
                0.0, v_end,
                u0, v0, u1r, v1r,
                sky, blk, shade,
                tint[0], tint[1], tint[2],
                0.0, 1.0, 0.0,
            );
            builder.quad(a, b, c, d, false);
            // lado trasero (mismos vértices, orden invertido)
            builder.quad(d, c, b, a, false);
            side += 1;
        }
    }
}

fn liquid_surface_height(def: &BlockDef) -> f32 {
    let base = match def.liquid {
        LiquidKind::Water => 0.875f32,
        LiquidKind::Lava => 0.9f32,
        LiquidKind::None => return 0.0,
    };
    base * (def.liquid_amount as f32 / 8.0)
}

fn emit_liquid<A: MeshAssets + ?Sized>(
    solid: &mut MeshBuffers,
    water: &mut MeshBuffers,
    assets: &A,
    def: &BlockDef,
    _id: u16,
    x: i32,
    y: i32,
    z: i32,
    data: &ChunkMeshInput<'_>,
) {
    let kind = def.liquid;
    let is_water = kind == LiquidKind::Water;
    let target_is_water = is_water;
    let tex_name = if is_water { "water" } else { "lava" };
    let uv_rect = assets.tile_uv(tex_name);
    let (u0, v0, u1r, v1r) = (uv_rect[0], uv_rect[1], uv_rect[2], uv_rect[3]);
    let lv = light_at(data, x, y, z);
    let sky = ((lv >> 4) as f32) / 15.0;
    let blk = ((lv & 15) as f32) / 15.0;
    let top_h = if kind != LiquidKind::None {
        liquid_surface_height(def).max(0.06)
    } else if is_water {
        0.875
    } else {
        0.9
    };

    let above = block_at(data, x, y + 1, z);
    let above_def = if above > 0 { Some(*assets.block_def(above as u16)) } else { None };
    let above_info = above_def.filter(|d| d.liquid != LiquidKind::None);
    let above_same = above_info.map(|d| d.liquid == kind).unwrap_or(false);
    let above_blocks = match above_def {
        Some(ad) => above_same || (ad.opaque && ad.liquid == LiquidKind::None),
        None => false,
    };
    let has_top = !above_blocks && (y + 1) < H;

    let u_end = 1.0 - UV_EPS;
    let v_end = 1.0 - UV_EPS;

    // We need to emit into the right buffer. Use a macro-like helper via closure pattern.
    // But easier to duplicate the add logic with a mutable ref.
    fn add_v(
        target: &mut MeshBuffers,
        px: f32, py: f32, pz: f32,
        u_atlas: f32, v_atlas: f32,
        u0: f32, v0: f32, u1r: f32, v1r: f32,
        u_end: f32, v_end: f32,
        sky: f32, blk: f32, shade: f32,
        nx: f32, ny: f32, nz: f32,
    ) -> u32 {
        let lu = if (u_atlas - u1r).abs() < 0.0001 { u_end } else { 0.0 };
        let lv = if (v_atlas - v1r).abs() < 0.0001 { v_end } else { 0.0 };
        target.vertex(
            px, py, pz,
            lu, lv,
            u0, v0, u1r, v1r,
            sky, blk, shade,
            1.0, 1.0, 1.0,
            nx, ny, nz,
        )
    }

    // Helper to pick target
    // Rust borrow rules: we need to pick one buffer.
    let target: &mut MeshBuffers = if target_is_water { water } else { solid };

    if has_top {
        let q0 = add_v(target, x as f32, y as f32 + top_h, z as f32, u0, v1r, u0, v0, u1r, v1r, u_end, v_end, sky, blk, 1.0, 0.0, 1.0, 0.0);
        let q1 = add_v(target, x as f32, y as f32 + top_h, (z + 1) as f32, u0, v0, u0, v0, u1r, v1r, u_end, v_end, sky, blk, 1.0, 0.0, 1.0, 0.0);
        let q2 = add_v(target, (x + 1) as f32, y as f32 + top_h, (z + 1) as f32, u1r, v0, u0, v0, u1r, v1r, u_end, v_end, sky, blk, 1.0, 0.0, 1.0, 0.0);
        let q3 = add_v(target, (x + 1) as f32, y as f32 + top_h, z as f32, u1r, v1r, u0, v0, u1r, v1r, u_end, v_end, sky, blk, 1.0, 0.0, 1.0, 0.0);
        target.quad(q0, q1, q2, q3, false);
    }

    // Caras laterales: se ajustan a la altura del líquido vecino.
    let side_top = if above_same { 1.0 } else { top_h };
    let sides: [([i32; 2], [[i32; 3]; 4], f32); 4] = [
        ([1, 0], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], 0.85),
        ([-1, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], 0.85),
        ([0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], 0.78),
        ([0, -1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], 0.78),
    ];
    let mut si = 0;
    while si < 4 {
        let (dxy, corners, shade) = sides[si];
        let dx = dxy[0];
        let dz = dxy[1];
        let nid = block_at(data, x + dx, y, z + dz);
        if nid < 0 {
            si += 1;
            continue;
        }
        let mut bottom = 0.0f32;
        let mut top = side_top;
        if nid > 0 {
            let ndef = *assets.block_def(nid as u16);
            if ndef.liquid != LiquidKind::None && ndef.liquid == kind {
                let n_top = liquid_surface_height(&ndef);
                if n_top >= top_h - 0.001 {
                    si += 1;
                    continue; // cubierta por el vecino
                }
                bottom = n_top;
                top = top_h;
            } else if ndef.opaque {
                si += 1;
                continue;
            } else if ndef.liquid != LiquidKind::None && ndef.liquid != kind {
                // contacto con el otro líquido (se convertirá en sólido)
                top = side_top;
            }
        }
        if top - bottom < 0.002 {
            si += 1;
            continue;
        }
        let q0 = add_v(target, (x + corners[0][0]) as f32, y as f32 + bottom, (z + corners[0][2]) as f32, u0, v0, u0, v0, u1r, v1r, u_end, v_end, sky, blk, shade, dx as f32, 0.0, dz as f32);
        let q1 = add_v(target, (x + corners[1][0]) as f32, y as f32 + bottom, (z + corners[1][2]) as f32, u1r, v0, u0, v0, u1r, v1r, u_end, v_end, sky, blk, shade, dx as f32, 0.0, dz as f32);
        let q2 = add_v(target, (x + corners[2][0]) as f32, y as f32 + top, (z + corners[2][2]) as f32, u1r, v1r, u0, v0, u1r, v1r, u_end, v_end, sky, blk, shade, dx as f32, 0.0, dz as f32);
        let q3 = add_v(target, (x + corners[3][0]) as f32, y as f32 + top, (z + corners[3][2]) as f32, u0, v1r, u0, v0, u1r, v1r, u_end, v_end, sky, blk, shade, dx as f32, 0.0, dz as f32);
        target.quad(q0, q1, q2, q3, false);
        si += 1;
    }

    // Cara inferior
    if y > 0 {
        let below = block_at(data, x, y - 1, z);
        let mut show_below = true;
        if below > 0 {
            let bdef = *assets.block_def(below as u16);
            if bdef.opaque || (bdef.liquid != LiquidKind::None && bdef.liquid == kind) {
                show_below = false;
            }
        } else if below < 0 {
            show_below = false;
        }
        if show_below {
            let q0 = add_v(target, x as f32, y as f32, z as f32, u0, v0, u0, v0, u1r, v1r, u_end, v_end, sky, blk, 0.6, 0.0, -1.0, 0.0);
            let q1 = add_v(target, (x + 1) as f32, y as f32, z as f32, u1r, v0, u0, v0, u1r, v1r, u_end, v_end, sky, blk, 0.6, 0.0, -1.0, 0.0);
            let q2 = add_v(target, (x + 1) as f32, y as f32, (z + 1) as f32, u1r, v1r, u0, v0, u1r, v1r, u_end, v_end, sky, blk, 0.6, 0.0, -1.0, 0.0);
            let q3 = add_v(target, x as f32, y as f32, (z + 1) as f32, u0, v1r, u0, v0, u1r, v1r, u_end, v_end, sky, blk, 0.6, 0.0, -1.0, 0.0);
            target.quad(q0, q1, q2, q3, false);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct TestAssets {
        air: BlockDef,
        stone: BlockDef,
        water: BlockDef,
    }

    impl TestAssets {
        fn new() -> Self {
            Self {
                air: BlockDef::AIR,
                stone: BlockDef {
                    id: 1,
                    opaque: true,
                    render: RenderKind::Cube,
                    tint: TintKind::None,
                    liquid: LiquidKind::None,
                    liquid_amount: 0,
                    liquid_source: false,
                    liquid_falling: false,
                    tex_all: Some("stone"),
                    tex_top: None,
                    tex_bottom: None,
                    tex_side: None,
                    tex_north: None,
                    tex_south: None,
                    tex_east: None,
                    tex_west: None,
                },
                water: BlockDef {
                    id: 2,
                    opaque: false,
                    render: RenderKind::Liquid,
                    tint: TintKind::None,
                    liquid: LiquidKind::Water,
                    liquid_amount: 8,
                    liquid_source: true,
                    liquid_falling: false,
                    tex_all: Some("water"),
                    tex_top: None,
                    tex_bottom: None,
                    tex_side: None,
                    tex_north: None,
                    tex_south: None,
                    tex_east: None,
                    tex_west: None,
                },
            }
        }
    }

    impl MeshAssets for TestAssets {
        fn block_def(&self, id: u16) -> &BlockDef {
            match id {
                1 => &self.stone,
                2 => &self.water,
                _ => &self.air,
            }
        }
        fn biome_tint(&self, _biome: u8) -> BiomeTint {
            BiomeTint::default()
        }
        fn tile_uv(&self, _texture_name: &str) -> [f32; 4] {
            [0.0, 0.0, 1.0, 1.0]
        }
    }

    #[test]
    fn single_cube_emits_six_faces() {
        let assets = TestAssets::new();
        let mut blocks = vec![0u16; (CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT) as usize];
        let light = vec![0xF0u8; blocks.len()];
        let biomes = vec![2u8; (CHUNK_SIZE * CHUNK_SIZE) as usize];
        // place one stone block in the interior
        let (x, y, z) = (8i32, 64i32, 8i32);
        blocks[idx3(x, y, z)] = 1;
        let input = ChunkMeshInput {
            blocks: &blocks,
            light: &light,
            biomes: &biomes,
            neighbors: NeighborData::empty(),
        };
        let out = mesh_chunk(&assets, &input);
        assert_eq!(out.solid.count, 24, "6 faces * 4 verts");
        assert_eq!(out.solid.idx.len(), 36, "6 faces * 2 tris * 3 idx");
        assert_eq!(out.water.count, 0);
    }

    #[test]
    fn greedy_merges_adjacent_same_blocks() {
        let assets = TestAssets::new();
        let mut blocks = vec![0u16; (CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT) as usize];
        let light = vec![0xF0u8; blocks.len()];
        let biomes = vec![2u8; (CHUNK_SIZE * CHUNK_SIZE) as usize];
        // 2x1x1 bar along X at fixed y,z: should merge top/bottom/front/back into 1 quad each, sides remain 1
        for x in 5..7 {
            blocks[idx3(x, 64, 8)] = 1;
        }
        let input = ChunkMeshInput {
            blocks: &blocks,
            light: &light,
            biomes: &biomes,
            neighbors: NeighborData::empty(),
        };
        let out = mesh_chunk(&assets, &input);
        // 6 faces total merged into 6 quads => 24 verts, 36 indices
        assert_eq!(out.solid.count, 24);
        assert_eq!(out.solid.idx.len(), 36);
    }

    #[test]
    fn water_source_emits_top_and_sides() {
        let assets = TestAssets::new();
        let mut blocks = vec![0u16; (CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT) as usize];
        let light = vec![0xF0u8; blocks.len()];
        let biomes = vec![2u8; (CHUNK_SIZE * CHUNK_SIZE) as usize];
        blocks[idx3(8, 64, 8)] = 2;
        let input = ChunkMeshInput {
            blocks: &blocks,
            light: &light,
            biomes: &biomes,
            neighbors: NeighborData::empty(),
        };
        let out = mesh_chunk(&assets, &input);
        assert!(out.water.count > 0, "water should emit geometry");
        assert_eq!(out.solid.count, 0, "water goes to water buffer");
    }
}
