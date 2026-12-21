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

| Hito                                        | Estado | Notas                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tauri v2: contenedor y guardado en archivos | 🟡     | Compila, pasa pruebas y arranca. **Salida de juego** implementada en desktop (guarda + `exit_app`), con fallback a menú en web; falta prueba manual real. Guardado/carga Tauri actual: paquete completo en memoria/IPC (sin streaming por chunk ni compresión; límites en `store.rs`). Ver `docs/ESCRITORIO-TAURI.md`.                                            |
| Exportar/importar mundos web ⇄ escritorio   | ⬜     | Sin implementar (IndexedDB web no migra sola a archivos Tauri).                                                                                                                                                                                                                                                                                                   |
| Instaladores firmados y actualizaciones     | ⬜     | Workflow de release (`.github/workflows/release.yml`, tag `v*`/manual, `tauri-action`) existe para Linux/Windows/macOS; ejecuta tests y publica release **draft** con notas placeholder. Faltan firma/notarización, secretos de updater, changelog real y verificación de artefactos. Android pendiente (TODO comentado: init Tauri Android, SDK/NDK/JDK, firma). |

## Hecho recientemente

### 0.4 Las capas ✅

- **Fase 1:** generación de **lumita** en Mares Huecos, **telurita** y rocas profundas por capa (`basalto_hueco` en Corazón, `arena_umbria` en Mares Huecos, `piedra_palida` en Raíces), y herramientas de **lumita** (nivel 4) y **telurita** (nivel 5).
- **Fase 2 (Pulso y Latido mayor):** `src/gameplay/pulse.js` con fase pura por capa (90/60/45/30 s) y ventana de 4 s; indicador en el HUD, evento `pulso`, bandera `pulso_visto`, bonus de +25 % de velocidad y 20 % de objeto extra dentro de la ventana. Latido mayor cada 3 días (`lastLatidoDay`, `latidoUntil`): aviso/duración según modo (Explorador 120 s, Prospector 60 s), criaturas de cueva agitadas (más cupo; en Prospector más agresivas) y encargos diarios/semanales dobles mientras dura.
- **Fase 3 (Vetas con raíz):** la lumita de Mares Huecos nace en vetas con forma determinista por celda global de 12³ (`src/gameplay/veins.js`), con raíz en el bloque más bajo; las formas pueden cruzar chunks. El HUD muestra la salud de la veta apuntada, romper la raíz la mata y el Latido mayor hace rebrotar hasta el 80 % las vetas vivas dañadas (`story.veins`, aditivo).
- **Fase D (Faros nodo/viaje):** los Faros encendidos acumulan pulso con el tiempo (`story.faros[].pulso`, aditivo), a ≤ 50 bloques el Pulso resuena más en el HUD y el Latido mayor regenera las vetas heridas al 100 %; viaje rápido con **Tab** mantenido junto a un Faro encendido hacia otro Faro encendido (`src/gameplay/faros.js`, `src/engine/Game.js`).
- **Fase E (Ruinas y Códice):** 5 ruinas deterministas por semilla (`src/gameplay/ruins.js`) estampadas en el mundo, lectura al acercarse con brújula que vibra, fragmentos en el Diario/Códice, `decisions.ruinsRead/codice` y hito `codice_completo` que desbloquea la receta del Yunque de vetas. La ruina 5 lleva un símbolo distinto (gancho de expansión).
- **Fase F (Altar menor y Polvo de Veta):** bloques `altar_menor`/`altar_mayor`, receta de altar menor, canje de Polvo de Veta por recompensas blandas (mejora de brújula/cosméticos) con evento `altar_canje`; nunca otorga saltos de capa. Colocar/usar altar activa `flags.altar_menor` para el encargo de ofrenda.

### 0.5 Los guardianes ✅

