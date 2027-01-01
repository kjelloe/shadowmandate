// client/js/citylook.js — what walls, roofs, streets and paving look like close to
// (S15). At street zoom a cell is some 360 pixels wide, so a flat colour reads as an
// empty model. This adds grain, courses, seams, grime, water and depth to the
// materials that are already there, in their own shaders: no geometry, no draw call.
//
// EVERY SURFACE KEEPS ITS PLACE IN THE ORDER OF BRIGHTNESS (specs/10, 5.1). The
// detail multiplies a colour by something whose mean is 1; what darkens (water, the
// foot of a wall) is named in tokens.look and measured by debugging/dbg_feel.mjs.
//
// Nothing here knows of a view: time, weather, hour and the camera are all it reads.

import * as THREE from "three";
import { lessMotion } from "./motion.js";
import { hash2 } from "./terrain3d.js";

// Four kinds of noise that tile, in one texture: coarse, middle, fine, and thin
// cracks. Built from the same hash as the city, so every machine has the same one.
const NOISE_SIZE = 256;
function buildNoiseData(n = NOISE_SIZE) {
  const smooth = (v) => v * v * (3 - 2 * v);
  const layer = (x, y, cells, salt) => {
    const u = (x / n) * cells, v = (y / n) * cells, i = Math.floor(u), j = Math.floor(v);
    const fu = smooth(u - i), fv = smooth(v - j);
    const at = (a, b) => hash2(salt, (a + cells) % cells, (b + cells) % cells);
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * fu, low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fu;
    return top + (low - top) * fv;
  };
  const sum = (x, y, cells, salt, octaves) => {
    let total = 0, weight = 0;
    for (let o = 0, w = 1; o < octaves; o++, w /= 2) { total += w * layer(x, y, cells << o, salt + o); weight += w; }
    return total / weight;
  };
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const ridge = Math.abs(sum(x, y, 5, 0x40, 4) - 0.5) * 2;
      const parts = [sum(x, y, 4, 0x10, 4), sum(x, y, 16, 0x20, 3), 0.5 * hash2(0x30, x, y) + 0.5 * layer(x, y, 128, 0x31), 1 - Math.min(1, ridge * 14)];
      data.set(parts.map((p) => Math.round(255 * Math.max(0, Math.min(1, p)))), (y * n + x) * 4);
    }
  }
  return data;
}
let noise = null;
function noiseTexture() {
  if (noise) return noise;
  noise = new THREE.DataTexture(buildNoiseData(), NOISE_SIZE, NOISE_SIZE);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = THREE.LinearFilter;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  return noise;
}

// How each district builds. A number, because a shader has to branch on it.
export const WALL_KINDS = { panels: 0, brick: 1, ribs: 2, curtain: 3 };
export const PAVING_KINDS = { slabs: 0, brick: 1, plates: 2, concrete: 3, wide: 4, grid: 5, boards: 6, carpet: 7 };

const raw = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

// ── What a city is like (CV-1, D103) ───────────────────────────────────────
// All of it from the seed, which engine/view.js sends to every page, on streams that nothing else draws from. It
// says which city this is and nothing about anybody in it. `cfg`: tokens.city.
export function cityOf(seed, { city: cfg, terrain }) {
  const draw = (salt, k = 0) => hash2(seed ^ 0x0c17, salt, k), pick = (list, salt, k) => list[Math.min(list.length - 1, Math.floor(draw(salt, k) * list.length))];
  const { frames, cores, accents } = cfg.glyph, { first, last } = cfg.names, [low, high] = cfg.rise;
  return {
    sets: Object.fromEntries(Object.entries(terrain.districtStyles).map(([kind, style], k) => [kind, style.sets ? pick(style.sets.map((_, i) => i), 1, k) : 0])),
    // What it builds in each kind of district (CV-2, houses.js).
    houses: Object.fromEntries(Object.keys(terrain.districtStyles).map((kind, k) => [kind, cfg.houses?.[kind] ? pick(cfg.houses[kind].map((_, i) => i), 9, k) : 0])),
    rise: low + (high - low) * draw(2), warmLamps: pick(cfg.warmLamps, 3),
    glyph: [...pick(frames, 4), ...pick(cores, 5), ...pick(accents, 6)],
    name: pick(first, 7) + pick(last, 8),
  };
}
// The tokens as this city wears them; those that were read stay as they are.
export function cityTokens(tokens, { sets, houses = {}, rise, warmLamps, glyph }) {
  const { terrain, dressing, look } = tokens, signage = { ...dressing.signage }, hues = { ...dressing.grand.hues }, districtStyles = {}, { relief } = terrain, roofs = { ...relief?.roofs }, walls = { ...relief?.walls };
  for (const [kind, { sets: own, ...style }] of Object.entries(terrain.districtStyles)) {
    const { warmShare = style.windows.warmShare, hues: signs, boards, ...set } = own?.[sets[kind]] ?? {};
    const { glass = "plain", roofs: roof, walls: wall, signs: lit, ...habit } = tokens.city.houses?.[kind]?.[houses[kind]] ?? {}, built = Boolean(habit.forms);
    districtStyles[kind] = { ...style, ...set, windows: { ...style.windows, warmShare, ...(built && { form: glass }) }, ...(built && { houses: habit }) };
    if (roof) roofs[kind] = roof;
    if (wall) walls[kind] = wall;
    if (signs) signage[kind] = { ...signage[kind], hues: signs };
    if (boards) hues[kind] = boards;
    if (lit) signage[kind] = { ...signage[kind], ...lit };
  }
  const tone = tokens.tone ?? {}, lamps = tone.lamps?.on ? tone.lamps : null, board = tone.signs?.on ? tone.signs : null;
  return { ...tokens,
    terrain: { ...terrain, districtStyles, facade: { ...terrain.facade, rise }, ...(relief && { relief: { ...relief, roofs, walls, line: tone.roofs?.on ? tone.roofs.line : null } }), road: { ...terrain.road, warmShare: warmLamps, ...(lamps && { lampGap: lamps.gap }) } },
    dressing: { ...dressing, signage, grand: { ...dressing.grand, hues, city: tokens.city.boards, board } },
    look: { ...look, signs: { ...look.signs, glyph }, tone, ...(lamps && { glow: { ...look.glow, spill: look.glow.spill * lamps.signs }, lamps: { ...look.lamps, reach: lamps.reach, spill: lamps.spill, ...Object.fromEntries(["warm", "cool"].map((k) => [k, { ...look.lamps[k], strength: look.lamps[k].strength * lamps.strength }])) } }) } };
}

