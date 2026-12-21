//! Almacén de mundos en el disco. Solo usa `std` y `serde_json`, sin depender de Tauri,
//! para poder probarlo por separado.
//!
//! Estructura:  `<raíz>/<id>/world.json`, `world.json.bak` y `chunks/<cx>_<cz>.bin`.
//!
//! Garantías de integridad:
//! * cada archivo se escribe en uno temporal, se sincroniza y se renombra (nunca queda a medias);
//! * el registro del mundo se escribe el último y conserva una copia `.bak` de la versión anterior;
//! * al leer, un `world.json` ilegible se sustituye por su `.bak`;
//! * un chunk dañado se aparta a `.corrupt` (no se borra) y el juego lo regenera;
//! * el `id` solo admite `[A-Za-z0-9_-]` hasta 64 caracteres, así que no se puede salir de la raíz;
//! * todo tamaño leído se comprueba antes de reservar memoria.
//!
//! Formato de chunk (v1, actual, sin comprimir):
//! * archivo: `MAGIC_CHUNK` + entrada
//! * entrada: cx i32 LE, cz i32 LE, len_blocks u32 LE, len_biomes u32 LE, len_heights u32 LE,
//!   bytes de blocks, biomes, heights
//!
//! Base de evolución: la lectura pasa por `decode_chunk_file`, que valida la cabecera y la
//! entrada. Un formato comprimido futuro debe usar una cabecera/magic nueva y decodificarse
//! ahí, manteniendo compatibilidad de lectura con `TLRC` v1. La escritura sigue emitiendo v1.
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};

pub const MAGIC_BUNDLE: &[u8; 4] = b"TLR1";
pub const MAGIC_CHUNK: &[u8; 4] = b"TLRC";
/// Versión lógica del formato de chunk sin comprimir que este binario escribe.
#[allow(dead_code)]
pub const CHUNK_FORMAT_RAW: u8 = 1;

const MAX_WORLD_JSON: usize = 4 * 1024 * 1024;
const MAX_CHUNKS_PER_SAVE: usize = 8192;
const MAX_ARRAY: usize = 1 << 20;
/// Límite defensivo para un archivo de chunk individual (cabecera + 3 arrays máximos).
const MAX_CHUNK_FILE: usize = 32 + (MAX_ARRAY * 3);

/// Codec de chunk. Hoy solo existe `Raw`; la variante deja lista la base para
/// compresión binaria futura sin romper el formato actual en disco.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[allow(dead_code)]
pub enum ChunkCodec {
    /// `TLRC` + entrada sin comprimir (formato actual).
    Raw,
}

impl ChunkCodec {
    /// Codec usado para nuevas escrituras. Se mantiene en `Raw` para no romper
    /// compatibilidad con instalaciones actuales.
    #[allow(dead_code)]
    pub const fn default_for_write() -> Self {
        Self::Raw
    }
}

/// Un chunk guardado (vista prestada, sin copia): tres arrays de bytes y su posición.
#[derive(Debug, PartialEq, Eq)]
pub struct ChunkEntry<'a> {
    pub cx: i32,
    pub cz: i32,
    pub blocks: &'a [u8],
    pub biomes: &'a [u8],
    pub heights: &'a [u8],
}

/// Representación propia de un chunk, útil para pipelines internos (IO, cache,
/// compresión futura) sin acoplarse al buffer de entrada.
#[derive(Debug, Clone, PartialEq, Eq)]
#[allow(dead_code)]
pub struct ChunkRecord {
    pub cx: i32,
    pub cz: i32,
    pub blocks: Vec<u8>,
    pub biomes: Vec<u8>,
    pub heights: Vec<u8>,
}

impl ChunkRecord {
    #[allow(dead_code)]
    pub fn as_entry(&self) -> ChunkEntry<'_> {
        ChunkEntry {
            cx: self.cx,
            cz: self.cz,
            blocks: &self.blocks,
            biomes: &self.biomes,
            heights: &self.heights,
        }
    }

    /// Tamaño aproximado de la entrada serializada (sin cabecera de archivo).
    #[allow(dead_code)]
    pub fn encoded_entry_len(&self) -> usize {
        20 + self.blocks.len() + self.biomes.len() + self.heights.len()
    }
}

