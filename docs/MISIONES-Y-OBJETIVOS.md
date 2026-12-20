# TELLURA — Misiones y objetivos

> Versión 0.1 · Define qué se le pide al jugador, cómo se comunica y cómo se
> registra. Desarrolla el objetivo de `docs/DISENO.md` y la narrativa de
> `docs/CRONICA.md`. Las cifras son puntos de partida **por equilibrar**.

## 0. Principios

1. **Sin marcadores ni flechas.** El Diario (J) sugiere; no manda ni dibuja rutas.
2. **Sin NPC con misiones.** Guían las ruinas, los guardianes, la brújula y el mundo.
3. **Sin estado de fallo.** Ninguna misión caduca con penalización. Ignorar el Diario no cuesta nada.
4. **Sin combate obligatorio.** Los guardianes se invocan con una ofrenda y **se rinden**; los hostiles siempre tienen salida (huir, luz, modo pacífico H).
5. **Todo objetivo es verificable** por una condición pura sobre el estado del mundo (`story`), nunca por una posición de UI.
6. **Determinismo:** encargos y encuentros salen de `hash(semilla, día, id)`.

## 1. Objetivo principal

El jugador empieza creyendo que su objetivo es **«Despertar el Corazón»**. Es la
creencia que motiva el descenso. El final la corrige con suavidad: el Corazón
**recuerda cómo latir** y se abre el **modo abierto**.

Meta final: reunir las tres **Semillas de Vena** (una por guardián), llevarlas al
**Altar del Latido** en el fondo del mundo y activarlo.

## 2. Campaña (misiones principales)

Una misión se **sugiere** al abrirse su condición y se **cierra** sola al cumplir
su condición de cierre. No bloquea el orden: se puede visitar cualquier capa
antes de tiempo, aunque el diseño recomienda el orden de profundidad.

### Acto 0 · El primer latido (Altos)

| ID     | Objetivo                     | Condición de cierre                             | Cómo se sugiere                               | Bloquea |
| ------ | ---------------------------- | ----------------------------------------------- | --------------------------------------------- | ------- |
| `M0.1` | Sobrevivir la primera noche  | Amanecer del día 2 con vida                     | Evento «Primera noche» (`docs/EVENTOS.md` §3) | No      |
| `M0.2` | Aprender a escuchar          | Usar **Q** por primera vez (≥ 1 s efectivo)     | Icono una sola vez si pasan 3 s ante una veta | No      |
| `M0.3` | Primer refugio y primer Faro | Encender un Faro (lumita + estructura de Faro)  | Eco del Latido a 50 bloques                   | No      |
| `M0.4` | Herramientas para bajar      | Tener un pico de piedra (o superior) y un horno | Recetas 2×2 / 3×3                             | No      |

### Acto I · La tierra recuerda (Raíces)

| ID     | Objetivo                              | Condición de cierre                                  | Cómo se sugiere              | Bloquea |
| ------ | ------------------------------------- | ---------------------------------------------------- | ---------------------------- | ------- |
| `M1.1` | Leer la Ruina 3 (La grieta del musgo) | `ruinsRead` incluye 3                                | Brújula vibra al acercarse   | No      |
| `M1.2` | Reunir la ofrenda del Gólem           | 1 farol de cristal + 6 polvo de espora en inventario | Frase de la Ruina 3 y Diario | No      |
| `M1.3` | Invocar y escuchar al Gólem de musgo  | Dejar la ofrenda en su altar; el Gólem se rinde      | La cámara se abre en Raíces  | No      |
| `M1.4` | Obtener la Semilla de Vena I          | Semilla I entregada (una sola vez por mundo)         | Frase de rendición del Gólem | No      |

### Acto II · El sueño del agua (Mares Huecos)

| ID     | Objetivo                               | Condición de cierre                    | Cómo se sugiere               | Bloquea |
| ------ | -------------------------------------- | -------------------------------------- | ----------------------------- | ------- |
| `M2.1` | Leer la Ruina 4 (El embarcadero)       | `ruinsRead` incluye 4                  | Brújula y Embarcadero del eco | No      |
| `M2.2` | Reunir la ofrenda de la Tejedora       | 8 hilo + 1 lumita en inventario        | Ruina 4 y Diario              | No      |
| `M2.3` | Invocar y escuchar a la Tejedora madre | Dejar la ofrenda en su altar; se rinde | Cámara en Mares Huecos        | No      |
| `M2.4` | Obtener la Semilla de Vena II          | Semilla II entregada                   | Frase de rendición            | No      |

### Acto III · El fuego del núcleo (Corazón)

| ID     | Objetivo                               | Condición de cierre                                    | Cómo se sugiere       | Bloquea |
| ------ | -------------------------------------- | ------------------------------------------------------ | --------------------- | ------- |
| `M3.1` | Leer la Ruina 5 (La última lámpara)    | `ruinsRead` incluye 5                                  | Brújula en el Corazón | No      |
| `M3.2` | Reunir la ofrenda del Coloso           | 4 fragmento de cuarzo + 3 esencia de raíz + 1 telurita | Ruina 5 y Diario      | No      |
| `M3.3` | Invocar y escuchar al Coloso de cuarzo | Dejar la ofrenda en su altar; se rinde                 | Cámara en el Corazón  | No      |
| `M3.4` | Obtener la Semilla de Vena III         | Semilla III entregada                                  | Frase de rendición    | No      |

