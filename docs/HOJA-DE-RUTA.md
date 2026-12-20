# TELLURA — Hoja de ruta

Estado: ✅ hecho · 🟡 parcial · ⬜ pendiente. «Hecho» significa que compila y pasa pruebas; la verificación visual en navegador la confirma el autor.

| Fase | Contenido                     | Estado | Notas                                                                                                                                                                                               |
| ---- | ----------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Motor 3D y renderizado        | ✅     | Three.js, atlas procedural, cielo, niebla, nubes                                                                                                                                                    |
| 2    | Mundo voxel y chunks          | ✅     | Chunks 16×16×H (H = 128/192/256), carga por distancia, workers                                                                                                                                      |
| 3    | Generación procedural         | ✅     | Semilla, biomas, ríos/lagos, minerales, árboles; altura de mundo 128/192/256 elegible al crear                                                                                                      |
| 4    | Movimiento y físicas          | ✅     | AABB por ejes, natación, daño por caída (sin vida aún)                                                                                                                                              |
| 5    | Bloques e interacciones       | 🟡     | Romper/colocar con raycast; faltan drops, antorchas con luz verificada, fluidos dinámicos                                                                                                           |
| 6    | Inventario y fabricación      | ✅     | Inventario 36 casillas, fabricación 2×2 y 3×3, herramientas con niveles y durabilidad, drops al inventario. Pendiente: objetos en el suelo, horno y cofre usables (ver `docs/OBJETOS-Y-RECETAS.md`) |
| 7    | Supervivencia                 | ✅     | Vida, hambre, saturación, aire, muerte y reaparición, comida, horno y cofre usables. Pendiente: mochila al morir, carne (ver `docs/SUPERVIVENCIA-Y-GUARDADO.md`)                                    |
| 8    | Criaturas                     | ✅     | 4 pacíficas y 3 hostiles con IA, combate, botín, objetos sueltos, mochila al morir, carne y guardado (ver `docs/CRIATURAS.md`). Pendiente: partículas, cría, jefe                                   |
| 9    | Iluminación y ciclo día/noche | 🟡     | Motor de luz y ciclo hechos; Escuchar (Q) con vetas hasta 24 bloques y viñeta; falta aparición por luz                                                                                              |
| 10   | Sonido                        | 🟡     | Motor Web Audio procedural en `src/audio/`: pasos y bloques por material, criaturas, ambiente por capa, mezcla espacial y música reactiva escasa. Pendiente: sonido completo (0.6)                  |
| 11   | Guardado                      | ✅     | IndexedDB, varios mundos, guardado automático y manual, validación de datos. Pendiente: entidades, exportar/importar                                                                                |
| 12   | Optimización y pulido         | ⬜     |                                                                                                                                                                                                     |

## Escritorio

| Hito                                        | Estado | Notas                                                                                              |
| ------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------- |
| Tauri v2: contenedor y guardado en archivos | 🟡     | Compila, pasa pruebas y arranca; falta probarlo en un equipo real (ver `docs/ESCRITORIO-TAURI.md`) |
| Exportar/importar mundos web ⇄ escritorio   | ⬜     |                                                                                                    |
| Instaladores firmados y actualizaciones     | ⬜     |                                                                                                    |

## Hecho recientemente

- Fase 6 de 0.3: motor de audio Web Audio 100 % procedural (`src/audio/Synth.js`, `Mix.js`, `AudioEngine.js`), integrado en jugador, interacción, criaturas, Faro/cama/cuerda, Escuchar y eventos del bus; volumen y música reactiva en ajustes.
- Fase 5 de 0.3: Diario del Prospector (J), encargos deterministas, hitos y bestiario (`src/story/Journal.js`, `src/ui/JournalUI.js`).
- Fase 4 de 0.3: IA no obligatoria, Fanal y Cangrejo.
- Fase 3 de 0.3: Escuchar (Q) con vetas a ≤ 24 bloques, coste y viñeta.
- Fase 2 de 0.2: Faro, cama, cuerda con anclaje, cobre y tablones de jungla.
- Fase 1: bus de eventos, contador de días, estadísticas y Director.
- Altura de mundo variable (128, 192 por defecto, 256), con pantalla de creación de mundo (semilla, altura y modo del Latido) y capas verticales calculadas.
- Generador y umbrales de bioma medidos desde el nivel del mar; pruebas para los tres tamaños.