impl<'a> From<&ChunkEntry<'a>> for ChunkRecord {
    fn from(e: &ChunkEntry<'a>) -> Self {
        Self {
            cx: e.cx,
            cz: e.cz,
            blocks: e.blocks.to_vec(),
            biomes: e.biomes.to_vec(),
            heights: e.heights.to_vec(),
        }
    }
}

struct Reader<'a> {
    buf: &'a [u8],
    pos: usize,
}

impl<'a> Reader<'a> {
    fn new(buf: &'a [u8]) -> Self {
        Self { buf, pos: 0 }
    }
    fn take(&mut self, n: usize) -> Result<&'a [u8], String> {
        let end = self.pos.checked_add(n).ok_or("tamaño desbordado")?;
        if end > self.buf.len() {
            return Err("datos truncados".into());
        }
        let s = &self.buf[self.pos..end];
        self.pos = end;
        Ok(s)
    }
    fn u32(&mut self) -> Result<u32, String> {
        Ok(u32::from_le_bytes(self.take(4)?.try_into().unwrap()))
    }
    fn i32(&mut self) -> Result<i32, String> {
        Ok(i32::from_le_bytes(self.take(4)?.try_into().unwrap()))
    }
    fn done(&self) -> bool {
        self.pos == self.buf.len()
    }
}

fn read_entry<'a>(r: &mut Reader<'a>) -> Result<ChunkEntry<'a>, String> {
    let cx = r.i32()?;
    let cz = r.i32()?;
    let (bl, bi, hl) = (r.u32()? as usize, r.u32()? as usize, r.u32()? as usize);
    if bl > MAX_ARRAY || bi > MAX_ARRAY || hl > MAX_ARRAY {
        return Err("array de chunk demasiado grande".into());
    }
    Ok(ChunkEntry { cx, cz, blocks: r.take(bl)?, biomes: r.take(bi)?, heights: r.take(hl)? })
}

/// Escribe una entrada de chunk (sin cabecera de archivo) al final de `out`.
pub fn encode_entry_into(out: &mut Vec<u8>, e: &ChunkEntry<'_>) {
    out.extend_from_slice(&e.cx.to_le_bytes());
    out.extend_from_slice(&e.cz.to_le_bytes());
    out.extend_from_slice(&(e.blocks.len() as u32).to_le_bytes());
    out.extend_from_slice(&(e.biomes.len() as u32).to_le_bytes());
    out.extend_from_slice(&(e.heights.len() as u32).to_le_bytes());
    out.extend_from_slice(e.blocks);
    out.extend_from_slice(e.biomes);
    out.extend_from_slice(e.heights);
}

/// Alias de compatibilidad: serializa una entrada de chunk.
pub fn write_entry(out: &mut Vec<u8>, e: &ChunkEntry<'_>) {
    encode_entry_into(out, e);
}

/// Codifica un archivo de chunk completo en formato raw (`TLRC` + entrada).
/// Reutiliza `out` para evitar asignaciones repetidas en guardados grandes.
pub fn encode_chunk_raw_into(out: &mut Vec<u8>, e: &ChunkEntry<'_>) {
    out.clear();
    out.reserve(4 + 20 + e.blocks.len() + e.biomes.len() + e.heights.len());
    out.extend_from_slice(MAGIC_CHUNK);
    encode_entry_into(out, e);
}

/// Decodifica un archivo de chunk raw (`TLRC` + entrada).
/// Devuelve (cx, cz, bytes de entrada sin cabecera) para reempaquetar sin copiar campos.
fn decode_chunk_raw(data: &[u8]) -> Option<(i32, i32, Vec<u8>)> {
    if data.len() > MAX_CHUNK_FILE {
        return None;
    }
    let mut r = Reader::new(data);
    if r.take(4).ok()? != MAGIC_CHUNK {
        return None;
    }
    let start = r.pos;
    let e = read_entry(&mut r).ok()?;
    if !r.done() {
        return None;
    }
    Some((e.cx, e.cz, data[start..].to_vec()))
}