// Less colour and the same light: what a wall loses by day (D83). The shader's cityByDay
// is this, with these weights.
const LIGHT = [0.2126, 0.7152, 0.0722];
export function paler(rgb, pale) {
  const grey = rgb.reduce((sum, c, i) => sum + c * LIGHT[i], 0);
  return rgb.map((c) => c + (grey - c) * pale);
}

// The light of the lamps, as a map of the ground. The shaders of ground, walls and things
// multiply their own colour by it, so that light takes the grain of what it falls on, and no lamp costs
// a draw call. `lamps`: [{ x, z, reach, strength, core, edge }], in cells; `core` and `edge` are the two
// colours of its light, in the middle and at the rim. `strips`: [{ x0, z0, x1, z1, reach, strength, core }],
// light that falls out of a row of windows. Stored as a square root of a share of MOST. A lamp that blinks
// (`blinks`: "A" or "B", its phase) is in a second map: red and blue are the warm ones of the two
// phases, green and alpha the cool ones, and the shader gives them their colour.
const LAMP_TEXELS = 16, MOST = 4;
export const lampFall = (share) => 0.22 * share ** 1.6 + 0.78 * share ** 5;      // 1 under the lamp, 0 at its rim: a peak on a low skirt
export function lampMap(lamps, strips, x0, z0, w, h) {
  const across = w * LAMP_TEXELS, down = h * LAMP_TEXELS, sum = new Float32Array(across * down * 3), data = new Uint8Array(across * down * 4), blinking = new Uint8Array(across * down * 4);
  const partsOf = (hex) => { const { r, g, b } = new THREE.Color(hex); return [r, g, b]; };
  const pour = (bx0, bz0, bx1, bz1, light) => {
    const at = (v, from) => (v - from) * LAMP_TEXELS;
    for (let y = Math.max(0, Math.floor(at(bz0, z0))); y < Math.min(down, at(bz1, z0)); y++) for (let x = Math.max(0, Math.floor(at(bx0, x0))); x < Math.min(across, at(bx1, x0)); x++) {
      const rgb = light(x0 + (x + 0.5) / LAMP_TEXELS, z0 + (y + 0.5) / LAMP_TEXELS), i = (y * across + x) * 3;
      if (rgb) for (let c = 0; c < 3; c++) sum[i + c] += rgb[c];
    }
  };
  const stored = (v) => Math.round(255 * Math.sqrt(Math.min(1, v / MOST)));
  for (const { x, z, reach, strength, blinks, cool } of lamps.filter((l) => l.blinks)) {
    const channel = (blinks === "B" ? 2 : 0) + (cool ? 1 : 0);
    pour(x - reach, z - reach, x + reach, z + reach, (px, pz) => {
      const share = 1 - Math.hypot(px - x, pz - z) / reach, i = (Math.floor((pz - z0) * LAMP_TEXELS) * across + Math.floor((px - x0) * LAMP_TEXELS)) * 4 + channel;
      if (share > 0) blinking[i] = Math.max(blinking[i], stored(strength * lampFall(share)));
      return null;
    });
  }
  for (const { x, z, reach, strength, core, edge } of lamps.filter((l) => !l.blinks)) {
    const mid = partsOf(core), rim = partsOf(edge);
    pour(x - reach, z - reach, x + reach, z + reach, (px, pz) => {
      const share = 1 - Math.hypot(px - x, pz - z) / reach;
      if (share <= 0) return null;
      const k = strength * lampFall(share), gold = Math.min(1, 1.5 * share ** 2.6);
      return mid.map((m, c) => k * (rim[c] + (m - rim[c]) * gold));
    });
  }
  for (const s of strips) {
    const mid = partsOf(s.core), r = s.reach;
    pour(Math.min(s.x0, s.x1) - r, Math.min(s.z0, s.z1) - r, Math.max(s.x0, s.x1) + r, Math.max(s.z0, s.z1) + r, (px, pz) => {
      const dx = Math.max(s.x0 - px, 0, px - s.x1), dz = Math.max(s.z0 - pz, 0, pz - s.z1), share = 1 - Math.hypot(dx, dz) / r;
      return share <= 0 ? null : mid.map((m) => m * s.strength * share * share);
    });
  }
  for (let i = 0; i < across * down; i++) { for (let c = 0; c < 3; c++) data[i * 4 + c] = stored(sum[i * 3 + c]); data[i * 4 + 3] = blinking[i * 4] || blinking[i * 4 + 1] || blinking[i * 4 + 2] || blinking[i * 4 + 3] ? 255 : 0; }
  const [map, blink] = [data, blinking].map((bytes) => {
    const t = new THREE.DataTexture(bytes, across, down);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  });
  return { map, blink, at: [x0, z0, 1 / w, 1 / h] };
}

