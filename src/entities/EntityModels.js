// Modelos de las criaturas como cajas. s = tamaño, p = centro respecto a los pies,
// c = color, e = emisivo (brilla en la oscuridad), a = animación
// (legA/legB: patas; wingL/wingR; head: cabeza; tail; armA/armB; sweepA/sweepB; wisp).
// Las partes con la misma animación y el mismo pivote se fusionan al dibujar.
// Miran hacia -Z.

// Patas con casco: casco y pata comparten pivote (cadera) para que no se separen.
const hoofLeg = (x, z, hipY, len, w, c, hoof, a) => {
  const pivot = [x, hipY, z];
  return [
    { s: [w, len, w], p: [x, hipY - len / 2, z], pivot, c, a },
    {
      s: [w + 0.02, 0.1, w + 0.04],
      p: [x, 0.05, z],
      pivot,
      c: hoof,
      a,
    },
  ];
};

const eyes = (y, z, c, w = 0.12, e = false, pivot = null, a = null) => [
  { s: [w, w, 0.05], p: [-0.12, y, z], c, e, pivot, a },
  { s: [w, w, 0.05], p: [0.12, y, z], c, e, pivot, a },
];

const EYE_GLINT = "#f8f4ea";

// Pivotes compartidos por las partes de cada grupo animado.
const HEAD_PIVOT_LANUDO = [0, 0.96, -0.56];
const HEAD_PIVOT_TRUFERO = [0, 0.62, -0.4];
const HEAD_PIVOT_TRUFERO_TAIL = [0, 0.62, 0.44];
const HEAD_PIVOT_PICO = [0, 0.64, -0.16];
const HEAD_PIVOT_PICO_TAIL = [0, 0.62, 0.26];
const HEAD_PIVOT_ZORRO = [0, 0.52, -0.36];
const HEAD_PIVOT_ZORRO_TAIL = [0, 0.5, 0.4];
const HEAD_PIVOT_ESPORA = [0, 0.72, 0];
const HEAD_PIVOT_ESPECTRO = [0, 1.5, 0];
const HEAD_PIVOT_ESPECTRO_ARM = [-0.35, 1.45, -0.05];
const HEAD_PIVOT_ESPECTRO_ARM_R = [0.35, 1.45, -0.05];

