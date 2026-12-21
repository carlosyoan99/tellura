# Escritorio (Tauri)

La versión de escritorio empaqueta **la misma aplicación web** (Vite + Three.js) en una ventana nativa con Tauri v2. El juego es exactamente el mismo: la diferencia es que los mundos se guardan como archivos en disco (escritura atómica), no en IndexedDB del navegador.

## Requisitos

- Node.js 18+ y `npm install`.
- Rust 1.92+ (`rustc`, `cargo`).
- WebKitGTK y librerías de Tauri en Linux (en Arch: `webkit2gtk-4.1 gtk3 libayatana-appindicator librsvg`; en Debian/Ubuntu: `libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev build-essential`). `npm run tauri:dev` hace una comprobación previa y avisa si falta algo.

## Comandos

```bash
npm run tauri:dev      # aplicación de escritorio (Vite + ventana nativa)
npm run tauri:build    # instalador/paquete en src-tauri/target/release/bundle/
```

`tauri:dev` arranca Vite en el puerto 5173 (fijo) y abre la ventana. La primera compilación de Rust tarda unos minutos.

### Solución de problemas frecuentes

- **`Cannot find native binding` / no encuentra `@tauri-apps/cli-linux-x64-gnu`:** falta la dependencia opcional nativa del CLI. Borra `node_modules` y `package-lock.json` y reinstala: `rm -rf node_modules package-lock.json && npm install`. Comprueba con `npx tauri info`.
- **`pkg-config` no encuentra `webkit2gtk-4.1`:** faltan las librerías de WebKitGTK; instálalas según tu distribución (véase Requisitos) y verifica con `pkg-config --modversion webkit2gtk-4.1 javascriptcoregtk-4.1`.

## Dónde se guardan los mundos

La pantalla de mundos muestra la carpeta exacta. Por sistema:

- Linux: `~/.local/share/dev.tellura.game/worlds`
- Windows: `%APPDATA%\dev.tellura.game\worlds`
- macOS: `~/Library/Application Support/dev.tellura.game/worlds`

Cada mundo es una carpeta con `world.json` (registro), `world.json.bak` (versión anterior) y `chunks/<cx>_<cz>.bin` (solo los chunks modificados). Se puede copiar la carpeta de un mundo como copia de seguridad.

## Salida del juego (estado real)

- En escritorio, el menú de pausa muestra **Salir del juego** (`#ov-quit`) cuando el almacén expone `exitApp()`.
- Al pulsarlo, el juego guarda (`flushSave()`), limpia el estado y llama al comando Tauri `exit_app`, que ejecuta `app.exit(0)`.
- Si el cierre nativo no ocurre (fallback), vuelve al menú en vez de quedar en un estado roto.
- En navegador web no hay cierre de aplicación nativa: el botón equivalente vuelve al menú.
- **Estado:** implementado en código; falta confirmación manual en equipo real (Windows/macOS/Linux con WebView real).

## Cómo está hecho

- **Frontend sin cambios.** `src/persistence/Storage.js` detecta `window.__TAURI__.core.invoke` y usa `TauriStorage`; si no, usa IndexedDB.
- **Rust mínimo.** `src-tauri/src/lib.rs` registra seis comandos (`list_worlds`, `get_world`, `get_chunks`, `save_world`, `delete_world`, `data_dir`) más `exit_app`. El trabajo de disco corre en `spawn_blocking` y se serializa con un `Mutex`.
- **Almacén en `src-tauri/src/store.rs`.** Solo `std` + `serde_json`, sin dependencia de Tauri, para probarlo aparte.

## Integridad de los datos

- **Escritura atómica:** cada archivo se escribe en un temporal, se sincroniza con el disco y se renombra. Un corte de luz no deja archivos a medias.
- **Orden de escritura:** primero los chunks y **al final** el registro del mundo, que conserva una copia `.bak` de la versión anterior.
- **Lectura tolerante:** si `world.json` está dañado se usa `world.json.bak`; un chunk dañado se aparta a `.corrupt` (no se borra) y el juego lo regenera desde la semilla.
- **Entrada validada:** el identificador de mundo solo admite letras, números, `_` y `-` (máx. 64), así que ningún dato puede salir de la carpeta de mundos; los tamaños se comprueban antes de reservar memoria.
- **Un solo escritor:** un cerrojo en Rust serializa las operaciones de disco, que corren fuera del hilo principal.
- **Doble validación:** Rust comprueba el formato; JavaScript vuelve a validar registros, chunks y pilas al cargar (`validateRecord`, `validateChunkRecord`).

## Formato de intercambio (JavaScript ⇄ Rust)

Todo en little-endian. Lo define `src/persistence/binary.js` y lo implementa `src-tauri/src/store.rs`.

```
Paquete de guardado   "TLR1" · u32 longitud del JSON · JSON UTF-8 · lista de chunks
Lista de chunks       u32 n · n entradas
Entrada de chunk      i32 cx · i32 cz · u32 bytes(blocks) · u32 bytes(biomes) · u32 bytes(heights) · datos
Archivo de chunk      "TLRC" · una entrada
```

El contrato se comprueba en los dos lados con los mismos archivos (`src-tauri/tests/fixtures/`, generados con `npm run fixtures`): `scripts/tauri-storage.test.mjs` y el test `contrato_con_javascript` de Rust.