// Where low mist may lie, one number to a cell, 0 to 1, soft from cell to cell so that it has no edge. `amount`: (x, z) -> 0..1.
// THE MIST LIES ON THE GROUND, UNDER EVERYBODY (NV-6): it is in the shaders of the ground and of the feet of walls, and in
// nobody's. It hides no one, and a man in it stands out more, not less, because it is paler than he is.
// `water`: (x, z) -> is that cell water? In the green of the same texture, for glow.js.
export function mistMap(amount, w, h, water = () => false) {
  const data = new Uint8Array(w * h * 4), at = (x, z) => (x < 0 || z < 0 || x >= w || z >= h ? 0 : amount(x, z));
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) sum += at(x + dx, z + dz) * [4, 2, 1][Math.abs(dx) + Math.abs(dz)];
    data[(z * w + x) * 4] = Math.round(255 * Math.min(1, sum / 11));                 // a lone cell has its share too
    if (water(x, z)) data[(z * w + x) * 4 + 1] = 255;
  }
  const map = new THREE.DataTexture(data, w, h);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// One set of values for the whole city, changed once a frame.
export function createCityLook(look) {
  const uniforms = {
    cityNoise: { value: noiseTexture() },
    cityTime: { value: 0 },                          // seconds, from the world tick
    cityFlow: { value: 0 },                          // the same, and 0 where nothing may move
    cityNight: { value: 1 },
    cityDaylight: { value: 0 },                      // full day only: 0 at night and at dusk
    cityWet: { value: 0 },
    cityRain: { value: 0 },
    cityFine: { value: 1 },                          // 1: a course of bricks can be seen, 0: it would shimmer
    cityFocus: { value: new THREE.Vector4(0, 0, 0, 1) },   // where the camera looks, and which way (x, z, dx, dz)
    citySpan: { value: 4 },                          // cells across the picture
    cityPixel: { value: 0.003 },                     // cells to a pixel of the page
    cityHaze: { value: new THREE.Vector4(0, 0, 0, 0) },
    citySky: { value: new THREE.Vector3() },
    cityStreet: { value: raw(look.streetGlow.color).multiplyScalar(look.streetGlow.strength) },
    cityStrength: { value: new THREE.Vector4(look.grain, look.courses, look.grime, look.foot) },
    cityEdge: { value: look.edges },
    cityTone: { value: look.tone?.roofs?.on ? new THREE.Vector4(look.tone.roofs.dark, look.tone.roofs.pale, look.tone.roofs.sheet, look.tone.roofs.edge) : new THREE.Vector4(1, 1, 1, 0) },
    cityWalls: { value: look.tone?.day?.on ? new THREE.Vector3(look.tone.day.walls, look.tone.day.roof, look.tone.day.gable) : new THREE.Vector3(1, 0, 1) },
    cityWater: { value: new THREE.Vector4(look.wet.darker, look.wet.puddles, look.wet.sheen, look.wet.ripples) },
    cityPool: { value: new THREE.Vector4(look.water.waves, look.water.drift, look.water.sheen, look.water.lamps) }, cityDrops: { value: look.water.rings },
    cityLife: { value: new THREE.Vector2(look.windowLife.share, look.windowLife.seconds) },
    cityRooms: { value: new THREE.Vector3(look.windowLife.bright, look.windowLife.brighter, look.windowLife.others) },
    cityLamps: { value: null }, cityLampAt: { value: new THREE.Vector4(0, 0, 1, 1) }, cityLampNow: { value: 0 }, cityRich: { value: 1 },
    cityMist: { value: null }, cityMistAt: { value: new THREE.Vector4(0, 0, 1, 1) }, cityMistTone: { value: new THREE.Vector4(0, 0, 0, 0) }, cityMistOwn: { value: 0 },
    cityWind: { value: new THREE.Vector3(look.wind[0], look.wind[1], look.mist.sway) },
    cityBlink: { value: null }, cityPhase: { value: new THREE.Vector2(1, 0) },
    cityTones: { value: [look.lamps.warm.core, look.lamps.warm.edge, look.lamps.cool.core, look.lamps.cool.edge].map((hex) => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); }) },
  };
  const night = raw(look.haze.night), day = raw(look.haze.day), skyNight = raw(look.wet.skyNight), skyDay = raw(look.wet.skyDay);
  let misty = true;
  const calm = lessMotion();
  const mixed = new THREE.Vector3(), [mistNight, mistDay] = [look.mist.night, look.mist.day].map((hex) => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); });
  return {
    uniforms,
    // From lampMap.
    lampsOf({ map, blink, at }) { uniforms.cityLamps.value = map; uniforms.cityBlink.value = blink; uniforms.cityLampAt.value.set(...at); },
    // Below the highest level the ground looks once for the lamps beyond it and not twice, and one sheet of rain runs down a wall.
    setRich(on) { uniforms.cityRich.value = on ? 1 : 0; },
    // From mistMap, over the same ground as the lamps' light.
    mistOf(map) { uniforms.cityMist.value = map; },
    // The lowest level goes without it, as without steam.
    showMist(on) { misty = on; },
    free() { for (const name of ["cityLamps", "cityBlink", "cityMist"]) uniforms[name].value?.dispose(); },
    frame({ time, dark, dusk = 0, wet, rain, focus, toward, span, pixel, still = calm, mistOwn = 0 }) {
      uniforms.cityTime.value = time; uniforms.cityFlow.value = still ? 0 : time;
      uniforms.cityPhase.value.set(...(Math.floor((time * 10) / 6) % 2 ? [0, 1] : [1, 0]));      // as the scene switches the heads
      uniforms.cityNight.value = dark;
      uniforms.cityLampNow.value = uniforms.cityLamps.value ? MOST * (look.lamps.day + (1 - look.lamps.day) * dark) : 0;
      uniforms.cityDaylight.value = (1 - dark) * (1 - dusk);
      uniforms.cityWet.value = wet; uniforms.cityWater.value.w = still ? 0 : look.wet.ripples;      // no rings where nothing may move
      uniforms.cityRain.value = rain;
      uniforms.cityFocus.value.set(focus.x, focus.z, toward.x, toward.z);
      uniforms.citySpan.value = span; uniforms.cityPixel.value = pixel;
      // Courses are 0.022 cell high: gone before they are two pixels.
      uniforms.cityFine.value = Math.max(0, Math.min(1, (0.022 / pixel - 2.2) / 2.5));
      mixed.copy(day).lerp(night, dark);
      uniforms.cityHaze.value.set(mixed.x, mixed.y, mixed.z, look.haze.most * (1 + (look.haze.inRain - 1) * rain));
      mixed.copy(mistDay).lerp(mistNight, dark);
      uniforms.cityMistTone.value.set(mixed.x, mixed.y, mixed.z, misty && uniforms.cityMist.value ? (look.mist.byDay + (1 - look.mist.byDay) * dark) * (1 + (look.mist.inRain - 1) * rain) : 0);
      uniforms.cityMistOwn.value = mistOwn;
      uniforms.citySky.value.copy(skyDay).lerp(skyNight, dark);
    },
    // `surface`: "mass" (walls and roofs), "ground" (road, paving, open ground) or
    // "thing" (everything that stands about). `kind`: a WALL_KINDS number. `pale`: the
    // share of its colour a building loses by day (1 - dayChroma); what is painted like
    // a wall and stands among things says so corner by corner, in the attribute `pale`. `mist`: whether low mist lies on it; of the things only on a park.
    patch(material, surface, { kind = 0, pale = 0, mist = surface !== "thing" } = {}) {
      const before = material.onBeforeCompile;
      material.onBeforeCompile = function (shader, renderer) {
        before?.call(this, shader, renderer);
        Object.assign(shader.uniforms, uniforms, { cityKind: { value: kind }, cityPale: { value: pale } });
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", `#include <common>
            varying vec3 vCityAt, vCityUp;
            ${surface === "thing" ? SWAY : ""}${mist ? MIST_AT : ""}
            ${surface === "ground" ? "attribute float paving; varying float vPaving;" : ""}
            ${surface === "mass" ? "attribute float deck; flat varying float vDeck;" : ""}
            ${surface === "thing" ? "attribute float pale; varying float vPale;" : ""}`)
          .replace("#include <project_vertex>", `${surface === "thing" ? "#ifndef USE_INSTANCING\n transformed.xz += citySway(transformed, pale);\n#endif" : ""}
            #include <project_vertex>
            vec4 cityAt = vec4(transformed, 1.0);
            vCityUp = normal;
            #ifdef USE_INSTANCING
              cityAt = instanceMatrix * cityAt;
            #endif
            vCityAt = (modelMatrix * cityAt).xyz;
            ${!mist ? "" : "vMist = cityMistTone.w > 0.0 ? textureLod(cityMist, (vCityAt.xz - cityLampAt.xy) * cityLampAt.zw, 0.0).r * cityMistTone.w : 0.0;"}
            ${surface === "ground" ? "vPaving = paving;" : ""}
            ${surface === "mass" ? "vDeck = deck;" : ""}
            ${surface === "thing" ? "vPale = pale;" : ""}`);
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>\n${!mist ? "" : "uniform vec4 cityMistTone; uniform float cityMistOwn; uniform vec3 cityWind; varying float vMist;\n"}${COMMON}${surface === "ground" ? "varying float vPaving; vec3 cityLampHere = vec3(0.0);" : surface === "thing" ? "varying float vPale;" : "flat varying float vDeck;"}`)
          .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${DETAIL[surface]}`)
          .replace("#include <opaque_fragment>", `${mist ? MIST[surface] : ""}${HAZE}\n#include <opaque_fragment>`);
      };
      // Two materials share a program only when everything that wrote it is the same.
      material.customProgramCacheKey = () => `city-${surface}-${mist}-${material.transparent}-${before ?? ""}`;
      material.needsUpdate = true;
      return material;
    },
  };
}