export const MODELS = {
  lanudo: {
    parts: [
      // Cuerpo lanudo y mechones
      { s: [0.84, 0.66, 1.06], p: [0, 0.74, 0.02], c: "#e8dcc0" },
      { s: [0.92, 0.32, 1.18], p: [0, 1.0, 0], c: "#f4ecd8" },
      { s: [0.34, 0.24, 0.36], p: [-0.24, 1.14, 0.12], c: "#f7f0e0" },
      { s: [0.3, 0.22, 0.32], p: [0.26, 1.12, 0.3], c: "#f1e8d6" },
      { s: [0.28, 0.22, 0.3], p: [0.04, 1.17, -0.26], c: "#faf4e8" },
      { s: [0.26, 0.2, 0.26], p: [-0.28, 1.05, 0.5], c: "#efe6d2" },
      { s: [0.78, 0.16, 0.94], p: [0, 0.42, 0.02], c: "#d4c6a8" },
      // Cola
      {
        s: [0.2, 0.24, 0.2],
        p: [0, 0.88, 0.66],
        pivot: [0, 0.94, 0.54],
        c: "#f4ecd8",
        a: "tail",
      },
      {
        s: [0.18, 0.18, 0.16],
        p: [0, 0.8, 0.74],
        pivot: [0, 0.94, 0.54],
        c: "#faf4e8",
        a: "tail",
      },
      // Cabeza con pivote en el cuello
      {
        s: [0.46, 0.44, 0.48],
        p: [0, 1.02, -0.76],
        pivot: HEAD_PIVOT_LANUDO,
        c: "#6e5238",
        a: "head",
      },
      {
        s: [0.5, 0.16, 0.44],
        p: [0, 1.24, -0.7],
        pivot: HEAD_PIVOT_LANUDO,
        c: "#faf4e8",
        a: "head",
      },
      {
        s: [0.28, 0.22, 0.18],
        p: [0, 0.92, -1.04],
        pivot: HEAD_PIVOT_LANUDO,
        c: "#d8b89e",
        a: "head",
      },
      {
        s: [0.1, 0.08, 0.06],
        p: [0, 0.96, -1.14],
        pivot: HEAD_PIVOT_LANUDO,
        c: "#3a2a1e",
        a: "head",
      },
      {
        s: [0.16, 0.1, 0.24],
        p: [-0.31, 1.15, -0.68],
        pivot: HEAD_PIVOT_LANUDO,
        c: "#c9b8a0",
        a: "head",
      },
      {
        s: [0.16, 0.1, 0.24],
        p: [0.31, 1.15, -0.68],
        pivot: HEAD_PIVOT_LANUDO,
        c: "#c9b8a0",
        a: "head",
      },
      {
        s: [0.07, 0.17, 0.08],
        p: [-0.2, 1.32, -0.64],
        pivot: HEAD_PIVOT_LANUDO,
        c: "#cbb894",
        a: "head",
      },
      {
        s: [0.07, 0.17, 0.08],
        p: [0.2, 1.32, -0.64],
        pivot: HEAD_PIVOT_LANUDO,
        c: "#cbb894",
        a: "head",
      },
      ...eyes(1.06, -1.0, "#1a1208", 0.1, false, HEAD_PIVOT_LANUDO, "head"),
      {
        s: [0.03, 0.03, 0.02],
        p: [-0.15, 1.08, -1.03],
        pivot: HEAD_PIVOT_LANUDO,
        c: EYE_GLINT,
        a: "head",
      },
      {
        s: [0.03, 0.03, 0.02],
        p: [0.09, 1.08, -1.03],
        pivot: HEAD_PIVOT_LANUDO,
        c: EYE_GLINT,
        a: "head",
      },
      ...hoofLeg(-0.27, -0.4, 0.5, 0.5, 0.2, "#a9b4c4", "#6f6258", "legA"),
      ...hoofLeg(0.27, -0.4, 0.5, 0.5, 0.2, "#a9b4c4", "#6f6258", "legB"),
      ...hoofLeg(-0.27, 0.42, 0.5, 0.5, 0.2, "#a9b4c4", "#6f6258", "legB"),
      ...hoofLeg(0.27, 0.42, 0.5, 0.5, 0.2, "#a9b4c4", "#6f6258", "legA"),
    ],
  },
  trufero: {
    parts: [
      { s: [0.72, 0.52, 0.92], p: [0, 0.54, 0], c: "#c98a6a" },
      { s: [0.64, 0.16, 0.78], p: [0, 0.32, 0], c: "#d9a48a" },
      { s: [0.22, 0.16, 0.62], p: [0, 0.84, 0.06], c: "#8f5b44" },
      { s: [0.2, 0.06, 0.26], p: [-0.24, 0.8, -0.14], c: "#a96a50" },
      { s: [0.16, 0.06, 0.2], p: [0.28, 0.78, 0.22], c: "#a96a50" },
      // Cola rizada
      {
        s: [0.1, 0.12, 0.26],
        p: [0, 0.64, 0.56],
        pivot: HEAD_PIVOT_TRUFERO_TAIL,
        c: "#a8705a",
        a: "tail",
      },
      {
        s: [0.14, 0.12, 0.12],
        p: [0, 0.68, 0.72],
        pivot: HEAD_PIVOT_TRUFERO_TAIL,
        c: "#8f5b44",
        a: "tail",
      },
      // Cabeza con pivote en el cuello
      {
        s: [0.5, 0.46, 0.46],
        p: [0, 0.65, -0.65],
        pivot: HEAD_PIVOT_TRUFERO,
        c: "#d49a7a",
        a: "head",
      },
      {
        s: [0.32, 0.22, 0.18],
        p: [0, 0.57, -0.94],
        pivot: HEAD_PIVOT_TRUFERO,
        c: "#b26e52",
        a: "head",
      },
      {
        s: [0.2, 0.14, 0.06],
        p: [0, 0.57, -1.03],
        pivot: HEAD_PIVOT_TRUFERO,
        c: "#6e4632",
        a: "head",
      },
      {
        s: [0.045, 0.05, 0.03],
        p: [-0.055, 0.57, -1.07],
        pivot: HEAD_PIVOT_TRUFERO,
        c: "#3a2418",
        a: "head",
      },
      {
        s: [0.045, 0.05, 0.03],
        p: [0.055, 0.57, -1.07],
        pivot: HEAD_PIVOT_TRUFERO,
        c: "#3a2418",
        a: "head",
      },
      {
        s: [0.055, 0.15, 0.06],
        p: [-0.17, 0.53, -1.0],
        pivot: HEAD_PIVOT_TRUFERO,
        c: "#f0e6d2",
        a: "head",
      },
      {
        s: [0.055, 0.15, 0.06],
        p: [0.17, 0.53, -1.0],
        pivot: HEAD_PIVOT_TRUFERO,
        c: "#f0e6d2",
        a: "head",
      },
      {
        s: [0.16, 0.2, 0.09],
        p: [-0.22, 0.94, -0.56],
        pivot: HEAD_PIVOT_TRUFERO,
        c: "#a8705a",
        a: "head",
      },
      {
        s: [0.16, 0.2, 0.09],
        p: [0.22, 0.94, -0.56],
        pivot: HEAD_PIVOT_TRUFERO,
        c: "#a8705a",
        a: "head",
      },
      {
        s: [0.09, 0.12, 0.05],
        p: [-0.22, 0.93, -0.62],
        pivot: HEAD_PIVOT_TRUFERO,
        c: "#d9a48a",
        a: "head",
      },
      {
        s: [0.09, 0.12, 0.05],
        p: [0.22, 0.93, -0.62],
        pivot: HEAD_PIVOT_TRUFERO,
        c: "#d9a48a",
        a: "head",
      },
      ...eyes(0.74, -0.88, "#1a1208", 0.08, false, HEAD_PIVOT_TRUFERO, "head"),
      {
        s: [0.03, 0.03, 0.02],
        p: [-0.14, 0.76, -0.91],
        pivot: HEAD_PIVOT_TRUFERO,
        c: EYE_GLINT,
        a: "head",
      },
      {
        s: [0.03, 0.03, 0.02],
        p: [0.1, 0.76, -0.91],
        pivot: HEAD_PIVOT_TRUFERO,
        c: EYE_GLINT,
        a: "head",
      },
      ...hoofLeg(-0.22, -0.3, 0.3, 0.3, 0.18, "#a8705a", "#5a3e2e", "legA"),
      ...hoofLeg(0.22, -0.3, 0.3, 0.3, 0.18, "#a8705a", "#5a3e2e", "legB"),
      ...hoofLeg(-0.22, 0.3, 0.3, 0.3, 0.18, "#a8705a", "#5a3e2e", "legB"),
      ...hoofLeg(0.22, 0.3, 0.3, 0.3, 0.18, "#a8705a", "#5a3e2e", "legA"),
    ],
  },
  pico: {
    parts: [
      { s: [0.42, 0.36, 0.56], p: [0, 0.45, 0], c: "#3aa6a0" },
      { s: [0.32, 0.2, 0.38], p: [0, 0.36, -0.04], c: "#e8f2e8" },
      { s: [0.36, 0.18, 0.4], p: [0, 0.58, 0.04], c: "#2e8a85" },
      // Cola
      {
        s: [0.18, 0.09, 0.36],
        p: [0, 0.62, 0.46],
        pivot: HEAD_PIVOT_PICO_TAIL,
        c: "#2e8a85",
        a: "tail",
      },
      {
        s: [0.1, 0.06, 0.18],
        p: [0, 0.68, 0.62],
        pivot: HEAD_PIVOT_PICO_TAIL,
        c: "#7a5cc0",
        a: "tail",
      },
      {
        s: [0.14, 0.06, 0.1],
        p: [0, 0.64, 0.74],
        pivot: HEAD_PIVOT_PICO_TAIL,
        c: "#f0a030",
        a: "tail",
      },
      // Cabeza con cresta
      {
        s: [0.28, 0.3, 0.28],
        p: [0, 0.76, -0.28],
        pivot: HEAD_PIVOT_PICO,
        c: "#4ac0b8",
        a: "head",
      },
      {
        s: [0.08, 0.18, 0.1],
        p: [0, 0.96, -0.26],
        pivot: HEAD_PIVOT_PICO,
        c: "#7a5cc0",
        a: "head",
      },
      {
        s: [0.06, 0.12, 0.08],
        p: [0, 0.9, -0.14],
        pivot: HEAD_PIVOT_PICO,
        c: "#8a6ad0",
        a: "head",
      },
      {
        s: [0.14, 0.1, 0.18],
        p: [0, 0.73, -0.47],
        pivot: HEAD_PIVOT_PICO,
        c: "#f0a030",
        a: "head",
      },
      {
        s: [0.1, 0.05, 0.14],
        p: [0, 0.67, -0.45],
        pivot: HEAD_PIVOT_PICO,
        c: "#d98824",
        a: "head",
      },
      {
        s: [0.06, 0.07, 0.05],
        p: [-0.1, 0.81, -0.41],
        pivot: HEAD_PIVOT_PICO,
        c: "#101010",
        a: "head",
      },
      {
        s: [0.06, 0.07, 0.05],
        p: [0.1, 0.81, -0.41],
        pivot: HEAD_PIVOT_PICO,
        c: "#101010",
        a: "head",
      },
      {
        s: [0.025, 0.025, 0.02],
        p: [-0.115, 0.83, -0.44],
        pivot: HEAD_PIVOT_PICO,
        c: EYE_GLINT,
        a: "head",
      },
      {
        s: [0.025, 0.025, 0.02],
        p: [0.085, 0.83, -0.44],
        pivot: HEAD_PIVOT_PICO,
        c: EYE_GLINT,
        a: "head",
      },
      // Alas
      {
        s: [0.06, 0.25, 0.4],
        p: [-0.25, 0.5, 0],
        pivot: [-0.22, 0.6, 0],
        c: "#2e8a85",
        a: "wingL",
      },
      {
        s: [0.06, 0.12, 0.2],
        p: [-0.25, 0.42, 0.09],
        pivot: [-0.22, 0.6, 0],
        c: "#4ac0b8",
        a: "wingL",
      },
      {
        s: [0.06, 0.25, 0.4],
        p: [0.25, 0.5, 0],
        pivot: [0.22, 0.6, 0],
        c: "#2e8a85",
        a: "wingR",
      },
      {
        s: [0.06, 0.12, 0.2],
        p: [0.25, 0.42, 0.09],
        pivot: [0.22, 0.6, 0],
        c: "#4ac0b8",
        a: "wingR",
      },
      // Patas con pie
      ...birdLeg(-0.1, "legA"),
      ...birdLeg(0.1, "legB"),
    ],
  },
  zorro_cuarzo: {
    biolum: 0.3,
    parts: [
      { s: [0.46, 0.4, 0.82], p: [0, 0.45, 0.02], c: "#cdb8e8" },
      { s: [0.34, 0.28, 0.28], p: [0, 0.5, -0.32], c: "#ece2fa" },
      { s: [0.5, 0.16, 0.6], p: [0, 0.34, 0.04], c: "#b9a4dc" },
      // Cristales de cuarzo en el lomo
      { s: [0.1, 0.24, 0.1], p: [0.06, 0.78, 0.1], c: "#c8f4ff", e: true },
      { s: [0.08, 0.18, 0.08], p: [-0.12, 0.74, 0.24], c: "#b0ecff", e: true },
      { s: [0.06, 0.14, 0.06], p: [0.14, 0.7, -0.12], c: "#e2d4ff", e: true },
      {
        s: [0.06, 0.14, 0.06],
        p: [-0.1, 0.68, -0.2],
        c: "#d4ecff",
        e: true,
      },
      // Cola con punta blanca y cristal
      {
        s: [0.22, 0.22, 0.54],
        p: [0, 0.48, 0.68],
        pivot: HEAD_PIVOT_ZORRO_TAIL,
        c: "#cdb8e8",
        a: "tail",
      },
      {
        s: [0.24, 0.22, 0.18],
        p: [0, 0.5, 0.96],
        pivot: HEAD_PIVOT_ZORRO_TAIL,
        c: "#f0e6ff",
        a: "tail",
      },
      {
        s: [0.16, 0.16, 0.14],
        p: [0, 0.52, 1.08],
        pivot: HEAD_PIVOT_ZORRO_TAIL,
        c: "#ffffff",
        a: "tail",
      },
      {
        s: [0.07, 0.2, 0.07],
        p: [0, 0.68, 0.72],
        pivot: HEAD_PIVOT_ZORRO_TAIL,
        c: "#c8f4ff",
        e: true,
        a: "tail",
      },
      // Cabeza
      {
        s: [0.4, 0.36, 0.38],
        p: [0, 0.56, -0.56],
        pivot: HEAD_PIVOT_ZORRO,
        c: "#e0d0f4",
        a: "head",
      },
      {
        s: [0.18, 0.14, 0.24],
        p: [0, 0.49, -0.84],
        pivot: HEAD_PIVOT_ZORRO,
        c: "#f4eeff",
        a: "head",
      },
      {
        s: [0.08, 0.06, 0.05],
        p: [0, 0.53, -0.97],
        pivot: HEAD_PIVOT_ZORRO,
        c: "#4a3e60",
        a: "head",
      },
      {
        s: [0.11, 0.2, 0.08],
        p: [-0.15, 0.86, -0.5],
        pivot: HEAD_PIVOT_ZORRO,
        c: "#8a7aa8",
        a: "head",
      },
      {
        s: [0.11, 0.2, 0.08],
        p: [0.15, 0.86, -0.5],
        pivot: HEAD_PIVOT_ZORRO,
        c: "#8a7aa8",
        a: "head",
      },
      {
        s: [0.06, 0.12, 0.05],
        p: [-0.15, 0.86, -0.55],
        pivot: HEAD_PIVOT_ZORRO,
        c: "#e0d0f4",
        a: "head",
      },
      {
        s: [0.06, 0.12, 0.05],
        p: [0.15, 0.86, -0.55],
        pivot: HEAD_PIVOT_ZORRO,
        c: "#e0d0f4",
        a: "head",
      },
      {
        s: [0.075, 0.075, 0.05],
        p: [-0.12, 0.62, -0.72],
        pivot: HEAD_PIVOT_ZORRO,
        c: "#c8f4ff",
        e: true,
        a: "head",
      },
      {
        s: [0.075, 0.075, 0.05],
        p: [0.12, 0.62, -0.72],
        pivot: HEAD_PIVOT_ZORRO,
        c: "#c8f4ff",
        e: true,
        a: "head",
      },
      ...hoofLeg(-0.15, -0.28, 0.28, 0.28, 0.13, "#8a7aa8", "#5c4e72", "legA"),
      ...hoofLeg(0.15, -0.28, 0.28, 0.28, 0.13, "#8a7aa8", "#5c4e72", "legB"),
      ...hoofLeg(-0.15, 0.28, 0.28, 0.28, 0.13, "#8a7aa8", "#5c4e72", "legB"),
      ...hoofLeg(0.15, 0.28, 0.28, 0.28, 0.13, "#8a7aa8", "#5c4e72", "legA"),
    ],
  },
  espora: {
    biolum: 0.32,
    swell: true,
    parts: [
      // Tallo/cuerpo
      { s: [0.62, 0.68, 0.62], p: [0, 0.44, 0], c: "#6a8a3a" },
      { s: [0.72, 0.14, 0.7], p: [0, 0.14, 0], c: "#58752e" },
      { s: [0.14, 0.16, 0.05], p: [-0.2, 0.66, -0.32], c: "#1a2a0a" },
      { s: [0.14, 0.16, 0.05], p: [0.2, 0.66, -0.32], c: "#1a2a0a" },
      {
        s: [0.06, 0.07, 0.04],
        p: [-0.2, 0.68, -0.35],
        c: "#d0b8ff",
        e: true,
      },
      {
        s: [0.06, 0.07, 0.04],
        p: [0.2, 0.68, -0.35],
        c: "#d0b8ff",
        e: true,
      },
      { s: [0.26, 0.08, 0.05], p: [0, 0.46, -0.32], c: "#1a2a0a" },
      // Pie
      ...sporeFeet(-0.22, "legA"),
      ...sporeFeet(0.22, "legB"),
      // Capuchón con manchas y esporas (cabecea con "head")
      {
        s: [0.86, 0.34, 0.86],
        p: [0, 0.94, 0],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#7a9a44",
        a: "head",
      },
      {
        s: [0.94, 0.12, 0.94],
        p: [0, 0.8, 0],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#92b052",
        a: "head",
      },
      {
        s: [0.2, 0.08, 0.2],
        p: [-0.24, 1.1, -0.14],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#b692ff",
        e: true,
        a: "head",
      },
      {
        s: [0.16, 0.07, 0.16],
        p: [0.22, 1.11, 0.16],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#a27cff",
        e: true,
        a: "head",
      },
      {
        s: [0.13, 0.06, 0.13],
        p: [0.16, 1.1, -0.32],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#d0b8ff",
        e: true,
        a: "head",
      },
      {
        s: [0.13, 0.06, 0.13],
        p: [-0.3, 1.08, 0.24],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#c0a4ff",
        e: true,
        a: "head",
      },
      // Tallos de esporas
      {
        s: [0.1, 0.22, 0.1],
        p: [-0.22, 1.16, -0.12],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#d8cfc0",
        a: "head",
      },
      {
        s: [0.24, 0.16, 0.24],
        p: [-0.22, 1.31, -0.12],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#8a5cff",
        e: true,
        a: "head",
      },
      {
        s: [0.12, 0.08, 0.12],
        p: [-0.22, 1.41, -0.12],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#d0b8ff",
        e: true,
        a: "head",
      },
      {
        s: [0.1, 0.2, 0.1],
        p: [0.22, 1.14, 0.14],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#d8cfc0",
        a: "head",
      },
      {
        s: [0.2, 0.14, 0.2],
        p: [0.22, 1.27, 0.14],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#8a5cff",
        e: true,
        a: "head",
      },
      {
        s: [0.1, 0.07, 0.1],
        p: [0.22, 1.36, 0.14],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#d0b8ff",
        e: true,
        a: "head",
      },
      {
        s: [0.08, 0.18, 0.08],
        p: [0.14, 1.12, -0.26],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#d8cfc0",
        a: "head",
      },
      {
        s: [0.16, 0.12, 0.16],
        p: [0.14, 1.24, -0.26],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#a27cff",
        e: true,
        a: "head",
      },
      {
        s: [0.08, 0.18, 0.08],
        p: [-0.16, 1.1, 0.24],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#d8cfc0",
        a: "head",
      },
      {
        s: [0.16, 0.12, 0.16],
        p: [-0.16, 1.22, 0.24],
        pivot: HEAD_PIVOT_ESPORA,
        c: "#a27cff",
        e: true,
        a: "head",
      },
    ],
  },
  tejedor: {
    biolum: 0.3,
    parts: [
      // Abdomen y marcas luminosas
      { s: [0.7, 0.44, 0.72], p: [0, 0.45, 0.3], c: "#3a2a4a" },
      { s: [0.24, 0.08, 0.5], p: [0, 0.68, 0.28], c: "#8a5cff", e: true },
      { s: [0.12, 0.06, 0.12], p: [0, 0.73, 0.06], c: "#c0a0ff", e: true },
      { s: [0.1, 0.06, 0.1], p: [-0.18, 0.68, 0.46], c: "#a27cff", e: true },
      { s: [0.1, 0.06, 0.1], p: [0.18, 0.68, 0.46], c: "#a27cff", e: true },
      {
        s: [0.12, 0.1, 0.12],
        p: [0, 0.46, 0.72],
        pivot: [0, 0.48, 0.62],
        c: "#c0a0ff",
        e: true,
        a: "wisp",
      },
      // Tórax y cabeza
      { s: [0.52, 0.4, 0.44], p: [0, 0.4, -0.42], c: "#4a3a5c" },
      { s: [0.34, 0.22, 0.14], p: [0, 0.42, -0.64], c: "#5c4a72" },
      { s: [0.08, 0.16, 0.07], p: [-0.1, 0.26, -0.72], c: "#e8dce8" },
      { s: [0.08, 0.16, 0.07], p: [0.1, 0.26, -0.72], c: "#e8dce8" },
      { s: [0.1, 0.06, 0.08], p: [-0.17, 0.3, -0.68], c: "#2a1c38" },
      { s: [0.1, 0.06, 0.08], p: [0.17, 0.3, -0.68], c: "#2a1c38" },
      { s: [0.08, 0.08, 0.05], p: [-0.12, 0.48, -0.76], c: "#ff4a3a", e: true },
      { s: [0.08, 0.08, 0.05], p: [0.12, 0.48, -0.76], c: "#ff4a3a", e: true },
      { s: [0.06, 0.06, 0.05], p: [-0.2, 0.4, -0.74], c: "#ff4a3a", e: true },
      { s: [0.06, 0.06, 0.05], p: [0.2, 0.4, -0.74], c: "#ff4a3a", e: true },
      { s: [0.05, 0.05, 0.04], p: [-0.05, 0.56, -0.74], c: "#ff7a5a", e: true },
      { s: [0.05, 0.05, 0.04], p: [0.05, 0.56, -0.74], c: "#ff7a5a", e: true },
      // 8 patas con "rodilla" insinuada
      ...[
        [-0.42, 0.32, 0.4, 0],
        [-0.18, 0.24, 0.34, 1],
        [0.1, 0.22, 0.34, 0],
        [0.38, 0.26, 0.38, 1],
      ].flatMap(([z, y, len, flip], i) => {
        const aL = i % 2 ? "sweepB" : "sweepA";
        const aR = i % 2 ? "sweepA" : "sweepB";
        return [
          {
            s: [len, 0.08, 0.09],
            p: [-0.28 - len / 2, y + 0.07, z],
            pivot: [-0.28, y + 0.07, z],
            c: "#2a1c38",
            a: aL,
          },
          {
            s: [len * 0.7, 0.07, 0.08],
            p: [-0.28 - len * 0.8, y - 0.09, z + 0.03],
            pivot: [-0.28, y + 0.07, z],
            c: "#3a2a4a",
            a: aL,
          },
          {
            s: [len, 0.08, 0.09],
            p: [0.28 + len / 2, y + 0.07, z],
            pivot: [0.28, y + 0.07, z],
            c: "#2a1c38",
            a: aR,
          },
          {
            s: [len * 0.7, 0.07, 0.08],
            p: [0.28 + len * 0.8, y - 0.09, z + 0.03],
            pivot: [0.28, y + 0.07, z],
            c: "#3a2a4a",
            a: aR,
          },
        ];
      }),
    ],
  },
  espectro_raiz: {
    alpha: 0.78,
    biolum: 0.34,
    parts: [
      // Torso con núcleo luminoso
      { s: [0.46, 0.66, 0.26], p: [0, 1.12, 0], c: "#a9b8c8" },
      { s: [0.38, 0.1, 0.28], p: [0, 1.3, 0], c: "#8a9aaa" },
      { s: [0.18, 0.3, 0.1], p: [0, 1.12, -0.15], c: "#8affc8", e: true },
      { s: [0.1, 0.18, 0.08], p: [0, 1.12, -0.18], c: "#d8ffe8", e: true },
      { s: [0.34, 0.12, 0.22], p: [0, 0.86, 0], c: "#8a9aaa" },
      // Cola/lower wisp
      {
        s: [0.35, 0.5, 0.2],
        p: [0, 0.45, 0],
        pivot: [0, 0.75, 0],
        c: "#8a9aaa",
        a: "wisp",
      },
      {
        s: [0.2, 0.3, 0.12],
        p: [0, 0.15, 0],
        pivot: [0, 0.75, 0],
        c: "#7a8a9a",
        a: "wisp",
      },
      {
        s: [0.14, 0.22, 0.1],
        p: [0.04, 0.02, 0],
        pivot: [0, 0.75, 0],
        c: "#6a7a8a",
        a: "wisp",
      },
      // Brazos con zarcillos
      {
        s: [0.15, 0.62, 0.15],
        p: [-0.36, 1.18, -0.05],
        pivot: HEAD_PIVOT_ESPECTRO_ARM,
        c: "#98a8b8",
        a: "armA",
      },
      {
        s: [0.12, 0.26, 0.12],
        p: [-0.37, 0.78, -0.08],
        pivot: HEAD_PIVOT_ESPECTRO_ARM,
        c: "#7a8a9a",
        a: "armA",
      },
      {
        s: [0.05, 0.16, 0.05],
        p: [-0.43, 0.62, -0.1],
        pivot: HEAD_PIVOT_ESPECTRO_ARM,
        c: "#6a7a8a",
        a: "armA",
      },
      {
        s: [0.05, 0.14, 0.05],
        p: [-0.31, 0.64, -0.1],
        pivot: HEAD_PIVOT_ESPECTRO_ARM,
        c: "#6a7a8a",
        a: "armA",
      },
      {
        s: [0.15, 0.62, 0.15],
        p: [0.36, 1.18, -0.05],
        pivot: HEAD_PIVOT_ESPECTRO_ARM_R,
        c: "#98a8b8",
        a: "armB",
      },
      {
        s: [0.12, 0.26, 0.12],
        p: [0.37, 0.78, -0.08],
        pivot: HEAD_PIVOT_ESPECTRO_ARM_R,
        c: "#7a8a9a",
        a: "armB",
      },
      {
        s: [0.05, 0.16, 0.05],
        p: [0.43, 0.62, -0.1],
        pivot: HEAD_PIVOT_ESPECTRO_ARM_R,
        c: "#6a7a8a",
        a: "armB",
      },
      {
        s: [0.05, 0.14, 0.05],
        p: [0.31, 0.64, -0.1],
        pivot: HEAD_PIVOT_ESPECTRO_ARM_R,
        c: "#6a7a8a",
        a: "armB",
      },
      // Cabeza con ramas
      {
        s: [0.42, 0.4, 0.42],
        p: [0, 1.72, 0],
        pivot: HEAD_PIVOT_ESPECTRO,
        c: "#c4d0dc",
        a: "head",
      },
      {
        s: [0.36, 0.12, 0.14],
        p: [0, 1.86, -0.16],
        pivot: HEAD_PIVOT_ESPECTRO,
        c: "#7a8a9a",
        a: "head",
      },
      {
        s: [0.1, 0.22, 0.08],
        p: [-0.15, 1.98, 0],
        pivot: HEAD_PIVOT_ESPECTRO,
        c: "#7a8a9a",
        a: "head",
      },
      {
        s: [0.08, 0.28, 0.08],
        p: [0.13, 1.99, 0],
        pivot: HEAD_PIVOT_ESPECTRO,
        c: "#7a8a9a",
        a: "head",
      },
      {
        s: [0.07, 0.16, 0.07],
        p: [0.24, 1.9, 0],
        pivot: HEAD_PIVOT_ESPECTRO,
        c: "#7a8a9a",
        a: "head",
      },
      {
        s: [0.06, 0.14, 0.06],
        p: [-0.26, 1.88, 0.02],
        pivot: HEAD_PIVOT_ESPECTRO,
        c: "#7a8a9a",
        a: "head",
      },
      {
        s: [0.11, 0.07, 0.05],
        p: [-0.1, 1.73, -0.21],
        pivot: HEAD_PIVOT_ESPECTRO,
        c: "#8affc8",
        e: true,
        a: "head",
      },
      {
        s: [0.11, 0.07, 0.05],
        p: [0.1, 1.73, -0.21],
        pivot: HEAD_PIVOT_ESPECTRO,
        c: "#8affc8",
        e: true,
        a: "head",
      },
      {
        s: [0.08, 0.05, 0.04],
        p: [0, 1.59, -0.21],
        pivot: HEAD_PIVOT_ESPECTRO,
        c: "#8affc8",
        e: true,
        a: "head",
      },
    ],
  },
  fanal: {
    alpha: 0.82,
    glow: true,
    parts: [
      // Campana y núcleo
      { s: [0.56, 0.34, 0.56], p: [0, 0.58, 0], c: "#a8e8ff" },
      { s: [0.44, 0.06, 0.44], p: [0, 0.73, 0], c: "#8fd8f0" },
      { s: [0.36, 0.2, 0.36], p: [0, 0.8, 0], c: "#d8f8ff" },
      { s: [0.24, 0.18, 0.24], p: [0, 0.56, 0], c: "#ffffff", e: true },
      { s: [0.18, 0.18, 0.18], p: [0, 0.56, 0], c: "#f4ffff" },
      { s: [0.3, 0.05, 0.3], p: [0, 0.38, 0], c: "#7fd0ea" },
      { s: [0.12, 0.2, 0.1], p: [-0.33, 0.46, 0], c: "#8fd8f0" },
      { s: [0.12, 0.2, 0.1], p: [0.33, 0.46, 0], c: "#8fd8f0" },
      // Ojos de linterna
      { s: [0.07, 0.09, 0.03], p: [-0.12, 0.61, -0.275], c: "#2a4a60" },
      { s: [0.07, 0.09, 0.03], p: [0.12, 0.61, -0.275], c: "#2a4a60" },
      // Zarcillos flotantes
      {
        s: [0.07, 0.38, 0.07],
        p: [-0.16, 0.24, -0.1],
        pivot: [0, 0.46, 0],
        c: "#7fd0ea",
        a: "wisp",
      },
      {
        s: [0.07, 0.46, 0.07],
        p: [0.02, 0.2, 0.12],
        pivot: [0, 0.46, 0],
        c: "#8fdcf4",
        a: "wisp",
      },
      {
        s: [0.07, 0.34, 0.07],
        p: [0.17, 0.26, -0.08],
        pivot: [0, 0.46, 0],
        c: "#7fd0ea",
        a: "wisp",
      },
      {
        s: [0.05, 0.26, 0.05],
        p: [-0.06, 0.28, 0.16],
        pivot: [0, 0.46, 0],
        c: "#a8ecff",
        a: "wisp",
      },
      {
        s: [0.05, 0.22, 0.05],
        p: [0.1, 0.3, -0.16],
        pivot: [0, 0.46, 0],
        c: "#a8ecff",
        a: "wisp",
      },
    ],
  },
  cangrejo_lacustre: {
    biolum: 0.3,
    parts: [
      // Caparazón
      { s: [0.72, 0.3, 0.52], p: [0, 0.32, 0], c: "#b55a3c" },
      { s: [0.5, 0.18, 0.34], p: [0, 0.48, 0], c: "#cf7450" },
      { s: [0.5, 0.06, 0.12], p: [0, 0.57, 0.06], c: "#e08a62" },
      { s: [0.12, 0.08, 0.12], p: [-0.2, 0.55, 0.1], c: "#e08a62" },
      { s: [0.12, 0.08, 0.12], p: [0.2, 0.55, 0.1], c: "#e08a62" },
      { s: [0.07, 0.05, 0.07], p: [-0.2, 0.6, 0.02], c: "#8ff0e8", e: true },
      { s: [0.07, 0.05, 0.07], p: [0.2, 0.6, 0.02], c: "#8ff0e8", e: true },
      { s: [0.09, 0.09, 0.06], p: [0, 0.4, -0.27], c: "#8ff0e8", e: true },
      { s: [0.16, 0.06, 0.05], p: [0, 0.3, -0.27], c: "#7a3424" },
      { s: [0.06, 0.06, 0.05], p: [-0.25, 0.5, -0.14], c: "#8ff0e8", e: true },
      { s: [0.06, 0.06, 0.05], p: [0.25, 0.5, -0.14], c: "#8ff0e8", e: true },
      // Ojos sobre pedúnculos
      { s: [0.06, 0.18, 0.06], p: [-0.14, 0.55, -0.22], c: "#b55a3c" },
      { s: [0.06, 0.18, 0.06], p: [0.14, 0.55, -0.22], c: "#b55a3c" },
      { s: [0.1, 0.1, 0.08], p: [-0.14, 0.67, -0.24], c: "#ffd27a", e: true },
      { s: [0.1, 0.1, 0.08], p: [0.14, 0.67, -0.24], c: "#ffd27a", e: true },
      // Pinzas
      {
        s: [0.28, 0.16, 0.18],
        p: [-0.45, 0.32, -0.18],
        pivot: [-0.28, 0.34, -0.12],
        c: "#d47652",
        a: "sweepA",
      },
      {
        s: [0.16, 0.1, 0.14],
        p: [-0.58, 0.32, -0.3],
        pivot: [-0.28, 0.34, -0.12],
        c: "#e89a72",
        a: "sweepA",
      },
      {
        s: [0.12, 0.06, 0.12],
        p: [-0.6, 0.4, -0.02],
        pivot: [-0.28, 0.34, -0.12],
        c: "#c86844",
        a: "sweepA",
      },
      {
        s: [0.28, 0.16, 0.18],
        p: [0.45, 0.32, -0.18],
        pivot: [0.28, 0.34, -0.12],
        c: "#d47652",
        a: "sweepB",
      },
      {
        s: [0.16, 0.1, 0.14],
        p: [0.58, 0.32, -0.3],
        pivot: [0.28, 0.34, -0.12],
        c: "#e89a72",
        a: "sweepB",
      },
      {
        s: [0.12, 0.06, 0.12],
        p: [0.6, 0.4, -0.02],
        pivot: [0.28, 0.34, -0.12],
        c: "#c86844",
        a: "sweepB",
      },
      // Patas (3 por lado)
      ...crabLegs(),
    ],
  },

  golem_de_musgo: {
    scale: 1.15,
    parts: [
      { s: [0.9, 0.7, 0.7], p: [0, 1.1, 0], c: "#6a7a58" },
      { s: [0.8, 0.4, 0.65], p: [0, 1.55, 0], c: "#7a8a64" },
      {
        s: [0.5, 0.45, 0.45],
        p: [0, 1.95, 0.05],
        c: "#7f8f6a",
        pivot: [0, 1.75, 0],
        a: "head",
      },
      ...eyes(2.02, 0.28, "#c8f0a0", 0.1, true, [0, 1.75, 0], "head"),
      {
        s: [0.28, 0.7, 0.28],
        p: [-0.62, 1.05, 0],
        c: "#5f6e52",
        pivot: [-0.45, 1.45, 0],
        a: "armA",
      },
      {
        s: [0.28, 0.7, 0.28],
        p: [0.62, 1.05, 0],
        c: "#5f6e52",
        pivot: [0.45, 1.45, 0],
        a: "armB",
      },
      {
        s: [0.34, 0.75, 0.34],
        p: [-0.25, 0.38, 0],
        c: "#55624a",
        pivot: [-0.25, 0.75, 0],
        a: "legA",
      },
      {
        s: [0.34, 0.75, 0.34],
        p: [0.25, 0.38, 0],
        c: "#55624a",
        pivot: [0.25, 0.75, 0],
        a: "legB",
      },
      { s: [0.5, 0.18, 0.5], p: [0, 0.75, 0.1], c: "#8fb06a" },
      { s: [0.22, 0.12, 0.22], p: [0.18, 1.2, 0.36], c: "#9fd18a" },
      { s: [0.18, 0.1, 0.18], p: [-0.22, 1.35, 0.34], c: "#8fc07a" },
    ],
  },

  tejedora_madre: {
    scale: 1.2,
    parts: [
      { s: [1.0, 0.55, 1.2], p: [0, 0.62, 0.1], c: "#5a6f86" },
      {
        s: [0.65, 0.45, 0.65],
        p: [0, 0.78, -0.62],
        c: "#6b8298",
        pivot: [0, 0.7, -0.3],
        a: "head",
      },
      ...eyes(0.86, -0.95, "#b8ecff", 0.1, true, [0, 0.7, -0.3], "head"),
      { s: [0.22, 0.1, 0.6], p: [-0.58, 0.35, -0.35], c: "#445a70", a: "legA" },
      { s: [0.22, 0.1, 0.6], p: [0.58, 0.35, -0.35], c: "#445a70", a: "legB" },
      { s: [0.22, 0.1, 0.6], p: [-0.68, 0.35, 0.05], c: "#445a70", a: "legB" },
      { s: [0.22, 0.1, 0.6], p: [0.68, 0.35, 0.05], c: "#445a70", a: "legA" },
      { s: [0.22, 0.1, 0.6], p: [-0.58, 0.35, 0.45], c: "#445a70", a: "legA" },
      { s: [0.22, 0.1, 0.6], p: [0.58, 0.35, 0.45], c: "#445a70", a: "legB" },
      { s: [0.35, 0.25, 0.45], p: [0, 0.95, 0.45], c: "#8fb0c8", e: true },
      {
        s: [0.12, 0.5, 0.12],
        p: [-0.22, 1.05, -0.78],
        c: "#9ad8ff",
        e: true,
        pivot: [0, 0.7, -0.3],
        a: "head",
      },
      {
        s: [0.12, 0.5, 0.12],
        p: [0.22, 1.05, -0.78],
        c: "#9ad8ff",
        e: true,
        pivot: [0, 0.7, -0.3],
        a: "head",
      },
    ],
  },

  coloso_de_cuarzo: {
    scale: 1.2,
    parts: [
      { s: [0.95, 0.9, 0.7], p: [0, 1.25, 0], c: "#9a7a6a" },
      { s: [0.7, 0.35, 0.55], p: [0, 1.82, 0], c: "#b08a78" },
      {
        s: [0.55, 0.5, 0.5],
        p: [0, 2.2, 0.05],
        c: "#c49a86",
        pivot: [0, 1.95, 0],
        a: "head",
      },
      ...eyes(2.25, 0.32, "#ffd0a0", 0.1, true, [0, 1.95, 0], "head"),
      {
        s: [0.35, 0.9, 0.35],
        p: [-0.68, 1.1, 0],
        c: "#8a6a5a",
        pivot: [-0.5, 1.65, 0],
        a: "armA",
      },
      {
        s: [0.35, 0.9, 0.35],
        p: [0.68, 1.1, 0],
        c: "#8a6a5a",
        pivot: [0.5, 1.65, 0],
        a: "armB",
      },
      {
        s: [0.38, 0.85, 0.38],
        p: [-0.28, 0.42, 0],
        c: "#7a5e52",
        pivot: [-0.28, 0.85, 0],
        a: "legA",
      },
      {
        s: [0.38, 0.85, 0.38],
        p: [0.28, 0.42, 0],
        c: "#7a5e52",
        pivot: [0.28, 0.85, 0],
        a: "legB",
      },
      { s: [0.25, 0.5, 0.18], p: [0, 1.45, -0.42], c: "#d8a878", e: true },
      { s: [0.18, 0.35, 0.16], p: [-0.35, 1.55, 0.28], c: "#e8b888", e: true },
      { s: [0.18, 0.35, 0.16], p: [0.35, 1.0, 0.3], c: "#e8b888", e: true },
      {
        s: [0.2, 0.2, 0.2],
        p: [0, 2.55, 0.05],
        c: "#ffd8b0",
        e: true,
        pivot: [0, 1.95, 0],
        a: "head",
      },
    ],
  },
};

