// Puente WASM (scaffold). Carga opcional del núcleo Rust/WASM.
// Si no hay binario/loader, el runtime usa la implementación JS actual.

let corePromise = null;

export async function loadWasmCore() {
  if (!corePromise) {
    corePromise = (async () => {
      try {
        // Convención futura: /wasm/tellura_core.js generado por wasm-pack.
        const mod = await import(/* @vite-ignore */ "/wasm/tellura_core.js");
        if (typeof mod.default === "function") await mod.default();
        return mod;
      } catch {
        return null;
      }
    })();
  }
  return corePromise;
}

export async function wasmAbiVersion() {
  const core = await loadWasmCore();
  return core?.abi_version?.() ?? null;
}
