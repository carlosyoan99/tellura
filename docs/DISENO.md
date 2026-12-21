# TELLURA — Documento de diseño

> Versión 0.3 · Revisión de coherencia (ver `docs/REVISION.md`). Decisiones de altura, dimensiones, Latido y D1–D12 incorporadas. Todo el contenido (nombre, mundo, criaturas, materiales, arte y sonido) es original de Tellura.

## 1. Identidad

**Tellura** es un juego de exploración y supervivencia en un mundo de bloques, para navegador. El mundo es un organismo antiguo y dormido: bajo la superficie crecen **vetas**, raíces de energía cristalina que laten. Tú eres un **prospector**: bajas, extraes, construyes y decides cuánto despertar al mundo.

**Tono:** aventura tranquila con peligro creciente. Más "expedición" que "apocalipsis": descender, iluminar, volver con el botín, volver a bajar.

**Inspiración (solo ideas generales):** progresión por capas y guardianes de los juegos de aventura 2D, biomas muy marcados y un mundo estilizado de los juegos de aventura y construcción modernos. Ninguna criatura, nombre, objeto ni arte se toma de otros juegos.

### Pilares

1. **Descender es avanzar.** La profundidad es el eje de progresión: cada capa es otro mundo con su mineral, fauna, luz y amenaza.
2. **La luz es un recurso.** Iluminar es seguridad, orientación y construcción; la oscuridad es riesgo real.
3. **El mundo late.** Las vetas se encienden, rebrotan y atraen criaturas: el mundo reacciona a lo que haces.
4. **Construir con propósito.** Tu base (el **Faro**) te da refugio, reaparición y viaje rápido.
5. **Claridad técnica.** Rendimiento estable en navegador, mundo determinista por semilla y datos íntegros al guardar.

### Fantasía del jugador

"Soy quien baja con una linterna, vuelve con las manos llenas y deja un camino iluminado para el siguiente viaje."

## 2. Estética

- **Arte:** voxel con texturas 16×16 de paleta limitada, generadas por código como prioridad. Luz cálida de día; sombras violetas de noche; minerales y vetas que brillan en la oscuridad.
- **Paleta base:** tierras cálidas (ocre, siena), verdes de musgo, violeta de veta, dorado de luz.
- **UI:** paneles de madera y metal oxidado, fuente pixel, iconos tomados del propio atlas de bloques.
- **Sonido:** base procedural con Web Audio (sin dependencia de archivos externos para el núcleo). Viento y pájaros en Altos, goteo y zumbido grave en las cuevas, pulso del Latido por capa, efectos de materiales/criaturas/Faro y música reactiva escasa. El sonido completo llega en 0.6.
- **Assets y licencias:** se prioriza generación por código (atlas, geometrías, audio). Se permiten assets externos solo cuando aportan mejora real, tienen licencia clara compatible (CC0/CC-BY/OFL/MIT u otra) y quedan registrados en `CREDITS.md` (autor, URL, licencia, archivo y uso), manteniendo la identidad propia de Tellura.

## 3. El mundo

Mundo infinito en horizontal por chunks de 16×16 y generación por semilla. La **altura se elige al crear cada mundo**: **128** (compacto), **192** (equilibrado, por defecto) o **256** (profundo). Siempre hay 66 bloques de cielo sobre el nivel del mar; la altura extra se convierte en **profundidad**, es decir, en más mundo subterráneo.

### Capas verticales

Las tres capas subterráneas se reparten la profundidad bajo el nivel del mar (≈35 % Raíces, 35 % Mares Huecos, 30 % Corazón), así que crecen con la altura del mundo. La base (y=0) es indestructible.

| Capa             | Carácter                                          | Mineral clave              | Amenaza            |
| ---------------- | ------------------------------------------------- | -------------------------- | ------------------ |
| **Altos**        | Superficie con biomas, cielo, nubes               | Carbón, hierro             | Noche              |
| **Raíces**       | Cuevas someras, raíces, musgo                     | Cobre, oro                 | Esporas, Tejedores |
| **Mares Huecos** | Cavernas con lagos subterráneos, hongos luminosos | **Lumita** (veta lumínica) | Espectros de raíz  |
| **Corazón**      | Geodas de cristal, magma, vetas densas            | **Telurita**               | Coloso de cuarzo   |

