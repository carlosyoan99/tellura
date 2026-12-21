# TELLURA — Eventos del juego

> Versión 0.2 · Catálogo de lo que _ocurre_ en Tellura y cómo lo gestiona el código. Los números son puntos de partida **por equilibrar**. Reglas: ver `docs/HISTORIA.md` (tono), `docs/CRONICA.md` (Runa y futuros) y `docs/CARACTERISTICAS.md` (sistemas). Las decisiones **[D#]** están cerradas en `docs/DECISIONES.md`; las misiones y objetivos concretos están en `docs/MISIONES-Y-OBJETIVOS.md`.

## 1. Principios

1. **Deterministas:** todo evento «aleatorio» sale de `hash(semilla, día, id)`. Mismo mundo, mismos eventos.
2. **Escasos:** como máximo un encuentro activo a la vez y nunca en combate.
3. **Sin marcadores ni mensajes largos:** se avisa con el mundo (luz, sonido, vibración de la brújula).
4. **Cada evento da algo** (conocimiento, recurso o calma), nunca solo ruido.
5. **Nada se pierde por ignorarlo.**

## 2. Catálogo

### A. Ritmos del mundo (periódicos)

| Evento                 | Cuándo                                                                                  | Qué ocurre                                                                                                                                                               | Versión |
| ---------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| **Pulso**              | Cada 90 s (Altos), 60 s (Raíces), 45 s (Mares Huecos), 30 s (Corazón)                   | Ventana de 4 s: las vetas brillan al máximo y se oye el pulso. Si minas, colocas o escuchas dentro de la ventana: +25 % de velocidad de rotura y 20 % de un objeto extra | 0.4     |
| **Latido mayor**       | Cada 3 días de juego (el aviso sigue al modo: largo en Explorador, corto en Prospector) | Las vetas rebrotan (hasta el 80 % de su forma si conservan la raíz), las criaturas de cueva se agitan, los encargos del día valen el doble                               | 0.4     |
| **Noche**              | Ciclo existente                                                                         | Sombras violetas, hostiles de superficie (espora)                                                                                                                        | Hecho   |
| **Luna llena / nueva** | Cada 8 días (llena y nueva alternas)                                                    | Llena: vetas de superficie más visibles. Nueva: hostiles más activos                                                                                                     | 0.6     |
| **Lluvia y niebla**    | Por clima del bioma                                                                     | Lluvia: el Pulso se intensifica («el mundo bebe»). Niebla: menos alcance, más misterio                                                                                   | 0.6     |

### B. Campaña

| Evento                     | Disparador                   | Qué ocurre                                                                                                                                                                                       |
| -------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Primera noche**          | Primer anochecer del mundo   | Guion de la sección 3                                                                                                                                                                            |
| **Primer Faro**            | Encender un Faro             | Eco del Latido a 50 bloques: las vetas cercanas pulsan una vez; punto de reaparición                                                                                                             |
| **Lectura de ruina**       | Acercarse a una ruina        | Vibra la brújula y se añade el fragmento al Códice                                                                                                                                               |
| **Invocación de guardián** | Dejar la ofrenda en su altar | Música tensa con el Latido como percusión; combate; rendición, frase y Semilla                                                                                                                   |
| **Altar del Latido**       | Tres Semillas colocadas      | Silencio de 0,5 s, vetas iluminadas, cielo nuevo, línea final y modo abierto. El epílogo de Runa se elige por `story.decisions` (ver `docs/CRONICA.md` §5) y se muestra en la Crónica del Diario |

### C. Estructuras fijas (se generan con el mundo)

| Estructura                   | Dónde                                                    | Contenido                                                 |
| ---------------------------- | -------------------------------------------------------- | --------------------------------------------------------- |
| **5 ruinas de Faro antiguo** | 2 en Altos, 1 en Raíces, 1 en Mares Huecos, 1 en Corazón | Texto del Códice y eco al Escuchar                        |
| **3 altares de guardián**    | En el umbral de Raíces, en Mares Huecos y en el Corazón  | Cámara con la ofrenda y el guardián                       |
| **Altar del Latido**         | Fondo del mundo                                          | Receptáculo de las tres Semillas                          |
| **Marcas del abismo**        | Tres columnas de piedra pálida, una por capa             | Encenderlas con luz orienta la brújula al siguiente altar |
| **Embarcadero del eco**      | Orilla de un lago subterráneo de Mares Huecos            | Ruina 4 y punto de encuentro de la Fanal                  |
| **Altar menor**              | Cerca de cada guardián, a partir del Eco del Corazón     | Canje de Polvo de Veta y pista del siguiente guardián     |

### D. Encuentros opcionales (los genera el Director)

| Encuentro                       | Condición                                  | Qué ocurre                                                                                                                         | Recompensa                                           |
| ------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| **Trufero solitario («Trufo»)** | Noche, cerca de tu Faro, sin manada        | Si le das de comer te sigue un día y desentierra vetas ocultas; se va al amanecer. Es siempre el mismo y tiene nombre en el Diario | Minerales raros; sobre todo, calma                   |
| **Zorro de cuarzo guía**        | Zorro que huye de ti                       | Si lo sigues ~30 s sin correr, o le dejas comida, te lleva a un nido de cuarzo. Una vez por día de juego                           | Geoda con mineral raro y un fragmento de memoria     |
| **Fanal perdida**               | Cueva somera, lejos de lagos               | Si la iluminas (antorchas a 3 bloques) te guía a su lago                                                                           | **Luz de fanal** (flota y no se apaga con el agua)   |
| **La linterna que no se apagó** | Bosque o abedular; cofre cubierto de musgo | Un sendero lleva a una caverna iluminada por un farol de cristal natural                                                           | Materiales para el farol portátil o cuerda reforzada |
| **Vigilia del primer pulso**    | Tras agotar una veta                       | Esperar con el farol a que llegue el Latido y verla rebrotar                                                                       | Adorno para el Faro                                  |
| **Eco del Corazón**             | Corazón, quieto un rato                    | Latido más lento y vibración sutil; seguirlo lleva a un Altar menor                                                                | Pista del siguiente guardián                         |

Los encuentros «El nido del zorro blanco» y «El eco del agua quieta» de tu crónica quedan fusionados con **Zorro guía** y **Embarcadero del eco + Fanal perdida**.

### E. Eventos raros del mundo (deterministas)

Se disparan con `hash(semilla, día, id)` a partir del día 3, con enfriamiento de 5–6 días y como máximo un evento activo. Solo avisan con una línea breve; no interrumpen el juego ni dan objetos.

| Evento                       | Capa / condición | Qué ocurre                                              |
| ---------------------------- | ---------------- | ------------------------------------------------------- |
| **Estrella fugaz**           | Altos, noche     | Cruza el cielo una estrella fugaz.                      |
| **Susurro de raíces**        | Raíces           | Las raíces murmuran y el Latido responde una vez.       |
| **Fuego fatuo de los Mares** | Mares Huecos     | Una luz pálida cruza los lagos y se apaga al acercarse. |
| **Eco del Corazón**          | Corazón          | El Corazón late más despacio, como si escuchara.        |

### F. Muerte

| Evento         | Qué ocurre                                                                                     |
| -------------- | ---------------------------------------------------------------------------------------------- |
| **Morir**      | Silencio, una línea con la causa y las coordenadas de la mochila (ya implementado). Sin música |
| **Reaparecer** | Último Faro, o el anclaje de cuerda si está más cerca; si no hay ninguno, el punto de inicio   |

## 3. Guion de la primera noche

Sin tutorial ni texto. Cada paso se activa por una condición y no se repite.

| Minutos | Qué debe pasar    | Disparador                                                                                                        |
| ------- | ----------------- | ----------------------------------------------------------------------------------------------------------------- |
| 0–2     | Calma y soledad   | Ninguno; la brújula vibra al apuntar a algo                                                                       |
| 2–5     | Descubre una veta | Primera veta a la vista: anillo sutil y un latido. Si no pulsa Q en 3 s, aparece **una vez** el icono de la tecla |
| 5–15    | Primer refugio    | Al caer el día: el hambre y el frío avisan                                                                        |
| 15–30   | La noche          | Oscuridad total, vetas brillando lejos, Latido lejano. Es el momento memorable                                    |
| 30–60   | Primer Faro       | El mundo devuelve el eco                                                                                          |

**Criterio de éxito:** un jugador nuevo ha pulsado Q en los primeros 10 minutos sin que nadie se lo diga.

## 4. El Director de Eventos (técnico)

Módulo nuevo `src/story/`, **lógica pura** (sin Three.js ni DOM), probado con `node:test` como el resto.

- **`EventDirector`:** recibe una instantánea (`día`, `hora`, `capa`, `bioma`, `luz`, `banderas`, `posición`) y decide qué eventos disparar. Aplica enfriamientos y la regla de «uno a la vez».
- **Datos, no código:** cada evento es un objeto `{ id, tipo, condiciones, duración, recompensa, repetición }` en una tabla.
- **Reloj de días:** hoy `Game.time` se puede saltar con la tecla T, así que hace falta un contador **`days`** que solo avanza al cruzar un amanecer real. Es la base del Latido mayor y de los encargos.
- **Determinismo:** `hash(semilla, days, idEvento)` decide si ocurre y dónde; nunca `Math.random()`.
- **Bus de eventos de juego:** `game.events.emit('bloque_roto', {...})`. Lo escuchan estadísticas, Diario, Director y `AudioEngine` (que traduce eventos a sonidos espaciales sin tocar la lógica; ver `src/audio/` y `docs/CARACTERISTICAS.md`).
- **Estructuras:** se generan con el terreno (determinista por semilla) en anillos alrededor del origen, y se registran para que la brújula las encuentre:

| Estructura                           | Anillo desde el origen (por equilibrar) |
| ------------------------------------ | --------------------------------------- |
| Ruinas en Altos                      | 120–250 y 250–450 bloques               |
| Ruina de Raíces                      | 300–600                                 |
| Ruina de Mares Huecos                | 400–700                                 |
| Ruina del Corazón y Altar del Latido | 500–800                                 |
| Altares de guardián                  | Junto a la ruina de su capa             |

- **Persistencia:** un campo nuevo `story` en el registro del mundo. Es **aditivo** (los guardados actuales siguen cargando, como pasó con `entities`) y se valida al cargar.

```text
story: {
  days, flags: { id: true },
  ruinsRead: [1,3], guardians: { golem: "rendido" },
  journal: { dailySeed, completed: [...], progress: {...}, polvo, week, milestones: [...], unlocks: [...] },
  stats: { bloquesRotos: {...}, antorchas, criaturas: {...}, capasVistas: [...], biomasVistos: [...] },
  decisions: {
    listen: { altos, raices, mares, corazon }, ruinsRead,
    faros: { built, lit, comforts }, hogar, vinculo: [...],
    latido, epilogue
  }
}
```

El esquema completo de `story.decisions`, su cálculo y las misiones que lo
alimentan están en `docs/MISIONES-Y-OBJETIVOS.md` §7.

## 5. Pruebas previstas

Determinismo (misma semilla y día, mismos eventos), enfriamientos, un solo encuentro activo, el reloj de días ignorando la tecla T, validación de `story` corrupto, y que ninguna estructura caiga fuera de su capa.

## 6. Hitos de implementación

1. ✅ Bus de eventos, contador de días y estadísticas (`src/story/EventBus.js`, `DaysClock.js`, `Story.js`, `EventDirector.js`; el reloj ignora la tecla T y `story` se guarda y sanea).
2. Pulso por capa y Latido mayor, con sus ventanas.
3. Estructuras y ruinas, con el Códice.
4. Encuentros (empezando por Zorro guía y Trufero solitario, que reutilizan criaturas existentes).
5. Guardianes y Altar.
