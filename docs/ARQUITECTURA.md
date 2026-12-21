# TELLURA — Arquitectura técnica

Stack: JavaScript con módulos ES, Three.js (render), Vite (desarrollo y compilación) y Web Workers. Sin otras dependencias ni assets externos: texturas y audio se generan por código.

## Mapa de módulos (`src/`)

| Carpeta        | Responsabilidad                                                                                                                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `config.js`    | Constantes globales (tamaño de chunk, altura, física, tiempo, nombre de Runa, autoguardado)                                                                                                                                                      |
| `core/`        | PRNG y utilidades matemáticas, ruido, entrada (teclado/ratón/Pointer Lock), ajustes                                                                                                                                                              |
| `audio/`       | Síntesis Web Audio procedural (`Synth`, `Mix`, `AudioEngine`): efectos, voces, ambiente y música                                                                                                                                                 |
| `blocks/`      | Registro de bloques con ID numérico estable (`blocks.js` los define)                                                                                                                                                                             |
| `items/`       | Registro de objetos (bloques, materiales, herramientas), iconos y reglas de recolección                                                                                                                                                          |
| `textures/`    | Lista de texturas y generador procedural del atlas 256×256                                                                                                                                                                                       |
| `world/`       | `Chunk`, `World`, `ChunkManager`, biomas                                                                                                                                                                                                         |
| `terrain/`     | `WorldGenerator`: relieve, biomas, cuevas, agua, minerales, árboles                                                                                                                                                                              |
| `lighting/`    | Motor de luz (cielo + bloque, propagación por colas)                                                                                                                                                                                             |
| `rendering/`   | `Renderer`, `Mesher` (normales por cara), materiales (shaders), `Sky` + `atmosphere`/`cloudNoise` (cielo y nubes procedurales), `GlowLayer`/`lightSources` (halos) y `EntityRenderer` (modelos fusionados con shader de luz, emisivos y sombras) |
| `physics/`     | Colisión AABB contra vóxeles y raycast DDA                                                                                                                                                                                                       |
| `player/`      | `Player` (controlador FPS) e `Interaction` (apuntar, romper, colocar)                                                                                                                                                                            |
| `inventory/`   | Inventario de 36 casillas, cursor y cuadrícula de fabricación, y contenedores (horno y cofre), sin DOM                                                                                                                                           |
| `crafting/`    | Recetas con forma y sin forma, y su comprobación                                                                                                                                                                                                 |
| `survival/`    | Vida, hambre, saturación, aire y muerte (lógica pura)                                                                                                                                                                                            |
| `entities/`    | Criaturas (datos, IA, aparición), objetos sueltos y gestor de entidades; lógica pura sin Three.js                                                                                                                                                |
| `persistence/` | Almacenes (archivos vía Tauri, IndexedDB y memoria), formato binario y serialización con validación                                                                                                                                              |
| `workers/`     | `WorkerPool` y `chunkWorker` (generación, luz local y meshing fuera del hilo principal)                                                                                                                                                          |
| `engine/`      | `Game`: crea sistemas, gestiona estados y el bucle                                                                                                                                                                                               |
| `ui/`          | `Hud`, `InventoryUI`, vista de casillas y estilos                                                                                                                                                                                                |
| `src-tauri/`   | Contenedor de escritorio en Rust: comandos de guardado (`store.rs`), configuración, permisos e iconos                                                                                                                                            |

