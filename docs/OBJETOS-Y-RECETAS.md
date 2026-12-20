# TELLURA — Objetos, herramientas y recetas

Estado: fases 6 y 7. Todo lo descrito aquí funciona en el juego, salvo lo marcado como pendiente. El horno, el cofre y la comida están en `docs/SUPERVIVENCIA-Y-GUARDADO.md`.

## Inventario

- 36 casillas: las 9 primeras son la **barra rápida** (teclas 1–9 o rueda).
- **E** abre el inventario con fabricación 2×2; **clic derecho sobre un banco de trabajo** abre la fabricación 3×3 (con **C** pulsada se coloca un bloque en su lugar).
- Clic izquierdo: coger o soltar la pila. Clic derecho: coger la mitad o soltar una unidad. **Mayús+clic**: mover entre barra rápida e inventario, o fabricar todo lo posible.
- Al cerrar, lo que quede en la cuadrícula vuelve al inventario.
- Los bloques rotos van al inventario. Si está lleno, el objeto **cae al suelo** (aviso en pantalla) y se puede recoger; los objetos sueltos caducan a los 5 minutos y los cercanos se acercan solos si caben (`docs/CRIATURAS.md`).

## Herramientas

| Material | Nivel | Durabilidad | Velocidad |
| -------- | ----- | ----------- | --------- |
| Madera   | 1     | 59          | ×2        |
| Piedra   | 2     | 131         | ×4        |
| Hierro   | 3     | 250         | ×6        |
| Lumita   | 4     | 450         | ×8        |
| Telurita | 5     | 700         | ×10       |

Cada material tiene pico, hacha, pala y espada. El daño en combate está en `docs/CRIATURAS.md`. La **lumita** se obtiene de la veta de lumita de Mares Huecos (pico de hierro o mejor) y la **telurita** de la veta de telurita del Corazón (pico de lumita o mejor).

**Reglas de recolección**

- Los bloques de piedra y minerales exigen al menos un pico para soltar su objeto. Con la mano se tarda mucho más y no sueltan nada.
- Nivel mínimo: carbón 1, mineral de hierro 2, oro, diamante, esmeralda y veta de lumita 3; veta de telurita 4.
- La herramienta adecuada acelera la rotura y se desgasta un uso por bloque; la equivocada no da bonus ni se desgasta.
- La base del mundo no se puede romper.

## Recetas

Las etiquetas `#planks` y `#logs` admiten cualquier madera. Las recetas con forma admiten el espejo horizontal y pueden ir en cualquier posición de la cuadrícula.

| Resultado        | Receta                                       | Cuadrícula |
| ---------------- | -------------------------------------------- | ---------- |
| 4 tablones       | 1 tronco (de su especie, incluida la jungla) | 2×2        |
| 4 palos          | 2 tablones, uno sobre otro                   | 2×2        |
| Banco de trabajo | 4 tablones en cuadrado                       | 2×2        |
| 4 antorchas      | carbón sobre palo                            | 2×2        |
| Pico             | 3 material arriba + 2 palos en vertical      | 3×3        |
| Hacha            | 2+1 de material y 2 palos                    | 3×3        |
| Pala             | 1 material y 2 palos                         | 3×3        |
| Espada           | 2 material y 1 palo                          | 3×3        |
| Horno            | 8 adoquines en anillo                        | 3×3        |
| Cofre            | 8 tablones en anillo                         | 3×3        |
| Cama             | 3 de lana sobre 3 tablones                   | 3×3        |
| 3 puertas        | 6 tablones en 2 columnas                     | 3×3        |
| Cuerda           | 2 hilos en horizontal                        | 2×2        |
| Cuerda reforzada | 2 cuerdas + 1 cobre                          | 2×2        |
| Farol portátil   | 4 cobre alrededor de 1 vidrio                | 3×3        |
| Brújula de veta  | 4 cobre alrededor de 1 fragmento de cuarzo   | 3×3        |

Material de herramientas: tablones (madera), adoquín (piedra), lingote de hierro (hierro, que se obtiene fundiendo mineral en el horno).

## Cobre y objetos de Tellura (0.3)

- La **veta de cobre** aparece solo en la capa de Raíces (se pica con pico de madera o mejor y suelta **cobre**).
- La **brújula de veta** muestra en el HUD la dirección y la distancia a la veta más cercana a 24 bloques.
- El **farol portátil** emite luz en la mano (`heldLight`), atrae a los espectros y sirve de guía en cuevas.
- Las **cuerdas** se colocan sobre un bloque firme (clic derecho): crean un anclaje por el que se desciende con seguridad. Se desgastan por descenso (20 usos la normal, 40 la reforzada) y se sueltan manteniendo Espacio + Mayús.
- La **cama** fija el punto de reaparición y permite dormir hasta el amanecer.
- El **Faro** se enciende con una lumita y guía la reaparición; sus comodidades (cama, horno, cofre, puerta y ≥ 4 luces) se comprueban y se guardan en el Diario.

## Capas profundas (0.4)

- **Raíces**: cobre, oro y bolsas de **piedra pálida**.
- **Mares Huecos**: **veta de lumita** (brilla débilmente), **arena umbría** y huecos de agua/lava.
- **Corazón**: **veta de telurita** (mina con pico de lumita), basalto hueco, diamante raro y magma.
- Las herramientas de **lumita** (nivel 4) y **telurita** (nivel 5) se fabrican con su material en la misma tabla que las anteriores.
- La veta de telurita se registra en el índice de vetas para Escuchar y la brújula.

## Pendiente

- Armadura, arcos y recetas que usen los materiales de criaturas (las ofrendas de guardián llegan en 0.5, ver `docs/HISTORIA.md`; los materiales de criaturas aún no tienen recetas en el código).

## Modo de pruebas

**G** activa un modo creativo de pruebas: rotura instantánea, bloques infinitos, sin desgaste y una barra rápida con bloques básicos. **B** solo acelera la rotura.