/// Punto único de decodificación de archivos de chunk.
/// Hoy solo acepta raw v1; una rama futura puede detectar otro magic/versión
/// y descomprimir antes de devolver la entrada.
fn decode_chunk_file(data: &[u8]) -> Option<(i32, i32, Vec<u8>)> {
    // Futuro: match por cabecera (p. ej. TLZ1/lz4) antes de caer en raw.
    decode_chunk_raw(data)
}

/// Paquete de guardado: `"TLR1"`, u32 longitud del JSON, JSON, u32 nº de chunks y los chunks.
pub fn parse_bundle(buf: &[u8]) -> Result<(&str, Vec<ChunkEntry<'_>>), String> {
    let mut r = Reader::new(buf);
    if r.take(4)? != MAGIC_BUNDLE {
        return Err("paquete de guardado inválido".into());
    }
    let jl = r.u32()? as usize;
    if jl > MAX_WORLD_JSON {
        return Err("registro de mundo demasiado grande".into());
    }
    let json = std::str::from_utf8(r.take(jl)?).map_err(|_| "el registro no es UTF-8")?;
    let n = r.u32()? as usize;
    if n > MAX_CHUNKS_PER_SAVE {
        return Err("demasiados chunks en un guardado".into());
    }
    let mut chunks = Vec::with_capacity(n);
    for _ in 0..n {
        chunks.push(read_entry(&mut r)?);
    }
    if !r.done() {
        return Err("datos sobrantes tras el último chunk".into());
    }
    Ok((json, chunks))
}

pub fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 64 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

/// Escritura atómica: archivo temporal → sincronizar → renombrar → sincronizar la carpeta.
pub fn atomic_write(path: &Path, data: &[u8]) -> io::Result<()> {
    let mut tmp_name = path
        .file_name()
        .ok_or_else(|| io::Error::other("ruta sin nombre"))?
        .to_os_string();
    tmp_name.push(".tmp");
    let tmp = path.with_file_name(tmp_name);
    {
        let mut f = File::create(&tmp)?;
        f.write_all(data)?;
        f.sync_all()?;
    }
    fs::rename(&tmp, path)?;
    #[cfg(unix)]
    if let Some(dir) = path.parent() {
        if let Ok(d) = File::open(dir) {
            let _ = d.sync_all();
        }
    }
    Ok(())
}

pub struct Store {
    root: PathBuf,
}

impl Store {
    pub fn new(root: PathBuf) -> io::Result<Self> {
        fs::create_dir_all(&root)?;
        Ok(Self { root })
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    fn world_dir(&self, id: &str) -> Result<PathBuf, String> {
        if !valid_id(id) {
            return Err("identificador de mundo inválido".into());
        }
        Ok(self.root.join(id))
    }

    /// Lee `world.json`; si está dañado, usa `world.json.bak`.
    fn read_world(dir: &Path) -> Result<Option<String>, String> {
        let primary = dir.join("world.json");
        let backup = dir.join("world.json.bak");
        let ok = |p: &Path| -> Option<String> {
            let text = fs::read_to_string(p).ok()?;
            serde_json::from_str::<serde_json::Value>(&text)
                .ok()?
                .is_object()
                .then_some(text)
        };
        if let Some(t) = ok(&primary) {
            return Ok(Some(t));
        }
        if let Some(t) = ok(&backup) {
            return Ok(Some(t));
        }
        if primary.exists() || backup.exists() {
            return Err("el registro del mundo está dañado y no hay copia válida".into());
        }
        Ok(None)
    }

    pub fn get(&self, id: &str) -> Result<Option<String>, String> {
        let dir = self.world_dir(id)?;
        if !dir.is_dir() {
            return Ok(None);
        }
        Self::read_world(&dir)
    }

    /// JSON de un array con los registros de todos los mundos legibles.
    pub fn list(&self) -> Result<String, String> {
        let mut items = Vec::new();
        let rd = fs::read_dir(&self.root).map_err(|e| e.to_string())?;
        for entry in rd.flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if !valid_id(&name) || !entry.path().is_dir() {
                continue;
            }
            if let Ok(Some(text)) = Self::read_world(&entry.path()) {
                items.push(text);
            }
        }
        Ok(format!("[{}]", items.join(",")))
    }