const WALL_LIGHT = "0.9";
// How bright a lit window of the sheet is just now, as the wall works it out: 0 when nobody is at home. `room`: its pane, and the piece of the city it is in.
export const roomLight = ({ share, seconds, bright, brighter, others }) => `
  float roomHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float roomLight(vec2 room, float seconds) {
    float turn = floor(seconds / ${seconds.toFixed(1)} + roomHash(room));
    float home = 1.0 - step(roomHash(room + turn * 1.7), ${share.toFixed(3)});
    // Not five times as bright: the water has no room for it.
    return home * (0.55 + 0.9 * roomHash(room + 7.7)) * sqrt(mix(${others.toFixed(3)}, ${brighter.toFixed(3)}, step(roomHash(room + 3.3), ${bright.toFixed(3)})));
  }`;
const COMMON = `
  varying vec3 vCityAt, vCityUp;
    uniform sampler2D cityNoise;
  uniform float cityRich, cityTime, cityFlow, cityNight, cityWet, cityRain, cityFine, citySpan, cityPixel, cityEdge, cityKind, cityPale, cityDaylight;
  uniform vec4 cityTone; uniform vec3 cityWalls;
  uniform vec4 cityFocus, cityHaze, cityStrength, cityWater;
  uniform vec3 citySky, cityStreet; uniform vec4 cityPool; uniform float cityDrops;
  uniform vec2 cityLife;
  uniform vec3 cityRooms; uniform sampler2D cityLamps; uniform vec4 cityLampAt; uniform float cityLampNow;
  uniform sampler2D cityBlink; uniform vec2 cityPhase; uniform vec3 cityTones[4];
  vec3 cityLampLight(vec2 p) {
    vec2 uv = (p - cityLampAt.xy) * cityLampAt.zw;
    vec4 l = texture2D(cityLamps, uv); l.rgb *= l.rgb;
    if (l.a < 0.01) return l.rgb * cityLampNow;              // nothing blinks here, which is so nearly everywhere
    vec4 b = texture2D(cityBlink, uv); b *= b;
    vec2 k = b.rg * cityPhase.x + b.ba * cityPhase.y;
    return (l.rgb + k.x * mix(cityTones[1], cityTones[0], smoothstep(0.02, 0.6, k.x)) + k.y * mix(cityTones[3], cityTones[2], smoothstep(0.02, 0.6, k.y))) * cityLampNow;
  }
  float cityHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // What paler() does, by day.
  vec3 cityByDay(vec3 c, float pale) { return mix(c, vec3(dot(c, vec3(${LIGHT.join()}))), max(pale, 0.0) * cityDaylight); }
  // 1 on a line at every whole number of v, "wide" as a share of the pitch.
  float cityLine(float v, float wide) { float d = abs(fract(v + 0.5) - 0.5); return 1.0 - smoothstep(wide * 0.5, wide, d); }
  // A line on a roof, "half" of its width in cells: never thinner than a pixel, paler instead, so that it does not crawl.
  float cityJoint(float d, float wide) { float e = max(wide, cityPixel * 0.7); return wide / e * (1.0 - smoothstep(e * 0.7, e * 1.3, abs(d))); }
  // Rings of falling drops: one drop per tile, each with a start of its own.
  float cityRipple(vec2 p, float t) {
    vec2 tile = floor(p); float h = cityHash(tile);
    float age = fract(t * 0.9 + h), at = floor(t * 0.9 + h);
    vec2 mid = 0.25 + 0.5 * vec2(cityHash(tile + at), cityHash(tile - at));
    float d = length(fract(p) - mid);
    return (1.0 - age) * smoothstep(0.06, 0.0, abs(d - age * 0.45));
  }
`;

