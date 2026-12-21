# TELLURA — Características: qué entra, cuándo y cómo

> Versión 0.2 · Clasifica **todas** las ideas del proyecto y fija reglas medibles
> para las que entran. Los números son puntos de partida **por equilibrar**. Las
> decisiones **[D#]** están cerradas en `docs/DECISIONES.md`; la auditoría de
> coherencia está en `docs/REVISION.md`.

**Regla de entrada:** si una mecánica no refuerza «escuchar y reparar», no entra.

## 0. Contrato de características (qué debe cumplir Tellura)

Esta tabla es el listado obligatorio de características que el juego debe
respetar en todas sus versiones. Lo que no esté aquí o en los pilares (§1) es
propuesta sujeta a la regla de entrada.

| Área                       | Característica obligatoria                                                                                                                                                                                                                                                                             | Estado / versión                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| **Motor y mundo**          | Three.js + WebGL2 + Vite, JavaScript con módulos ES; arte prioritariamente procedural (texturas, iconos y audio por código). Se permiten assets externos solo con licencia clara y registro en `CREDITS.md`, manteniendo identidad propia.                                                             | Hecho                                                                                 |
| **Mundo determinista**     | Semilla → mismo mundo; chunks 16×16×H con H ∈ {128, 192, 256}; 13 biomas; nivel del mar = H − 66; base indestructible.                                                                                                                                                                                 | Hecho                                                                                 |
| **Capas verticales**       | Altos, Raíces, Mares Huecos, Corazón; cada capa con su mineral, fauna, luz y amenaza.                                                                                                                                                                                                                  | Hecho (contenido en 0.4)                                                              |
| **Movimiento**             | Primera persona; caminar, correr, agacharse, saltar, nadar y caer con daño; Pointer Lock.                                                                                                                                                                                                              | Hecho                                                                                 |
| **Exploración**            | Farol portátil y antorcha en mano iluminan alrededor; cuerda con anclaje y brújula de veta.                                                                                                                                                                                                            | Hecho (iluminación en mano 0.7)                                                       |
| **Minería y construcción** | Dureza, herramienta adecuada y nivel; romper/colocar con partículas; arena y grava caen; luz de cielo + bloque + luz en mano; ciclo día/noche; agua y lava fluyen por gravedad y se extienden por caras laterales con niveles (agua 7, lava 3) y reaccionan al contacto.                               | Hecho (líquidos 0.4)                                                                  |
| **Inventario y crafteo**   | 36 casillas (9 rápidas), pilas, fabricación 2×2 y 3×3 en banco, horno (10 s), cofre (27), recetas con forma/espejo y sin forma.                                                                                                                                                                        | Hecho                                                                                 |
| **Herramientas**           | Pico, hacha, pala y espada; niveles madera < piedra < hierro < lumita < telurita; durabilidad y velocidad.                                                                                                                                                                                             | Madera–hierro hechos; lumita/telurita 0.4–0.5                                         |
| **Supervivencia**          | Vida, hambre, saturación, aire, caída/lava/penumbra, regeneración, muerte con mochila y reaparición en Faro; modo creativo de pruebas (G).                                                                                                                                                             | Hecho (dificultades 0.6)                                                              |
| **Criaturas**              | 4 pacíficas (Lanudo, Trufero, Pico, Zorro de cuarzo), neutrales (Fanal, Cangrejo, fauna marina/cueva base: pez_brillo, caracol_musgo, medusa_bruma, salamandra_luma), hostiles (Espora, Tejedor, Espectro), 3 guardianes; aparición por luz/capa/bioma; variantes de escala.                           | Base hecha; falta comportamiento marino real y más especies/variantes; guardianes 0.5 |
| **Combate no obligatorio** | Siempre hay salida no violenta (huir, luz, modo pacífico H, IA ajustada); los guardianes se rinden, no mueren.                                                                                                                                                                                         | IA ajustada hecha; guardianes 0.5                                                     |
| **El Latido**              | Pulso continuo por capa + Latido mayor cada 3 días; modos Explorador y Prospector; vetas con salud y raíz; Faros como nodos de reaparición/viaje.                                                                                                                                                      | 0.4                                                                                   |
| **Narrativa**              | Sin cinemáticas ni villano; 5 ruinas, Códice, 3 Semillas de Vena, Altar del Latido, final «recuerda cómo latir» y modo abierto; decisiones de Runa registradas.                                                                                                                                        | 0.4–0.5                                                                               |
| **Misiones**               | Campaña por actos, encuentros opcionales y Diario (3 diarios + 1 semanal deterministas, hitos, bestiario); sin marcadores ni estado de fallo.                                                                                                                                                          | Diario e hitos hechos; campaña 0.4–0.5                                                |
| **Guardado**               | IndexedDB (web) y archivos con escritura atómica (Tauri); varios mundos; validación de integridad; autoguardado cada 30 s; exportar/importar `.tellura`.                                                                                                                                               | Hecho (exportar 0.6)                                                                  |
| **Interfaz**               | Paneles de madera/metal oxidado, fuente pixel, HUD mínimo, F3 de depuración, pantalla completa, inventario, Diario (J) y controles de volumen/música.                                                                                                                                                  | Base + Diario y audio hechos; pulido 0.3/0.6                                          |
| **Accesibilidad**          | Subtítulos de audio, paletas para daltonismo, opciones de movimiento y fotosensibilidad; solo cambian la percepción.                                                                                                                                                                                   | Base 0.6 hecha; falta revisión/lector de pantalla                                     |
| **Audio**                  | Web Audio 100 % procedural y espacial; ambiente por capa; música escasa y reactiva.                                                                                                                                                                                                                    | Base 0.3 hecha; sonido completo 0.6                                                   |
| **Escritorio**             | Paridad con la web mediante Tauri v2, CSP estricta, permisos mínimos y solo comandos de guardado/cierre (`exit_app`); menú con **Salir del juego** en desktop. Workflow de release `.github/workflows/release.yml` (tag `v*`/manual).                                                                  | Hecho; pruebas pendientes en equipo real                                              |
| **Calidad**                | `npm test` + `npm run prettier:check` por fase (build solo usuario); mundo determinista cubierto por pruebas; objetivo 60 FPS a distancia 6; <4 ms de trabajo de chunks en hilo principal. Rendimiento estructural: greedy meshing, luz acotada/presupuestada y LOD de animación de entidades lejanas. | Continuo; QA manual real y perfilado FPS/tirones pendientes                           |
| **Dependencias**           | Solo Three.js, Vite y `@tauri-apps/cli` (herramienta); sin librerías pesadas. Assets externos solo con licencia clara y `CREDITS.md`.                                                                                                                                                                  | Vigente                                                                               |

**Fuera de alcance (no entra):** multijugador, mods, vehículos o circuitos
complejos, minimapa, misiones con marcador, NPC con misiones,
música constante, estaciones del año y dimensiones dentro del juego base (D1).
Las ampliaciones solo entran si pasan la regla de entrada y no contradicen el canon
de `docs/CRONICA.md`.

## 1. Los siete pilares de identidad

### P1 · Escuchar (tecla Q) — versión 0.2/0.3 **[D5]** _(implementado: `src/gameplay/Listen.js`, `ListenRenderer.js`)_

|                    |                                                                                                                                                                                                                        |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Qué es**         | Estado temporal de percepción: se sacrifica la acción por información                                                                                                                                                  |
| **Reglas**         | Máximo 15 s seguidos y 5 s de reutilización. Velocidad ×0,5. El hambre baja ×2. No se puede picar ni atacar. Mantener o alternar (opción de accesibilidad en la pausa/menú)                                            |
| **Qué se percibe** | Vetas a ≤ 24 bloques como pulsos tenues (más brillo cuanto más cerca); vibraciones direccionales de criaturas a ≤ 24; ecos translúcidos en ruinas y cámaras; el Latido se vuelve el sonido más fuerte                  |
| **Cómo se hace**   | El worker devuelve, junto al mallado, la lista de posiciones de veta de cada chunk. Se dibujan como puntos aditivos sin prueba de profundidad (tope 200). La viñeta es CSS. El coste pasa por `Survival.addExhaustion` |
| **Aceptación**     | Pruebas de la máquina de estados y del coste; el tope de puntos se respeta; una veta a 20 bloques tras roca se ve y a 30 no                                                                                            |

### P2 · Pulso y Latido mayor — 0.4 **[D3]** _(implementado: `src/gameplay/pulse.js`)_

| Capa         | Pulso | Sensación              |
| ------------ | ----- | ---------------------- |
| Altos        | 90 s  | Lejano                 |
| Raíces       | 60 s  | Viento interno         |
| Mares Huecos | 45 s  | Goteo lento            |
| Corazón      | 30 s  | Se siente en la cámara |

- **Ventana de pulso:** 4 s en los que las vetas brillan al máximo. Quien pica, coloca o escucha dentro de la ventana obtiene el bonus del catálogo (+25 % de velocidad, 20 % de objeto extra). Fuera de ella no pasa nada: es **opcional**.
- **Latido mayor:** cada 3 días de juego; rebrote de vetas y criaturas agitadas. En modo Prospector también castiga (ver `docs/DISENO.md`).
- **Aceptación:** `pulsePhase(tiempo, capa)` es una función pura y determinista; el rebrote ocurre solo en el Latido mayor.

### P3 · Vetas con salud y raíz — 0.4 _(implementado para la lumita de Mares Huecos: `src/gameplay/veins.js`)_

- Una **veta** es un grupo conexo de bloques con una **raíz**. Su **salud** es lo que queda respecto a su forma original y se ve en el HUD al apuntar.
- Si queda **al menos un bloque conectado a la raíz**, rebrotará tras el Latido hasta el **80 %** de su forma. Si se arranca la raíz, la veta **muere**: no rebrota y la zona queda sin brillo.
- **Cómo se hace:** el generador crea cada veta de forma determinista a partir de `(semilla, id de veta)` y marca su raíz. Así la forma original siempre se puede regenerar y el rebrote es un cálculo, no un dato enorme. Solo se guarda el estado por veta (`viva`/`muerta`, último rebrote).
- **Riesgo:** vetas que cruzan chunks. Se resuelve con un id global por celda de generación. **Primer paso:** hacerlo solo con la lumita de Mares Huecos.
- **Aceptación:** la forma se regenera idéntica desde la semilla; el rebrote respeta la raíz; una veta muerta nunca rebrota; el guardado conserva su estado.

### P4 · La cuerda es conexión — 0.3 _(implementado en 0.3: `src/gameplay/ropes.js`)_

- Se coloca sobre un bloque firme y crea un **anclaje**. Descender es seguro; soltarse pide confirmación (Espacio + Mayús).
- Si mueres atado, reapareces en el anclaje si está más cerca que tu Faro.
- Se desgasta (≈ 20 descensos) y se pueden encadenar anclajes.
- **Aceptación:** el anclaje se guarda con el mundo (como los hornos); la reaparición elige el punto más cercano; el desgaste se cuenta por descenso.

### P5 · Los guardianes se invocan y se rinden — 0.5 **[D2]**

- Se invocan dejando la **ofrenda** en su altar (ver `docs/HISTORIA.md`). Combaten de verdad; al llegar a 0 de vida **se rinden**: quedan quietos, dicen su frase y entregan la Semilla.
- Después son consultables y su respuesta alimenta el Códice. La frase cambia según cuántas veces se invocó.
- **Aceptación:** un guardián en rendición no ataca ni puede ser dañado; la Semilla se entrega una sola vez por mundo; el estado se guarda.

### P6 · Los Faros son nodos de Latido — 0.2 (básico, implementado: `src/gameplay/faros.js`) y 0.4

- **0.2:** un Faro es un bloque encendible con una lumita; fija la **reaparición**; comprueba sus **comodidades** (cama, horno, cofre, ≥ 4 fuentes de luz, puerta).
- **0.4:** a 50 bloques el Pulso se oye más y las vetas rebrotan más deprisa (regeneración completa en Latido mayor cercano); los Faros encendidos permiten **viaje rápido** entre ellos (Tab mantenido junto al Faro); acumulan «pulso» con el tiempo.
- **Aceptación:** el Faro se guarda; el viaje rápido solo une Faros encendidos; la reaparición lo usa.

### P7 · El combate no es el centro — 0.3 **[D6]**

Siempre debe existir una salida no violenta. **Hecho en 0.3:**

| Criatura         | Comportamiento actual                                                                 |
| ---------------- | ------------------------------------------------------------------------------------- |
| Espora           | Solo se acerca si estás a ≤ 8 bloques o la atacas. Al morir fertiliza la veta cercana |
| Tejedor          | Patrulla; ataca si te acercas a ≤ 10. Si esquivas su salto, deja un hilo recogible    |
| Espectro de raíz | Atraído por **tu luz** (antorcha en mano o a ≤ 6 bloques); si no hay luz, se va       |

- **Aceptación:** la velocidad de carrera del jugador supera a la de todo hostil salvo el salto del tejedor; `scripts/entities.test.mjs` lo comprueba.

## 2. El Diario del Prospector (tecla J) — hecho en 0.3

- **3 encargos diarios** y **1 semanal** (cada 7 días de juego), elegidos del pool con `hash(semilla, days)`: mismo mundo, mismos encargos. Los que ya no tienen sentido no se ofrecen (los reservados a 0.4 no entran hasta que existan).
- **Hitos permanentes** (una vez por mundo): Cartógrafo, Bestiario, Arquitecto, Veta viva, Sin luz y Códice completo.
- **Polvo de Veta:** moneda blanda que se canjea en un Altar (mayor o menor); durante un Latido mayor los encargos dan el doble **[D7]**.
- **Regla de oro:** los encargos rotan, no caducan con penalización, y ignorar el Diario no cuesta nada.
- **Pool inicial:** 15 encargos en `src/story/Journal.js`. En 0.3 están activos 13 (9 diarios y 4 semanales); «Ofrenda al Altar» y «Vigilia» quedan reservados a 0.4. Recompensa: 20 Polvo de Veta por diario y 50 por semanal.
- **Panel (J):** encargos con barras de progreso, hitos y bestiario de las 9 criaturas (las no avistadas aparecen como «Criatura por descubrir»). El mundo queda en pausa cortés mientras está abierto.

| Hito            | Condición                           | Recompensa                              |
| --------------- | ----------------------------------- | --------------------------------------- |
| Cartógrafo      | 6 biomas y 4 capas                  | Título + 200 polvo                      |
| Bestiario       | 8 criaturas registradas             | Título + receta cosmética               |
| Arquitecto      | Faro con todas las comodidades      | Título + estandarte                     |
| Veta viva       | Presenciar un Latido mayor          | Título + 100 polvo                      |
| Sin luz         | 50 bloques de caverna sin antorchas | Título + 50 polvo                       |
| Códice completo | Leer las 5 ruinas                   | Receta del **Yunque de vetas** **[D8]** |

## 3. Ajustes a lo ya implementado

| Sistema                 | Hoy                               | Cambio propuesto                                                                           | Versión |
| ----------------------- | --------------------------------- | ------------------------------------------------------------------------------------------ | ------- |
| IA hostil               | Persecución amplia                | Ver P7                                                                                     | 0.3     |
| Mochila                 | No caduca                         | Caduca a los 3 días solo en dificultad Duro **[D4]**                                       | 0.6     |
| Lumita                  | y < 16                            | **Hecho 0.4:** Mares Huecos (veta de lumita)                                               | 0.4     |
| Cobre                   | Implementado en 0.3               | Mineral en Raíces con uso: brújula de veta, farol portátil, cuerda reforzada **[D9]**      | 0.3     |
| Jungla                  | Sus troncos dan tablones de roble | Tablones propios de jungla                                                                 | 0.3     |
| Rocas profundas         | Registradas sin generar           | **Hecho 0.4:** `basalto_hueco` (Corazón), `arena_umbria` (Mares), `piedra_palida` (Raíces) | 0.4     |
| Materiales de criaturas | Sin recetas                       | Ofrendas de guardián y mejoras (ver `docs/HISTORIA.md`)                                    | 0.5     |
| Sonido                  | No hay                            | Web Audio espacial como sistema principal; empezar en 0.3                                  | 0.3–0.6 |

## 4. Resto de ideas (documento de mejoras generales)

| Idea                                                                              | Decisión        | Versión   | Nota                                                                                        |
| --------------------------------------------------------------------------------- | --------------- | --------- | ------------------------------------------------------------------------------------------- |
| Primera hora guionizada                                                           | Adoptada        | 0.2       | Ver `docs/EVENTOS.md`                                                                       |
| «Juice»: partículas, sonido y cámara por acción                                   | Adoptada        | 0.3–0.6   | Depende del sistema de sonido                                                               |
| HUD mínimo + capa actual + indicador de Pulso                                     | Adoptada        | 0.2 / 0.4 | El Pulso llega con P2                                                                       |
| Inventario: buscador, ordenar, libro de recetas                                   | Adoptada        | 0.3       |                                                                                             |
| Subtítulos de audio y accesibilidad (daltonismo, movimiento, fotosensibilidad)    | Adoptada        | 0.6       | Regla: solo cambian la percepción                                                           |
| Dificultad Calma / Prospector / Duro / Personalizada, independiente del Latido    | Adoptada        | 0.6       | **[D11]**                                                                                   |
| Bloques de construcción (cercas, puertas, escaleras, losas), camas y carteles     | Adoptada        | 0.2–0.3   | La cama es imprescindible                                                                   |
| Comodidades del Faro                                                              | Adoptada        | 0.2       | Ver P6                                                                                      |
| Plantillas de Faro, pincel de variantes y herramienta de selección                | Diferida        | 0.6+      | Comodidades de construcción                                                                 |
| Rasgos raros (geodas, árboles antiguos, pozos de veta, cementerios)               | Adoptada        | 0.4–0.6   | Cada uno debe contar o dar algo                                                             |
| Biomas de cueva (hongos, lagos termales, raíces petrificadas, salones de cristal) | Adoptada        | 0.4       |                                                                                             |
| Clima y fases lunares                                                             | Adoptada        | 0.6       |                                                                                             |
| Estaciones                                                                        | **Descartada**  | —         | Fuera de alcance                                                                            |
| Exportar/importar mundos `.tellura`                                               | Adoptada        | 0.6       | Aprovecha el guardado en archivos                                                           |
| Modo foto y estadísticas del mundo                                                | Adoptada        | 0.6       | Las estadísticas salen del bus de eventos                                                   |
| Logros opcionales                                                                 | Adoptada        | 0.6       | Como reconocimiento, no obligación                                                          |
| Internacionalización y datos externos (JSON)                                      | Diferida        | 1.0+      | Separar textos del código desde ya                                                          |
| Mapa diegético en pergamino                                                       | Diferida        | tras 1.0  | Choca con «sin minimapa» salvo que se dibuje al iluminar                                    |
| Minimapa, misiones con marcador, NPC con misiones, música constante               | **Descartadas** | —         | Contra la identidad                                                                         |
| Misiones de facción de los Antiguos despiertos                                    | Diferida        | expansión |                                                                                             |
| Dimensiones                                                                       | **Diferidas**   | 1.1–1.4   | **[D1]** Ver `docs/EXPANSION.md`; quedan como hooks/ganchos preparados (sin implementación) |

## 5. Orden de implementación recomendado

1. **Bus de eventos + contador de días + estadísticas.** Sin contenido nuevo, pero lo desbloquea todo (Diario, Director, hitos).
2. **Faro, cama y cuerda** (cierra 0.2: sobrevivir → construir → guardar → volver).
3. **Escuchar v1** y el guion de la primera noche.
4. **Ajuste de la IA hostil** y los primeros encuentros (Zorro guía, Trufero solitario).
5. **Hitos del Diario** y bestiario.
6. **Lumita en Mares Huecos, vetas con raíz, Pulso y Latido mayor.**
7. **Ruinas, Códice, guardianes y Altar.**
8. Sonido, accesibilidad y pulido.
