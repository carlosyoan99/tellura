// Estado atmosférico del cielo (paleta día/noche/crepúsculo, sol, luna, nubes).
// Lógica pura y determinista: sin Three.js ni DOM. Se prueba en Node.
import { clamp, lerp, smoothstep } from "../core/MathUtils.js";
import { DAY_LENGTH } from "../config.js";

// Paleta base en sRGB (#rrggbb). El crepúsculo distingue amanecer (rosado)
// de atardecer (cálido anaranjado).
export const SKY_PALETTE = {
  dayZenith: "#2b63d6",
  dayHorizon: "#bfe2ff",
  nightZenith: "#03060f",
  nightHorizon: "#0b142a",
  dawnZenith: "#4c5ca8",
  dawnHorizon: "#ff9d82",
  duskZenith: "#453a84",
  duskHorizon: "#ff7b3e",

  dayLight: "#fffaf0",
  nightLight: "#6a82d8",
  dawnLight: "#ffc3a5",
  duskLight: "#ffb277",

  daySun: "#fff3cf",
  dawnSun: "#ffb27a",
  duskSun: "#ff8a42",
  moon: "#dfe7ff",
  moonLight: "#8ea8ff",

  dayCloudLit: "#fffaf2",
  dayCloudShade: "#8ea8d4",
  dayCloudWarm: "#fff2dc",
  nightCloudLit: "#4b5a86",
  nightCloudShade: "#0e1527",
  nightCloudWarm: "#3a4d7c",
  dawnCloudLit: "#ffd6c8",
  dawnCloudShade: "#6a5c8f",
  duskCloudLit: "#ffcaa0",
  duskCloudShade: "#664b82",
  twilightCloudWarm: "#ff9a5c",
};

// smoothstep clásico de dos bordes (MathUtils.smoothstep es solo la curva).
const sstep = (a, b, x) => smoothstep(clamp((x - a) / (b - a), 0, 1));

function parseHex(hex) {
  const h = String(hex).replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function toHex(rgb) {
  const c = (v) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, "0");
  return `#${c(rgb[0])}${c(rgb[1])}${c(rgb[2])}`;
}

/** Mezcla dos colores #rrggbb en espacio sRGB. */
export function mixHex(a, b, t) {
  const k = clamp(Number(t) || 0, 0, 1);
  const A = parseHex(a),
    B = parseHex(b);
  return toHex([lerp(A[0], B[0], k), lerp(A[1], B[1], k), lerp(A[2], B[2], k)]);
}

/** Cobertura de nubes: varía despacio con el tiempo del mundo (0.42..0.6). */
export function cloudCover(time) {
  const t = Number(time) || 0;
  return clamp(
    0.5 + 0.055 * Math.sin(t * 0.008) + 0.03 * Math.sin(t * 0.021 + 1.2),
    0.42,
    0.6,
  );
}

/**
 * Calcula todo el estado del cielo para `time` (segundos de mundo).
 * `time = 0` es el amanecer, `DAY_LENGTH / 4` el mediodía.
 */
