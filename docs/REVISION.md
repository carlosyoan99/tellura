# TELLURA — Revisión de documentación y discrepancias

> Revisión hecha sobre el estado del repositorio en el commit inicial
> `d6c80a3` (etiqueta `punto-restauracion-inicial`). Este documento registra
> **qué se revisó, qué no cuadraba y cómo quedó resuelto**. Las decisiones de
> diseño que estaban abiertas se cerraron en `docs/DECISIONES.md`; el canon
> narrativo ampliado está en `docs/CRONICA.md` y las misiones en
> `docs/MISIONES-Y-OBJETIVOS.md`.

## 1. Método

Se contrastaron entre sí todos los archivos de `docs/`, `README.md`, `PLAN.md`
y el código de `src/` y `src-tauri/` (valores reales de configuración, recetas,
persistencia, criaturas y pruebas). Los datos de diseño pendientes (marcados
como «0.x» o «pendiente») **no** son discrepancias: se mantienen y se marcan
como tales. Solo se corrigió lo que se contradecía o afirmaba como hecho algo
que no lo era.

## 2. Discrepancias corregidas

| #   | Tema                                        | Dónde decía A                                                                                        | Dónde decía B / realidad del código                                                                               | Resolución                                                                                  |
| --- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 1   | Nombre del jugador                          | `HISTORIA.md` habla solo de «un prospector»                                                          | No existía nombre en docs ni en código                                                                            | **Runa** como nombre canónico (`PLAYER_NAME` en `src/config.js`); ampliado en `CRONICA.md`. |
| 2   | Autoguardado                                | `SUPERVIVENCIA-Y-GUARDADO.md`: «cada 30 s»                                                           | `src/engine/Game.js` usaba 30 s locales; `src/config.js` exportaba `AUTOSAVE_SECONDS = 60` sin usarse             | `config.js` ahora exporta **30** y `Game.js` usa esa constante (fuente única).              |
| 3   | Inventario lleno al romper                  | `OBJETOS-Y-RECETAS.md`: «el objeto se pierde»                                                        | `CRIATURAS.md` y `Interaction.js`: **cae al suelo**; los objetos sueltos ya existen                               | Corregido `OBJETOS-Y-RECETAS.md`.                                                           |
| 4   | Objetos sueltos                             | `OBJETOS-Y-RECETAS.md`: «llegan con las criaturas y el guardado»                                     | Ya están implementados (`ItemEntity`, `EntityManager`, guardado y mochilas)                                       | Corregido `OBJETOS-Y-RECETAS.md`.                                                           |
| 5   | Mochila al morir                            | `DISENO.md`: «hoy se conserva el inventario; la mochila llega con los objetos sueltos»               | `CRIATURAS.md`, `SUPERVIVENCIA-Y-GUARDADO.md` y `Game.js`: la mochila ya está implementada                        | Corregido `DISENO.md`.                                                                      |
| 6   | Decisión D5 de guardado                     | `DISENO.md` la deja abierta («¿un solo mundo o varios?»)                                             | `DECISIONES.md` la da por cerrada (varios mundos con selector)                                                    | Corregido `DISENO.md` y cerradas D1–D12.                                                    |
| 7   | Tabla de versiones                          | `DISENO.md` §6 lista 0.1–1.0 con estados y contenido antiguos                                        | `HOJA-DE-RUTA.md` tiene la tabla actual (0.2/0.3 en curso, 1.1–1.4 diferidas)                                     | `DISENO.md` §6 alineado con `HOJA-DE-RUTA.md`.                                              |
| 8   | Gólem de musgo                              | `DISENO.md` §4.5 y `CRIATURAS.md` lo llaman «jefe de superficie»                                     | `HISTORIA.md`: es guardián de **Raíces** (umbral)                                                                 | Corregido en `DISENO.md`, `CRIATURAS.md` y `PLAN.md`.                                       |
| 9   | «Despertar el Corazón»                      | `DISENO.md` lo presenta como el objetivo final sin matiz                                             | `HISTORIA.md`: es la **creencia inicial**; el final la corrige («recuerda cómo latir»)                            | Matizado en `DISENO.md` y desarrollado en `CRONICA.md`.                                     |
| 10  | Persistencia de altura/semilla/latido       | `ARQUITECTURA.md`: «Persistencia (pendiente): guardar height, seed y latido»                         | `SUPERVIVENCIA-Y-GUARDADO.md` y `serialize.js`: ya se guardan y validan                                           | Corregido `ARQUITECTURA.md`.                                                                |
| 11  | Pruebas de guardado                         | `ARQUITECTURA.md`: «Pendiente: pruebas de guardado/restauración»                                     | Existen `persistence.test.mjs` y `tauri-storage.test.mjs`                                                         | Corregido `ARQUITECTURA.md`.                                                                |
| 12  | Pruebas en `PLAN.md`                        | `scripts/tests.mjs`                                                                                  | Carpeta real `scripts/*.test.mjs`                                                                                 | Corregido `PLAN.md`.                                                                        |
| 13  | Agua que fluye                              | `DISENO.md` §4.2: «el agua fluye» como comportamiento actual                                         | No hay simulación de flujo en `src/` (solo agua estática + animación)                                             | `DISENO.md` lo marca como pendiente.                                                        |
| 14  | Biomas                                      | `DISENO.md` enumera 11 biomas                                                                        | `src/world/biomes.js` define 13 (faltan Playa y Río)                                                              | Lista actualizada en `DISENO.md`.                                                           |
| 15  | Decisiones abiertas vs usadas               | `DECISIONES.md` deja D1–D12 «pendientes»                                                             | `HISTORIA.md`, `CARACTERISTICAS.md`, `HOJA-DE-RUTA.md` y `EXPANSION.md` ya usan las recomendaciones como cerradas | Todas cerradas en `DECISIONES.md`; notas de cabecera actualizadas.                          |
| 16  | Materiales de criaturas                     | `CRIATURAS.md`: «aún sin recetas»                                                                    | `HISTORIA.md`: ofrendas de guardián (0.5)                                                                         | `CRIATURAS.md` actualizado; se mantiene que aún no hay recetas en código.                   |
| 17  | Mochila y Duro                              | `CRIATURAS.md`: «no caduca»                                                                          | `DECISIONES.md` D4: caduca a los 3 días **solo en Duro**                                                          | Matizado como pendiente de dificultades (0.6).                                              |
| 18  | Estado del proyecto en README               | «prototipo jugable 0.1» con funciones de 0.2/0.3/11                                                  | `HOJA-DE-RUTA.md`: 0.2 y 0.3 en curso                                                                             | README actualizado al estado real.                                                          |
| 19  | Documentación enlazada                      | README no enlazaba crónica, misiones ni revisión                                                     | Documentos nuevos creados                                                                                         | Enlaces añadidos en README y `DISENO.md` §9.                                                |
| 20  | Requisitos Tauri en Arch / error de binario | `ESCRITORIO-TAURI.md` solo lista paquetes Debian/Ubuntu                                              | Entorno actual Arch; faltaba `webkit2gtk-4.1` y el binario nativo del CLI                                         | Añadidos requisitos Arch y solución de problemas en `ESCRITORIO-TAURI.md` y README.         |
| 21  | Conteo de pruebas en Tauri                  | `ESCRITORIO-TAURI.md` cita un número fijo («67 pruebas»/«9 de Rust»)                                 | El número cambia con el desarrollo                                                                                | Se describe la suite sin fijar un número frágil.                                            |
| 22  | Tabla de módulos                            | `ARQUITECTURA.md` tenía filas de tabla partidas/desordenadas y `entities/` fuera de la primera tabla | —                                                                                                                 | Tabla reorganizada y `audio/` marcado como previsto.                                        |
| 23  | `PLAN.md` como plan vigente                 | Se lee como si fuera el estado actual                                                                | La referencia vigente es README + `docs/`                                                                         | Marcado como plan técnico original/histórico.                                               |

