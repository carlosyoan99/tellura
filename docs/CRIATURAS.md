# TELLURA — Criaturas, combate y objetos sueltos

Estado: 0.3 · fase 4 completada. Todas las criaturas, modelos y colores son originales de Tellura. Lo descrito funciona en el juego salvo lo marcado como pendiente.

## Criaturas pacíficas

Aparecen sobre hierba o nieve, de día y según el bioma, en grupos de 1 a 3. Merodean, se detienen, suben escalones de un bloque, nadan y no se acercan a los precipicios.

| Criatura            | Vida | Biomas                                             | Botín                         | Comportamiento                                  |
| ------------------- | ---- | -------------------------------------------------- | ----------------------------- | ----------------------------------------------- |
| **Lanudo**          | 8    | llanura, bosque, abedular, sabana, tundra          | lana (1–2), carne cruda (1–2) | huye al ser golpeado                            |
| **Trufero**         | 10   | bosque, jungla, pantano, llanura, abedular         | carne cruda (1–3)             | huye al ser golpeado                            |
| **Pico**            | 4    | llanura, bosque, sabana, jungla, abedular, pantano | carne cruda, pluma (0–2)      | planea al caer                                  |
| **Zorro de cuarzo** | 8    | taiga, tundra, montañas                            | fragmento de cuarzo (60 %)    | tímido: huye si te acercas a menos de 9 bloques |

## Criaturas hostiles

Aparecen en la oscuridad, lejos del jugador (al menos 16 bloques), y solo bajo tierra o, de noche, en la superficie. La persecución ya no es automática: cada una tiene un disparador claro y una salida no violenta.

| Criatura             | Vida | Dónde                                              | Comportamiento y ataque                                                                                                                                                                                                                                                                                                                                                                                              | Botín                          |
| -------------------- | ---- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| **Espora**           | 10   | Raíces, Mares Huecos, Corazón; superficie de noche | **Solo se acerca si estás a ≤ 8 bloques o si la atacas.** Enciende una mecha de 1,5 s (se hincha y parpadea) y estalla: hasta 10 de daño con alcance 4, menos cuanto más lejos; **se cancela si te alejas más de 5 bloques**. No destruye bloques ni deja botín. Al morir **fertiliza la veta más cercana (≤ 8 bloques)**: crece un bloque de veta en piedra adyacente (aviso «La espora fecunda una veta cercana»). | —                              |
| **Tejedor**          | 12   | Raíces, Mares Huecos                               | **Patrulla** y solo persigue si te acercas a ≤ 10 bloques (pierde el interés a 16). Salta sobre ti desde 2,5–5 bloques y muerde: 3 de daño, 1 golpe por segundo. **Si esquivas su salto**, suelta un **hilo** recogible una vez por salto.                                                                                                                                                                           | hilo (0–2), carne cruda (30 %) |
| **Espectro de raíz** | 14   | Mares Huecos, Corazón                              | **Atraído por tu luz**: basta una antorcha o farol en la mano, o un bloque que emita luz a ≤ 6 bloques de Runa. Sin luz **se marcha** y deja de perseguir. Con luz te persigue (≤ 20, pierde interés a 30): 2 de daño cada 1,2 s y además **te agota** (gasta hambre).                                                                                                                                               | esencia de raíz (50 %)         |

## Criaturas neutrales de cueva

No atacan por iniciativa propia; si las hieres, huyen. Aparecen lejos del jugador (≥ 12 bloques) y en oscuridad.

| Criatura              | Vida | Dónde                                                                                    | Comportamiento                                                                                                                                                                                                    | Botín                  |
| --------------------- | ---- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| **Fanal**             | 6    | Cuevas oscuras de Raíces, Mares Huecos y Corazón                                         | Medusa flotante que ilumina su entorno. Si Runa lleva luz (o hay una antorcha a ≤ 3 bloques), **se enciende, la sigue y suelta una Luz de fanal**; si no, vaivén lento alrededor de su hogar. Al ser herida huye. | Luz de fanal (una vez) |
| **Cangrejo lacustre** | 12   | Agua subterránea de Mares Huecos (los lagos naturales llegan con la generación de capas) | Merodea despacio por el agua; huye a mayor velocidad si lo hieres.                                                                                                                                                | carne cruda (1–2)      |