function birdLeg(x, a) {
  const pivot = [x, 0.24, 0];
  return [
    {
      s: [0.06, 0.25, 0.06],
      p: [x, 0.12, 0],
      pivot,
      c: "#f0a030",
      a,
    },
    {
      s: [0.12, 0.05, 0.16],
      p: [x, 0.025, -0.03],
      pivot,
      c: "#d98824",
      a,
    },
  ];
}

function sporeFeet(x, a) {
  const pivot = [x, 0.2, 0];
  return [
    {
      s: [0.28, 0.2, 0.3],
      p: [x, 0.1, 0],
      pivot,
      c: "#4a6a28",
      a,
    },
  ];
}

function crabLegs() {
  const out = [];
  const rows = [
    [-0.32, 0.15, "legA"],
    [-0.32, -0.15, "legB"],
    [0.32, 0.15, "legB"],
    [0.3, -0.16, "legA"],
  ];
  for (const [x, z, a] of rows) {
    out.push({
      s: [0.08, 0.26, 0.08],
      p: [x, 0.15, z],
      pivot: [x, 0.28, z],
      c: "#8f4630",
      a,
    });
  }
  // Patas traseras extra, más cortas
  for (const [x, z, a] of [
    [-0.34, 0.3, "legB"],
    [0.34, 0.3, "legA"],
  ]) {
    out.push({
      s: [0.07, 0.2, 0.07],
      p: [x, 0.12, z],
      pivot: [x, 0.22, z],
      c: "#7a3a26",
      a,
    });
  }
  return out;
}