// Leaves in the wind: a corner that says so below 0 in `pale`, by how far. Slow, a few pixels at most, each tree in its own time.
const SWAY = `
  uniform vec3 cityWind; uniform float cityFlow;
  vec2 citySway(vec3 p, float leaf) {
    float own = dot(floor(p.xz * 2.0), vec2(1.7, 2.9));
    return cityWind.xy * cityWind.z * max(0.0, -leaf) * (sin(cityFlow * 1.3 + own) + 0.4 * sin(cityFlow * 3.1 + own * 1.7 + p.y * 9.0));
  }`;
const MIST_AT = "uniform sampler2D cityMist; uniform vec4 cityLampAt, cityMistTone; varying float vMist;";
// In slow banks, thicker near the ground, and lit by the lamps that stand in it. `cityMistOwn`: over 0, it has no colour of its own but that of
// the ground as the hour lights it, so many times as light.
const mistOver = (lamp, up, lit = "vec3(0.0)") => `
  if (vMist > 0.004) {
    vec2 drift = cityWind.xy * cityFlow * 0.018;
    float bank = texture2D(cityNoise, vCityAt.xz * 0.115 - drift).r * 0.62 + texture2D(cityNoise, vCityAt.xz * 0.31 - drift * 2.1).r * 0.38;
    outgoingLight = mix(outgoingLight, (cityMistOwn > 0.0 ? max(outgoingLight - ${lit}, vec3(0.0)) * cityMistOwn : cityMistTone.rgb) + ${lamp} * 0.12, vMist * smoothstep(0.40, 0.62, bank) * ${up});
  }`;
const HAZE = `
  {
    // Depth: whatever is further up the picture stands further away.
    float cityFar = dot(cityFocus.xy - vCityAt.xz, cityFocus.zw) / citySpan;
    outgoingLight = mix(outgoingLight, cityHaze.rgb, cityHaze.a * smoothstep(0.05, 0.75, cityFar));
  }`;