- **Audio procedural (`audio/`):** `Synth.js` y `Mix.js` son lógica pura y testeable (recetas de síntesis, mezcla espacial, ambiente por capa y motivos musicales); `AudioEngine.js` crea el `AudioContext` tras el primer gesto del usuario, sintetiza todo con osciladores y ruido generado, y se degrada sin sonido si el navegador no lo permite. Sin archivos externos. El volumen y la música se ajustan en el menú/pausa.
- **Render y luz (`rendering/`):** los chunks usan `ShaderMaterial` con `aLight`/`aTint`/`aNormal`, tinte de cielo dinámico (`uSkyColor`), luz de bloque cálida con parpadeo, luz direccional de sol/luna sobre las normales, luz portátil situada delante de la cámara, niebla teñida hacia el sol y cáusticas/destellos en el agua. `Sky` (con `atmosphere.js` y `cloudNoise.js`, lógica pura con pruebas) dibuja domo con gradiente y dispersión crepuscular, sol/luna procedurales con halo, estrellas con temperatura de color y nubes en dos capas desde una textura de ruido tileable con auto-sombra, borde plateado y fusión con el horizonte. `GlowLayer` añade halos aditivos sobre bloques emisores cercanos; `lightSources.js` (búsqueda y estilos) es lógica pura con pruebas. `EntityRenderer` fusiona las partes estáticas y las animadas con el mismo pivote, usa un shader de criatura con luz direccional, luz de bloque/portátil, rim light, emisivos, golpe y niebla, y conserva halos para el Fanal y sombras de contacto; las animaciones incluyen cabeza/pastoreo/mirada, ataque, aterrizaje y balanceo.

## Flujo de un chunk

1. `ChunkManager.update()` decide qué chunks faltan según la posición y la distancia de render.
2. Un worker los **genera** (`WorldGenerator`) y calcula la **luz local** (`computeLocalLight`: cielo, emisores y BFS interno); devuelve bloques, luz, alturas y biomas (buffers transferidos).
3. En el hilo principal se **intercambian los bordes** de luz con vecinos cargados (`propagateChunkBorders`); si el chunk tiene ediciones guardadas, se recalcula la luz completa (`computeChunkLight`).
4. Cuando el chunk y sus 8 vecinos están iluminados, un worker lo **malla** (`meshChunk`).
5. `Renderer.createChunkMeshes` crea las `BufferGeometry` (capa sólida y capa de agua).
6. Al alejarse, el chunk se descarga y, si estaba modificado, se guarda una copia.

## Decisiones clave

- **Chunk:** 16×16×H en `Uint8Array` (H = 128, 192 o 256), índice `y*256 + z*16 + x` (máximo 65 535, cabe sin cambios para H=256). Las alturas de columna también caben en un byte. La luz va empaquetada en un byte (cielo en los 4 bits altos, bloque en los bajos).
- **IDs de bloque:** se asignan por **orden de registro** y se comparten con los workers. **Nunca reordenar `blocks.js`; solo añadir al final** (si no, los mundos guardados se corrompen).
- **Meshing:** caras visibles con _smooth lighting_ y AO horneados por vértice. El shader recibe `aLight = (cielo, bloque, ao)`, los uniforms `uDay`/`uTime`/`uSkyColor` y la luz portátil `uHeld`/`uHeldPos` (antorcha/farol en mano), así el ciclo día/noche no obliga a re-mallar.
- **Agua y lava:** `src/gameplay/fluids.js` simula el flujo de forma determinista por ticks fijos (0,25 s): caen hacia abajo como columna (`water_falling`/`lava_falling`), se extienden en horizontal con niveles decrecientes (hasta 7 bloques el agua y 3 la lava) y reaccionan al contacto (obsidiana/piedra). Los niveles son bloques registrados al final de `blocks.js` con las texturas `water`/`lava`, así que se guardan en el formato binario sin cambios. `ChunkManager` programa los líquidos de cada chunk al cargarlo y aplica luz, guardado y remallado en lote. `liquidAt` usa la altura real de cada nivel.
- **Agua (render):** capa Three.js 1 (la cámara la habilita); material transparente con onda y cáusticas procedurales. El mesher ajusta la superficie y las caras laterales a la altura y al nivel vecino.
- **Física:** AABB por ejes (X, Y, Z) con sub-pasos.
- **Determinismo:** misma semilla, mismo mundo (cubierto por pruebas).
- **Ediciones:** `applyBlockChange` aplica el cambio, recalcula luz y marca para re-mallar el chunk y los vecinos del borde.