### Final · El Altar del Latido

| ID     | Objetivo                           | Condición de cierre                                                                 | Cómo se sugiere                           | Bloquea           |
| ------ | ---------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------- | ----------------- |
| `MF.1` | Llevar las tres Semillas al Altar  | Las tres Semillas colocadas                                                         | El Altar del Latido en el fondo del mundo | Sí (es el cierre) |
| `MF.2` | Presenciar el recuerdo del Corazón | Silencio de 0,5 s → pulso más lento y profundo → cielo cálido/violeta → línea final | Evento «Altar del Latido»                 | —                 |
| `MF.3` | Abrir el modo abierto              | `story.flags.ending = true`                                                         | Crónica de Runa en el Diario              | —                 |

## 3. Guardianes: invocación y rendición

- Se invoca dejando la ofrenda en el altar de su cámara (también puede invocarse
  sin haber vencido al anterior; se recomienda el orden por profundidad).
- El guardián **combate de verdad**; al llegar a 0 de vida **se rinde**: queda
  quieto, no recibe más daño, dice su frase y entrega su Semilla.
- La Semilla se entrega **una sola vez por mundo** y el estado se guarda.
- Después se le puede consultar; la frase cambia según las veces que se invocó
  (`docs/HISTORIA.md` §3).

## 4. Misiones opcionales y encuentros

No son misiones con marcador: se descubren por el mundo y no dan penalización.
Recompensa: conocimiento, recurso o calma (`docs/EVENTOS.md` §2.D).

| Encuentro                       | Condición                                  | Objetivo                                                     | Recompensa                                        |
| ------------------------------- | ------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------- |
| **Trufero solitario («Trufo»)** | Noche, cerca del Faro, sin manada          | Darle de comer y seguirlo un día                             | Minerales raros, calma, entrada en el Diario      |
| **Zorro de cuarzo guía**        | Zorro que huye de ti                       | Seguirlo ~30 s sin correr o dejarle comida                   | Nido de cuarzo / geoda y fragmento de memoria     |
| **Fanal perdida**               | Cueva somera, lejos de lagos               | Iluminarla con antorchas a 3 bloques                         | Luz de fanal y guía a su lago                     |
| **La linterna que no se apagó** | Bosque o abedular; cofre cubierto de musgo | Seguir el sendero a la caverna iluminada                     | Materiales para farol portátil / cuerda reforzada |
| **Vigilia del primer pulso**    | Tras agotar una veta                       | Esperar con el farol a que llegue el Latido y verla rebrotar | Adorno para el Faro                               |
| **Eco del Corazón**             | Corazón, quieto un rato                    | Seguir el Latido más lento hasta un Altar menor              | Pista del siguiente guardián                      |

## 5. El Diario del Prospector (tecla J)

### 5.1 Encargos

> **Estado 0.3:** implementado en `src/story/Journal.js` y `src/ui/JournalUI.js`. Avance por eventos del bus (`Receta`, `objeto_recogido`, `capa_vista`, `bioma_visto`, etc.), progreso sellado por día/semana y cobro idempotente. Recompensa base: 20 Polvo diario y 50 semanal; se duplica durante un Latido mayor (se activa en 0.4).

- **3 encargos diarios** y **1 semanal** (cada 7 días de juego), elegidos del pool
  con `hash(semilla, days)`: mismo mundo, mismos encargos. Los que ya no tienen
  sentido no se ofrecen.
- Rotan, no caducan con penalización. El jugador puede descartarlos u olvidarlos.
- Recompensa: **Polvo de Veta** (moneda blanda, D7); durante un Latido mayor los
  encargos dan el doble. Se canjea en un Altar mayor o menor.

#### Pool inicial de encargos (15)

