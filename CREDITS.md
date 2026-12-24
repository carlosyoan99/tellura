# Créditos y licencias

Tellura prioriza assets generados por código (atlas 2D, geometrías Three.js y
audio procedural), pero permite recursos de terceros con licencia clara cuando
aportan una mejora real. Mantener identidad propia (sin marcas/nombres de otros
juegos).

## Fuentes tipográficas

- **Cinzel (SemiBold 600 / Bold 700)** — Copyright 2010 The Cinzel Project
  Authors. Licencia: **SIL Open Font License 1.1 (OFL-1.1)**.
  Fuente: https://github.com/google/fonts (familia Cinzel, OFL).
  Archivos: `src/assets/fonts/Cinzel-600.ttf`,
  `src/assets/fonts/Cinzel-700.ttf`.
  Uso: tipografía UI/títulos.

## Audio (SFX/UI)

- **Faro bell** (`faro-bell.ogg`) — grabación CC0. Licencia: **CC0 1.0 (dominio
  público)**. Fuente: https://commons.wikimedia.org/wiki/File:Bell_ring.ogg
  (subida por YleArkisto). Archivo: `src/assets/audio/faro-bell.ogg`. Uso:
  campana de faro (con fallback procedural).

- **Kenney Interface Sounds** (selección) — Kenney (kenney.nl). Licencia:
  **CC0 1.0**. Fuente: https://kenney.nl/assets/interface-sounds (mirror de
  referencia: https://github.com/Mcamento8/open-game-sfx-index). Archivos:
  `src/assets/audio/sfx/ui-confirm.ogg` (confirmation_002),
  `src/assets/audio/sfx/ui-error.ogg` (error_005),
  `src/assets/audio/sfx/ui-open.ogg` (open_002),
  `src/assets/audio/sfx/ui-close.ogg` (close_002),
  `src/assets/audio/sfx/ui-select.ogg` (select_001),
  `src/assets/audio/sfx/ui-scratch.ogg` (scratch_001),
  `src/assets/audio/sfx/glass.ogg` (glass_002). Uso: feedback UI.

- **Kenney UI Audio** (selección) — Kenney (kenney.nl). Licencia: **CC0 1.0**.
  Fuente: https://kenney.nl/assets/ui-audio (mirror:
  https://github.com/Mcamento8/open-game-sfx-index). Archivos:
  `src/assets/audio/sfx/ui-click.ogg` (click1),
  `src/assets/audio/sfx/ui-toggle.ogg` (switch2). Uso: clics/toggles UI.

- **Kenney RPG Audio** (selección) — Kenney (kenney.nl). Licencia: **CC0 1.0**.
  Fuente: https://kenney.nl/assets/rpg-audio (mirror:
  https://github.com/Mcamento8/open-game-sfx-index). Archivos:
  `src/assets/audio/sfx/pickup.ogg` (handleCoins),
  `src/assets/audio/sfx/pickup-soft.ogg` (cloth1),
  `src/assets/audio/sfx/chest-open.ogg` (doorOpen_1),
  `src/assets/audio/sfx/chest-close.ogg` (doorClose_1),
  `src/assets/audio/sfx/book-open.ogg` (bookOpen),
  `src/assets/audio/sfx/book-close.ogg` (bookClose),
  `src/assets/audio/sfx/equip.ogg` (metalClick),
  `src/assets/audio/sfx/slice.ogg` (knifeSlice),
  `src/assets/audio/sfx/latch.ogg` (metalLatch),
  `src/assets/audio/sfx/creak.ogg` (creak1). Uso: inventario/cofre/libro/recogida/ambiente.

- **Kenney Impact Sounds** (selección) — Kenney (kenney.nl). Licencia:
  **CC0 1.0**. Fuente: https://kenney.nl/assets/impact-sounds (mirror:
  https://github.com/Mcamento8/open-game-sfx-index). Archivos:
  `src/assets/audio/sfx/step-grass.ogg` (footstep_grass_000),
  `src/assets/audio/sfx/step-stone.ogg` (footstep_concrete_000),
  `src/assets/audio/sfx/mine-hit.ogg` (impactMining_000),
  `src/assets/audio/sfx/mine-hit2.ogg` (impactMining_001),
  `src/assets/audio/sfx/hit-soft.ogg` (impactGeneric_light_004). Uso: pasos/minado/golpe.

- **Kenney Digital Audio / Music Jingles** (selección) — Kenney (kenney.nl).
  Licencia: **CC0 1.0**. Fuentes: https://kenney.nl/assets/digital-audio,
  https://kenney.nl/assets/music-jingles (mirror:
  https://github.com/Mcamento8/open-game-sfx-index). Archivos:
  `src/assets/audio/sfx/powerup.ogg` (powerUp1),
  `src/assets/audio/sfx/jingle-discover.ogg` (jingles_HIT10),
  `src/assets/audio/sfx/jingle-milestone.ogg` (jingles_SAX07). Uso:
  descubrimiento/logro/hito.

> Nota: los assets de Kenney se usan como SFX de apoyo con fallback procedural;
> la identidad sonora principal de Tellura sigue siendo procedural (Web Audio).