## 3. Coherencia verificada (sin cambios necesarios)

- Altura del mundo 128/192/256 y `SEA_LEVEL = WORLD_HEIGHT - 66` coinciden con `config.js`, `DISENO.md` y `ARQUITECTURA.md`.
- Recetas, durabilidades, daños y niveles de `OBJETOS-Y-RECETAS.md`/`CRIATURAS.md` coinciden con `crafting/recipes.js`, `ItemRegistry.js` y `EntityTypes.js`.
- Tiempo de fundición (10 s), capacidades de criatura (14/10/14) y aparición coinciden con `Containers.js` y `EntityTypes.js`.
- El formato de guardado de `ESCRITORIO-TAURI.md` coincide con `src/persistence/binary.js` y `src-tauri/src/store.rs`.
- `EXPANSION.md` mantiene la regla D1: dimensiones solo como expansión posterior a 1.0.

## 4. Decisiones de diseño adoptadas en esta revisión

Se cerraron todas las decisiones D1–D12 con la recomendación que ya figuraba en
`docs/DECISIONES.md` (ver detalle allí). Además:

- **Nombre de la protagonista:** Runa.
- **Canon narrativo:** prehistoria, campaña y futuros en `docs/CRONICA.md`.
- **Misiones y objetivos:** campaña, encuentros, Diario y persistencia en
  `docs/MISIONES-Y-OBJETIVOS.md`.
- **Características obligatorias:** contrato de diseño en `docs/CARACTERISTICAS.md` §0.

## 5. Cómo volver al punto de restauración

El estado anterior a esta revisión está guardado en Git:

```bash
git log --oneline --decorate        # ver commits
git switch --detach punto-restauracion-inicial   # inspeccionar el estado inicial
git switch main                     # volver a la versión revisada
```

Para descartar cambios no guardados: `git restore .` (o `git checkout -- .`).
Para volver a escribir el estado inicial encima de `main`:
`git reset --hard punto-restauracion-inicial` (usar solo si se quiere descartar
la revisión).