| #   | Encargo                 | Tipo    | Objetivo verificable                                            | Desde |
| --- | ----------------------- | ------- | --------------------------------------------------------------- | ----- |
| 1   | **Muestra mineral**     | Diario  | Romper 16 bloques de mineral o veta                             | 0.3   |
| 2   | **Leña y lumbre**       | Diario  | Talar 4 troncos y fabricar 8 palos                              | 0.3   |
| 3   | **Cosecha serena**      | Diario  | Recoger 6 manzanas                                              | 0.3   |
| 4   | **Sendero de luz**      | Diario  | Colocar 8 antorchas nuevas en una cueva (bajo el nivel del mar) | 0.3   |
| 5   | **Observación natural** | Diario  | Avistar 3 tipos distintos de criatura                           | 0.3   |
| 6   | **Descenso sereno**     | Diario  | Visitar una capa distinta a la última visitada                  | 0.3   |
| 7   | **Escucha atenta**      | Diario  | Acumular 10 s de Escuchar (Q)                                   | 0.3   |
| 8   | **Manos hábiles**       | Diario  | Fabricar una herramienta de piedra o superior                   | 0.3   |
| 9   | **Hogar cálido**        | Diario  | Colocar un horno y un cofre                                     | 0.3   |
| 10  | **Ofrenda al Altar**    | Diario  | Canjear 20 Polvo de Veta en un Altar                            | 0.4   |
| 11  | **Cartografía**         | Semanal | Visitar 3 biomas distintos                                      | 0.3   |
| 12  | **Expedición vertical** | Semanal | Visitar una capa nueva                                          | 0.3   |
| 13  | **Gran obra**           | Semanal | Añadir una comodidad a un Faro                                  | 0.2   |
| 14  | **Bestiario**           | Semanal | Registrar una criatura nueva en el bestiario                    | 0.3   |
| 15  | **Vigilia**             | Semanal | Presenciar un Pulso o un Latido mayor                           | 0.4   |

### 5.2 Hitos permanentes (una vez por mundo)

> **Estado 0.3:** implementados en `Journal.js` (`MILESTONES`, `evaluateMilestones`). El Polvo se suma una sola vez y las recompensas cosméticas/receta quedan en `journal.unlocks`; el estandarte y la receta del Yunque se consumirán cuando existan sus sistemas (0.4–0.5).

| Hito                | Condición                           | Recompensa                          |
| ------------------- | ----------------------------------- | ----------------------------------- |
| **Cartógrafo**      | 6 biomas y 4 capas                  | Título + 200 Polvo de Veta          |
| **Bestiario**       | 8 criaturas registradas             | Título + receta cosmética           |
| **Arquitecto**      | Faro con todas las comodidades      | Título + estandarte                 |
| **Veta viva**       | Presenciar un Latido mayor          | Título + 100 Polvo de Veta          |
| **Sin luz**         | 50 bloques de caverna sin antorchas | Título + 50 Polvo de Veta           |
| **Códice completo** | Leer las 5 ruinas                   | Receta del **Yunque de vetas** (D8) |

## 6. Recompensas y progresión

- **Polvo de Veta:** moneda blanda solo para cosméticos, comodidades y mejoras de
  la brújula; nunca vende poder que salte capas (D7).
- **Yunque de vetas:** mejora y repara herramientas; se desbloquea con el Códice
  completo (D8).
- **Títulos y cosméticos:** se muestran en el Diario y en el Faro; no afectan al combate.
- **Materiales de guardián:** las ofrendas dan uso a los materiales de criaturas
  (polvo de espora, hilo, esencia de raíz, fragmento de cuarzo, lumita, telurita).

## 7. Seguimiento y persistencia

- Todo se guarda en el campo aditivo `story` del registro del mundo (ver
  `docs/EVENTOS.md` §4); los guardados anteriores siguen cargando. Esquema
  previsto:

```text
story: {
  days,
  flags: { id: true },
  ruinsRead: [1, 3],
  guardians: { golem: "rendido" },
  journal: {
    dailySeed, completed: [...], polvo,
    progress: { "tarea@d3:parte": 2, "tarea@w1:biomas:2": 1 },
    week, milestones: [...], unlocks: [...]
  },
  stats: { bloquesRotos, antorchas, criaturas, capasVistas, biomasVistos, ... },
  decisions: {
    listen: { altos: 0, raices: 0, mares: 0, corazon: 0 },
    ruinsRead: 0..5,
    faros: { built, lit, comforts },
    hogar: 0..5,
    vinculo: [ids de encuentros completados],
    latido: "explorador" | "prospector",
    epilogue: "farera" | "escucha" | "sembradora" | "ultima-prospectora"
  }
}
```

- **Reglas de cálculo:** los contadores son acumulativos y deterministas; el
  epílogo se recalcula al abrir el modo abierto y se congela en el guardado.
  Cambiar de opinión antes del Altar cambia el futuro; después, solo la expansión
  puede añadir la elección de _La Durmiente_.
- **Campos del Diario (0.3):** `dailySeed` guarda el último día sincronizado,
  `week` la semana en curso, `completed` las claves de tarea cobradas
  (`id@d<día>` / `id@w<semana>`), `progress` los contadores del periodo,
  `milestones` los hitos permanentes conseguidos y `unlocks` las recompensas
  cosméticas o recetas desbloqueadas. Todo se sanea al cargar y los guardados
  anteriores siguen abriendo.

## 8. Pruebas de aceptación previstas

- `story` corrupto o desconocido se sanea sin perder el mundo.
- Mismo mundo y día → mismos encargos; los encargos sin sentido no se ofrecen.
- Un guardián no puede entregar su Semilla dos veces; en rendición no ataca ni
  recibe daño.
- El epílogo se calcula de forma pura a partir de `story.decisions`.
- Ningún encargo exige combate ni caduca con penalización.
- El Diario no muestra marcadores ni rutas en el mundo.