export function skyState(time, dayLength = DAY_LENGTH) {
  const P = SKY_PALETTE;
  const len = Math.max(1, Number(dayLength) || DAY_LENGTH);
  const t = Number(time) || 0;
  const frac = (((t % len) + len) % len) / len;
  const angle = frac * Math.PI * 2;
  const elev = Math.sin(angle);
  const cosA = Math.cos(angle);

  // Luz del día (0 noche .. 1 mediodía) y crepúsculo (campana en el horizonte)
  const dayT = smoothstep(clamp((elev + 0.1) / 0.34, 0, 1));
  const daylight = lerp(0.18, 1.0, dayT);
  const morning = sunriseMix(cosA);
  const sunset = Math.exp(-Math.pow(elev / 0.24, 2));

  const twilightZenith = mixHex(P.duskZenith, P.dawnZenith, morning);
  const twilightHorizon = mixHex(P.duskHorizon, P.dawnHorizon, morning);
  const twilightLight = mixHex(P.duskLight, P.dawnLight, morning);
  const twilightSun = mixHex(P.duskSun, P.dawnSun, morning);

  const zenith = mixHex(
    mixHex(P.nightZenith, P.dayZenith, dayT),
    twilightZenith,
    sunset * 0.5 * (1 - dayT * 0.35),
  );
  const horizon = mixHex(
    mixHex(P.nightHorizon, P.dayHorizon, dayT),
    twilightHorizon,
    sunset * 0.82,
  );
  const fog = mixHex(horizon, zenith, 0.22);

  const lightColor = mixHex(
    mixHex(P.nightLight, P.dayLight, dayT),
    twilightLight,
    sunset * 0.85 * (1 - dayT * 0.3),
  );

  // Dirección del sol: sale por +X y se pone por -X, con leve inclinación en Z.
  const sx = Math.cos(angle),
    sy = Math.sin(angle),
    sz = 0.28;
  const sl = Math.hypot(sx, sy, sz) || 1;
  const sunDir = [sx / sl, sy / sl, sz / sl];

  const sunDisc = mixHex(P.daySun, twilightSun, sunset * 0.85);
  const sunStrength = clamp((elev + 0.05) / 0.22, 0, 1);
  const moonStrength = clamp((-elev + 0.12) / 0.25, 0, 1);

  // Niebla cálida hacia el sol (para el shader de chunks y criaturas).
  const sunFogColor = mixHex(fog, sunDisc, 0.55);
  const sunFogStrength = clamp(0.12 + sunset * 0.68, 0, 1);

  // Nubes
  const cloudLit = mixHex(
    mixHex(P.nightCloudLit, P.dayCloudLit, dayT),
    mixHex(P.duskCloudLit, P.dawnCloudLit, morning),
    sunset * 0.85,
  );
  const cloudShade = mixHex(
    mixHex(P.nightCloudShade, P.dayCloudShade, dayT),
    mixHex(P.duskCloudShade, P.dawnCloudShade, morning),
    sunset * 0.7,
  );
  const cloudWarm = mixHex(
    mixHex(P.nightCloudWarm, P.dayCloudWarm, dayT),
    P.twilightCloudWarm,
    sunset * 0.9,
  );

  // Brillo crepuscular del domo (cinturón de Venus + calidez del horizonte)
  const twilightGlow = mixHex("#000000", twilightHorizon, sunset * 0.9);
  const sunGlow = mixHex(
    mixHex("#ffffff", P.dawnSun, 0.5),
    twilightSun,
    sunset,
  );

  const sunOpacity = clamp((elev + 0.15) / 0.2, 0, 1);
  const moonOpacity = clamp((-elev + 0.15) / 0.2, 0, 1);
  const starsOpacity = clamp(1 - sstep(-0.02, 0.2, elev), 0, 1);

  return {
    frac,
    angle,
    elev,
    dayT,
    daylight,
    sunset,
    morning,
    zenith,
    horizon,
    mid: mixHex(horizon, zenith, 0.45),
    bottom: mixHex("#000000", horizon, 0.3),
    fog,
    lightColor,
    sunDir,
    sunDisc,
    sunColor: mixHex(P.daySun, twilightSun, sunset),
    sunStrength,
    moonColor: P.moonLight,
    moonDisc: P.moon,
    moonStrength,
    sunFogColor,
    sunFogStrength,
    cloudLit,
    cloudShade,
    cloudWarm,
    cloudCover: cloudCover(t),
    twilightGlow,
    sunGlow,
    sunGlowStrength: sunset * 0.85 + 0.12,
    sunVisible: elev > -0.2,
    sunOpacity,
    sunHaloOpacity: clamp((elev + 0.25) / 0.35, 0, 1) * (0.55 + 0.4 * sunset),
    moonVisible: elev < 0.2,
    moonOpacity,
    moonHaloOpacity: clamp((-elev + 0.2) / 0.3, 0, 1) * 0.55,
    starsOpacity,
    // Calidez del ambiente nocturno para criaturas
    nightAmbient: mixHex(P.nightLight, "#000000", 0.45),
  };
}

// Amanecer (1) frente a atardecer (0); en el resto del ciclo queda suavizado.
function sunriseMix(cosA) {
  return sstep(-0.2, 0.3, cosA);
}