## Limitaciones reales de carga/guardado (Tauri)

- **Carga completa en memoria:** `get_chunks` lee todos los `chunks/*.bin` del mundo, valida cada uno y devuelve un único buffer binario con todos los chunks modificados; JS lo decodifica completo a un `Map`. No hay carga perezosa por chunk ni streaming.
- **Guardado completo por paquete:** `save_world` recibe un único cuerpo binario con `world.json` + todos los chunks modificados del guardado actual y lo parsea completo en memoria antes de escribir.
- **Sin delta incremental de chunks:** cada guardado envía la lista completa de chunks modificados que JS tiene en memoria (no solo los cambiados desde el último guardado).
- **Límites duros actuales:** JSON de mundo ≤ 4 MiB, máximo 8192 chunks por guardado, cada array de chunk ≤ 1 MiB (`store.rs`). Si se supera, el guardado se rechaza.
- **Listado por escaneo:** `list_worlds` recorre la carpeta de mundos y lee/valida cada `meta/world.json` en cada llamada.
- **Sin compresión:** el intercambio y los archivos de chunk son binarios sin compresión.
- **Impacto práctico:** suficiente para el alcance actual (solo chunks modificados), pero mundos muy editados pueden generar picos de memoria/IPC al cargar o guardar. Antes de ampliar escala, conviene medir y considerar carga bajo demanda o lotes.

## Release / CI (estado real)

- **CI de tests:** `.github/workflows/ci.yml` ejecuta `npm run prettier:check` y `npm test` en push/PR a `main` (Node 20, Ubuntu).
- **Workflow de release desktop:** `.github/workflows/release.yml` existe y compila con `tauri-apps/tauri-action@v0` en matriz desktop:
  - Linux x64 (`ubuntu-22.04`)
  - macOS arm64 (`aarch64-apple-darwin`)
  - macOS x64 (`x86_64-apple-darwin`)
  - Windows x64 (`windows-latest`)
- **Disparadores:** push de tags `v*` o `workflow_dispatch` con `release_tag` opcional.
- **Comportamiento actual:** ejecuta tests JS antes del build; crea/actualiza release como **borrador** (`releaseDraft: true`, `prerelease: false`) con cuerpo placeholder.
- **Pendiente en release:** firma/notarización (macOS/Windows), secretos de updater Tauri, notas de release reales (changelog), y verificación manual de artefactos generados en equipos reales.
- **Android:** no configurado; hay TODO comentado en el workflow (requiere init Android de Tauri, SDK/NDK/JDK, firma y decisión AAB/APK).

## Seguridad

- **CSP** estricta: solo recursos propios, `blob:` para los workers e IPC de Tauri. Sin scripts remotos.
- **Permisos mínimos** (`src-tauri/capabilities/default.json`): núcleo de Tauri y pantalla completa. No hay acceso al sistema de archivos desde JavaScript: solo los comandos de guardado/cierre que define la aplicación.
- La aplicación no carga contenido remoto.

## Qué está verificado y qué no

**Verificado aquí (Linux, sin pantalla real):**

- `cargo check` y `cargo test` (pruebas del almacén, incluido el contrato con JavaScript) con Rust 1.97 y Tauri 2.13.
- La aplicación de depuración se compila (`tauri build --debug --no-bundle`), arranca en un servidor gráfico virtual sin errores y crea su carpeta de mundos.
- La suite de pruebas de JavaScript (`npm test`), entre ellas el formato binario y un simulador de los comandos de Rust.

**Sin verificar (hay que probarlo en un equipo real):**

- Que el juego se vea y rinda bien dentro del WebView: **WebGL en WebKitGTK (Linux)** puede rendir peor que en un navegador. Si la ventana sale en blanco, prueba `WEBKIT_DISABLE_DMABUF_RENDERER=1 npm run tauri:dev`.
- **Pointer Lock** (captura del ratón) en WebView2 (Windows) y WKWebView (macOS).
- Los workers de módulos y la CSP con la aplicación empaquetada (`tauri:build`).
- Guardar y cargar mundos de punta a punta desde la interfaz.
- Botón **Salir del juego** en desktop (guardar + cierre limpio).
- Compilación y artefactos de release en Windows y macOS (aquí solo se probó Linux).

## Plan de Rust (estado real)

**Hoy (implementado):**

- Rust solo actúa como capa de escritorio/almacenamiento: comandos Tauri, validación de formato, escritura atómica, lectura tolerante y pruebas de contrato con JS.
- El juego (simulación, render, UI, generación) sigue en JavaScript.

**Siguiente (solo si aporta valor real):**

- Endurecer el flujo de release desktop: firma/notarización, updater (si se decide), notas de release y smoke test manual por plataforma.
- Exportar/importar mundos entre web (IndexedDB) y escritorio (archivos) con formato validado.
- Mejorar escalabilidad de carga/guardado si el perfilado lo pide (p. ej. carga por lotes/streaming, evitar duplicar buffers, compresión), manteniendo compatibilidad.
- Evaluar Android en Tauri v2 como trabajo aparte (ciclo de vida, controles táctiles, SDK/NDK, firma).

**No planificado ahora:**

- Reescribir el juego en Rust.
- Mover generación/luz/mallado a Rust/WASM sin perfilado previo y sin garantía de reproducibilidad exacta del terreno (los mundos guardados regeneran desde la semilla).
