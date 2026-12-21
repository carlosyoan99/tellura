# AGENTS.md — Guía para agentes en Tellura

Tellura es un juego voxel de exploración, escucha y reparación con identidad
propia (sin assets externos, sin marcadores ni minimapa, salidas no violentas).
Este archivo resume cómo trabajar en el repositorio sin romper el contrato del
proyecto. La especificación completa está en `docs/`.

## Reglas estrictas

1. **No compilar ni empaquetar** (`npm run build`, `vite build`, `cargo`,
   `tauri build`, etc.) salvo que el usuario lo pida explícitamente. Compilar es
   una acción del usuario. Sí se pueden ejecutar `npm test` y los formateadores.
2. **No tocar el punto de restauración**: el commit `d6c80a3` y la etiqueta
   anotada `punto-restauracion-inicial` no se mueven, borran ni reescriben.
3. **Assets con licencia clara**: se prioriza generación por código (atlas 2D,
   geometrías Three.js, Web Audio), pero se permiten assets externos cuando aporten
   mejora real, tengan licencia clara (CC0/CC-BY/OFL/MIT u otra compatible) y se
   registren en `CREDITS.md` con autor, URL y licencia. Mantener identidad propia.
4. **Identidad original**: protagonista canónica **Runa**, prospectora
   (`PLAYER_NAME` en `src/config.js`). Nada de nombres, texturas ni mecánicas
   copiadas de otros juegos. Sin minimapa, marcadores, misiones con NPC ni
   combate obligatorio; la narrativa es diegética.
5. **Un commit por fase completada**, en `main`, con el árbol limpio al cerrar
   cada fase. No reescribir historia ya publicada.
6. **Documentación sincronizada**: al cambiar mecánicas, actualizar el doc de
   `docs/` correspondiente (`CARACTERISTICAS.md` §0 es el contrato obligatorio,
   `DECISIONES.md` D1–D12, `REVISION.md`, `CRONICA.md`, `MISIONES-Y-OBJETIVOS.md`,
   `EVENTOS.md`, `SUPERVIVENCIA-Y-GUARDADO.md`, `OBJETOS-Y-RECETAS.md`,
   `CRIATURAS.md`, `ARQUITECTURA.md`, `HOJA-DE-RUTA.md`).

## Convenciones técnicas

- **Bloques e ítems**: los IDs de bloque se asignan por orden de definición en
  `src/blocks/blocks.js`. Solo se añaden al final; nunca se reordenan ni borran.
  Cada textura nueva debe existir en `src/textures/TextureList.js` (orden del
  atlas) y tener su pintor en `TextureGenerator.js`.
- **Guardado**: `SAVE_VERSION = 1` en `src/persistence/serialize.js`. Los campos
  nuevos son aditivos, opcionales y saneados al cargar; los mundos antiguos deben
  seguir abriéndose. `story` se sanea en `src/story/Story.js`.
- **Lógica pura y testeable**: la lógica de juego (historia, Faro, cuerdas,
  Escuchar, IA, Diario, audio procedural) vive en módulos sin DOM/Three.js cuando
  sea posible, con pruebas en `scripts/*.test.mjs` (`node:test`).
- **Determinismo**: generación del mundo, eventos del Director y misiones diarias
  dependen solo de la semilla y el día; nunca de `Math.random()` en lógica
  reproducible.
- **Reloj de días**: `DaysClock` solo avanza al cruzar un amanecer real; los
  saltos de hora (tecla T de depuración o carga) no cuentan como días.
- **Escuchar (Q)**: máximo 15 s, 5 s de reposo, velocidad ×0,5, hambre ×2, sin
  picar ni atacar; opción de mantener o alternar. Puntos de veta ≤ 200, radio 24.
- **Formato**: Prettier global (`npm run prettier`, `npm run prettier:check`);
  `.prettierignore` excluye dependencias, `dist`, `coverage`, `src-tauri/target`,
  `src-tauri/gen`, `package-lock.json`, `*.min.*` y `assets`.
- **Tauri**: no instalar `rustup` (choca con el paquete `rust` de Arch). El
  entorno se verifica con `rustc`, `cargo` y `tauri` del sistema.

## Comandos útiles

| Comando                           | Uso                                                 |
| --------------------------------- | --------------------------------------------------- |
| `npm test`                        | Pruebas con `node --test scripts/*.test.mjs`        |
| `npm run prettier`                | Formatea el repositorio con Prettier                |
| `npm run prettier:check`          | Comprueba formato sin escribir                      |
| `npm run dev`                     | Servidor de desarrollo Vite (lo ejecuta el usuario) |
| `npm run tauri dev`               | Aplicación de escritorio (lo ejecuta el usuario)    |
| `node scripts/check-textures.mjs` | Verifica que todas las texturas de bloque existan   |

No ejecutes `npm run build` ni `tauri build` por iniciativa propia.

## Mapa del código

- `src/engine/Game.js`: bucle principal, estados, entrada, guardado y pegado de
  sistemas (historia, Faro/cama/cuerda, Escuchar, audio, Diario).
- `src/engine/GameEvents` → `src/story/`: `EventBus.js`, `DaysClock.js`,
  `Story.js`, `EventDirector.js`. Eventos y estado narrativo `story`.
- `src/gameplay/`: `faros.js` (comodidades, reaparición), `ropes.js` (anclajes),
  `veins.js` (índice de vetas), `Listen.js` (Escuchar), módulos puros.
- `src/terrain/WorldGenerator.js` + `src/workers/chunkWorker.js`: generación
  determinista; devuelve `blocks`, `heights`, `biomes` y `veins` por chunk.
- `src/world/`: `World`, `Chunk`, `ChunkManager`; chunks modificados y vetas.
- `src/blocks/`, `src/items/`, `src/crafting/`, `src/textures/`: registros y
  arte procedural.
- `src/entities/`: `EntityTypes`, `Mob`, `EntityManager`, `spawning`,
  `EntityModels`; IA pasiva/hostil y criaturas de cueva.
- `src/rendering/`: `Renderer`, `Sky`, `EntityRenderer`, `ListenRenderer`.
- `src/audio/`: motor Web Audio procedural (sin archivos).
- `src/ui/`: `Hud` (+ `hud.css`), `InventoryUI`, `slotView`; overlay, Diario.
- `src/persistence/`: serialización, validación y almacenes (IndexedDB/Tauri).
- `docs/`: especificación viva; `scripts/`: pruebas y utilidades.

## Flujo recomendado

1. Leer `docs/CARACTERISTICAS.md` §0 y el apartado de la mecánica a tocar.
2. Implementar lógica pura + integración mínima + pruebas en `scripts/`.
3. Ejecutar `npm test` y `npm run prettier:check` (sin compilar).
4. Actualizar documentación y estado en `docs/HOJA-DE-RUTA.md`.
5. Commit de la fase completada; dejar el árbol limpio.
