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
import { hash2 } from "./terrain3d.js";

// Four kinds of noise that tile, in one texture: coarse, middle, fine, and thin
// cracks. Built from the same hash as the city, so every machine has the same one.
export const NOISE_SIZE = 256;
export function buildNoiseData(n = NOISE_SIZE) {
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
export const PAVING_KINDS = { slabs: 0, brick: 1, plates: 2, concrete: 3, wide: 4, grid: 5 };

const raw = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

// Less colour and the same light: what a wall loses by day (D83). The shader's cityByDay
// is this, with these weights.
const LIGHT = [0.2126, 0.7152, 0.0722];
export function paler(rgb, pale) {
  const grey = rgb.reduce((sum, c, i) => sum + c * LIGHT[i], 0);
  return rgb.map((c) => c + (grey - c) * pale);
}

// One set of values for the whole city, changed once a frame.
export function createCityLook(look) {
  const uniforms = {
    cityNoise: { value: noiseTexture() },
    cityTime: { value: 0 },                          // seconds, from the world tick
    cityNight: { value: 1 },
    cityDaylight: { value: 0 },                      // full day only: 0 at night and at dusk
    cityWet: { value: 0 },
    cityRain: { value: 0 },
    cityFine: { value: 1 },                          // 1: a course of bricks can be seen, 0: it would shimmer
    cityFocus: { value: new THREE.Vector4(0, 0, 0, 1) },   // where the camera looks, and which way (x, z, dx, dz)
    citySpan: { value: 4 },                          // cells across the picture
    cityHaze: { value: new THREE.Vector4(0, 0, 0, 0) },
    citySky: { value: new THREE.Vector3() },
    cityStreet: { value: raw(look.streetGlow.color).multiplyScalar(look.streetGlow.strength) },
    cityStrength: { value: new THREE.Vector4(look.grain, look.courses, look.grime, look.foot) },
    cityWater: { value: new THREE.Vector4(look.wet.darker, look.wet.puddles, look.wet.sheen, look.wet.ripples) },
    cityLife: { value: new THREE.Vector2(look.windowLife.share, look.windowLife.seconds) },
  };
  const night = raw(look.haze.night), day = raw(look.haze.day), skyNight = raw(look.wet.skyNight), skyDay = raw(look.wet.skyDay);
  const mixed = new THREE.Vector3();
  return {
    uniforms,
    frame({ time, dark, dusk = 0, wet, rain, focus, toward, span, pixel }) {
      uniforms.cityTime.value = time;
      uniforms.cityNight.value = dark;
      uniforms.cityDaylight.value = (1 - dark) * (1 - dusk);
      uniforms.cityWet.value = wet;
      uniforms.cityRain.value = rain;
      uniforms.cityFocus.value.set(focus.x, focus.z, toward.x, toward.z);
      uniforms.citySpan.value = span;
      // Courses are 0.022 cell high: gone before they are two pixels.
      uniforms.cityFine.value = Math.max(0, Math.min(1, (0.022 / pixel - 2.2) / 2.5));
      mixed.copy(day).lerp(night, dark);
      uniforms.cityHaze.value.set(mixed.x, mixed.y, mixed.z, look.haze.most * (1 + (look.haze.inRain - 1) * rain));
      uniforms.citySky.value.copy(skyDay).lerp(skyNight, dark);
    },
    // `surface`: "mass" (walls and roofs), "ground" (road, paving, open ground) or
    // "thing" (everything that stands about). `kind`: a WALL_KINDS number. `pale`: the
    // share of its colour a building loses by day (1 - dayChroma); what is painted like
    // a wall and stands among things says so corner by corner, in the attribute `pale`.
    patch(material, surface, { kind = 0, pale = 0 } = {}) {
      const before = material.onBeforeCompile;
      material.onBeforeCompile = function (shader, renderer) {
        before?.call(this, shader, renderer);
        Object.assign(shader.uniforms, uniforms, { cityKind: { value: kind }, cityPale: { value: pale } });
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", `#include <common>
            varying vec3 vCityAt, vCityUp;
            ${surface === "ground" ? "attribute float paving; varying float vPaving;" : ""}
            ${surface === "thing" ? "attribute float pale; varying float vPale;" : ""}`)
          .replace("#include <project_vertex>", `#include <project_vertex>
            vec4 cityAt = vec4(transformed, 1.0);
            vCityUp = normal;
            #ifdef USE_INSTANCING
              cityAt = instanceMatrix * cityAt;
            #endif
            vCityAt = (modelMatrix * cityAt).xyz;
            ${surface === "ground" ? "vPaving = paving;" : ""}
            ${surface === "thing" ? "vPale = pale;" : ""}`);
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>\n${COMMON}${surface === "ground" ? "varying float vPaving;" : surface === "thing" ? "varying float vPale;" : ""}`)
          .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${DETAIL[surface]}`)
          .replace("#include <opaque_fragment>", `${FINISH[surface]}\n#include <opaque_fragment>`);
      };
      // Two materials share a program only when everything that wrote it is the same.
      material.customProgramCacheKey = () => `city-${surface}-${material.transparent}-${before ?? ""}`;
      material.needsUpdate = true;
      return material;
    },
  };
}

