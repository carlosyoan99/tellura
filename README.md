# TELLURA

Juego voxel 3D de exploración y supervivencia para navegador y escritorio. Desciende por un mundo vivo lleno de vetas de cristal, construye tu Faro y acompaña a **Runa** a descubrir que el Corazón no despierta: recuerda cómo latir.

> Estado: **base jugable**. 0.1–0.5 implementados (mundo, luz, física, construcción, inventario/crafteo, supervivencia, criaturas, guardado, Tauri, Faros/cuerda/vetas, Escuchar/eventos raros, capas/Pulso/Latido/ruinas/Códice/altares, guardianes/Semillas/final de modo abierto). 0.8 (pulido/publicación) en preparación.

## Ejecutar

```bash
npm install
npm run dev      # http://localhost:5173  (opcional: ?seed=mi-semilla)
npm test         # pruebas de lógica
npm run build    # compilación de producción en dist/
```

Requiere un navegador con WebGL2 y Node 20 o superior.

### Versión de escritorio (Tauri v2)

```bash
npm run tauri:dev      # ventana nativa
npm run tauri:build    # instalador
```

Necesita Rust 1.92+ y las librerías del sistema que indica [`docs/ESCRITORIO-TAURI.md`](docs/ESCRITORIO-TAURI.md). Los mundos se guardan como archivos en disco (escritura atómica).

**Estado real:**

- **Salida de juego (Tauri):** en desktop hay botón **Salir del juego**; guarda (`flushSave`) y cierra la app por Tauri (`exit_app`). En web vuelve al menú. Implementado, falta verificación manual en equipo real.
- **Release workflow:** existe `.github/workflows/release.yml` (tag `v*` o ejecución manual) para compilar releases desktop con Tauri en CI (Linux/Windows/macOS). El release se publica como borrador (`draft`) y todavía faltan firma/notarización, secretos de updater y notas/changelog finales.
- **Perf estructural (rendimiento):** base hecha (greedy meshing, cola de luz acotada/presupuestada, cálculo local de luz en worker de chunks y LOD de animación de entidades lejanas). Falta medir FPS/tirones en navegador/Tauri real.
- **Hooks 1.1–1.4 (expansión):** ganchos de datos preparados (`story.dimension/origin/crystals/expansion` y marcadores narrativos); sin gameplay de expansión activado.
- **QA pendiente:** falta verificación manual real (flujo canónico, guardado/export/import, agua en bordes de chunk, rendimiento RD alto, salida Tauri, créditos). Ver [`docs/VERIFICACION-MANUAL.md`](docs/VERIFICACION-MANUAL.md) y [`docs/HOJA-DE-RUTA.md`](docs/HOJA-DE-RUTA.md).
- **Limitaciones de carga (Tauri):** la carga/guardado usa paquetes completos en memoria/IPC (registro + todos los chunks modificados), sin streaming por chunk ni compresión; `store.rs` impone límites (JSON 4 MiB, 8192 chunks por guardado, 1 MiB por array).
- **Plan Rust:** Rust se mantiene como capa mínima de desktop/almacenamiento seguro (sin lógica de juego). Próximos pasos razonables: endurecer release (firma/updater), export/import web⇄desktop y optimizar carga/guardado solo si el perfilado lo exige.

Si el CLI falla con `Cannot find native binding` / `@tauri-apps/cli-linux-x64-gnu`, reinstala las dependencias con:

```bash
rm -rf node_modules package-lock.json && npm install
```

En Arch Linux, además, instala las librerías de WebKitGTK:

```bash
sudo pacman -S --needed webkit2gtk-4.1 base-devel curl wget file openssl appmenu-gtk-module libappindicator-gtk3 librsvg
```

Al iniciar se abre la pantalla de **mundos**: la lista de partidas guardadas (se guardan solas en el navegador) y el formulario de **nuevo mundo**, con nombre, semilla (vacía = aleatoria), **altura** (128, **192** por defecto o 256) y modo del **Latido** (Explorador o Prospector). La URL admite `?seed=` y `?height=` para precargar el formulario. Desde la pausa puedes crear otro mundo.

## Controles

