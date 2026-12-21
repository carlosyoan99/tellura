# TELLURA — Supervivencia y guardado

Estado: fases 7 y 11. Lo descrito funciona en el juego salvo lo marcado como pendiente.

## Supervivencia

| Sistema              | Regla                                                                                                                                                                                                                                                                                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vida**             | 20 puntos (10 corazones). Se regenera 1 punto cada 4 s con hambre ≥ 18, y cada regeneración cuesta cansancio.                                                                                                                                                                                                                                 |
| **Hambre**           | 20 puntos. El **cansancio** (correr, saltar, picar, recibir daño) gasta primero la **saturación** y después el hambre. Con hambre ≤ 6 no se puede correr.                                                                                                                                                                                     |
| **Hambre a cero**    | Baja 1 de vida cada 4 s, pero **nunca mata** (se detiene en 1).                                                                                                                                                                                                                                                                               |
| **Aire**             | 10 s bajo el agua; después, 2 de daño por segundo. Se recupera rápido al salir.                                                                                                                                                                                                                                                               |
| **Caída**            | Daño a partir de 3 bloques de caída.                                                                                                                                                                                                                                                                                                          |
| **Lava**             | 4 de daño cada 0,5 s.                                                                                                                                                                                                                                                                                                                         |
| **Penumbra**         | Permanecer en oscuridad daña con el tiempo: en luz 0–1 pierdes 1 de vida cada 4 s; en penumbra (luz 2–3) más lento. Llevar antorcha/farol en mano o estar cerca de luz lo evita. El daño se acelera en capas profundas (Altos ×0,7 · Raíces ×1 · Mares ×1,4 · Corazón ×1,9). Bajo cielo abierto de noche la luz nunca baja del umbral seguro. |
| **Invulnerabilidad** | 0,5 s tras recibir daño (no afecta a caída, ahogo, hambre ni penumbra).                                                                                                                                                                                                                                                                       |
| **Muerte**           | Pantalla con la causa, las coordenadas de tu mochila y el botón **Reaparecer**. Reapareces con las manos vacías en el punto más cercano a tu muerte: Faro encendido, anclaje de cuerda o cama; si no hay, en el inicio.                                                                                                                       |

- **Comer:** clic derecho con comida en la mano. La **manzana** (4 de hambre) cae de las hojas de roble (8 %), abedul y jungla (4 %). La **carne cruda** (3) viene de las criaturas y se asa en el horno: **carne asada** (8 de hambre).
- **Inventario al morir:** todo queda en una **mochila** en el lugar de la muerte (hoy no caduca; en dificultad Duro caducará a los 3 días, 0.6/D4; ver `docs/CRIATURAS.md`).
- **Creativo de pruebas (G):** sin daño ni hambre.
- La vida, el hambre y el aire se ven sobre la barra rápida; el HUD de pruebas (F3) muestra los valores exactos.

## Horno y cofre

- **Horno:** clic derecho. Arriba el objeto a fundir, abajo el combustible, a la derecha el resultado (solo se puede recoger). Cada objeto tarda 10 s. El combustible solo se gasta si hay algo que fundir y el horno sigue funcionando con el inventario cerrado.

| Se funde          | Resultado         |
| ----------------- | ----------------- |
| Mineral de hierro | Lingote de hierro |
| Mineral de oro    | Lingote de oro    |
| Arena             | Vidrio            |
| Adoquín           | Piedra            |
| Troncos           | Carbón            |
| Carne cruda       | Carne asada       |

| Combustible                    | Segundos       |
| ------------------------------ | -------------- |
| Carbón                         | 80 (8 objetos) |
| Tronco, tablones, banco, cofre | 15             |
| Palo                           | 5              |

- **Cofre:** 27 casillas. Mayús+clic mueve pilas entre el inventario y el contenedor.
- Al romper un horno o un cofre, su contenido pasa a tu inventario.

## Faro, cama y cuerda

- **Faro:** se coloca como bloque y se enciende con clic derecho llevando una **lumita**. Fija la reaparición y comprueba sus 5 comodidades en un radio de 8 bloques: **cama**, **horno**, **cofre**, **puerta** y **≥ 4 fuentes de luz** (antorchas u otros bloques con luz; el propio Faro no cuenta). Al encenderlo se guarda en `story.faros`; si se rompe, deja de guiar la reaparición.
- **Cama:** clic derecho fija el punto de reaparición; de noche, además duerme hasta el amanecer (avanzando el día) y guarda `story.bedSpawn`.
- **Cuerda:** clic derecho con cuerda sobre un bloque firme coloca un anclaje. Mientras desciendes sujeto a él no recibes daño de caída y el desgaste se cuenta por descenso (20 usos la cuerda, 40 la reforzada); al agotarse se retira el anclaje. Mantén **Espacio + Mayús** para soltarte. Los anclajes se guardan en `story.ropes`; si mueres atado, el anclaje compite con los Faros por ser el punto de reaparición más cercano.

## Guardado

- **Dónde:** IndexedDB del navegador (base `tellura`). Varios mundos, cada uno con nombre.
- **Qué se guarda:** semilla, altura, modo del Latido, hora del día, posición y orientación, vida, hambre, inventario (con objetos en el cursor o la cuadrícula), hornos y cofres con su estado, punto de inicio, criaturas pacíficas, objetos sueltos y mochilas, **el estado narrativo `story`** (días, estadísticas, Faros, cuerdas, Diario) y **solo los chunks modificados**.
- **Cuándo:** al crear un mundo, cada 30 s (`AUTOSAVE_SECONDS` en `src/config.js`), al pausar, al ocultar la pestaña, al morir, y con el botón **Guardar** de la pausa. **Salir al menú** guarda antes de salir.
- **Pantalla de mundos:** al iniciar aparece la lista con **Jugar** y **Borrar** (pide confirmación) y el formulario de nuevo mundo, que ahora admite nombre.

### Integridad de los datos

- Un solo guardado escribe el mundo y sus chunks en **una transacción**: o se guarda todo o nada.
- Al cargar se valida el registro (versión, altura permitida, semilla) y los datos corruptos se sustituyen por valores seguros.
- Cada **chunk** se comprueba (tamaño exacto, bloques existentes). Si falla, se descarta y se **regenera** desde la semilla, con un aviso.
- Cada pila se sanea: los objetos desconocidos se descartan, las cantidades y la durabilidad se limitan a valores válidos.
- Si el terreno cambió y el jugador queda dentro de un bloque, se reubica en la superficie.
- Si IndexedDB no está disponible (modo privado, bloqueo), el juego avisa y sigue sin guardar.
- La versión del formato es `1`; una versión desconocida se rechaza en lugar de interpretarla mal.

## Pendiente

- Exportar e importar mundos, y migraciones cuando cambie el formato.
- Equilibrio fino de hambre y regeneración tras probarlo en juego.

## Persistencia de entidades

- Los mobs y objetos sueltos se guardan solo dentro de un radio cercano al jugador (aprox. 16 chunks) para limitar coste y tamaño del guardado.
- Al cargar un mundo, se restauran las entidades guardadas y se eliminan las instancias previas en memoria.
- Las entidades lejanas no persisten. Esto es una decisión de rendimiento/alcance (ver `docs/DECISIONES.md` D13).