- **Límites:** 14 pacíficas, 4 neutrales y 10 hostiles cerca del jugador (14 hostiles en modo Prospector). Los hostiles se desvanecen a plena luz si no te persiguen, a más de 64 bloques tras 10 s, o al desactivarlos con **H**. Los neutrales y pacíficas se guardan con el mundo si están cerca.
- **Aceptación de velocidad:** correr (Shift) supera a cualquier hostil salvo el salto del tejedor; lo comprueba `scripts/entities.test.mjs`.
- **Fauna inicial:** los primeros 12 s del mundo la fauna aparece más deprisa para que no empieces en un mundo vacío.
- **Tecla H:** activa o desactiva las criaturas hostiles (modo pacífico para explorar).
- El modo creativo de pruebas (G) hace que no te ataquen.

## Combate

- **Clic izquierdo** sobre una criatura la golpea (mantén para repetir; 0,45 s entre golpes). Si hay un bloque delante de la criatura, se pica el bloque.
- **Daño:** mano 1; espada 4 / 5 / 6 (madera, piedra, hierro); hacha 3 / 4 / 5; pico 2 / 3 / 4; pala 1,5 / 2 / 2,5.
- **Desgaste:** la espada pierde 1 de durabilidad por golpe; el resto de herramientas, 2.
- Los golpes empujan a la criatura; ella te empuja a ti también.
- Golpear gasta un poco de hambre.

## Objetos sueltos

- Los botines de las criaturas caen al suelo. Si el inventario está lleno al romper un bloque, **el objeto cae al suelo** en lugar de perderse.
- Se recogen al acercarte (retardo de 0,6 s) y los cercanos se acercan solos si caben en el inventario. Las pilas iguales se fusionan. Flotan en el agua y la lava.
- Caducan a los 5 minutos y hay un máximo de 120 sueltos.
- **Carne:** la carne cruda se come (3 de hambre) pero se **asa en el horno** (carne asada: 8 de hambre y mucha saturación).
- **Materiales** (pluma, hilo, polvo de espora, esencia de raíz, fragmento de cuarzo): aún sin recetas; serán ingredientes de las ofrendas de guardián (0.5, ver `docs/HISTORIA.md`) y de objetos futuros.

## Mochila al morir

Al morir, todo lo que llevas (inventario, cursor y cuadrícula de fabricación) queda en una **mochila** en el lugar de la muerte, y la pantalla te dice las coordenadas. Reapareces con las manos vacías. La mochila **no caduca** (en dificultad Duro caducará a los 3 días cuando exista la dificultad, 0.6/D4), flota en agua y lava, se guarda con el mundo y se recoge al acercarte; si no cabe todo, conserva el resto.

## Guardado

Se guardan las criaturas **pacíficas y neutrales** cercanas, los objetos sueltos y las mochilas. Los hostiles no se guardan: reaparecen solos al cargar. Los guardados anteriores a esta fase siguen cargando.

## Pendiente

- Partículas (humo de la espora, golpes); sonidos y voces base ya implementados en `src/audio/`.
- Reproducción de los animales, y cría.
- Guardián de Raíces (**Gólem de musgo**, no es un jefe de superficie) y guardianes de Mares Huecos y Corazón: llegan con las capas y guardianes (0.4–0.5).
- Generación natural de lagos subterráneos en Mares Huecos (hoy el Cangrejo aparece donde ya hay agua en esa capa).
- Encuentros guiados del Director (Trufo, Zorro guía, Fanal perdida): el Director ya los anuncia y el Diario registra avistamientos; las mecánicas de seguimiento, comida y nido quedan pendientes para 0.4.
- Armadura y arcos.
- Las espadas de madera y piedra no tienen aún receta de mejora: se fabrican con la tabla de recetas existente.