const DETAIL = {
  mass: `
  {
    diffuseColor.rgb = cityByDay(diffuseColor.rgb, vCityUp.y > 0.5 || vDeck > 9.5 ? cityPale * (1.0 - cityWalls.y) : 1.0 - (1.0 - cityPale) * cityWalls.x);
    vec4 cityFineNoise = texture2D(cityNoise, vCityAt.xz * 1.7 + vCityAt.y * vec2(0.9, 1.3));
    if (vCityUp.y > 0.5) {
      // Roofs: felt in sheets, stains, and water in the hollows.
      vec4 n = texture2D(cityNoise, vCityAt.xz * 0.31);
      vec2 sheet = vCityAt.xz * vec2(4.0, 1.25);
      float deck = floor(vDeck + 0.0001), pitch = max(vDeck - deck, 0.02), felt = 1.0 - step(0.5, deck);
      float seam = max(cityLine(sheet.x, 0.05), cityLine(sheet.y + 0.37 * floor(sheet.x), 0.016)) * cityFine * felt;
      float tone = 1.0 + cityStrength.x * ((cityFineNoise.b - 0.5) * 0.9 + (n.g - 0.5) * 1.2) + cityStrength.z * (n.r - 0.5) * 1.6;
      tone += (cityHash(floor(sheet) + 3.0) - 0.5) * 0.12 * cityFine * felt;
      diffuseColor.rgb *= tone * (1.0 - 0.28 * seam);
      // What relief.js laid there. A joint is dark, and the edge beside it that looks at the camera is pale.
      float joint = 0.0, lip = 0.0, glint = 0.0;
      vec2 plate = vec2(0.0);                                // which sheet of it this is
      vec2 toward = sign(cityFocus.zw + 0.0001);
      if ((deck > 1.5 && deck < 2.5) || deck > 6.5) {        // plates: hard ones on works, quieter ones elsewhere, square or long
        vec2 size = vec2(pitch), here = vCityAt.xz;
        if (deck > 8.5) { size.y *= 3.0; here.y += size.y * 0.37 * floor(here.x / pitch); }
        else if (deck > 7.5) { size.x *= 3.0; here.x += size.x * 0.37 * floor(here.y / pitch); }
        vec2 at = here / size, d = (fract(at + 0.5) - 0.5) * size;
        float quiet = step(6.5, deck);
        plate = deck > 7.5 ? at : floor(at) / 3.0;           // small squares three by three, or it is a chessboard
        joint = max(cityJoint(d.x, 0.008), cityJoint(d.y, 0.008));
        lip = max(cityJoint(d.x * toward.x + 0.017, 0.006), cityJoint(d.y * toward.y + 0.017, 0.006)) * (1.0 - joint);
        // Here and there one plain sheet lies over several of them.
        float sheet = quiet * step(cityHash(floor(vCityAt.xz / 1.5) + 9.0), 0.1);
        joint *= mix(1.0, 0.67 + 0.13 * cityNight, quiet) * (1.0 - sheet); lip *= mix(1.0, 0.9, quiet) * (1.0 - sheet); glint = 0.3 * lip;
        diffuseColor.rgb *= mix(0.78 + 0.34 * cityHash(floor(at) + 5.0), 0.92, max(sheet, quiet * 0.25));
      } else if (deck > 2.5 && deck < 4.5) {                 // standing seams, along x or along z of what they cross
        bool x = deck < 3.5;
        float d = (fract((x ? vCityAt.z : vCityAt.x) / pitch + 0.5) - 0.5) * pitch, way = x ? toward.y : toward.x;
        plate = (x ? vCityAt.xz : vCityAt.zx) / vec2(cityTone.z * 1.6, pitch * 4.0);
        joint = 0.75 * cityJoint(d * way + 0.009, 0.006); lip = cityJoint(d, 0.005) * (1.0 - joint); glint = 0.3 * lip;
      } else if (deck > 4.5 && deck < 5.5) { lip = 0.6; glint = 1.0; }   // an upper edge, pale at night too
      else if (deck > 5.5 && deck < 6.5) {                   // glass on the steep side of a tooth
        vec2 d = (fract(vCityAt.xz / 0.0909) - 0.5) * 0.0909;
        lip = cityJoint(abs(vCityUp.x) > abs(vCityUp.z) ? d.y : d.x, 0.006);
        totalEmissiveRadiance += (1.0 - lip) * citySky * (0.10 + 0.10 * cityHash(floor(vCityAt.xz / 0.0909))) * (1.0 - 0.6 * cityNight);
      }
      diffuseColor.rgb *= (1.0 - 0.68 * joint) * (1.0 + 0.62 * lip);
      totalEmissiveRadiance += diffuseColor.rgb * glint * cityNight * cityEdge;
      // What covers it was laid in sheets of three tones; upper edges are of one. Bare felt (low quality) stays as it is, or it looks blotched.
      if ((deck > 1.5 && deck < 4.5) || deck > 6.5) {
        float which = cityHash(floor(plate) + floor(vCityUp.xz * 3.0 + 0.5) * 7.0 + 21.0);
        diffuseColor.rgb *= which < 0.34 ? cityTone.x : which > 0.72 ? cityTone.y : 1.0;
      } else if (deck < 5.5) diffuseColor.rgb *= 1.0 + cityTone.w;
      float pool = smoothstep(0.56, 0.585, n.r) * cityWet;
      diffuseColor.rgb *= (1.0 - 0.18 * cityWet) * (1.0 - 0.35 * pool);
      totalEmissiveRadiance += citySky * cityWater.z * 0.22 * pool * cityWet;
    } else {
      float along = abs(vCityUp.x) > 0.5 ? vCityAt.z : vCityAt.x, high = vCityAt.y;
      vec4 n = texture2D(cityNoise, vec2(along * 0.43, high * 0.21) + vCityUp.xz * 0.37);
      float course = 0.0, tone = 0.0;
      bool gable = vDeck > 9.5 && cityWalls.y > 0.0;         // the end of a shaped roof: boards on end, of the colour of the roof
      if (gable) { course = cityLine(along / 0.06, 0.13); tone = (cityHash(vec2(floor(along / 0.06), 3.0)) - 0.5) * 0.16; diffuseColor.rgb *= cityWalls.z; }
      else if (cityKind < 0.5) {                             // concrete panels
        course = max(cityLine(along / 0.25, 0.035), cityLine(high / 0.22, 0.04));
        tone = (cityHash(floor(vec2(along / 0.25, high / 0.22))) - 0.5) * 0.12;
      } else if (cityKind < 1.5) {                           // brick
        float row = floor(high / 0.022);
        float shift = along / 0.05 + 0.5 * mod(row, 2.0);
        course = max(cityLine(high / 0.022, 0.13), cityLine(shift, 0.07)) * 0.8;
        tone = (cityHash(vec2(floor(shift), row)) - 0.5) * 0.3 * cityFine;
      } else if (cityKind < 2.5) {                           // ribbed sheet
        float rib = sin(along * 157.0);
        course = 0.45 - 0.45 * rib;
        tone = cityLine(high / 0.44, 0.02) * -0.25;
      } else {                                               // curtain wall
        course = max(cityLine(along / 0.115, 0.05) * 0.7, cityLine(high / 0.22, 0.06));
        tone = 0.1 * smoothstep(0.2, 0.0, abs(fract(high / 0.22) - 0.12));
      }
      // Rain runs down from every ledge and leaves its marks.
      float streak = texture2D(cityNoise, vec2(along * 2.3, high * 0.12)).g;
      float dirt = cityStrength.z * ((streak - 0.5) * 1.1 + (n.r - 0.5) * 0.9);
      diffuseColor.rgb *= (1.0 + tone * cityStrength.y * 2.0 + dirt + cityStrength.x * (cityFineNoise.b - 0.5) * 0.6)
        * (1.0 - cityStrength.y * course * cityFine);
      #ifdef USE_EMISSIVEMAP
        // A pane that is not lit is still glass: darker than the wall, with a little sky in it.
        float glass = step(0.25, emissiveColor.a), lit = step(0.75, emissiveColor.a);
        vec2 pane = floor(vEmissiveMapUv * 16.0);
        // Somebody comes home, somebody goes to bed.
        vec2 room = pane + floor(vCityAt.xz * 0.9) * 17.0;
        float turn = floor(cityTime / cityLife.y + cityHash(room));
        lit *= 1.0 - step(cityHash(room + turn * 1.7), cityLife.x);
        // Most rooms are lit as ever; some are far brighter.
        totalEmissiveRadiance *= lit * mix(1.0, mix(cityRooms.z, cityRooms.y, step(cityHash(room + 3.3), cityRooms.x)) * (0.55 + 0.9 * cityHash(room + 7.7)), cityNight);
        // And a little of it lies on the wall round them: the same sheet, too small to be sharp.
        totalEmissiveRadiance += (1.0 - glass) * texture2D(emissiveMap, vEmissiveMapUv, 3.0).rgb * cityRooms.z * 0.16 * cityNight;
        float shine = smoothstep(0.35, 0.0, abs(fract(along * 1.9 + high * 1.3 + cityHash(pane)) - 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.42, glass * (1.0 - lit));
        totalEmissiveRadiance += glass * (1.0 - lit) * citySky * (0.05 + 0.10 * shine) * (1.0 - 0.6 * cityNight);
      #endif
      // Rain runs down it.
      if (cityRain > 0.01) {
        float runs = textureLod(cityNoise, vec2(along * 2.9, high * 0.22 + cityFlow * 0.16), 0.0).g;
        if (cityRich > 0.5) runs = runs * 0.6 + textureLod(cityNoise, vec2(along * 7.3, high * 0.5 + cityFlow * 0.31), 0.0).g * 0.4;
        totalEmissiveRadiance += citySky * cityRain * 0.045 * smoothstep(0.56, 0.68, runs);
      }
      // The foot of a wall is darker, and at night the street lights it from below.
      diffuseColor.rgb *= mix(1.0 - cityStrength.w, 1.0, smoothstep(0.0, 0.16, high));
      totalEmissiveRadiance += diffuseColor.rgb * cityStreet * cityNight * exp(-high * 2.6);
      // A lamp lights the foot of the wall beside it, and not the wall.
      if (high < 0.8) totalEmissiveRadiance += diffuseColor.rgb * cityLampLight(vCityAt.xz + vCityUp.xz * 0.1) * ${WALL_LIGHT} * exp(-high * high * 9.0);
      diffuseColor.rgb *= 1.0 - 0.14 * cityWet;
    }
  }`,

  ground: `
  if (vPaving < -1.5) {
    // Water (CV-4): dark, a slow swell in two layers that run against each other, a little sky on its crests, and the lamps beyond it drawn out toward the camera.
    vec2 at = vCityAt.xz, run = vec2(0.8, 0.6) * cityFlow * cityPool.y, side = vec2(cityFocus.w, -cityFocus.z);
    vec2 long_ = vec2(dot(at, side), dot(at, cityFocus.zw));
    float a = texture2D(cityNoise, at * 0.55 + run).g, b = texture2D(cityNoise, at * 1.25 - run.yx * 1.7).g;
    float swell = (a - 0.5) * 1.3 + (b - 0.5) * 0.9, fine = texture2D(cityNoise, at * vec2(3.1, 2.7) - run * 2.0).g;
    // Short strokes of sky on the crests, never a net of lines.
    float crest = smoothstep(0.02, 0.22, swell) * smoothstep(0.5, 0.72, fine);
    diffuseColor.rgb *= 1.0 + cityPool.x * swell;
    totalEmissiveRadiance += citySky * cityPool.z * crest * (0.45 + 0.55 * cityNight);
    // A lamp stands half a cell high, so its image lies half a cell nearer; the swell breaks it into strokes that lie across.
    vec2 bent = side * swell * 0.5;
    float strokes = 0.2 + 0.8 * smoothstep(0.44, 0.6, texture2D(cityNoise, vec2(long_.x * 0.9, long_.y * 3.6) + run * 1.4).g);
    vec3 lamps = cityLampLight(at - cityFocus.zw * 0.5 + bent) + 0.6 * cityLampLight(at - cityFocus.zw * 0.85 + bent * 1.6);
    totalEmissiveRadiance += lamps * cityPool.w * strokes * cityNight * 0.1;
    // Rain falls into it; still under reduced motion, as in a puddle.
    float falls = cityRain * step(0.001, cityWater.w) * cityDrops;
    if (falls > 0.0) totalEmissiveRadiance += citySky * falls * (cityRipple(at * 7.0, cityFlow) + cityRipple(at * 11.0 + 0.5, cityFlow * 1.13));
  } else {
    vec2 at = vCityAt.xz;
    vec4 wide = texture2D(cityNoise, at * 0.23), near = texture2D(cityNoise, at * 1.9);
    float tone = 1.0 + cityStrength.x * ((near.b - 0.5) * 1.1 + (near.g - 0.5) * 0.7) + cityStrength.z * (wide.r - 0.5) * 1.1;
    if (vCityUp.y > 0.5) {
      if (vPaving < -0.5) {                                  // asphalt and open ground
        float crack = texture2D(cityNoise, at * 0.37 + 0.2).a * smoothstep(0.45, 0.6, wide.g);
        tone *= 1.0 - 0.20 * crack * cityFine;
        // Somebody dug here and closed it again.
        vec2 dig = floor(at * vec2(1.7, 2.3) + 0.31);
        float mended = step(0.9, cityHash(dig));
        tone *= 0.94 - 0.11 * mended;
        // Poured in fields: a joint between two of them, here and there closed over.
        vec2 field = at * 2.0, near2 = (fract(field + 0.5) - 0.5) * 0.5, on = floor(field + 0.5), along = floor(field);
        float joint = max(cityJoint(near2.x, 0.005) * step(0.45, cityHash(vec2(on.x * 1.3, along.y))), cityJoint(near2.y, 0.005) * step(0.45, cityHash(vec2(along.x, on.y * 1.7 + 40.0))));
        tone *= 1.0 - 0.38 * joint;
      } else if (vPaving < 0.5) {                            // large slabs
        tone += (cityHash(floor(at / 0.5)) - 0.5) * 0.06;
      } else if (vPaving < 1.5) {                            // brick, laid across
        float row = floor(at.y / 0.031), shift = at.x / 0.0625 + 0.5 * mod(row, 2.0);
        tone += ((cityHash(vec2(floor(shift), row)) - 0.5) * 0.24) * cityFine;
        tone *= 1.0 - 0.24 * cityFine * max(cityLine(at.y / 0.031, 0.10), cityLine(shift, 0.06));
      } else if (vPaving < 2.5) {                            // steel plates with studs
        vec2 stud = abs(fract(at / 0.0357) - 0.5);
        tone *= 1.0 + 0.12 * cityFine * (1.0 - smoothstep(0.12, 0.24, length(stud)));
        tone *= 1.0 - 0.20 * max(cityLine(at.x / 0.5, 0.012), cityLine(at.y / 0.5, 0.012));
      } else if (vPaving < 3.5) {                            // poured concrete, stained
        tone += (wide.g - 0.5) * 0.24;
      } else if (vPaving < 4.5) {                            // wide, plain, kept clean
        tone = 1.0 + (tone - 1.0) * 0.45;
      } else if (vPaving > 6.5) {                            // carpet in tiles, laid a quarter round
        vec2 tile = floor(at / 0.125); float way = mod(tile.x + tile.y, 2.0);
        tone += (way - 0.5) * 0.10 + (cityHash(tile) - 0.5) * 0.09 + 0.05 * cityFine * sin((way > 0.5 ? at.x : at.y) * 420.0);
      } else if (vPaving > 5.5) {                            // boards, two metres and a half long
        float row = floor(at.y / 0.042), shift = at.x / 0.25 + 0.37 * mod(row * 1.7, 2.7);
        tone += (cityHash(vec2(floor(shift), row)) - 0.5) * 0.24 + (texture2D(cityNoise, at * vec2(0.9, 7.0)).b - 0.5) * 0.2;
        tone *= 1.0 - (0.10 + 0.22 * cityFine) * max(cityLine(at.y / 0.042, 0.09), cityLine(shift, 0.014));
      } else {                                               // small grid
        tone *= 1.0 - 0.17 * cityFine * max(cityLine(at.x / 0.0625, 0.07), cityLine(at.y / 0.0625, 0.07));
      }
    }
    diffuseColor.rgb *= tone;
    // Water: everything darker, and it lies in the hollows.
    float hollow = vPaving < -0.5 ? 0.0 : 0.09;
    float level = wide.r * 0.85 + near.r * 0.15 - hollow, puddles = cityWater.y * smoothstep(0.62, 0.95, cityWet);
    float pool = smoothstep(0.52, 0.545, level) * puddles, shore = smoothstep(0.485, 0.515, level) * smoothstep(0.55, 0.525, level) * puddles;
    diffuseColor.rgb *= (1.0 - cityWater.x * cityWet * (0.45 + 0.9 * pool)) * (1.0 - 0.35 * shore);
    // Damp stone: a fine glint of the sky and of the lamps beyond, and darker between.
    if (cityWet > 0.01) {
      float grain = cityRich > 0.5 ? texture2D(cityNoise, at * vec2(5.3, 4.9) + 0.4).g : near.g;
      float glint = smoothstep(0.46, 0.74, grain * 0.5 + near.g * 0.2 + near.b * 0.3) * (1.0 - pool) * cityWet;
      diffuseColor.rgb *= 1.0 - 0.16 * cityWet * (1.0 - glint) * cityNight;
      vec3 beyond = cityLampLight(at - cityFocus.zw * 0.32);
      if (cityRich > 0.5) beyond += 0.5 * cityLampLight(at - cityFocus.zw * 0.62);
      totalEmissiveRadiance += glint * (citySky * cityWater.z * 0.75 + beyond * 0.055);
    }
    cityLampHere = cityLampLight(at);
    totalEmissiveRadiance += diffuseColor.rgb * cityLampHere;
    float ring = cityRain * cityWater.w * cityFine * (cityRipple(at * 9.0, cityTime) + cityRipple(at * 13.0 + 0.5, cityTime * 1.13));
    totalEmissiveRadiance += citySky * (cityWater.z * pool * (0.35 + 0.65 * cityWet) * (0.75 + 0.5 * near.r) + ring * (0.25 + 0.75 * pool) + 0.10 * smoothstep(0.52, 0.54, level) * smoothstep(0.57, 0.545, level) * puddles);
  }`,

  thing: `
  {
    diffuseColor.rgb = cityByDay(diffuseColor.rgb, vPale);
    vec4 n = texture2D(cityNoise, vCityAt.xz * 2.1 + vCityAt.y * 1.3);
    diffuseColor.rgb *= (1.0 + cityStrength.x * (n.b - 0.5) + cityStrength.z * (n.g - 0.5)) * (1.0 - 0.12 * cityWet);
    totalEmissiveRadiance += citySky * 0.10 * cityWet * max(0.0, vCityUp.y);
    if (vCityAt.y < 0.7) totalEmissiveRadiance += diffuseColor.rgb * cityLampLight(vCityAt.xz) * 0.5 * smoothstep(0.7, 0.1, vCityAt.y);
  }`,
};
// Thinner over water, or it is as pale as the street beside it.
const MIST = { ground: mistOver("cityLampHere", "(vPaving < -1.5 ? 0.4 : 1.0)", "diffuseColor.rgb * cityLampHere"), mass: mistOver("vec3(0.0)", "exp(-max(0.0, vCityAt.y - 0.03) * 9.0)"), thing: mistOver("vec3(0.0)", "exp(-max(0.0, vCityAt.y - 0.06) * 12.0)") };
