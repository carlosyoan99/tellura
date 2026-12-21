# Verificación manual (1.0 jugable)

Lista de QA manual para navegador/Tauri. **Sin builds automáticos**: compilar/empaquetar
solo lo hace el usuario. Ejecutar antes `npm test` y `npm run prettier:check` cuando
haya cambios de código.

## Preparación rápida

- Crear mundo nuevo (semilla conocida) y otro mundo viejo si existe (migración).
- Probar al menos una sesión corta (10–15 min) y una larga (30+ min).
- Anotar FPS percibido, tirones, errores de consola y pasos para reproducir.
- Verificar en distancia de render normal (6) y máxima (10).

## 1) Onboarding

- [ ] Primera partida: aparece objetivo inicial claro (sin muro de texto).
- [ ] Controles básicos responden: mover, saltar, agacharse, sprint, romper/colocar.
- [ ] HUD legible: vida/hambre/oxígeno/hotbar visibles sin tapar el juego.
- [ ] Primer crafteo posible (mesa/herramienta básica) con feedback comprensible.
- [ ] Mensajes/diario inicial no bloquean el control ni se solapan.
- [ ] Acceso a créditos: pestaña/panel **Créditos** visible y legible desde el menú (y desde pausa/creación cuando aplica).
- [ ] Reabrir mundo conserva posición, inventario y estado del onboarding.

## 2) Biomas, cuevas y fauna

- [ ] Superficie muestra biomas distintos (terreno, color/vegetación coherente).
- [ ] Transiciones de bioma sin cortes bruscos imposibles de cruzar.
- [ ] Cuevas accesibles: entrada, iluminación local, minerales/vetas visibles.
- [ ] Fauna pasiva aparece en superficie en condiciones normales.
- [ ] Hostiles aparecen de noche/cueva según dificultad/ajustes; no invaden spawn seguro de forma injusta.
- [ ] Criaturas no quedan atrapadas en bucles obvios al colisionar (observar 1–2 min).
- [ ] Al alejarse y volver, el comportamiento sigue siendo estable (sin duplicados visibles).

## 3) Visual

- [ ] Día/noche y clima se leen bien (lluvia/nieve/niebla sin ocultar todo).
- [ ] Agua y lava tienen animación y transparencia esperada.
- [ ] Iluminación de antorchas/faroles/sol distingue zonas seguras y peligrosas.
- [ ] Modelos/animaciones de jugador y criaturas sin deformaciones graves.
- [ ] Partículas/efectos no tapan la retícula ni el HUD.
- [ ] Fotosensible/movimiento reducido: sin flashes fuertes; sacudidas reducidas.
- [ ] Accesibilidad visual: escala UI, modo daltónico y subtítulos funcionan.

## 4) Historias paralelas

- [ ] Escuchar (Q): activa, muestra pistas, consume tiempo/hambre según diseño y termina limpio.
- [ ] Pulso/Latido visible/audible cuando corresponde; no spamea en reposo.
- [ ] Diario (J): registra eventos clave y se puede abrir/cerrar sin romper estado.
- [ ] Encuentros (Trufo, Zorro guía, Fanal perdida): aparecen y dejan rastro en diario/estado.
- [ ] Guardianes: ofrenda, rendición y consecuencias funcionan; sin bloqueo de progresión.
- [ ] Faros: encender, cargar con polvo de espora, viajar (Tab) y reaparecer coherente.
- [ ] Semilla / Altar del Latido / final: secuencia completa sin estado roto.

## 5) Balance y rendimiento

- [ ] Supervivencia: caída/ahogo/lava/oscuridad dañan de forma entendible (no punitiva invisible).
- [ ] Comida, cama y muerte/mochila permiten recuperarse sin perder el mundo.
- [ ] Costos de crafteo/recetas básicas son alcanzables en la primera sesión.
- [ ] Distancia de render 6 estable; distancia 10 usable en máquina objetivo (anotar FPS).
- [ ] Sin tirones graves al explorar terreno nuevo (generación/meshing progresivo).
- [ ] Colocar/romper bloques responde al instante; sin retrasos acumulados.
- [ ] Guardado automático no congela el juego de forma perceptible.
- [ ] Sesión larga (30+ min): sin degradación sostenida de FPS ni crecimiento anormal de memoria.

## Casos de agua y bordes de chunk