Rangos de altura (y) por tamaño de mundo, tal como los calcula `getLayers()`:

| Capa         | 128    | 192 (por defecto) | 256     |
| ------------ | ------ | ----------------- | ------- |
| Altos        | 62–127 | 126–191           | 190–255 |
| Raíces       | 40–61  | 82–125            | 124–189 |
| Mares Huecos | 19–39  | 38–81             | 57–123  |
| Corazón      | 0–18   | 0–37              | 0–56    |

Un mundo de 256 ofrece unos 190 bloques de descenso frente a 62 del de 128: pensado para quien quiera expediciones largas.

### Biomas de superficie

Llanuras, bosques, bosque de abedules, taiga, jungla, desierto, sabana, pantano, montañas, océano, playa, tundra nevada y río (definidos en `src/world/biomes.js`). Cada bioma cambia terreno, vegetación, clima y fauna.

### Rasgos propios del mundo

- **Vetas:** filones largos de mineral que brillan débilmente y se ven desde lejos en la oscuridad.
- **Lagos subterráneos:** agua en cavernas profundas, con luz de hongos y criaturas propias.
- **El Latido:** dos escalas: un **Pulso** continuo por capa y un **Latido mayor** cada 3 días de juego (D3). Durante el Latido mayor las vetas agotadas **rebrotan** poco a poco y las criaturas de cueva se agitan. Hace que los minerales sean renovables y aporta ritmo y riesgo. Se elige un modo al crear el mundo (ver 3.1).

### 3.1 Modos del Latido

|                    | **Explorador**                    | **Prospector**                              |
| ------------------ | --------------------------------- | ------------------------------------------- |
| Idea               | El Latido **solo premia**         | El Latido **premia y castiga**              |
| Vetas              | Brillan y rebrotan                | Brillan y rebrotan más y con mejor botín    |
| Criaturas de cueva | Se agitan, sin ser más agresivas  | Más numerosas y agresivas durante el Latido |
| Aviso              | Largo y claro (luz y sonido)      | Corto                                       |
| Para quién         | Quien quiere explorar y construir | Quien busca riesgo y recompensa             |

Los valores concretos (frecuencia, duración, tasas de rebrote y aparición) se equilibran en la versión 0.4. Más modos podrán valorarse después. El modo se guarda con el mundo.

## 4. Mecánicas principales

### 4.1 Exploración y movimiento

Primera persona, caminar, correr, agacharse, nadar y caer (con daño). Herramientas de exploración: **farol** (luz portátil), **cuerda** (para descender y subir) y **brújula de veta** (apunta al filón más cercano de un mineral).

### 4.2 Minería y construcción

Romper y colocar bloques con herramientas que cuentan: cada herramienta tiene nivel, velocidad y durabilidad. Los bloques tienen dureza, herramienta adecuada, sonido, luz y comportamiento (arena y grava caen; el agua y la lava caen y se extienden con niveles).

### 4.3 Inventario y fabricación

Barra rápida de 9 casillas, inventario completo, arrastrar y dividir pilas. Fabricación 2×2 en mano y **estaciones**: banco de trabajo (3×3), horno, yunque de vetas (mejorar y reparar herramientas). Detalle y recetas en `docs/OBJETOS-Y-RECETAS.md`.

### 4.4 Supervivencia

Vida, hambre, saturación, regeneración, muerte con reaparición en el último **Faro** (o en el punto de inicio si no hay ninguno). Al morir se deja una **mochila** con el inventario en el lugar de la muerte; hoy no caduca (en dificultad Duro caducará a los 3 días, D4, cuando llegue 0.6). Reglas actuales en `docs/SUPERVIVENCIA-Y-GUARDADO.md`.

### 4.5 Criaturas