MODELS.pez_brillo = {
  parts: [
    { s: [0.22, 0.18, 0.46], p: [0, 0.2, 0], c: "#6fc2d8" },
    { s: [0.16, 0.14, 0.2], p: [0, 0.2, -0.28], c: "#8fd8ea" },
    {
      s: [0.02, 0.16, 0.18],
      p: [0, 0.3, 0.05],
      c: "#a8ecff",
      pivot: [0, 0.2, 0.15],
      a: "tail",
    },
    {
      s: [0.02, 0.12, 0.14],
      p: [0, 0.2, 0.28],
      c: "#7fcbe0",
      pivot: [0, 0.2, 0.2],
      a: "tail",
    },
    ...eyes(0.22, -0.36, EYE_GLINT, 0.06, false),
  ],
};

MODELS.caracol_musgo = {
  parts: [
    { s: [0.42, 0.2, 0.55], p: [0, 0.12, 0.02], c: "#8a7a5a" },
    { s: [0.34, 0.32, 0.34], p: [0, 0.28, 0.0], c: "#6f8a52" },
    { s: [0.22, 0.2, 0.22], p: [0, 0.3, -0.02], c: "#7fa05f" },
    {
      s: [0.06, 0.16, 0.06],
      p: [-0.08, 0.24, -0.28],
      c: "#7a6a52",
      pivot: [0, 0.16, -0.2],
      a: "head",
    },
    {
      s: [0.06, 0.16, 0.06],
      p: [0.08, 0.24, -0.28],
      c: "#7a6a52",
      pivot: [0, 0.16, -0.2],
      a: "head",
    },
    ...eyes(0.15, -0.3, "#1a1a1a", 0.05, false),
  ],
};

