# TELLURA — Versión de escritorio (Tauri v2)

Tellura se puede empaquetar como aplicación de escritorio con **Tauri v2**. El juego sigue siendo el mismo (JavaScript, Three.js y WebGL, dentro del WebView del sistema); Rust aporta el contenedor y un **guardado de mundos en archivos** con escritura atómica. La versión web sigue funcionando igual, con IndexedDB.

## Qué cambia respecto a la web

|                                     | Web                     | Escritorio                                                                                        |
| ----------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------- |
| Guardado                            | IndexedDB del navegador | Archivos en una carpeta del disco                                                                 |
| Cuota y borrado por el navegador    | Sí                      | No                                                                                                |
| Pantalla completa                   | API del navegador       | Ventana nativa (**F11**)                                                                          |
| Instalación                         | Ninguna                 | Instalador / paquete                                                                              |
| Dependencias de JavaScript añadidas | —                       | Solo `@tauri-apps/cli` (herramienta de desarrollo); el juego usa `window.__TAURI__` sin librerías |

El código elige el almacén solo: dentro de Tauri usa archivos y, si fallara, cae a IndexedDB.

## Requisitos

- **Node 20+** y **Rust 1.92 o superior** (`rustup update`).
- **Linux (Debian/Ubuntu):** `libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev`.
- **Linux (Arch):** `sudo pacman -S --needed webkit2gtk-4.1 base-devel curl wget file openssl appmenu-gtk-module libappindicator-gtk3 librsvg`. Comprueba con `pkg-config --modversion webkit2gtk-4.1 javascriptcoregtk-4.1`.
- **Windows:** herramientas de compilación de Visual Studio (C++) y WebView2 (viene con Windows 11).
- **macOS:** Xcode Command Line Tools.

## Uso

```bash
npm install
npm run tauri:dev      # ventana nativa con recarga en caliente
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

## Seguridad

- **CSP** estricta: solo recursos propios, `blob:` para los workers e IPC de Tauri. Sin scripts remotos.
- **Permisos mínimos** (`src-tauri/capabilities/default.json`): núcleo de Tauri y pantalla completa. No hay acceso al sistema de archivos desde JavaScript: solo los seis comandos de guardado que define la aplicación.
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
- Compilación en Windows y macOS (aquí solo se probó Linux).

## Pendiente

- Exportar e importar mundos entre la versión web y la de escritorio (los mundos de IndexedDB no se migran solos).
- Firma de los instaladores y actualizaciones automáticas.
- Iconos definitivos (los actuales son provisionales, generados por código).
- Valorar mover generación, luz y mallado a Rust compilado a WASM solo si el perfilado lo justifica. Habría que reproducir el terreno **exactamente**, porque los mundos guardados regeneran desde la semilla.
