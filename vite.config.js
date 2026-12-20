import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  clearScreen: false, // Tauri muestra aquí los mensajes de Rust
  server: { port: 5173, strictPort: true, host: true },
  preview: { port: 4173, host: true },
  build: {
    target: "es2022",
    outDir: "dist",
    chunkSizeWarningLimit: 1500,
  },
  worker: { format: "es" },
});