- **Fase 1 (contrato/datos):** guardianes (`golem_de_musgo`, `tejedora_madre`, `coloso_de_cuarzo`), Semillas de Vena I–III, altares de guardián y Altar del Latido, estado de guardianes en `story.guardians` (invocado/rendido/invocaciones/seedGiven) y `story.seedsPlaced` (aditivo y saneado).
- **Fase 2 (guardianes):** invocación por ofrenda en altar de guardián, combate real, rendición a 0 de vida (no mueren, no atacan rendidos), entrega única de Semilla por mundo, frases de primera vez/re-invocación, guardián rendido persiste.
- **Fase 3 (final/modo abierto):** colocar 3 Semillas en el Altar del Latido dispara el final canónico (silencio narrativo, cielo cálido/violeta permanente, línea final), `flags.ending` y epílogo en la Crónica de Runa del Diario.
- **Fase 4 (Yunque de vetas):** bloque/receta de Yunque de vetas, reparación de herramientas gastando Polvo de Veta, desbloqueo narrativo por Códice completo.
- **Fase 5 (cámaras/estructuras):** cámaras deterministas de guardianes y cámara del Altar del Latido integradas en la generación del mundo.

### 0.7 La forma (en curso)

- Menú por pestañas (Mundos, Crear mundo, Configuración, Ayuda, Acerca de) y pulido de HUD.
- **Pase gráfico (iluminación, nubes y criaturas):**
  - **Iluminación:** el `Mesher` emite normales por cara (`aNormal`, transferidas desde el worker); los chunks reciben sol/luna direccionales, luz de bloque más cálida según intensidad, ambiente nocturno azulado, niebla teñida hacia el sol y destello especular en el agua. `atmosphere.js` (paleta, amanecer/atardecer, estado del cielo) y el nuevo `Sky.js` añaden domo con dispersión crepuscular y cinturón de Venus, sol/luna procedurales con halo y desvanecimiento, estrellas con temperatura de color y parpadeo; `cloudNoise.js` genera la textura de ruido tileable determinista.
  - **Nubes:** shader en dos capas (cúmulos con volumen base+puff-erosión y jirones altos) con auto-sombra hacia el sol, borde plateado, paleta dinámica día/crepúsculo/noche, deriva y fundido con el horizonte; pruebas puras en `scripts/atmosphere.test.mjs`.
  - **Criaturas:** modelos más expresivos (cabezas con pivote, orejas, colmillos, cristales, caparazones, patas con casco/pie, ojos con brillo); `EntityRenderer` fusiona por grupo animado y usa un `ShaderMaterial` compartido por criatura con sol/luna, luz de bloque/portátil, rim light, emisivos pulsantes, golpe, niebla coherente y sombra de contacto desplazada; animaciones nuevas de pastoreo/mirada, ataque (`attackAnim` en `Mob`), aleteo y aterrizaje; pruebas en `scripts/entities.test.mjs` y `scripts/world.test.mjs`.
- Penumbra peligrosa por capas y luz en mano (antorcha/farol) que ilumina alrededor y protege.
- Colocación con soporte sólido para antorchas y decoraciones (`src/gameplay/placement.js`), y ambiente procedural que varía por bioma, cueva y tensión.
- Regresión de luz con varias fuentes/chunks (`scripts/light.test.mjs`) y curva de luz de bloque más suave para evitar huecos oscuros.
- Eventos raros deterministas por semilla y día (estrella fugaz, susurros de raíces, fuegos fatuos y eco del Corazón) con enfriamiento y prueba en `scripts/story.test.mjs`.
- Partículas procedurales al romper/colocar bloques y golpear criaturas.
- **Base de mundo vivo/arte (0.7):** flujo de agua corregido; paleta procedural más viva y tinte de luz cálido manteniendo cielo intacto; más vegetación; cuevas con musgo/hongos/charcos/roca; variantes de escala de fauna y fauna marina/cueva base (pez_brillo, caracol_musgo, medusa_bruma, salamandra_luma); sitios/hitos de historias paralelas integrados. Pendiente: pase visual fuerte Dungeons/Legends en props/texturas/UI, más especies/variantes y comportamiento marino real, biomas de cueva más distintivos (cristal/fúngico/luminoso), verificación manual.
- **Rendimiento estructural (base):** greedy meshing en el mesher (fusión de caras), luz con cola acotada/presupuestada (`enqueueLight`/`drainLightQueue`, presupuesto por frame/bordes) y LOD de animación para entidades lejanas. Cálculo local de luz en worker de chunks y propagación de bordes optimizada.