MODELS.medusa_bruma = {
  parts: [
    { s: [0.34, 0.2, 0.34], p: [0, 0.42, 0], c: "#8fd7ff" },
    { s: [0.26, 0.12, 0.26], p: [0, 0.3, 0], c: "#b7ecff" },
    {
      s: [0.05, 0.26, 0.05],
      p: [-0.1, 0.14, 0.08],
      c: "#9adfff",
      pivot: [-0.1, 0.28, 0.08],
      a: "tail",
    },
    {
      s: [0.05, 0.26, 0.05],
      p: [0.1, 0.14, 0.08],
      c: "#9adfff",
      pivot: [0.1, 0.28, 0.08],
      a: "tail",
    },
    {
      s: [0.05, 0.22, 0.05],
      p: [0, 0.12, -0.1],
      c: "#9adfff",
      pivot: [0, 0.28, -0.1],
      a: "tail",
    },
  ],
  glow: true,
};

MODELS.salamandra_luma = {
  parts: [
    { s: [0.28, 0.16, 0.62], p: [0, 0.14, 0], c: "#d97a4a" },
    {
      s: [0.22, 0.14, 0.24],
      p: [0, 0.16, -0.34],
      c: "#ef9a5a",
      pivot: [0, 0.14, -0.2],
      a: "head",
    },
    {
      s: [0.08, 0.06, 0.28],
      p: [0, 0.12, 0.4],
      c: "#c86a3f",
      pivot: [0, 0.12, 0.26],
      a: "tail",
    },
    {
      s: [0.1, 0.06, 0.18],
      p: [-0.18, 0.08, -0.12],
      c: "#b85f39",
      pivot: [-0.12, 0.1, -0.12],
      a: "legA",
    },
    {
      s: [0.1, 0.06, 0.18],
      p: [0.18, 0.08, -0.12],
      c: "#b85f39",
      pivot: [0.12, 0.1, -0.12],
      a: "legB",
    },
    {
      s: [0.1, 0.06, 0.18],
      p: [-0.18, 0.08, 0.18],
      c: "#b85f39",
      pivot: [-0.12, 0.1, 0.18],
      a: "legB",
    },
    {
      s: [0.1, 0.06, 0.18],
      p: [0.18, 0.08, 0.18],
      c: "#b85f39",
      pivot: [0.12, 0.1, 0.18],
      a: "legA",
    },
    ...eyes(0.18, -0.45, "#1a1a1a", 0.05, false, [0, 0.14, -0.2], "head"),
  ],
};

