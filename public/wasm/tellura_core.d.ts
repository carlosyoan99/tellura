/* tslint:disable */
/* eslint-disable */

export function abi_version(): number;

/**
 * Devuelve el layout esperado de buffers de chunk.
 */
export function chunk_layout_info(): any;

/**
 * Calcula luz local para un buffer de bloques.
 *
 * Devuelve `null` si el tamaño es inválido o la ruta no está portada.
 */
export function compute_light(blocks: Uint16Array | number[]): any;

/**
 * Utilidad exportada: crea un buffer de bloques vacío del tamaño correcto.
 * Útil para pruebas de humo del ABI desde JS.
 */
export function empty_chunk_blocks(): Uint16Array;

/**
 * Utilidad exportada: crea un buffer de luz vacío del tamaño correcto.
 */
export function empty_chunk_light(): Uint8Array;

/**
 * Genera un chunk y devuelve {blocks, heights, biomes, veins} como typed arrays.
 * Devuelve null ante entrada inválida o altura no soportada (fallback JS).
 */
export function generate_chunk(seed: number, cx: number, cz: number, world_height?: number | null): any;

/**
 * Mesh de chunk desde buffers planos.
 *
 * Devuelve `null` si los tamaños son inválidos o la ruta no está portada.
 * Firma preparada para recibir bloques y luz empaquetada.
 */
export function mesh_chunk(blocks: Uint16Array | number[], light: Uint8Array | number[]): any;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly abi_version: () => number;
    readonly chunk_layout_info: () => any;
    readonly compute_light: (a: number, b: number) => any;
    readonly empty_chunk_blocks: () => any;
    readonly empty_chunk_light: () => any;
    readonly generate_chunk: (a: number, b: number, c: number, d: number) => any;
    readonly mesh_chunk: (a: number, b: number, c: number, d: number) => any;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