- Fase 6: inventario, recetas, herramientas con niveles y modo de pruebas (tecla G).
- Fases 7 y 11: supervivencia, horno y cofre, y guardado de mundos con validación de integridad.
- Fase 8: criaturas, combate, objetos sueltos y mochila al morir.
- Envoltorio de escritorio con Tauri v2 y guardado de mundos en archivos con escritura atómica.
- Limpieza de nombres de bloques propios (`veta_lumita`, `farol_de_cristal`, `banco_de_trabajo`...).
- Revisión documental completa (ver `docs/REVISION.md`): nombre de **Runa**, prehistoria/historia/futuros (`docs/CRONICA.md`), misiones y objetivos (`docs/MISIONES-Y-OBJETIVOS.md`), contrato de características y decisiones D1–D12 cerradas.

## Siguiente bloque de trabajo

1. **Fase 7 de 0.3 — pulido visual e identidad** (revisión del autor antes de cerrar 0.3; sin saltar a 1.0).
2. **Revisión y aprobación del autor** de las fases 0.2–0.3 antes de continuar.
3. **0.4 Las capas**: Lumita en Mares Huecos, Telurita, Pulso y Latido mayor, vetas con raíz, ruinas/Códice y guardianes según `docs/HOJA-DE-RUTA.md` y `docs/CARACTERISTICAS.md` §5.
4. **0.5 y 0.6** solo tras revisión: guardianes, final, sonido completo, accesibilidad y escritorio.
5. **Publicación y CI** (incluida la compilación/empaquetado en CI y Android si es viable) cuando el autor lo apruebe.

## Versiones del juego (propuesta)

Cada nombre es un criterio de cierre: la versión se da por terminada cuando su frase funciona de principio a fin. Las decisiones que la condicionan están en `docs/DECISIONES.md`.

| Versión | Nombre               | Contenido                                                                                                                                                            | Estado      |
| ------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 0.1     | **La primera noche** | Prototipo jugable                                                                                                                                                    | ✅          |
| 0.2     | **El Faro**          | Hecho: supervivencia, guardado, horno, objetos sueltos, Faro con reaparición y comodidades, cama, cuerda, Escuchar v1, primera noche guionizada y bus de eventos     | ✅          |
| 0.3     | **Los que laten**    | Hecho: IA no obligatoria, Fanal y Cangrejo, encuentros, Diario/hitos/bestiario, cobre, tablones de jungla y base de sonido procedural. Falta: pulido visual (Fase 7) | 🟡          |
| 0.4     | **Las capas**        | Lumita en Mares Huecos, Telurita y rocas profundas, Pulso por capa y Latido mayor, vetas con raíz, Faros como nodos, ruinas y Códice, Altar menor y Polvo de Veta    | ⬜          |
| 0.5     | **El Corazón**       | Tres guardianes, Altar del Latido, final, modo abierto y Yunque de vetas                                                                                             | ⬜          |
| 0.6     | **La escucha**       | Sonido completo, accesibilidad, dificultad, clima y luna, exportar mundos, modo foto, rendimiento con altura 256 y escritorio empaquetado                            | ⬜          |
| 1.0     | **Tellura**          | Pulido y lanzamiento                                                                                                                                                 | ⬜          |
| 1.1–1.4 | **Más Tellura**      | El Sueño, Otras Telluras, El Vacío y El Origen (ver `docs/EXPANSION.md`)                                                                                             | ⬜ diferido |

## Criterio de cierre de fase

Cada fase se cierra solo si: `npm test` pasa, `npm run build` compila sin errores, se revisa en navegador sin errores de consola, el rendimiento es estable y no se rompe nada de las fases anteriores.