MODELS.luciernaga_cueva = {
  alpha: 0.92,
  glow: true,
  parts: [
    // Cuerpo pequeño
    { s: [0.18, 0.14, 0.26], p: [0, 0.18, 0], c: "#3a4a2e" },
    { s: [0.14, 0.1, 0.12], p: [0, 0.18, -0.16], c: "#4a5a3a" },
    // Abdomen luminoso
    { s: [0.16, 0.14, 0.18], p: [0, 0.18, 0.16], c: "#d8f06a", e: true },
    { s: [0.1, 0.1, 0.1], p: [0, 0.18, 0.22], c: "#f6ff9a", e: true },
    // Alas
    {
      s: [0.2, 0.02, 0.14],
      p: [-0.12, 0.26, -0.02],
      pivot: [-0.02, 0.24, -0.02],
      c: "#b8d8a8",
      a: "wingL",
    },
    {
      s: [0.2, 0.02, 0.14],
      p: [0.12, 0.26, -0.02],
      pivot: [0.02, 0.24, -0.02],
      c: "#b8d8a8",
      a: "wingR",
    },
    // Ojos
    ...eyes(0.2, -0.23, "#1a1a1a", 0.04, false),
  ],
};

MODELS.cangrejo_musgo = {
  parts: [
    // Caparazón musgoso
    { s: [0.62, 0.24, 0.46], p: [0, 0.24, 0], c: "#5f7a4a" },
    { s: [0.46, 0.16, 0.32], p: [0, 0.38, 0.02], c: "#7a9a5a" },
    { s: [0.2, 0.1, 0.16], p: [-0.12, 0.44, -0.04], c: "#8fb06a" },
    { s: [0.16, 0.08, 0.14], p: [0.16, 0.42, 0.08], c: "#6f8a52" },
    // Ojos sobre pedúnculos
    { s: [0.05, 0.16, 0.05], p: [-0.12, 0.42, -0.2], c: "#5f7a4a" },
    { s: [0.05, 0.16, 0.05], p: [0.12, 0.42, -0.2], c: "#5f7a4a" },
    { s: [0.08, 0.08, 0.07], p: [-0.12, 0.53, -0.22], c: "#1a1a1a" },
    { s: [0.08, 0.08, 0.07], p: [0.12, 0.53, -0.22], c: "#1a1a1a" },
    // Pinzas pequeñas
    {
      s: [0.18, 0.1, 0.14],
      p: [-0.38, 0.24, -0.14],
      pivot: [-0.24, 0.26, -0.08],
      c: "#6f8a52",
      a: "armA",
    },
    {
      s: [0.18, 0.1, 0.14],
      p: [0.38, 0.24, -0.14],
      pivot: [0.24, 0.26, -0.08],
      c: "#6f8a52",
      a: "armB",
    },
    // Patas
    { s: [0.16, 0.05, 0.05], p: [-0.34, 0.14, -0.04], c: "#556a42" },
    { s: [0.16, 0.05, 0.05], p: [0.34, 0.14, -0.04], c: "#556a42" },
    { s: [0.18, 0.05, 0.05], p: [-0.36, 0.14, 0.08], c: "#556a42" },
    { s: [0.18, 0.05, 0.05], p: [0.36, 0.14, 0.08], c: "#556a42" },
    { s: [0.16, 0.05, 0.05], p: [-0.34, 0.14, 0.2], c: "#556a42" },
    { s: [0.16, 0.05, 0.05], p: [0.34, 0.14, 0.2], c: "#556a42" },
  ],
};