- [ ] Agua quieta: se mantiene nivelada; no desaparece sola.
- [ ] Verter agua en pendiente: fluye hacia abajo/lados, sin bucles infinitos.
- [ ] Dos fuentes de agua adyacentes: rellenan hueco de forma estable.
- [ ] Agua junto a borde de chunk: no deja huecos visuales al cruzar el límite.
- [ ] Colocar/quitar bloque en borde de chunk: el chunk vecino se remalla (sin agujeros).
- [ ] Romper bloque que contiene agua en borde: la actualización cruza al chunk vecino.
- [ ] Lava en borde de chunk: fluye y se renderiza sin cortes raros.
- [ ] Viajar rápido/correr cruzando varios bordes: no aparecen chunks faltantes permanentes.
- [ ] Guardar y recargar junto a agua/borde: el nivel de líquido y bloques persisten.
- [ ] Cargar mundo donde el jugador quedó cerca de un borde: sin caída al vacío por chunk tardío.

## Persistencia y regresiones

- [ ] Guardar/cargar conserva mundo, inventario, historia y ajustes.
- [ ] Exportar mundo `.tellura` e importar: contenido equivalente (posición, inventario, historia, bloques editados).
- [ ] Mundo antiguo abre sin errores (campos nuevos opcionales).
- [ ] Entidades lejanas no persisten (decisión D13), sin duplicación al volver.
- [ ] No hay errores rojos repetidos en consola durante juego normal.

## Plataforma / escritorio

- [ ] Tauri (desktop): botón **Salir del juego** guarda y cierra la app limpiamente.
- [ ] Web: la acción de salir vuelve al menú sin error (sin cierre forzado de pestaña).
- [ ] Reanudar tras salir/volver a abrir: el último guardado se carga correctamente.

## Cierre alpha (checklist real)

Usar esta lista como gate manual antes de dar un alpha por cerrable. Marcar cada ítem con evidencia (semilla, fecha, plataforma, FPS observado, resultado).

- [ ] **Flujo canónico completo (mundo nuevo, semilla conocida):**
  - [ ] Acto 0: sobrevive la primera noche, usa **Escuchar (Q)**, enciende un Faro, obtiene pico de piedra + horno.
  - [ ] Acto I (Raíces): lee Ruina 3, reúne ofrenda del Gólem de musgo, lo invoca, se rinde y entrega Semilla I (una sola vez).
  - [ ] Acto II (Mares Huecos): lee Ruina 4, reúne ofrenda de la Tejedora, se rinde y entrega Semilla II.
  - [ ] Acto III (Corazón): lee Ruina 5, reúne ofrenda del Coloso, se rinde y entrega Semilla III.
  - [ ] Final: coloca las 3 Semillas en el Altar del Latido, se reproduce el recuerdo del Corazón, `ending` queda activo y se abre el modo abierto; Crónica/Diario reflejan el cierre.
  - [ ] Sin bloqueadores de progresión, sin estado roto, sin softlock de controles/UI.
- [ ] **Guardado / exportar / importar:**
  - [ ] Guardado automático/manual conserva mundo, posición, inventario, historia y ajustes.
  - [ ] Exportar genera `.tellura` válido; importar lo restaura con contenido equivalente.
  - [ ] Reabrir mundo importado/antiguo no pierde campos nuevos (migración aditiva) ni duplica entidades.
- [ ] **Agua en bordes de chunk:**
  - [ ] Sin huecos visuales al cruzar límites de chunk (agua quieta y en flujo).
  - [ ] Colocar/quitar bloques y verter/romper cerca de borde remalla vecinos correctamente.
  - [ ] Guardar/recargar junto a borde conserva líquidos y bloques (ver sección "Casos de agua y bordes de chunk").
- [ ] **Rendimiento en distancia de render (RD) alta:**
  - [ ] RD 6 estable en sesión normal.
  - [ ] RD 10 (alto) usable en máquina objetivo: sin tirones graves al generar chunks, sin degradación sostenida en 30+ min; anotar FPS y plataforma.
  - [ ] Cambiar RD y continuar jugando no rompe chunks/cielo/HUD.
- [ ] **Tauri: botón Salir del juego:**
  - [ ] En desktop (Tauri) el botón **Salir del juego** guarda y cierra la app sin pérdida de datos.
  - [ ] En web la misma acción devuelve al menú sin error de consola.
- [ ] **Acceso a créditos:**
  - [ ] Créditos accesibles desde menú (y pausa/creación cuando aplica), legibles, sin tapar ni bloquear navegación.

## Criterio de salida “1.0 jugable”

- Los 5 pilares tienen checks críticos en verde.
- No hay bloqueadores: crash, pérdida de guardado, bloqueo de progresión o caída al vacío.
- Agua/bordes de chunk sin fugas visuales ni bucles de actualización evidentes.
- Rendimiento aceptable en distancia 6 y degradación comprensible en distancia 10.