### 0.2–0.3 (cerradas salvo pulido visual)

- Fase 6 de 0.3: motor de audio Web Audio 100 % procedural (`src/audio/Synth.js`, `Mix.js`, `AudioEngine.js`), integrado en jugador, interacción, criaturas, Faro/cama/cuerda, Escuchar y eventos del bus; volumen y música reactiva en ajustes.
- Fase 5 de 0.3: Diario del Prospector (J), encargos deterministas, hitos y bestiario (`src/story/Journal.js`, `src/ui/JournalUI.js`).
- Fase 4 de 0.3: IA no obligatoria, Fanal y Cangrejo.
- Fase 3 de 0.3: Escuchar (Q) con vetas a ≤ 24 bloques, coste y viñeta.
- Fase 2 de 0.2: Faro, cama, cuerda con anclaje, cobre y tablones de jungla.
- Fase 1: bus de eventos, contador de días, estadísticas y Director.
- Altura de mundo variable (128, 192 por defecto, 256), con pantalla de creación de mundo (semilla, altura y modo del Latido) y capas verticales calculadas.
- Generador y umbrales de bioma medidos desde el nivel del mar; pruebas para los tres tamaños.

### Fases base

- Fase 6: inventario, recetas, herramientas con niveles y modo de pruebas (tecla G).
- Fases 7 y 11: supervivencia, horno y cofre, y guardado de mundos con validación de integridad.
- Fase 8: criaturas, combate, objetos sueltos y mochila al morir.
- Envoltorio de escritorio con Tauri v2 y guardado de mundos en archivos con escritura atómica.
- Limpieza de nombres de bloques propios (`veta_lumita`, `farol_de_cristal`, `banco_de_trabajo`...).
- Revisión documental completa (ver `docs/REVISION.md`): nombre de **Runa**, prehistoria/historia y futuros (`docs/CRONICA.md`), misiones y objetivos (`docs/MISIONES-Y-OBJETIVOS.md`), contrato de características y decisiones D1–D12 cerradas.

## Siguiente bloque de trabajo

1. **0.7 La forma (en curso)**: pulido visual/juice e identidad (menú/HUD, feedback, animaciones, audio legible) sin romper guardados ni el contrato.
2. **Revisión y aprobación del autor** de 0.2–0.3/0.7 antes de cerrar versión o saltar de bloque.
3. **0.8 El oficio**: rendimiento, robustez y seguridad (validación defensiva, menos basura en hot paths, pruebas de regresión, revisión Tauri/CSP/permisos).
4. **0.9 El camino**: cerrar huecos de juego (partículas/feedback, encuentros con mecánica real, accesibilidad, exportar/importar).
5. **0.10 La puerta**: GitHub + CI por bump de versión (desktop y Android si Tauri/SDK lo permite), sin builds locales. Estado real: CI de tests activa; release desktop existe (`.github/workflows/release.yml`, draft, sin firma/updater/notas finales); Android solo planteado (TODO).
6. **0.4–0.6 y 1.0** solo después de revisión/aprobación del autor; **no saltar a 1.0**.

## Ruta a 1.0 (identidad propia, no-clon)

Objetivo: completar Tellura como juego propio (sin clonar bucles/UI de otros), manteniendo contrato §0 (Runa, diegético, sin minimapa/marcadores, sin combate obligatorio, cielo intacto).

1. **Onboarding + objetivos diegéticos**
   - **Base hecha:** primera noche guionizada, Diario (encargos/hitos/bestiario), pistas de HUD/controles, eventos del Director y estado de historia persistente.
   - **Falta:** flujo de onboarding diegético y cohesivo para los primeros minutos (sin tutorial de UI), cadena de objetivos en mundo/Diario que oriente sin waypoints y conexión clara entre encargos, hitos y progresión narrativa.
