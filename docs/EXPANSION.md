# TELLURA — Expansión: «Más Tellura» (posterior a la 1.0)

> Versión 0.2 · Resumen del arco de dimensiones de tu documento, ordenado como expansión **[D1]**. El juego base no depende de nada de esto: solo siembra los ganchos de `docs/HISTORIA.md` §6. El futuro condicionado por las decisiones de Runa está detallado en `docs/CRONICA.md` §5.

**Principio:** ninguna dimensión trae una historia nueva. Cada una es un nivel de zoom sobre la misma cosmología y responde a una pregunta que el jugador se hace al terminar la campaña.

| Versión | Nombre             | Pregunta            | Qué revela                                       | Mecánica propia                                                                 |
| ------- | ------------------ | ------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------- |
| 1.1     | **El Sueño**       | ¿Qué pasó aquí?     | Quiénes fueron los guardianes y qué es el Latido | Física suave, lectura de memoria con Q, recetas «verdaderas»; sin hostiles      |
| 1.2     | **Otras Telluras** | ¿Estamos solos?     | Hay más cuerpos, cada uno con su Latido          | Sintonización con la brújula; mini-mundos por semilla; cristales de otro Latido |
| 1.3     | **El Vacío**       | ¿Qué hay fuera?     | Las Telluras muertas                             | Supervivencia por pulso; saltos entre fragmentos; peligro ambiental             |
| 1.4     | **El Origen**      | ¿De dónde vinieron? | Tellus Primigenia y las arcas                    | Puzle de reconstrucción; el Corazón Semilla y el final verdadero                |

**Cadena:** campaña → Altar del Latido → El Sueño → Otras Telluras (3 cristales) → El Vacío (1 fragmento + Sueño completo) → El Origen.

**Final verdadero (tres opciones, ninguna «correcta»):** volver, encender una Tellura muerta con el Corazón Semilla, o pedir permiso a Tellura y dormirse dentro (el jugador pasa a ser «Durmiente»). Las huellas de Runa (`docs/CRONICA.md` §5) condicionan el tono y las opciones disponibles, pero nunca bloquean la expansión.

## Lo que ya está preparado en el código (hooks, sin gameplay)

Estado real: hay **ganchos de datos 1.1–1.4 preparados**, pero no hay gameplay de expansión activado.

- **Historia/estado (`src/story/Story.js`):** `story.dimension` (por defecto `overworld`, saneada), `story.origin` (string o `null`), `story.crystals` (lista saneada) y `story.expansion` (objeto saneado) existen en `createStory()` y se normalizan en `sanitizeStory()`. Son campos aditivos reservados para 1.1–1.4.
- **Guardado (`src/persistence/serialize.js`):** la `dimension` se persiste y sanea a nivel de registro (`src.dimension ?? src.story?.dimension`) y se normaliza al cargar; los mundos antiguos quedan en `overworld` sin romper compatibilidad.
- **Generador (`src/terrain/WorldGenerator.js` / `src/workers/chunkWorker.js`):** acepta el parámetro `dimension` y hoy rechaza todo salvo `'overworld'` (sin generación alternativa).
- **Base técnica reutilizable:** la altura variable y las capas se calculan desde `config.js`; brújula, cuerda, Faros y Latido están diseñados para ser universales (ver `docs/CARACTERISTICAS.md`).

## Lo que habrá que añadir antes

Un modelo real de **dimensión** (generación, física, cielo, reglas de aparición, transición/entrada), contenido y lógica de cada arco (1.1–1.4), y la activación de gameplay sobre estos hooks. No se diseña ni se activa antes de abordar 1.1; los hooks actuales solo evitan migraciones adivinas.

## Assets y licencias

Se mantiene la política del proyecto: prioridad a generación por código; los assets externos solo se aceptan si aportan mejora real, tienen licencia clara compatible (CC0/CC-BY/OFL/MIT u otra) y quedan registrados en `CREDITS.md` (autor, URL, licencia, archivo y uso), preservando la identidad propia de Tellura.

## Reglas (de tu documento, conservadas)

1. Ninguna dimensión contradice el lore. Si un dato choca, se ajusta el dato.
2. Ninguna introduce un villano.
3. Ninguna obliga a combatir.
4. Todas se conectan con Tellura (Faros, brújula, cuerda, Latido).
5. Ninguna reemplaza al juego base: el jugador vuelve con más equipo y más lore.
6. Todas mantienen el tono lento, silencioso y melancólico.
7. Ninguna es relleno.