**Pacíficas** (comida, lana, materiales): **Lanudo** (cuadrúpedo de lana), **Trufero** (busca trufas bajo tierra), **Pico** (ave que pone huevos), **Zorro de cuarzo** (tímido, deja fragmentos).
**De cueva neutrales:** **Fanal** (medusa flotante que ilumina), **Cangrejo lacustre** (en lagos subterráneos).
**Hostiles:** **Espora** (se acerca y estalla), **Tejedor** (araña de cueva que teje trampas), **Espectro de raíz** (aparece en la oscuridad). **Guardián:** **Gólem de musgo** (Raíces, ver 4.6; no es criatura hostil común).

Las criaturas tienen IA propia (vagar, huir, perseguir, atacar), animaciones por partes de caja y _drops_. Aparecen y desaparecen según luz, capa y distancia. Reglas actuales y cifras en `docs/CRIATURAS.md`; el Gólem de musgo y los guardianes llegan con las capas (0.4–0.5).

### 4.6 Guardianes (jefes)

1. **Gólem de musgo** (Raíces): protege la primera Semilla de Vena.
2. **Tejedora madre** (Mares Huecos): segunda Semilla.
3. **Coloso de cuarzo** (Corazón): tercera Semilla.

Cada guardián se invoca en una **cámara** con altar propio y entrega una **Semilla de Vena**, además de materiales de la siguiente era de herramientas. Combaten de verdad, pero al agotarse **se rinden** y no mueren (D2).

### 4.7 Progresión de herramientas

Madera → Piedra → Hierro → **Lumita** → **Telurita**. Cada nivel abre la siguiente capa y mejora a la vez minería, daño y durabilidad.

## 5. Objetivos del jugador

### Inmediatos (primeras 1–2 horas)

- Sobrevivir la primera noche y construir un refugio.
- Fabricar herramientas de madera y piedra, y cocinar.
- Encender tu primer **Faro** (punto de reaparición y de viaje rápido).

### A medio plazo

- Descender por capas: Raíces → Mares Huecos → Corazón.
- Derrotar a los tres guardianes y reunir las tres **Semillas de Vena**.
- Mejorar el equipo hasta Lumita y Telurita.
- Iluminar y conectar tus Faros con una red de caminos y cuerdas.

### Objetivo final: **Despertar el Corazón**

Llevar las tres Semillas de Vena al **Altar del Latido**, en el fondo del mundo, y
activarlo. Es la **creencia inicial** de Runa: al activarlo, el Corazón **no
despierta, recuerda cómo latir** (el final corrige la creencia). El cielo cambia a
cálido/violeta, las vetas de todo el mapa brillan y se abre el **modo abierto**:
sin objetivo obligatorio, con eventos de Latido más intensos y desafíos opcionales.
El epílogo se condiciona por las decisiones acumuladas de Runa (`docs/CRONICA.md`
§5).

### Objetivos opcionales (Diario del Prospector)

- **Cartógrafo:** explorar N biomas y capas.
- **Bestiario:** descubrir y registrar todas las criaturas.
- **Arquitecto:** construir y mantener un Faro con ciertas comodidades.
- **Veta viva:** presenciar y aprovechar un Latido completo.
- **Sin luz:** cruzar una caverna sin antorchas.

El detalle de campaña, encuentros, encargos diarios/semanales e hitos está en
`docs/MISIONES-Y-OBJETIVOS.md`.

## 6. Alcance por versión