    pub fn save(&self, bundle: &[u8]) -> Result<(), String> {
        let (json, chunks) = parse_bundle(bundle)?;
        let value: serde_json::Value =
            serde_json::from_str(json).map_err(|e| format!("registro inválido: {e}"))?;
        let id = value
            .get("id")
            .and_then(|v| v.as_str())
            .ok_or("el registro no tiene id")?;
        let dir = self.world_dir(id)?;
        let chunk_dir = dir.join("chunks");
        fs::create_dir_all(&chunk_dir).map_err(|e| e.to_string())?;

        // Buffer reutilizado: evita una asignación por chunk en guardados grandes.
        let mut data = Vec::new();
        for c in &chunks {
            encode_chunk_raw_into(&mut data, c);
            atomic_write(&chunk_dir.join(format!("{}_{}.bin", c.cx, c.cz)), &data)
                .map_err(|e| e.to_string())?;
        }

        // El registro va el último, conservando la versión anterior como copia.
        let world = dir.join("world.json");
        if world.exists() {
            let _ = fs::copy(&world, dir.join("world.json.bak"));
        }
        atomic_write(&world, json.as_bytes()).map_err(|e| e.to_string())
    }

    /// Chunks guardados: `u32 n` y `n` entradas, ordenadas por (cx, cz). Aparta los dañados.
    pub fn chunks(&self, id: &str) -> Result<Vec<u8>, String> {
        let chunk_dir = self.world_dir(id)?.join("chunks");
        let mut found: Vec<(i32, i32, Vec<u8>)> = Vec::new();
        if let Ok(rd) = fs::read_dir(&chunk_dir) {
            for entry in rd.flatten() {
                let path = entry.path();
                if path.extension().and_then(|e| e.to_str()) != Some("bin") {
                    continue;
                }
                match Self::read_chunk_file(&path) {
                    Some((cx, cz, bytes)) => found.push((cx, cz, bytes)),
                    None => {
                        let _ = fs::rename(&path, path.with_extension("corrupt"));
                    }
                }
            }
        }
        found.sort_by_key(|(cx, cz, _)| (*cx, *cz));

        let total: usize = found.iter().map(|(_, _, b)| b.len()).sum();
        let mut out = Vec::with_capacity(4 + total);
        out.extend_from_slice(&(found.len() as u32).to_le_bytes());
        for (_, _, bytes) in found {
            out.extend_from_slice(&bytes);
        }
        Ok(out)
    }

    /// Devuelve (cx, cz, entrada sin cabecera) si el archivo es íntegro y su nombre coincide.
    fn read_chunk_file(path: &Path) -> Option<(i32, i32, Vec<u8>)> {
        let meta = fs::metadata(path).ok()?;
        if meta.len() as usize > MAX_CHUNK_FILE {
            return None;
        }
        let data = fs::read(path).ok()?;
        let (cx, cz, entry_bytes) = decode_chunk_file(&data)?;
        let stem = path.file_stem()?.to_str()?;
        if stem != format!("{}_{}", cx, cz) {
            return None;
        }
        Some((cx, cz, entry_bytes))
    }

