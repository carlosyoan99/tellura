# TELLURA — Plan técnico

Juego voxel 3D de exploración y supervivencia en el navegador, con identidad propia
(Three.js + WebGL2, sin assets externos):
todas las texturas, iconos y sonidos se generan por código.

> Documentación vigente: `README.md` y `docs/` (diseño, arquitectura y hoja de ruta).
> Este archivo es el **plan técnico original**; se conserva como referencia histórica.
> Para el estado actual y el alcance por versión: `docs/HOJA-DE-RUTA.md` y `docs/REVISION.md`.

## Arquitectura de módulos

```
src/
  config.js            constantes globales (tamaño de chunk, altura, mar)
  core/                utilidades: PRNG, ruido, matemáticas, loop, input, settings
  blocks/              registro de bloques (id numérico estable)
  items/               registro de objetos, herramientas, comida
  textures/            atlas procedural de bloques + iconos de objetos
  world/               Chunk, World, ChunkManager, dimensiones
  terrain/             generador procedural, biomas, features (árboles, minerales…)
  lighting/            motor de luz (skylight + blocklight, BFS por colas)
  rendering/           atlas THREE, mesher por caras con AO, partículas, cielo
  physics/             AABB vs voxels, raycast DDA
  player/              controlador FPS, cámara, interacción
  entities/            base de entidades, modelos de caja, IA de mobs/animales
  inventory/           ItemStack, Inventory, recetas de crafteo
  survival/            vida, hambre, saturación, daño, respawn
  ui/                  menús, HUD, inventario, mesa de crafteo, horno
  audio/               sintetizador WebAudio (pasos, romper, ambiente, música)
  persistence/         IndexedDB (mundos + chunks modificados), localStorage
  workers/             worker de generación + meshing
  engine/              Game, Loop, estados
scripts/*.test.mjs     pruebas de lógica pura con node:test
```

## Decisiones clave

- **Chunks** 16×16×128 (`Uint8Array`), luz empaquetada en un byte (skylight alto /
  blocklight bajo), heightmap y biomas por columna. Índice `y*256 + z*16 + x`.
- **IDs de bloque numéricos** asignados por orden de registro: el mismo registro
  se importa en el hilo principal y en los workers, por lo que los IDs coinciden.
- **Generación y meshing en Web Workers** con pool reutilizable; el terreno nunca
  bloquea el frame.
- **Meshing por caras visibles** con _smooth lighting_ + AO horneados por vértice.
  El shader recibe `aLight = (sky, block, ao)` y un uniform `uDay`, de modo que el
  ciclo día/noche no necesita re-mallar los chunks.
- **Texturas** 16×16 generadas por canvas y empaquetadas en un atlas 256×256 con
  `NearestFilter`. Agua y lava se animan repintando su tile.
- **Física** AABB contra voxels resuelta por ejes (X, Y, Z) con sub-pasos.
- **Guardado** IndexedDB: metadatos del mundo + sólo los chunks modificados.
- **Dimensiones**: hoy solo existe el mundo principal; el parámetro `dimension`
  del generador queda reservado para una extensión futura (ver `docs/DISENO.md`).
- **Sin assets externos**: fuente pixel local opcional, texturas y audio 100 %
  procedurales.

## Fases

1. Motor 3D, render, texturas, cielo (en curso)
2. Mundo voxel, chunks, meshing
3. Generación procedural + biomas
4. Físicas y jugador
5. Bloques e interacciones
6. Inventario y crafteo
7. Supervivencia
8. Mobs y animales
9. Iluminación y ciclo día/noche
10. Sonido
11. Guardado
12. Optimización y pulido

Cada fase termina con `npm run build` y pruebas de lógica con `npm test`.

## Identidad de Tellura

- Premisa: el mundo es un organismo antiguo; bajo tierra crecen vetas de energía cristalina.
  Eres un prospector que las explora. La protagonista canónica es **Runa** (`docs/CRONICA.md`).
- Tono: aventura y exploración subterránea (cuevas profundas, lagos subterráneos, cavernas luminosas).
- Progresión por capas: superficie, cuevas, profundidades, núcleo cristalino; cada capa con su mineral y un guardián.
- Fauna propia: Lanudo, Trufero, Pico, Zorro de cuarzo.
- Enemigos propios: Espora, Tejedor, Espectro de raíz. Guardián de Raíces: Gólem de musgo (no es un jefe de superficie; ver `docs/HISTORIA.md`).
- Arte: texturas 16x16 de paleta limitada, minerales que brillan, luz cálida de día y sombras violetas de noche.
- UI: paneles de madera y metal oxidado con fuente pixel propia.
