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

Cada material tiene pico, hacha, pala y espada. El daño en combate está en `docs/CRIATURAS.md`. Lumita (nivel 4) y Telurita (nivel 5) llegarán con las capas profundas.

**Reglas de recolección**

- Los bloques de piedra y minerales exigen al menos un pico para soltar su objeto. Con la mano se tarda mucho más y no sueltan nada.
- Nivel mínimo: carbón 1, mineral de hierro 2, oro, diamante, esmeralda y veta de lumita 3.
- La herramienta adecuada acelera la rotura y se desgasta un uso por bloque; la equivocada no da bonus ni se desgasta.
- La base del mundo no se puede romper.

## Recetas

Las etiquetas `#planks` y `#logs` admiten cualquier madera. Las recetas con forma admiten el espejo horizontal y pueden ir en cualquier posición de la cuadrícula.

| Resultado        | Receta                                                                      | Cuadrícula |
| ---------------- | --------------------------------------------------------------------------- | ---------- |
| 4 tablones       | 1 tronco (de su especie; la jungla da roble de forma provisional hasta 0.3) | 2×2        |
| 4 palos          | 2 tablones, uno sobre otro                                                  | 2×2        |
| Banco de trabajo | 4 tablones en cuadrado                                                      | 2×2        |
| 4 antorchas      | carbón sobre palo                                                           | 2×2        |
| Pico             | 3 material arriba + 2 palos en vertical                                     | 3×3        |
| Hacha            | 2+1 de material y 2 palos                                                   | 3×3        |
| Pala             | 1 material y 2 palos                                                        | 3×3        |
| Espada           | 2 material y 1 palo                                                         | 3×3        |
| Horno            | 8 adoquines en anillo                                                       | 3×3        |
| Cofre            | 8 tablones en anillo                                                        | 3×3        |

Material de herramientas: tablones (madera), adoquín (piedra), lingote de hierro (hierro, que se obtiene fundiendo mineral en el horno).

## Pendiente

- Armadura, arcos y recetas que usen los materiales de criaturas (las ofrendas de guardián llegan en 0.5, ver `docs/HISTORIA.md`; los materiales de criaturas aún no tienen recetas en el código).
- Lumita y Telurita como materiales de herramienta (capas profundas).
- Cobre como mineral en Raíces con uso real: brújula de veta, farol portátil y cuerda reforzada (D9, 0.3).
- Tablones propios de jungla (0.3).

## Modo de pruebas

**G** activa un modo creativo de pruebas: rotura instantánea, bloques infinitos, sin desgaste y una barra rápida con bloques básicos. **B** solo acelera la rotura.