    pub fn delete(&self, id: &str) -> Result<(), String> {
        let dir = self.world_dir(id)?;
        if dir.exists() {
            fs::remove_dir_all(&dir).map_err(|e| e.to_string())?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};

    static N: AtomicU32 = AtomicU32::new(0);

    fn temp_store() -> Store {
        let dir = std::env::temp_dir().join(format!(
            "tellura-test-{}-{}",
            std::process::id(),
            N.fetch_add(1, Ordering::SeqCst)
        ));
        let _ = fs::remove_dir_all(&dir);
        Store::new(dir).unwrap()
    }

    fn bundle(json: &str, chunks: &[(i32, i32, &[u8], &[u8], &[u8])]) -> Vec<u8> {
        let mut b = Vec::new();
        b.extend_from_slice(MAGIC_BUNDLE);
        b.extend_from_slice(&(json.len() as u32).to_le_bytes());
        b.extend_from_slice(json.as_bytes());
        b.extend_from_slice(&(chunks.len() as u32).to_le_bytes());
        for (cx, cz, bl, bi, h) in chunks {
            write_entry(
                &mut b,
                &ChunkEntry { cx: *cx, cz: *cz, blocks: bl, biomes: bi, heights: h },
            );
        }
        b
    }

    const WORLD: &str = r#"{"id":"w1","name":"Prueba","updatedAt":5}"#;

    #[test]
    fn ids_validos_y_peligrosos() {
        assert!(valid_id("w1abc_-Z"));
        for bad in ["", "..", "../x", "a/b", "a\\b", "a b", "a.b", "ñ", &"x".repeat(65)] {
            assert!(!valid_id(bad), "debería rechazar {bad:?}");
        }
    }

    #[test]
    fn guardar_y_recuperar_un_mundo() {
        let s = temp_store();
        let b = bundle(WORLD, &[(2, -3, &[1, 2, 3], &[4], &[5, 6]), (-1, 0, &[9], &[], &[])]);
        s.save(&b).unwrap();
        assert_eq!(s.get("w1").unwrap().unwrap(), WORLD);
        let out = s.chunks("w1").unwrap();
        assert_eq!(u32::from_le_bytes(out[0..4].try_into().unwrap()), 2);
        // Ordenados por (cx, cz): primero (-1, 0)
        assert_eq!(i32::from_le_bytes(out[4..8].try_into().unwrap()), -1);
        let list = s.list().unwrap();
        assert!(list.starts_with('[') && list.contains("\"w1\""));
    }

    #[test]
    fn guardar_de_nuevo_actualiza_y_conserva_copia() {
        let s = temp_store();
        s.save(&bundle(WORLD, &[(0, 0, &[1], &[1], &[1])])).unwrap();
        let v2 = r#"{"id":"w1","name":"Renombrado","updatedAt":9}"#;
        s.save(&bundle(v2, &[(0, 0, &[7, 7], &[1], &[1])])).unwrap();
        assert_eq!(s.get("w1").unwrap().unwrap(), v2);
        let bak = fs::read_to_string(s.root().join("w1/world.json.bak")).unwrap();
        assert_eq!(bak, WORLD, "la copia es la versión anterior");
        let out = s.chunks("w1").unwrap();
        assert_eq!(
            u32::from_le_bytes(out[0..4].try_into().unwrap()),
            1,
            "el chunk se reemplaza, no se duplica"
        );
    }

    #[test]
    fn registro_dañado_se_recupera_de_la_copia() {
        let s = temp_store();
        s.save(&bundle(WORLD, &[])).unwrap();
        s.save(&bundle(r#"{"id":"w1","name":"Nuevo"}"#, &[])).unwrap();
        fs::write(s.root().join("w1/world.json"), b"{ esto no es json").unwrap();
        assert_eq!(s.get("w1").unwrap().unwrap(), WORLD);
        fs::write(s.root().join("w1/world.json.bak"), b"basura").unwrap();
        assert!(s.get("w1").is_err(), "sin copia válida se informa del daño");
        assert_eq!(s.list().unwrap(), "[]", "un mundo ilegible no rompe la lista");
    }

    #[test]
    fn chunk_dañado_se_aparta_y_no_se_pierde_el_resto() {
        let s = temp_store();
        s.save(&bundle(WORLD, &[(0, 0, &[1, 2], &[3], &[4]), (1, 0, &[5], &[6], &[7])])).unwrap();
        let bad = s.root().join("w1/chunks/1_0.bin");
        let mut data = fs::read(&bad).unwrap();
        data.truncate(data.len() - 1);
        fs::write(&bad, data).unwrap();
        // Un archivo cuyo nombre no coincide con su contenido tampoco es válido
        fs::copy(s.root().join("w1/chunks/0_0.bin"), s.root().join("w1/chunks/9_9.bin")).unwrap();
        let out = s.chunks("w1").unwrap();
        assert_eq!(u32::from_le_bytes(out[0..4].try_into().unwrap()), 1);
        assert!(s.root().join("w1/chunks/1_0.corrupt").exists(), "se aparta, no se borra");
        assert!(s.root().join("w1/chunks/9_9.corrupt").exists());
    }

    #[test]
    fn paquetes_malformados_se_rechazan_sin_escribir() {
        let s = temp_store();
        let good = bundle(WORLD, &[(0, 0, &[1], &[2], &[3])]);
        assert!(s.save(&[]).is_err());
        assert!(s.save(b"XXXX").is_err());
        assert!(s.save(&good[..good.len() - 1]).is_err(), "truncado");
        let mut extra = good.clone();
        extra.push(0);
        assert!(s.save(&extra).is_err(), "datos sobrantes");
        let mut huge = good.clone();
        huge[4..8].copy_from_slice(&u32::MAX.to_le_bytes()); // longitud del JSON absurda
        assert!(s.save(&huge).is_err());
        assert!(s.save(&bundle("no es json", &[])).is_err());
        assert!(s.save(&bundle(r#"{"nombre":"sin id"}"#, &[])).is_err());
        assert!(s.save(&bundle(r#"{"id":"../fuera"}"#, &[])).is_err(), "no se puede salir de la raíz");
        assert!(s.save(&bundle(r#"{"id":"a/b"}"#, &[])).is_err());
        assert_eq!(s.list().unwrap(), "[]");
        assert!(fs::read_dir(s.root()).unwrap().next().is_none(), "no quedó nada escrito");
    }

    #[test]
    fn borrar_solo_afecta_a_su_mundo() {
        let s = temp_store();
        s.save(&bundle(WORLD, &[(0, 0, &[1], &[1], &[1])])).unwrap();
        s.save(&bundle(r#"{"id":"w2"}"#, &[(0, 0, &[1], &[1], &[1])])).unwrap();
        s.delete("w1").unwrap();
        assert_eq!(s.get("w1").unwrap(), None);
        assert!(s.get("w2").unwrap().is_some());
        assert!(s.delete("../w2").is_err());
        s.delete("no-existe").unwrap();
    }

    #[test]
    fn no_quedan_temporales_tras_guardar() {
        let s = temp_store();
        s.save(&bundle(WORLD, &[(0, 0, &[1], &[1], &[1])])).unwrap();
        for e in walk(s.root()) {
            assert!(!e.to_string_lossy().ends_with(".tmp"), "temporal sobrante: {e:?}");
        }
    }

    fn walk(p: &Path) -> Vec<PathBuf> {
        let mut v = Vec::new();
        for e in fs::read_dir(p).unwrap().flatten() {
            if e.path().is_dir() {
                v.extend(walk(&e.path()));
            } else {
                v.push(e.path());
            }
        }
        v
    }

    /// Contrato con JavaScript: estos archivos los genera `scripts/make-fixture.mjs`.
    #[test]
    fn contrato_con_javascript() {
        let bundle_js = include_bytes!("../tests/fixtures/bundle.bin");
        let expected = include_bytes!("../tests/fixtures/chunks_response.bin");
        let (json, chunks) = parse_bundle(bundle_js).unwrap();
        assert!(json.contains("\"id\":\"fixture\""));
        assert_eq!(chunks.len(), 2);
        assert_eq!((chunks[0].cx, chunks[0].cz), (3, -2));
        assert_eq!(chunks[0].blocks, &[1, 2, 3, 4, 5]);
        let s = temp_store();
        s.save(bundle_js).unwrap();
        assert_eq!(
            s.chunks("fixture").unwrap().as_slice(),
            expected.as_slice(),
            "Rust y JS describen los chunks igual"
        );
    }
}