## Objetos e inventario

- Los objetos se identifican por **cadena estable** (`'pico_piedra'`, `'log_oak'`), que es lo que se guardará en los mundos. Todo bloque (salvo aire, líquidos y base) es también un objeto colocable con el mismo nombre.
- Una pila es `{ id, count, dur? }`; `dur` solo existe en herramientas y no se apila.
- `items/harvest.js` y `inventory/Inventory.js` no dependen del DOM y están cubiertos por `scripts/inventory.test.mjs`.
- Estados del juego: `create → loading → menu ⇄ playing ⇄ paused`, más `inventory` (abre con **E**, suelta el ratón sin pausar) y `dead`.

## Entidades

- **Separación lógica / dibujo:** `entities/` no importa Three.js. `EntityManager` simula; `rendering/EntityRenderer` solo lee el estado y crea un grupo por entidad con geometrías de modelo fusionadas por grupo animado y materiales compartidos por criatura (menos materiales y llamadas que un material por parte).
- **Física:** criaturas y objetos reutilizan `moveWithCollision` y `applyGravityAndFluids` del jugador.
- **IA:** máquina de estados simple (`idle`, `wander`, `flee`, `chase`, `fuse`) con evasión de precipicios, salto de escalones y rodeo de obstáculos. Cada tipo se define con datos en `EntityTypes.js`; los modelos, en `EntityModels.js`.
- **Aparición:** funciones puras en `spawning.js` (bioma, luz efectiva, capa vertical, distancia mínima al jugador); el gestor las llama cada segundo respetando los límites.
- **Rendimiento:** solo se simulan entidades dentro de 96 bloques y sobre chunks cargados; hay límite de criaturas y de objetos sueltos; las lejanas no se dibujan.
- **Guardado:** `toJSON` (solo pacíficas cercanas, objetos y mochilas) y `sanitizeEntities` al cargar. `Game.hurtPlayer` es la única vía por la que las criaturas dañan al jugador.
- **Pruebas:** `scripts/entities.test.mjs` y la parte de entidades de `scripts/persistence.test.mjs`.

## Guardado

- **Tres almacenes, una interfaz:** `TauriStorage` (archivos, escritorio), `IDBStorage` (navegador) y `MemoryStorage` (pruebas). `openStorage()` elige según el entorno. Detalles del formato y la integridad en `docs/ESCRITORIO-TAURI.md`.
- **Esquema IndexedDB** (`tellura`, versión 1): almacén `worlds` (un registro por mundo, clave `id`) y almacén `chunks` (clave `"<idMundo>|<cx>,<cz>"`, con `blocks`, `biomes` y `heights`).
- **Qué se guarda de los chunks:** solo los modificados. El resto se regenera desde la semilla, por eso el generador debe ser determinista y la versión del formato estable.
- **Seguimiento:** `World.dirtySave` recoge las claves de chunks editados desde el último guardado; `Game.saveWorld()` los vuelca con el registro del mundo en **una transacción**.
- **Carga:** `validateRecord` y `validateChunkRecord` comprueban todo; un chunk dañado se descarta y se regenera. `sanitizeStack` limpia cada pila.
- **Registro del mundo (v1):** `{ version, id, name, seed, height, latido, createdAt, updatedAt, time, spawn, player, survival, inventory, blockEntities }`.
- **Migraciones:** una versión desconocida se rechaza; cuando cambie el formato habrá que añadir una migración explícita.
- **Pruebas:** `scripts/persistence.test.mjs` (con `MemoryStorage`, que implementa la misma interfaz que `IDBStorage`).

## Altura variable del mundo

