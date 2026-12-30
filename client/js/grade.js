// client/js/grade.js — one curve and one grade for the whole picture (NV-1, S15 "The curve").
//
// Light may be brighter than white; the curve brings it back with a soft shoulder, so that a lamp can
// be bright and still have a colour, and it makes the darks a little deeper. The grade tints
// shadows and lights by district and hour, by formula from tokens.look.grade.
//
// THE CURVE KEEPS HUE. Its shoulder works on the strongest channel and takes the other two along,
// because red, orange and amber are three different marks here. `curveOf` is the same arithmetic in
// JavaScript: test/marks_win.test.js works out from it what every mark becomes.
//
// It runs inside three.js' own materials, where three.js puts its curves. Our own additive shaders are
// left out: they are light laid on a picture that has been through it.

import * as THREE from "three";

const LUM = [0.2126, 0.7152, 0.0722];

// Shared by every material: plain objects, because three.js gives each material a copy of a Vector4.
const shared = { curve: { x: 0, y: 1, z: 0, w: 1 }, shadow: { x: 1, y: 1, z: 1, w: 30 }, light: { x: 1, y: 1, z: 1, w: 0 } };
export const GRADE_UNIFORMS = { gradeCurve: { value: shared.curve }, gradeShadow: { value: shared.shadow }, gradeLight: { value: shared.light } };
export const CURVE = `
  uniform vec4 gradeCurve, gradeShadow, gradeLight;
  vec3 gradeMap(vec3 c) {
    const vec3 lum = vec3(${LUM.join()});
    c = max(c, 0.0);
    c *= mix(gradeLight.rgb, gradeShadow.rgb, exp(-dot(c, lum) * gradeShadow.w));
    float l = dot(c, lum);
    c = max(mix(vec3(l), c, gradeCurve.w), 0.0) * (l / (l + gradeCurve.x + 1e-6));
    float m = max(c.r, max(c.g, c.b)), k = gradeCurve.y, over = max(0.0, m - k);
    float n = min(m, k) + (1.0 - k) * (1.0 - exp(-over / (1.0 - k)));
    return mix(c * (n / max(m, 1e-6)), vec3(n), gradeCurve.z * (1.0 - exp(-0.6 * over)));
  }`;
// Linear colour in, linear colour out. `at`: from gradeAt.
export function curveOf(rgb, at) {
  const lum = (v) => v.reduce((sum, x, i) => sum + x * LUM[i], 0);
  let c = rgb.map((v) => Math.max(0, v));
  const dark = Math.exp(-lum(c) * at.reach);
  c = c.map((v, i) => v * (at.light[i] + (at.shadow[i] - at.light[i]) * dark));
  const l = lum(c);
  c = c.map((v) => Math.max(0, l + (v - l) * at.colour) * (l / (l + at.toe + 1e-6)));
  const m = Math.max(...c), over = Math.max(0, m - at.knee), n = Math.min(m, at.knee) + (1 - at.knee) * (1 - Math.exp(-over / (1 - at.knee)));
  const white = at.white * (1 - Math.exp(-0.6 * over));
  return c.map((v) => { const s = v * (n / Math.max(m, 1e-6)); return s + (n - s) * white; });
}

// `cfg`: tokens.look.grade. `weights`: { district: share }, together 1. A full day has the curve and no tint.
export function gradeAt(cfg, weights, dark) {
  const mix = (day, night) => day + (night - day) * dark, shadow = [0, 0, 0], light = [0, 0, 0];
  for (const [name, w] of Object.entries(weights)) {
    const own = cfg.districts[name];
    for (let i = 0; i < 3; i++) { shadow[i] += w * mix(1, own.shadow[i]); light[i] += w * mix(1, own.light[i]); }
  }
  return { shadow, light, reach: cfg.reach, toe: mix(cfg.toeDay, cfg.toe), knee: cfg.knee, white: cfg.white, colour: mix(cfg.colourDay, cfg.colour) };
}
export function setGrade({ shadow, light, reach, toe, knee, white, colour }) {
  Object.assign(shared.curve, { x: toe, y: knee, z: white, w: colour });
  Object.assign(shared.shadow, { x: shadow[0], y: shadow[1], z: shadow[2], w: reach });
  Object.assign(shared.light, { x: light[0], y: light[1], z: light[2] });
}

// The districts round a place, so that a border is a slope over two cells and not a line.
const ROUND = 2;
export function districtsRound(x, z, size, nameAt) {
  const weights = {};
  let sum = 0;
  for (let dz = -ROUND; dz <= ROUND; dz++) for (let dx = -ROUND; dx <= ROUND; dx++) {
    const cx = Math.floor(x) + dx, cz = Math.floor(z) + dz, w = Math.max(0, ROUND + 0.5 - Math.hypot(cx + 0.5 - x, cz + 0.5 - z));
    if (!w || cx < 0 || cz < 0 || cx >= size || cz >= size) continue;
    const name = nameAt(cx, cz) ?? "commercial";
    weights[name] = (weights[name] ?? 0) + w; sum += w;
  }
  if (!sum) return { commercial: 1 };
  for (const name of Object.keys(weights)) weights[name] /= sum;
  return weights;
}

// Once for the page, before the first material is compiled; a renderer asks for it with CustomToneMapping.
const PLACE = "vec3 CustomToneMapping( vec3 color ) { return color; }";
if (!THREE.ShaderChunk.tonemapping_pars_fragment.includes(PLACE)) throw new Error("three.js has moved the place for a curve of one's own (grade.js)");
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(PLACE, `${CURVE}\nvec3 CustomToneMapping( vec3 color ) { return gradeMap( color ); }`);
for (const kind of ["basic", "lambert", "standard", "physical"]) Object.assign(THREE.ShaderLib[kind].uniforms, GRADE_UNIFORMS);
