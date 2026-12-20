# TELLURA

Juego voxel 3D de exploración y supervivencia para navegador. Desciende por un mundo vivo lleno de vetas de cristal, construye tu Faro y despierta el Corazón.

> Estado: **prototipo jugable 0.1**. Mundo infinito por semilla, biomas, luz, física y construcción. Inventario, fabricación, supervivencia, criaturas y guardado de mundos ya funcionan; el sonido está en la hoja de ruta.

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

Necesita Rust 1.92+ y las librerías del sistema que indica [`docs/ESCRITORIO-TAURI.md`](docs/ESCRITORIO-TAURI.md). Los mundos se guardan como archivos en disco.

Al iniciar se abre la pantalla de **mundos**: la lista de partidas guardadas (se guardan solas en el navegador) y el formulario de **nuevo mundo**, con nombre, semilla (vacía = aleatoria), **altura** (128, **192** por defecto o 256) y modo del **Latido** (Explorador o Prospector). La URL admite `?seed=` y `?height=` para precargar el formulario. Desde la pausa puedes crear otro mundo.

## Controles

| Acción                              | Tecla                                |
| ----------------------------------- | ------------------------------------ |
| Mover / saltar / correr / agacharse | W A S D · Espacio · Shift · C        |
| Romper / colocar / copiar bloque    | Clic izq. · Clic der. · Clic central |
| Elegir casilla de la barra rápida   | Rueda o 1–9                          |
| Inventario y fabricación 2×2        | E                                    |
| Banco de trabajo, horno o cofre     | Clic der. sobre el bloque            |
| Comer                               | Clic der. con comida en la mano      |
| Atacar                              | Clic izq. sobre una criatura         |
| Criaturas hostiles sí/no            | H                                    |
| Modo creativo de pruebas            | G                                    |
| Volar (depuración)                  | F o doble Espacio                    |
| Cambiar hora                        | T                                    |
| Rotura rápida / normal              | B                                    |
| Volver a la superficie              | R                                    |
| Distancia de render                 | `-` / `=`                            |
| Panel de depuración                 | F3                                   |
| Pantalla completa                   | F11                                  |

## Documentación

- [`docs/DISENO.md`](docs/DISENO.md): identidad, mundo, mecánicas, criaturas, objetivos del jugador y alcance por versión.
- [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md): módulos, flujo de chunks, decisiones técnicas y cómo añadir bloques.
- [`docs/HISTORIA.md`](docs/HISTORIA.md), [`docs/EVENTOS.md`](docs/EVENTOS.md), [`docs/CARACTERISTICAS.md`](docs/CARACTERISTICAS.md), [`docs/DECISIONES.md`](docs/DECISIONES.md) y [`docs/EXPANSION.md`](docs/EXPANSION.md): historia, eventos, características, decisiones pendientes y expansión.
- [`docs/ESCRITORIO-TAURI.md`](docs/ESCRITORIO-TAURI.md): versión de escritorio, guardado en archivos, integridad y qué falta por probar.
- [`docs/CRIATURAS.md`](docs/CRIATURAS.md): criaturas, combate, objetos sueltos y mochila al morir.
- [`docs/SUPERVIVENCIA-Y-GUARDADO.md`](docs/SUPERVIVENCIA-Y-GUARDADO.md): vida, hambre, horno, cofre y guardado de mundos.
- [`docs/OBJETOS-Y-RECETAS.md`](docs/OBJETOS-Y-RECETAS.md): inventario, herramientas, reglas de recolección y recetas.
- [`docs/HOJA-DE-RUTA.md`](docs/HOJA-DE-RUTA.md): fases, estado y próximos pasos.
- [`PLAN.md`](PLAN.md): plan técnico original.

## Principios

Dependencias mínimas (solo Three.js y Vite), módulos pequeños, mundo determinista por semilla y sin recursos externos: texturas y sonido se generan por código.