- **Fuente única:** `config.js` exporta `WORLD_HEIGHT`, `SEA_LEVEL`, `SNOW_LINE` y `CHUNK_VOLUME` como **enlaces vivos** (`export let`). `setWorldHeight(h)` los actualiza y valida que `h` sea 128, 192 o 256.
- **Nivel del mar:** `SEA_LEVEL = WORLD_HEIGHT - 66`: 62, 126 y 190. Todo lo vertical del generador (relieve base, océanos, cuevas, minerales, umbrales de montaña en `pickBiome`) se mide desde el nivel del mar; con 128 el resultado es idéntico al original.
- **Minerales:** carbón, hierro y oro dependen de la profundidad bajo el mar; diamante y **Lumita** (`veta_lumita`) se mantienen en y<16, cerca de la base. Pendiente: llevar la Lumita a la capa Mares Huecos, como indica el diseño.
- **Workers:** el mensaje `init` incluye `height`; cada worker llama a `setWorldHeight` antes de crear el generador. El generador y `computeLocalLight` leen `WORLD_HEIGHT` al ejecutar (no al importar), por eso un cambio de mundo no deja valores antiguos.
- **Cambio de mundo:** `ChunkManager.setWorld(seed, dimension, modifiedData, height)` vacía los chunks, aplica la nueva altura y reinicia los workers.
- **Capas:** `getLayers()` y `layerAt(y)` calculan las capas del diseño (Altos, Raíces, Mares Huecos, Corazón) a partir de la altura actual.
- **Persistencia:** `height`, `seed` y `latido` se guardan en los metadatos de cada mundo y se validan al cargar (`src/persistence/serialize.js` y `docs/SUPERVIVENCIA-Y-GUARDADO.md`); la altura no se puede cambiar en un mundo ya creado.
- **Pruebas:** `scripts/height.test.mjs` cubre los tres tamaños (generación determinista, relieve cerca del mar, capas contiguas, luz y mesher).
- **Dimensiones:** el generador solo admite `'overworld'` y lanza un error con cualquier otro valor; el parámetro queda reservado para la extensión futura.

## Cómo añadir un bloque

1. Añade la textura en `textures/TextureList.js` (al final de su grupo, **antes** de los `crack_*`) y su _painter_ en `TextureGenerator.js`.
2. Define el bloque **al final** de `blocks/blocks.js`.
3. Ejecuta `node scripts/check-textures.mjs` (comprueba que todo bloque referencia texturas existentes) y `npm test`.

## Pruebas

- `npm test`: suite de lógica pura con `node:test` (`scripts/world.test.mjs`, `height.test.mjs`, `inventory.test.mjs`, `survival.test.mjs`, `entities.test.mjs`, `persistence.test.mjs`, `tauri-storage.test.mjs`, `story.test.mjs`, `gameplay.test.mjs`, `journal.test.mjs`, `audio.test.mjs`, entre otras).
- `scripts/check-textures.mjs`: coherencia bloques ↔ atlas.
- `cargo test` (en `src-tauri/`): almacén de escritorio y contrato binario con JavaScript.
- Pendiente: pruebas de ediciones en bordes de chunk y de rendimiento en navegador/WebView.

## Presupuestos de rendimiento (objetivo)

- 60 FPS con distancia de render 6 en un equipo medio.
- Ningún trabajo de generación o meshing en el hilo principal que supere ~4 ms por fotograma.
- Sin objetos Three.js por bloque: un mesh por chunk y capa.

## Bloques propios de Tellura

Los bloques heredados se renombraron conservando su ID (los IDs nunca cambian):

| ID  | Antes          | Ahora              | Notas                                                |
| --- | -------------- | ------------------ | ---------------------------------------------------- |
| 30  | `redstone_ore` | `veta_lumita`      | Violeta, emite luz 6, suelta `lumita`                |
| 38  | `glowstone`    | `farol_de_cristal` | Cristal turquesa, luz 15                             |
| 48  | `netherrack`   | `basalto_hueco`    | Roca oscura de las capas profundas (aún sin generar) |
| 49  | `soul_sand`    | `arena_umbria`     | Arena oscura (aún sin generar)                       |
| 50  | `end_stone`    | `piedra_palida`    | Roca clara (aún sin generar)                         |