2. **Cuevas/biomas/fauna con mecánica propia**
   - **Base hecha:** biomas de superficie, cuevas con musgo/hongos/charcos/roca, vetas por capa (lumita/cobre/telurita), fauna base de cueva/mar (caracol_musgo, pez_brillo, medusa_bruma, salamandra_luma) y guardianes invocados.
   - **Falta:** biomas de cueva distintivos (cristal/fúngico/luminoso) con identidad mecánica, comportamiento/roles de fauna propios por bioma (incl. marino real) y riesgos/recursos/recompensas que hagan única cada capa.
3. **Pase visual fuerte Dungeons/Legends (cielo igual)**
   - **Base hecha:** pase 0.7 de iluminación/atmósfera/cielo-nubes, materiales y criaturas más expresivos, partículas base y paleta procedural viva.
   - **Falta:** pase visual fuerte y coherente estilo Dungeons/Legends en props/texturas/UI/modelos (manteniendo cielo y lectura intactos), mejor silueta/materialidad y feedback visual de identidad.
4. **Historias paralelas como encuentros de mundo**
   - **Base hecha:** sitios/hitos de historias paralelas (`storySites`), encuentros del Director jugables (Trufo/Zorro guía/Fanal) con progreso/recompensa y registro en Diario.
   - **Falta:** convertir historias paralelas en encuentros de mundo con lugar/estado/mecánica propia (no solo texto/hito), señalización diegética, variantes y recompensas conectadas al mundo.
5. **Balance + rendimiento + QA manual**
   - **Base hecha:** `npm test`/Prettier, validación defensiva de guardado, CI de tests/prettier, optimizaciones parciales de luz/mesher y checklist manual de cierre alpha en `docs/VERIFICACION-MANUAL.md`.
   - **Falta:** balance de combate/supervivencia/economía, medición real de FPS/tirones (navegador/Tauri), ejecutar QA manual guiado de 0.4–0.7/guardados/regresiones y cerrar evidencia del checklist alpha (flujo canónico, guardado/export/import, agua en bordes de chunk, RD alto, Tauri salir, créditos).

## Faltantes / implementado a medias (auditoría rápida)

- **0.3 visual (Fase 7):** partículas de rotura/colocación/golpe y pulido de iluminación/nubes/criaturas hechos; falta sacudida opcional de cámara (con reduced-motion), feedback de comer/daño y más identidad visual en juego.
- **Luz/rendimiento:** cálculo local en worker (`computeLocalLight`), propagación por cola acotada/presupuestada y greedy meshing implementado; LOD de animación para entidades lejanas. Queda medir FPS/tirones reales en navegador/Tauri.
- **Sonido:** base procedural hecha (0.3); falta mezcla fina por bioma/profundidad, más variantes, subtítulos/accesibilidad y ajustes avanzados (0.6/0.9).
- **Encuentros del Director:** base jugable implementada (Trufo/Zorro guía/Fanal con progreso y recompensa); falta pulir variantes y señalización.
- **Mundo vivo:** partículas base y clima/luna ya existen; fluidos básicos con flujo de agua corregido. Falta: cría/reproducción, fluidos dinámicos completos y más sistemas vivos.
- **Accesibilidad (0.6):** base hecha (escala UI, subtítulos de toasts + eventos de audio, paletas en canvas+HUD, movimiento reducido/fotosensible, remapeo visual para acciones principales Q/J/E/F2/F3/F11/G/F/H/B/R/T). Falta: revisión con lector de pantalla y verificación manual real.
- **Guardado/plataforma:** exportar/importar mundo `.tellura` (JSON) implementado (base, validación mínima); CI de tests/prettier añadida (`.github/workflows/ci.yml`); Android no configurado (controles táctiles mínimos para evaluación).
- **Clima (0.6):** lluvia/nieve/niebla deterministas con partículas, niebla y audio; acumulación de nieve en superficie (local, limitada) y relámpago suave desactivado en modo fotosensible/reduced-motion.
- **Persistencia de entidades (decisión):** se guardan mobs/ítems cercanos al jugador (radio ~16 chunks) para rendimiento; entidades lejanas no persisten. Re-evaluar si se amplía radio o se añade persistencia por chunk.
- **Arte/biomas (0.7):** base hecha (flujo de agua corregido, paleta procedural más viva, tinte de luz cálido manteniendo cielo intacto, más vegetación, cuevas con musgo/hongos/charcos/roca, variantes de escala de fauna, fauna marina/cueva base: pez_brillo, caracol_musgo, medusa_bruma, salamandra_luma). Falta: pase visual fuerte estilo Dungeons/Legends en props/texturas/UI, más especies/variantes visuales y comportamiento marino real, biomas de cueva más distintivos (cristal/fúngico/luminoso).
- **Historias paralelas:** base hecha (sitios/hitos y disparadores fieles integrados al Diario). Falta: pulido narrativo/visual y verificación manual en partida.
- **Calidad:** faltan pruebas de rendimiento/humos manuales guiados y verificación real en navegador/Tauri por el autor (incluye 0.4/0.5). El gate manual de alpha está en `docs/VERIFICACION-MANUAL.md` (§ "Cierre alpha").

