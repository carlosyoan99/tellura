# TELLURA — Decisiones de diseño

> Estado: **D1–D12 cerradas** en la revisión documental (ver `docs/REVISION.md`).
> Se adoptó la recomendación que ya figuraba en cada decisión. Los números son
> puntos de partida: se afinan jugando sin cambiar la decisión. Cualquier
> cambio posterior debe quedar registrado aquí y en el control de versiones.

| #       | Decisión                       | Resolución adoptada                                                                                                                                       | Versión |
| ------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| **D1**  | Cuándo llegan las dimensiones  | **Expansión posterior a la 1.0** (1.1–1.4). El juego base solo siembra los ganchos de `docs/HISTORIA.md` §6.                                              | 1.1–1.4 |
| **D2**  | Guardianes                     | **Combatir, rendirse, hablar y quedarse.** No mueren; al agotarse se rinden, entregan su Semilla y quedan consultables.                                   | 0.5     |
| **D3**  | El Latido                      | **Dos escalas:** Pulso continuo por capa (90/60/45/30 s) y **Latido mayor** cada 3 días (rebrote y criaturas agitadas).                                   | 0.4     |
| **D4**  | Mochila al morir               | **No caduca** en Calma y Prospector; **caduca a los 3 días solo en dificultad Duro**.                                                                     | 0.6     |
| **D5**  | Coste de Escuchar              | Valores iniciales: **15 s máx., 5 s de pausa, velocidad ×0,5, hambre ×2**; no se pica ni ataca mientras se escucha.                                       | 0.2/0.3 |
| **D6**  | IA hostil                      | **Ajustarla:** espora curiosa (≤ 8 bloques o atacas), tejedor patrullero (≤ 10), espectro atraído por la luz del jugador. Siempre hay salida no violenta. | 0.3     |
| **D7**  | Polvo de Veta                  | **Moneda blanda canjeable** en altares para cosméticos, comodidades y mejoras de brújula; nunca vende salto de capas.                                     | 0.4     |
| **D8**  | Recompensa del Códice completo | **Receta del Yunque de vetas**; la brújula se mejora aparte con Polvo de Veta.                                                                            | 0.4/0.5 |
| **D9**  | Cobre                          | **Añadirlo con uso real:** brújula de veta, farol portátil y cuerda reforzada.                                                                            | 0.3     |
| **D10** | Estaciones del año             | **Descartadas** (fuera de alcance e identidad).                                                                                                           | —       |
| **D11** | Dificultad general             | **Calma / Prospector / Duro / Personalizada**, independiente del modo de Latido (Explorador / Prospector).                                                | 0.6     |
| **D12** | Exportar e importar mundos     | Archivo `.tellura`; aprovecha el guardado en archivos de escritorio.                                                                                      | 0.6     |

## Decisiones ya cerradas (anteriores)

- **Altura del mundo** elegible: 128, 192 (por defecto) o 256.
- **Latido:** dos modos, Explorador y Prospector.
- **Guardado:** varios mundos con selector; el `height`, `seed` y `latido` se guardan con cada mundo.
- **Escritorio:** Tauri v2 con guardado en archivos y escritura atómica.
- **Nombres de bloques** propios de Tellura (`basalto_hueco`, `arena_umbria`, `piedra_palida`, `veta_lumita`, `farol_de_cristal`, `banco_de_trabajo`...).
- **Assets con licencia clara:** se prioriza arte procedural (texturas/iconos/audio por código); se permiten assets externos con licencia compatible y registro en `CREDITS.md`, manteniendo identidad propia.

## Decisiones narrativas derivadas de la revisión

- **Nombre de la protagonista:** **Runa** (`PLAYER_NAME` en `src/config.js`); su origen sigue deliberadamente abierto.
- **Canon ampliado:** prehistoria, campaña y futuros condicionados por decisiones en `docs/CRONICA.md`.
- **Misiones y objetivos:** campaña, encuentros, Diario e hitos en `docs/MISIONES-Y-OBJETIVOS.md`.
- **Regla de entrada de mecánicas:** si no refuerza «escuchar y reparar», no entra (`docs/CARACTERISTICAS.md` §0).

## Reglas para cambiar una decisión

1. Proponer el cambio en este archivo indicando la decisión afectada.
2. Actualizar todos los documentos que la citen (`HISTORIA`, `DISENO`, `CARACTERISTICAS`, `EVENTOS`, `MISIONES-Y-OBJETIVOS`, `HOJA-DE-RUTA`).
3. Registrar el cambio en Git; el estado inmediatamente anterior queda en el historial.

## D13 - Persistencia de entidades (0.8)

- Se guardan mobs y objetos sueltos cercanos al jugador (radio ~16 chunks alrededor de Runa) al serializar.
- Al cargar, las entidades guardadas se restauran; las lejanas no persisten.
- **Motivo:** limitar tamaño de guardado y coste de simulación/restauración.
- **Pendiente de evaluar:** persistencia por chunk o radio configurable si el juego lo necesita.