const COMMON = `
  varying vec3 vCityAt, vCityUp;
  uniform sampler2D cityNoise;
  uniform float cityTime, cityNight, cityWet, cityRain, cityFine, citySpan, cityKind, cityPale, cityDaylight;
  uniform vec4 cityFocus, cityHaze, cityStrength, cityWater;
  uniform vec3 citySky, cityStreet;
  uniform vec2 cityLife;
  float cityHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // What paler() does, by day.
  vec3 cityByDay(vec3 c, float pale) { return mix(c, vec3(dot(c, vec3(${LIGHT.join()}))), pale * cityDaylight); }
  // 1 on a line at every whole number of v, "wide" as a share of the pitch.
  float cityLine(float v, float wide) { float d = abs(fract(v + 0.5) - 0.5); return 1.0 - smoothstep(wide * 0.5, wide, d); }
  // Rings of falling drops: one drop per tile, each with a start of its own.
  float cityRipple(vec2 p, float t) {
    vec2 tile = floor(p); float h = cityHash(tile);
    float age = fract(t * 0.9 + h), at = floor(t * 0.9 + h);
    vec2 mid = 0.25 + 0.5 * vec2(cityHash(tile + at), cityHash(tile - at));
    float d = length(fract(p) - mid);
    return (1.0 - age) * smoothstep(0.06, 0.0, abs(d - age * 0.45));
  }
`;

const HAZE = `
  {
    // Depth: whatever is further up the picture stands further away.
    float cityFar = dot(cityFocus.xy - vCityAt.xz, cityFocus.zw) / citySpan;
    outgoingLight = mix(outgoingLight, cityHaze.rgb, cityHaze.a * smoothstep(0.05, 0.75, cityFar));
  }`;