| Versión                  | Objetivo              | Incluye                                                                                                                                                           | Estado              |
| ------------------------ | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| **0.1 La primera noche** | Prototipo jugable     | Chunks, biomas, luz, física, romper/colocar, día/noche, inventario, crafteo, supervivencia, criaturas y guardado (fases 1–8 y 11)                                 | ✅                  |
| **0.2 El Faro**          | Primer ciclo de juego | Faro con reaparición y comodidades, cama, cuerda, Escuchar v1, primera noche guionizada y bus de eventos                                                          | 🟡                  |
| **0.3 Los que laten**    | Mundo vivo            | IA no obligatoria, Fanal y Cangrejo, encuentros, hitos del Diario y bestiario, cobre, tablones de jungla y base de sonido                                         | 🟡                  |
| **0.4 Las capas**        | Progresión            | Lumita en Mares Huecos, Telurita y rocas profundas, Pulso por capa y Latido mayor, vetas con raíz, Faros como nodos, ruinas y Códice, Altar menor y Polvo de Veta | ⬜                  |
| **0.5 El Corazón**       | Final del juego       | Tres guardianes, Altar del Latido, final, modo abierto y Yunque de vetas                                                                                          | ⬜                  |
| **0.6 La escucha**       | Pulido amplio         | Sonido completo, accesibilidad, dificultad (D11), clima y luna, exportar mundos (D12), modo foto, rendimiento con altura 256 y escritorio empaquetado             | ⬜                  |
| **1.0 Tellura**          | Pulido y lanzamiento  | Cierre de todas las fases anteriores                                                                                                                              | ⬜                  |
| **1.1–1.4 Más Tellura**  | Expansión (D1)        | El Sueño, Otras Telluras, El Vacío y El Origen (ver `docs/EXPANSION.md`). Hooks de datos preparados (sin gameplay).                                               | ⬜ diferido (hooks) |

> La tabla de `docs/HOJA-DE-RUTA.md` es la fuente de verdad del estado de cada
> versión; esta tabla resume el alcance.

## 7. Fuera de alcance (por ahora)

Multijugador, mods, circuitos complejos, _crafting_ de vehículos y cualquier recurso que no se genere por código. Las **dimensiones adicionales** (otros reinos accesibles desde el mundo) quedan como **extensión futura**, posterior a la 1.0: la arquitectura admite el gancho (`dimension` en generador/guardado), pero no hay gameplay de dimensiones ni prioridad en 1.0.

## 8. Decisiones

**Tomadas**

- **Altura del mundo:** elegible al crear el mundo entre 128, 192 y 256, por defecto 192.
- **Dimensiones:** solo capas verticales en el juego base; las dimensiones adicionales son la expansión 1.1–1.4 (D1). Hooks 1.1–1.4 preparados en datos/guardado (`story.dimension`, `story.expansion`, `story.crystals`, `story.origin`; `dimension` saneada en persistencia y rechazada por el generador fuera de `overworld`), sin activar gameplay.
- **Latido:** dos modos (Explorador y Prospector) y dos escalas (Pulso y Latido mayor, D3).
- **Nombres de bloques:** los restos heredados se sustituyeron por bloques propios (`basalto_hueco`, `arena_umbria`, `piedra_palida`, `veta_lumita`, `farol_de_cristal`).
- **Guardado:** varios mundos con selector; `height`, `seed` y `latido` se guardan con cada mundo.
- **Resto de decisiones D1–D12:** cerradas en `docs/DECISIONES.md`.

**Abiertas**

- Ninguna decisión de diseño bloqueante. Quedan pendientes de implementación y
  equilibrio los números marcados como «por equilibrar».

## 9. Documentos ampliados

La narrativa, los eventos y las características detalladas viven en documentos propios:

- `docs/HISTORIA.md`: canon narrativo, libro de revelaciones, guardianes y ruinas.
- `docs/CRONICA.md`: nombre de Runa, prehistoria, historia y futuros condicionados por sus decisiones.
- `docs/MISIONES-Y-OBJETIVOS.md`: campaña, encuentros, Diario, hitos y persistencia de misiones.
- `docs/EVENTOS.md`: catálogo de eventos y Director de Eventos.
- `docs/CARACTERISTICAS.md`: contrato de características, pilares de identidad, Diario del Prospector y backlog por versión.
- `docs/DECISIONES.md`: decisiones cerradas y reglas para cambiarlas.
- `docs/EXPANSION.md`: arco de dimensiones posterior a la 1.0.
- `docs/REVISION.md`: auditoría de discrepancias y su resolución.
- `docs/HOJA-DE-RUTA.md`: estado real por versión.

Cuando haya conflicto, mandan estos documentos sobre lo escrito arriba, que se mantiene como resumen.