## Versiones del juego (propuesta)

Cada nombre es un criterio de cierre: la versión se da por terminada cuando su frase funciona de principio a fin. Las decisiones que la condicionan están en `docs/DECISIONES.md`.

| Versión | Nombre               | Contenido                                                                                                                                                                                                                                                                                                                                | Estado      |
| ------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 0.1     | **La primera noche** | Prototipo jugable                                                                                                                                                                                                                                                                                                                        | ✅          |
| 0.2     | **El Faro**          | Hecho: supervivencia, guardado, horno, objetos sueltos, Faro con reaparición y comodidades, cama, cuerda, Escuchar v1, primera noche guionizada y bus de eventos                                                                                                                                                                         | ✅          |
| 0.3     | **Los que laten**    | Hecho: IA no obligatoria, Fanal y Cangrejo, encuentros, Diario/hitos/bestiario, cobre, tablones de jungla y base de sonido procedural. Falta: pulido visual (Fase 7)                                                                                                                                                                     | 🟡          |
| 0.4     | **Las capas**        | Lumita/telurita/rocas profundas, Pulso/Latido mayor, vetas con raíz, Faros nodo/viaje, ruinas/Códice, Altar menor y canje de Polvo de Veta                                                                                                                                                                                               | ✅          |
| 0.5     | **El Corazón**       | Tres guardianes, Semillas de Vena, Altar del Latido, final/modo abierto, Crónica y Yunque de vetas                                                                                                                                                                                                                                       | ✅          |
| 0.6     | **La escucha**       | Base: audio procedural, clima (lluvia/nieve/niebla) + fase lunar, subtítulos/accesibilidad base, exportar/importar mundo, modo foto. Falta: pulido audio por bioma/profundidad, remapeo UI completo, empaquetado/altura 256                                                                                                              | 🟡          |
| 0.7     | **La forma**         | Pulido visual/juice e identidad: menú/HUD, feedback de daño y vida baja, animaciones UI, sonido/ambiente más legible, ajustes saneados y limpieza menor de rendimiento                                                                                                                                                                   | 🟡          |
| 0.8     | **El oficio**        | Rendimiento y robustez: presupuestos FPS/chunks, menos asignaciones en bucles calientes, validación defensiva, pruebas de regresión y revisión de seguridad web/Tauri                                                                                                                                                                    | ⬜          |
| 0.9     | **El camino**        | Huecos de juego: partículas/feedback de bloques, encuentros con mecánica real, opciones de accesibilidad, exportar/importar y verificación manual guiada                                                                                                                                                                                 | ⬜          |
| 0.10    | **La puerta**        | Publicación: repo GitHub, CI de tests (base hecha), workflow de release desktop (`.github/workflows/release.yml`, draft, sin firma/updater) y evaluación/soporte Android en Tauri v2 sin builds locales. Tauri real: salida de juego implementada pero sin QA manual en equipo real; carga/guardado por paquete completo en memoria/IPC. | 🟡          |
| 1.0     | **Tellura**          | Pulido final y lanzamiento (solo tras revisión/aprobación del autor)                                                                                                                                                                                                                                                                     | ⬜          |
| 1.1–1.4 | **Más Tellura**      | El Sueño, Otras Telluras, El Vacío y El Origen (ver `docs/EXPANSION.md`); hooks/ganchos preparados, sin implementación                                                                                                                                                                                                                   | ⬜ diferido |

