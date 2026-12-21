import test from "node:test";
import assert from "node:assert/strict";

import { DAY_LENGTH } from "../src/config.js";
import {
  SKY_PALETTE,
  mixHex,
  cloudCover,
  skyState,
} from "../src/rendering/atmosphere.js";
import { generateCloudNoise } from "../src/rendering/cloudNoise.js";

const DAY = DAY_LENGTH;
const hexRgb = (hex) => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const HEX_RE = /^#[0-9a-f]{6}$/;

test("atmósfera: colores deterministas, válidos y continuos en todo el día", () => {
  for (let i = 0; i <= 72; i++) {
    const t = (i / 72) * DAY;
    const a = skyState(t, DAY);
    const b = skyState(t, DAY);
    assert.deepEqual(a, b, "determinista");
    assert.ok(a.dayT >= 0 && a.dayT <= 1);
    assert.ok(a.daylight >= 0.18 - 1e-9 && a.daylight <= 1 + 1e-9);
    assert.ok(a.starsOpacity >= 0 && a.starsOpacity <= 1);
    assert.ok(a.sunStrength >= 0 && a.sunStrength <= 1);
    assert.ok(Math.abs(Math.hypot(...a.sunDir) - 1) < 1e-9);
    for (const key of [
      "zenith",
      "horizon",
      "mid",
      "bottom",
      "fog",
      "lightColor",
      "sunDisc",
      "sunColor",
      "moonColor",
      "moonDisc",
      "sunFogColor",
      "cloudLit",
      "cloudShade",
      "cloudWarm",
      "twilightGlow",
      "sunGlow",
      "nightAmbient",
    ]) {
      assert.match(a[key], HEX_RE, `${key} es un color #rrggbb`);
    }
  }
  // El ciclo del día se repite cada DAY_LENGTH (la cobertura de nubes deriva
  // con el tiempo absoluto del mundo, no con la fracción del día).
  const noCover = (st) => ({ ...st, cloudCover: 0 });
  assert.deepEqual(noCover(skyState(0, DAY)), noCover(skyState(DAY, DAY)));
  assert.deepEqual(
    noCover(skyState(42, DAY)),
    noCover(skyState(42 - 3 * DAY, DAY)),
  );
});

test("atmósfera: mediodía luminoso y medianoche estrellada", () => {
  const noon = skyState(DAY * 0.25, DAY);
  assert.equal(noon.dayT, 1);
  assert.equal(noon.daylight, 1);
  assert.equal(noon.starsOpacity, 0);
  assert.equal(noon.sunStrength, 1);
  assert.equal(noon.sunVisible, true);
  assert.equal(noon.moonVisible, false);
  assert.equal(noon.moonOpacity, 0);
  const zn = hexRgb(noon.zenith);
  assert.ok(zn[2] > zn[0], "el cénit diurno es azul");
  assert.ok(zn[2] > 120);

  const night = skyState(DAY * 0.75, DAY);
  assert.equal(night.dayT, 0);
  assert.ok(night.daylight <= 0.19);
  assert.equal(night.starsOpacity, 1);
  assert.equal(night.sunOpacity, 0);
  assert.equal(night.moonOpacity, 1);
  assert.equal(night.moonVisible, true);
  assert.equal(night.sunVisible, false);
  assert.ok(night.moonStrength > 0);
  const zn2 = hexRgb(night.zenith);
  assert.ok(zn2[0] + zn2[1] + zn2[2] < 60, "cénit nocturno oscuro");
  const nl = hexRgb(night.lightColor);
  assert.ok(nl[2] > nl[0], "luz nocturna azulada");
});

test("atmósfera: amanecer rosado y atardecer anaranjado", () => {
  const sunrise = skyState(0, DAY);
  const sunset = skyState(DAY * 0.5, DAY);
  assert.ok(Math.abs(sunrise.elev) < 1e-9);
  assert.ok(Math.abs(sunset.elev) < 1e-9);
  assert.ok(sunrise.sunset > 0.95 && sunset.sunset > 0.95);
  assert.ok(sunrise.sunFogStrength > 0.6 && sunset.sunFogStrength > 0.6);
  for (const st of [sunrise, sunset]) {
    const h = hexRgb(st.horizon);
    assert.ok(h[0] > h[2], "horizonte cálido");
    assert.ok(st.sunHaloOpacity > 0.4);
    assert.ok(st.sunVisible && st.moonVisible, "sol y luna en el horizonte");
  }
  assert.notEqual(
    sunrise.horizon,
    sunset.horizon,
    "amanecer y atardecer tienen paletas distintas",
  );
  assert.ok(skyState(DAY * 0.02, DAY).morning > 0.5);
  assert.ok(skyState(DAY * 0.48, DAY).morning < 0.5);
});

test("atmósfera: mezcla de colores y cobertura de nubes acotada", () => {
  assert.equal(mixHex("#000000", "#ffffff", 0), "#000000");
  assert.equal(mixHex("#000000", "#ffffff", 1), "#ffffff");
  assert.equal(mixHex("#000000", "#ffffff", 0.5), "#808080");
  assert.equal(mixHex("#102030", "#405060", 0.5), "#283848");
  for (let t = 0; t < 5000; t += 37) {
    const c = cloudCover(t);
    assert.ok(c >= 0.42 && c <= 0.6);
    assert.equal(c, cloudCover(t));
  }
});

test("nubes: textura de ruido determinista, tileable y con canales variados", () => {
  const a = generateCloudNoise(64);
  const b = generateCloudNoise(64);
  assert.equal(a.length, 64 * 64 * 4);
  assert.deepEqual(a, b, "mismo tamaño ⇒ mismos bytes");
  assert.equal(generateCloudNoise(32).length, 32 * 32 * 4);
  // Cada canal tiene rango útil y no es plano
  for (let ch = 0; ch < 4; ch++) {
    let min = 255,
      max = 0,
      sum = 0;
    for (let i = ch; i < a.length; i += 4) {
      min = Math.min(min, a[i]);
      max = Math.max(max, a[i]);
      sum += a[i];
    }
    assert.ok(max - min > 40, `canal ${ch} con contraste`);
    const avg = sum / (64 * 64);
    assert.ok(avg > 90 && avg < 165, `canal ${ch} centrado (${avg})`);
  }
  // Sin costura al repetir: el salto entre el borde y el vecino es comparable
  // al de dos columnas interiores contiguas.
  const size = 64;
  const diffCol = (c1, c2, ch) => {
    let s = 0;
    for (let y = 0; y < size; y++) {
      const i1 = (y * size + c1) * 4 + ch;
      const i2 = (y * size + c2) * 4 + ch;
      s += Math.abs(a[i1] - a[i2]);
    }
    return s / size;
  };
  for (let ch = 0; ch < 4; ch++) {
    const seam = diffCol(0, size - 1, ch);
    const inside = diffCol(10, 11, ch);
    assert.ok(
      seam <= inside * 2.2 + 2,
      `canal ${ch} sin costura (${seam.toFixed(1)} vs ${inside.toFixed(1)})`,
    );
  }
});

test("paleta: claves esperadas presentes", () => {
  for (const k of [
    "dayZenith",
    "nightZenith",
    "dawnHorizon",
    "duskHorizon",
    "dayCloudLit",
    "nightCloudShade",
  ]) {
    assert.match(SKY_PALETTE[k], HEX_RE, k);
  }
});
