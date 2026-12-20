// Formato binario de intercambio con el almacén en Rust (escritorio). Todo en little-endian.
//
//   Paquete de guardado:  "TLR1" · u32 longitud del JSON · JSON (UTF-8) · lista de chunks
//   Lista de chunks:      u32 n · n entradas
//   Entrada de chunk:     i32 cx · i32 cz · u32 bytes de blocks · u32 de biomes · u32 de heights · datos
//
// El contrato lo comprueban `scripts/tauri-storage.test.mjs` y, del lado de Rust, `store.rs`,
// con los mismos archivos de `src-tauri/tests/fixtures/`.
const MAGIC = [0x54, 0x4c, 0x52, 0x31]; // "TLR1"
const MAX_ARRAY = 1 << 20;
const MAX_CHUNKS = 8192;
const MAX_JSON = 4 * 1024 * 1024;
const empty = new Uint8Array(0);

const bytesOf = (c) => [
  c.blocks ?? empty,
  c.biomes ?? empty,
  c.heights ?? empty,
];
const entrySize = (c) => 20 + bytesOf(c).reduce((n, a) => n + a.length, 0);

function writeEntry(view, out, off, c) {
  const [bl, bi, hl] = bytesOf(c);
  view.setInt32(off, c.cx, true);
  view.setInt32(off + 4, c.cz, true);
  view.setUint32(off + 8, bl.length, true);
  view.setUint32(off + 12, bi.length, true);
  view.setUint32(off + 16, hl.length, true);
  off += 20;
  for (const a of [bl, bi, hl]) {
    out.set(a, off);
    off += a.length;
  }
  return off;
}

/** u32 n + entradas (es también el formato de la respuesta de `get_chunks`). */
export function encodeChunkList(chunks) {
  const total = 4 + chunks.reduce((n, c) => n + entrySize(c), 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, chunks.length, true);
  let off = 4;
  for (const c of chunks) off = writeEntry(view, out, off, c);
  return out;
}

export function encodeSaveBundle(world, chunks = []) {
  const json = new TextEncoder().encode(JSON.stringify(world));
  const list = encodeChunkList(chunks);
  const out = new Uint8Array(8 + json.length + list.length);
  out.set(MAGIC, 0);
  new DataView(out.buffer).setUint32(4, json.length, true);
  out.set(json, 8);
  out.set(list, 8 + json.length);
  return out;
}

function readList(buf, view, off) {
  if (off + 4 > buf.length) throw new Error("datos truncados");
  const n = view.getUint32(off, true);
  if (n > MAX_CHUNKS) throw new Error("demasiados chunks");
  off += 4;
  const out = [];
  for (let i = 0; i < n; i++) {
    if (off + 20 > buf.length) throw new Error("datos truncados");
    const cx = view.getInt32(off, true),
      cz = view.getInt32(off + 4, true);
    const lens = [
      view.getUint32(off + 8, true),
      view.getUint32(off + 12, true),
      view.getUint32(off + 16, true),
    ];
    if (lens.some((l) => l > MAX_ARRAY))
      throw new Error("array de chunk demasiado grande");
    off += 20;
    if (off + lens[0] + lens[1] + lens[2] > buf.length)
      throw new Error("datos truncados");
    const [blocks, biomes, heights] = lens.map((l) => {
      const a = buf.slice(off, off + l);
      off += l;
      return a;
    });
    out.push({ cx, cz, blocks, biomes, heights });
  }
  if (off !== buf.length) throw new Error("datos sobrantes");
  return out;
}

/** Decodifica la respuesta de `get_chunks`. Lanza un error si está truncada o mal formada. */
export function decodeChunkList(buf) {
  return readList(
    buf,
    new DataView(buf.buffer, buf.byteOffset, buf.byteLength),
    0,
  );
}

/** Decodifica un paquete de guardado (la usa el simulador de pruebas del lado JavaScript). */
export function decodeSaveBundle(buf) {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (buf.length < 8 || MAGIC.some((b, i) => buf[i] !== b))
    throw new Error("paquete de guardado inválido");
  const jl = view.getUint32(4, true);
  if (jl > MAX_JSON || 8 + jl > buf.length)
    throw new Error("registro truncado o demasiado grande");
  const world = JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(buf.subarray(8, 8 + jl)),
  );
  return { world, chunks: readList(buf, view, 8 + jl) };
}