## Criterio de cierre de fase

Cada fase se cierra solo si: `npm test` y `npm run prettier:check` pasan (agente), la revisión en navegador/Tauri la confirma el autor, el rendimiento es estable y no se rompe nada de las fases anteriores. **`npm run build` lo ejecuta el autor** cuando corresponde; el agente no compila ni empaqueta salvo petición explícita.

## Checklist de cierre alpha (manual, real)

Gate de QA manual (detalle operativo en `docs/VERIFICACION-MANUAL.md`, sección "Cierre alpha"). No se marca como cerrado sin evidencia real en navegador/Tauri.

- [ ] **Flujo canónico completo:** Acto 0 → Acto I/II/III (ruinas, ofrendas, guardianes rendidos, Semillas I-III) → Altar del Latido → final/modo abierto + Crónica; sin bloqueos ni estado roto.
- [ ] **Guardado / exportar / importar:** guardar/cargar conserva mundo+inventario+historia+ajustes; exportar `.tellura` e importar restaura equivalente; mundo antiguo abre sin perder campos.
- [ ] **Agua en bordes de chunk:** sin huecos visuales/fugas al cruzar límites; colocar/quitar/verter cerca de borde remalla vecinos; guardar/recargar conserva líquidos.
- [ ] **Rendimiento RD alto:** RD 6 estable; RD 10 (alto) usable en máquina objetivo (sin tirones graves al generar chunks, sin degradación en 30+ min); anotar FPS/plataforma.
- [ ] **Tauri botón Salir del juego:** en desktop guarda y cierra limpiamente; en web vuelve al menú sin error.
- [ ] **Acceso a créditos:** pestaña/panel de créditos accesible y legible desde menú (y pausa/creación cuando aplica).

## Decisiones técnicas abiertas (auditoría externa)

- **Rendimiento de luz/chunks (perf estructural):** base hecha en 0.7 (greedy meshing, cola de luz acotada/presupuestada, cálculo local en worker, LOD de animación de entidades lejanas). Queda medir FPS/tirones en navegador/Tauri real y decidir si hace falta más (oclusión, LOD geométrico, sombras dinámicas). **QA manual/perfilado real: pendiente.**
- **Oclusión, LOD geométrico y sombras dinámicas:** no implementados. Decidir si se descartan por identidad/rendimiento o se planifican si el autor ve FPS bajos.
- **Android/táctil:** no hay controles táctiles en el código actual (solo desbloqueo de audio). O se descarta Android para 0.10 o se planifica como trabajo grande (controles, UI táctil, ciclo de vida Tauri) antes de la CI.
- **Tauri (estado real):** salida de juego implementada (guardar + `exit_app`) pero falta QA manual en equipo real; workflow de release desktop existe pero en borrador y sin firma/notarización/updater; carga/guardado usa paquetes completos en memoria/IPC (sin streaming por chunk ni compresión, límites `4 MiB` JSON / `8192` chunks / `1 MiB` por array). Plan Rust: mantener capa mínima (desktop+almacén seguro), no reescribir juego; priorizar firma/release verificable, export/import web⇄desktop y optimización de carga solo si el perfilado lo pide.
- **Orden de versiones:** la auditoría propone 0.4/0.5 antes de 0.8/0.9/0.10 y renumerar por orden de ejecución. Pendiente de decisión del autor; hasta entonces se mantiene la numeración actual.
