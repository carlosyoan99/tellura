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

## Lo que ya está preparado en el código

- El generador acepta un parámetro `dimension` y hoy rechaza todo salvo `'overworld'`.
- La altura variable y las capas se calculan desde `config.js`, así que otra dimensión puede definir las suyas.
- La brújula, la cuerda, los Faros y el Latido están diseñados para ser universales (ver `docs/CARACTERISTICAS.md`).

## Lo que habrá que añadir antes

Un modelo de **dimensión** (generación, física, cielo, reglas de aparición) y un campo de dimensión en el guardado y en las estructuras. Se diseña cuando se aborde la 1.1; hacerlo antes sería adivinar.

## Reglas (de tu documento, conservadas)

1. Ninguna dimensión contradice el lore. Si un dato choca, se ajusta el dato.
2. Ninguna introduce un villano.
3. Ninguna obliga a combatir.
4. Todas se conectan con Tellura (Faros, brújula, cuerda, Latido).
5. Ninguna reemplaza al juego base: el jugador vuelve con más equipo y más lore.
6. Todas mantienen el tono lento, silencioso y melancólico.
7. Ninguna es relleno.