const DETAIL = {
  mass: `
  {
    diffuseColor.rgb = cityByDay(diffuseColor.rgb, cityPale);
    vec4 cityFineNoise = texture2D(cityNoise, vCityAt.xz * 1.7 + vCityAt.y * vec2(0.9, 1.3));
    if (vCityUp.y > 0.5) {
      // Roofs: felt in sheets, stains, and water in the hollows.
      vec4 n = texture2D(cityNoise, vCityAt.xz * 0.31);
      vec2 sheet = vCityAt.xz * vec2(4.0, 1.25);
      float seam = max(cityLine(sheet.x, 0.05), cityLine(sheet.y + 0.37 * floor(sheet.x), 0.016)) * cityFine;
      float tone = 1.0 + cityStrength.x * ((cityFineNoise.b - 0.5) * 0.9 + (n.g - 0.5) * 1.2) + cityStrength.z * (n.r - 0.5) * 1.6;
      tone += (cityHash(floor(sheet) + 3.0) - 0.5) * 0.12 * cityFine;
      diffuseColor.rgb *= tone * (1.0 - 0.28 * seam);
      float pool = smoothstep(0.56, 0.585, n.r) * cityWet;
      diffuseColor.rgb *= (1.0 - 0.18 * cityWet) * (1.0 - 0.35 * pool);
      totalEmissiveRadiance += citySky * cityWater.z * 0.22 * pool * cityWet;
    } else {
      float along = abs(vCityUp.x) > 0.5 ? vCityAt.z : vCityAt.x, high = vCityAt.y;
      vec4 n = texture2D(cityNoise, vec2(along * 0.43, high * 0.21) + vCityUp.xz * 0.37);
      float course = 0.0, tone = 0.0;
      if (cityKind < 0.5) {                                  // concrete panels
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
        totalEmissiveRadiance *= lit;
        float shine = smoothstep(0.35, 0.0, abs(fract(along * 1.9 + high * 1.3 + cityHash(pane)) - 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.42, glass * (1.0 - lit));
        totalEmissiveRadiance += glass * (1.0 - lit) * citySky * (0.05 + 0.10 * shine) * (1.0 - 0.6 * cityNight);
      #endif
      // The foot of a wall is darker, and at night the street lights it from below.
      diffuseColor.rgb *= mix(1.0 - cityStrength.w, 1.0, smoothstep(0.0, 0.16, high));
      totalEmissiveRadiance += diffuseColor.rgb * cityStreet * cityNight * exp(-high * 2.6);
      diffuseColor.rgb *= 1.0 - 0.14 * cityWet;
    }
  }`,

  ground: `
  {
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
      } else {                                               // small grid
        tone *= 1.0 - 0.17 * cityFine * max(cityLine(at.x / 0.0625, 0.07), cityLine(at.y / 0.0625, 0.07));
      }
    }
    diffuseColor.rgb *= tone;
    // Water: everything darker, and it lies in the hollows.
    float hollow = vPaving < -0.5 ? 0.0 : 0.09;
    float pool = smoothstep(0.52 + hollow, 0.55 + hollow, wide.r * 0.85 + near.r * 0.15) * cityWater.y * cityWet;
    diffuseColor.rgb *= 1.0 - cityWater.x * cityWet * (0.45 + 0.9 * pool);
    // The lit windows over there, standing on their heads in it.
    vec2 mirrored = vec2(dot(at, vec2(cityFocus.w, -cityFocus.z)) + (near.g - 0.5) * 0.035, dot(at, cityFocus.zw));
    vec2 rowOf = floor(mirrored * vec2(11.0, 2.7)); vec2 inRow = fract(mirrored * vec2(11.0, 2.7));
    float shows = step(0.80, cityHash(rowOf + 5.0)) * smoothstep(0.0, 0.35, inRow.x) * smoothstep(1.0, 0.65, inRow.x) * smoothstep(0.0, 0.3, inRow.y) * smoothstep(1.0, 0.7, inRow.y);
    vec3 paneTone = mix(vec3(0.80, 0.50, 0.18), vec3(0.28, 0.45, 0.72), step(0.65, cityHash(rowOf + 9.0)));
    totalEmissiveRadiance += paneTone * shows * pool * cityWet * cityNight * cityWater.z * 1.6;
    float ring = cityRain * cityWater.w * cityFine * (cityRipple(at * 9.0, cityTime) + cityRipple(at * 13.0 + 0.5, cityTime * 1.13));
    totalEmissiveRadiance += citySky * (cityWater.z * pool * (0.35 + 0.65 * cityWet) * (0.75 + 0.5 * near.r) + ring * (0.25 + 0.75 * pool));
  }`,

  thing: `
  {
    diffuseColor.rgb = cityByDay(diffuseColor.rgb, vPale);
    vec4 n = texture2D(cityNoise, vCityAt.xz * 2.1 + vCityAt.y * 1.3);
    diffuseColor.rgb *= (1.0 + cityStrength.x * (n.b - 0.5) + cityStrength.z * (n.g - 0.5)) * (1.0 - 0.12 * cityWet);
    totalEmissiveRadiance += citySky * 0.10 * cityWet * max(0.0, vCityUp.y);
  }`,
};
const FINISH = { mass: HAZE, ground: HAZE, thing: HAZE };