| Acción                               | Tecla                                |
| ------------------------------------ | ------------------------------------ |
| Mover / saltar / correr / agacharse  | W A S D · Espacio · Shift · C        |
| Romper / colocar / copiar bloque     | Clic izq. · Clic der. · Clic central |
| Elegir casilla de la barra rápida    | Rueda o 1–9                          |
| Inventario y fabricación 2×2         | E                                    |
| Banco de trabajo, horno o cofre      | Clic der. sobre el bloque            |
| Comer                                | Clic der. con comida en la mano      |
| Atacar                               | Clic izq. sobre una criatura         |
| Escuchar la tierra (vetas/criaturas) | Q (mantener o alternar)              |
| Diario del Prospector                | J                                    |
| Viajar entre Faros encendidos        | Tab (mantener junto a un Faro)       |
| Usar Faro / cama / altar / yunque    | Clic der. sobre el bloque            |
| Criaturas hostiles sí/no             | H                                    |
| Modo creativo de pruebas             | G                                    |
| Volar (depuración)                   | F o doble Espacio                    |
| Cambiar hora                         | T                                    |
| Rotura rápida / normal               | B                                    |
| Volver a la superficie               | R                                    |
| Distancia de render                  | `-` / `=`                            |
| Panel de depuración                  | F3                                   |
| Pantalla completa                    | F11                                  |

## Documentación

- [`docs/DISENO.md`](docs/DISENO.md): identidad, mundo, mecánicas, criaturas, objetivos del jugador y alcance por versión.
- [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md): módulos, flujo de chunks, decisiones técnicas y cómo añadir bloques.
- [`docs/HISTORIA.md`](docs/HISTORIA.md): canon narrativo, libro de revelaciones, guardianes y ruinas.
- [`docs/CRONICA.md`](docs/CRONICA.md): Runa, prehistoria, historia y futuros condicionados por las decisiones del viaje.
- [`docs/MISIONES-Y-OBJETIVOS.md`](docs/MISIONES-Y-OBJETIVOS.md): campaña, encuentros opcionales, Diario, hitos y su persistencia.
- [`docs/EVENTOS.md`](docs/EVENTOS.md), [`docs/CARACTERISTICAS.md`](docs/CARACTERISTICAS.md), [`docs/DECISIONES.md`](docs/DECISIONES.md) y [`docs/EXPANSION.md`](docs/EXPANSION.md): eventos, características, decisiones cerradas y expansión.
- [`docs/REVISION.md`](docs/REVISION.md): auditoría de discrepancias documentales y cómo se resolvieron.
- [`docs/ESCRITORIO-TAURI.md`](docs/ESCRITORIO-TAURI.md): versión de escritorio, guardado en archivos, integridad y qué falta por probar.
- [`docs/CRIATURAS.md`](docs/CRIATURAS.md): criaturas, combate, objetos sueltos y mochila al morir.
- [`docs/SUPERVIVENCIA-Y-GUARDADO.md`](docs/SUPERVIVENCIA-Y-GUARDADO.md): vida, hambre, horno, cofre y guardado de mundos.
- [`docs/OBJETOS-Y-RECETAS.md`](docs/OBJETOS-Y-RECETAS.md): inventario, herramientas, reglas de recolección y recetas.
- [`docs/HOJA-DE-RUTA.md`](docs/HOJA-DE-RUTA.md): fases, estado y próximos pasos.
- [`PLAN.md`](PLAN.md): plan técnico original.

## Guardado

- **Web:** guardado local en el navegador (IndexedDB).
- **Escritorio (Tauri):** guardado en archivos de la app (ver [`docs/ESCRITORIO-TAURI.md`](docs/ESCRITORIO-TAURI.md)).
- Los mundos antiguos siguen siendo compatibles (`SAVE_VERSION` 1, campos nuevos aditivos y saneados).

## Principios

Dependencias mínimas (solo Three.js y Vite), módulos pequeños y mundo determinista por semilla. Se prioriza arte procedural (texturas/sonido por código), pero se permiten assets externos con licencia clara y crédito en [`CREDITS.md`](CREDITS.md), manteniendo identidad propia.
