// client/js/atmosphere.js — hour, weather, rain, steam and what the wind carries
// (CF-7, specs/10 3.8, 3.10; S15).
//
// THE WEATHER MEANS NOTHING (Q74). It is worked out from the world tick and the
// city's seed, so that everybody in a city stands in the same rain; no rule reads it
// and it hides nobody. The hour is the engine's: view.night and view.phaseMille.

import * as THREE from "three";
import { hash2 } from "./terrain3d.js";

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// One shower in each period, somewhere inside it. rain: 0..1 now; wet: 0..1, how much
// water is still on the ground.
export function weatherAt(tick, seed, { everyTicks, rainTicks, easeTicks, dryTicks }) {
  const wetSince = (n) => {
    const from = n * everyTicks + Math.floor(hash2(seed ^ 0x7a19, n, 7) * (everyTicks - rainTicks - dryTicks));
    const t = tick - from;
    if (t < 0) return { rain: 0, wet: 0 };
    return {
      rain: smooth(0, easeTicks, t) * (1 - smooth(rainTicks - easeTicks, rainTicks, t)),
      wet: smooth(0, easeTicks * 2.5, t) * (1 - smooth(rainTicks, rainTicks + dryTicks, t)),
    };
  };
  return wetSince(Math.floor(tick / everyTicks));
}

// How dark it is, 0..1, and how much of a dusk it is, 0..1. The engine's night begins
// at a tick; the light gets there just before it and leaves just after, so that whoever
// sees a dark street is in the dark (D63a). Without the phase (an old server, a test)
// only `night` counts, and the scene eases.
export function hourAt(view, { evening: duskLong, dawn: dawnLong }) {
  if (view.phaseMille === undefined || view.phaseMille === null) return { dark: view.night ? 1 : 0, dusk: 0, known: false };
  const at = view.phaseMille / 1000;
  if (view.night) {
    const left = smooth(1 - dawnLong, 1, at);
    return { dark: 1 - 0.35 * left, dusk: left, known: true };
  }
  const evening = smooth(1 - duskLong, 1, at), morning = 1 - smooth(0, dawnLong, at);
  return { dark: Math.max(evening, 0.65 * morning), dusk: Math.max(Math.sin(Math.PI * Math.min(1, evening)), morning), known: true };
}

const instances = (count, seed, width = 4) => {
  const data = new Float32Array(count * width);
  for (let i = 0; i < count; i++) for (let c = 0; c < width; c++) data[i * width + c] = hash2(seed, i, c);
  return new THREE.InstancedBufferAttribute(data, width);
};
const card = (corners) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
const SQUARE = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
const finish = (geometry, material) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.userData.role = "glow"; mesh.userData.live = true;
  return mesh;
};

// Everything the air does, in three draw calls. All of it moves in the shader.
// `still`: rain and drops are left out, and what lies or hangs in the air stays where it is.
export function createAtmosphere(look, noise, { still = false } = {}) {
  const uniforms = {
    airTime: { value: 0 }, airRain: { value: 0 }, airWind: { value: new THREE.Vector2(look.wind[0], look.wind[1]) },
    airAt: { value: new THREE.Vector3() }, airSpan: { value: 4 }, airPixel: { value: 0.003 }, airLight: { value: new THREE.Color() }, airNight: { value: 0 },
  };
  const group = new THREE.Group(), R = look.rain;
  const base = { uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide };

  // Streaks: anchored in the world, wrapped round the place the camera looks at, so
  // that they stay behind when the camera moves.
  const streaks = card([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]);
  streaks.setAttribute("seedling", instances(R.streaks, 0x4a1));
  const rain = finish(streaks, new THREE.ShaderMaterial({ ...base, uniforms: { ...uniforms, tone: { value: new THREE.Color(R.color) }, share: { value: R.opacity } },
    vertexShader: `
      attribute vec4 seedling; uniform float airTime, airRain, airSpan, airPixel; uniform vec3 airAt; uniform vec2 airWind;
      varying float vDrop; varying float vAlong;
      void main() {
        float box = airSpan * 1.5, high = airSpan * 1.3, fall = ${R.speed.toFixed(2)} * (0.8 + 0.4 * seedling.w);
        vec3 p = seedling.xyz * vec3(box, high, box);
        p.y -= airTime * fall; p.xz += airWind * airTime * 0.9;
        p.y = mod(p.y, high);
        p.xz = mod(p.xz - airAt.xz, box) - box * 0.5 + airAt.xz;
        float len = ${R.length.toFixed(3)} * (0.6 + 0.8 * seedling.w);
        vec3 along = normalize(vec3(-airWind.x * 0.9, fall, -airWind.y * 0.9)) * len;
        vec4 mv = viewMatrix * vec4(p + along * position.y, 1.0);
        mv.x += position.x * max(airPixel * 0.55, 0.0009);
        // More of them the harder it rains.
        vDrop = step(seedling.w * 0.999, airRain) * (0.45 + 0.55 * seedling.x); vAlong = position.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 tone, airLight; uniform float share; varying float vDrop, vAlong;
      void main() { if (vDrop <= 0.0) discard; gl_FragColor = vec4(tone * airLight, vDrop * share * (1.0 - 0.7 * vAlong));
        #include <colorspace_fragment>
      }` }));
  rain.renderOrder = 3;

  // Drops landing on the street. What lies under a house is hidden by the house.
  const splashes = card(SQUARE);
  splashes.setAttribute("seedling", instances(R.splashes, 0x4a2));
  const splash = finish(splashes, new THREE.ShaderMaterial({ ...base, uniforms: { ...uniforms, tone: { value: new THREE.Color(R.color) }, share: { value: R.splash } },
    vertexShader: `
      attribute vec4 seedling; uniform float airTime, airRain, airSpan; uniform vec3 airAt; varying vec2 vAt; varying float vAge, vDrop;
      float h(float n) { return fract(sin(n * 91.7) * 4375.5); }
      void main() {
        float t = airTime * 2.6 + seedling.w * 9.0, turn = floor(t), box = airSpan * 1.45; vAge = fract(t);
        vec2 p = vec2(h(seedling.x * 57.0 + mod(turn, 97.0)), h(seedling.y * 63.0 + mod(turn, 89.0))) * 64.0;
        p = mod(p - airAt.xz, box) - box * 0.5 + airAt.xz;
        float r = 0.006 + 0.018 * vAge;
        vAt = position.xy; vDrop = step(seedling.z, airRain) * (1.0 - vAge);
        gl_Position = projectionMatrix * viewMatrix * vec4(p.x + position.x * r, 0.052, p.y + position.y * r, 1.0);
      }`,
    fragmentShader: `uniform vec3 tone, airLight; uniform float share; varying vec2 vAt; varying float vAge, vDrop;
      void main() { float d = length(vAt); float ring = smoothstep(0.35, 0.0, abs(d - 0.72)); if (vDrop <= 0.0) discard;
        gl_FragColor = vec4(tone * airLight, ring * vDrop * share);
        #include <colorspace_fragment>
      }` }));
  splash.renderOrder = 1;
  group.add(rain, splash);

  // Litter and leaves over the ground, a few at a time.
  const papers = card(SQUARE);
  papers.setAttribute("seedling", instances(look.litter.count, 0x4a3));
  const litter = finish(papers, new THREE.ShaderMaterial({ ...base, uniforms: { ...uniforms, toneA: { value: new THREE.Color(look.litter.colors[0]) }, toneB: { value: new THREE.Color(look.litter.colors[1]) }, share: { value: look.litter.opacity } },
    vertexShader: `
      attribute vec4 seedling; uniform float airTime, airSpan, airRain; uniform vec3 airAt; uniform vec2 airWind; varying vec2 vAt; varying float vKind, vGone;
      void main() {
        float t = airTime + seedling.w * 300.0, box = max(9.0, airSpan * 1.6);
        // The wind comes in gusts: they lie still, then run on.
        float gust = t * 0.22 + 0.8 * sin(t * 0.23 + seedling.z * 6.0);
        vec2 p = seedling.xy * box + airWind * gust * (0.6 + 0.8 * seedling.z);
        p += 0.07 * vec2(sin(t * 1.3 + seedling.x * 40.0), cos(t * 1.1 + seedling.y * 40.0));
        p = mod(p - airAt.xz, box) - box * 0.5 + airAt.xz;
        float run = 0.5 + 0.5 * sin(t * 0.23 + seedling.z * 6.0 + 1.57);
        float up = 0.058 + 0.05 * run * abs(sin(t * 2.3 + seedling.x * 9.0)), a = t * 1.7 * run + seedling.y * 6.28;
        float size = 0.008 + 0.007 * seedling.z, flip = 0.35 + 0.65 * abs(cos(t * 3.1 * run + seedling.z * 6.0));
        vec2 q = vec2(position.x * cos(a) - position.y * flip * sin(a), position.x * sin(a) + position.y * flip * cos(a)) * size;
        vAt = position.xy; vKind = step(0.5, seedling.z); vGone = 1.0 - airRain;
        gl_Position = projectionMatrix * viewMatrix * vec4(p.x + q.x, up, p.y + q.y, 1.0);
      }`,
    fragmentShader: `uniform vec3 toneA, toneB, airLight; uniform float share; varying vec2 vAt; varying float vKind, vGone;
      void main() { if (vKind > 0.5 && length(vAt * vec2(1.0, 1.7)) > 1.0) discard;
        gl_FragColor = vec4(mix(toneA, toneB, vKind) * airLight, share * vGone);
        #include <colorspace_fragment>
      }` }));
  litter.renderOrder = 1;
  group.add(litter);

  let plumes = null, showRain = true, showLitter = true;
  return {
    group, uniforms, rain, splash, litter,
    // Steam from the vents of the street and smoke from the works' stacks:
    // [{ x, y, z, phase, stack }], `stack` 0 a vent, 1 a stack, between them a flue; `lit`: how much of the warm light below it catches by night. `patch` opens them round the operative.
    setPlumes(list, patch) {
      if (plumes) { plumes.removeFromParent(); plumes.geometry.dispose(); plumes.material.dispose(); plumes = null; }
      if (!list.length) return null;
      const PUFFS = 6, at = [], more = [];
      for (const p of list) for (let k = 0; k < PUFFS; k++) { at.push(p.x, p.y, p.z, p.phase); more.push(k / PUFFS, p.stack, p.lit ?? 0); }
      const g = card(SQUARE);
      g.setAttribute("plumeAt", new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
      g.setAttribute("plumeKind", new THREE.InstancedBufferAttribute(new Float32Array(more), 3));
      g.instanceCount = at.length / 4;
      const S = look.steam, mat = new THREE.ShaderMaterial({ ...base, uniforms: { ...uniforms, plumeNoise: { value: noise }, toneA: { value: new THREE.Color(S.steam) }, toneB: { value: new THREE.Color(S.smoke) }, toneLit: { value: new THREE.Color(look.lamps.warm.glow) }, share: { value: new THREE.Vector2(S.steamOpacity, S.smokeOpacity) } },
        vertexShader: `
          #include <common>
          attribute vec4 plumeAt; attribute vec3 plumeKind; uniform float airTime, airNight; uniform vec2 airWind;
          varying vec2 vAt; varying float vShare, vStack, vSeed, vLit;
          void main() {
            float stack = plumeKind.y;
            // A vent breathes: two seconds out, six at rest (specs/10, 3.8). A stack never rests.
            float life = fract(airTime * mix(0.36, 0.11, stack) + plumeKind.x + plumeAt.w);
            float breath = mod(airTime + plumeAt.w * 60.0, 8.0), born = breath - life / 0.36;
            float out_ = mix(smoothstep(-0.4, 0.2, born) * smoothstep(3.6, 2.6, born), 1.0, stack);
            float up = life * mix(0.34, 1.0, stack), r = mix(0.035 + 0.10 * life, 0.10 + 0.26 * life, stack);
            vec3 transformed = plumeAt.xyz + vec3(airWind.x, 0.0, airWind.y) * life * life * mix(0.5, 1.6, stack) + vec3(0.0, up, 0.0);
            transformed.x += 0.03 * sin(plumeKind.x * 40.0 + airTime);
            vAt = position.xy; vStack = stack; vSeed = plumeKind.x + plumeAt.w;
            vLit = plumeKind.z * airNight * (1.0 - life) * (1.0 - life);
            vShare = out_ * smoothstep(0.0, 0.15, life) * (1.0 - life) * (1.0 - life * 0.3);
            vec3 normal = vec3(0.0, 1.0, 0.0);
            #include <project_vertex>
            mvPosition = viewMatrix * vec4(transformed, 1.0);
            float a = plumeKind.x * 6.28 + life * 1.2;
            mvPosition.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * r;
            gl_Position = projectionMatrix * mvPosition;
          }`,
        fragmentShader: `
          #include <common>
          uniform vec3 toneA, toneB, toneLit, airLight; uniform vec2 share; uniform sampler2D plumeNoise; uniform float airTime;
          varying vec2 vAt; varying float vShare, vStack, vSeed, vLit;
          void main() {
            float d = length(vAt), n = texture2D(plumeNoise, vAt * 0.13 + vec2(vSeed, airTime * 0.012)).r;
            float body = smoothstep(1.0, 0.15, d + (n - 0.5) * 0.9);
            vec4 diffuseColor = vec4(mix(toneA, toneB, vStack) * airLight * (0.8 + 0.4 * n) + toneLit * vLit, body * vShare * mix(share.x, share.y, vStack));
            #include <clipping_planes_fragment>
            gl_FragColor = diffuseColor;
            #include <colorspace_fragment>
          }` });
      patch?.(mat);
      plumes = finish(g, mat);
      plumes.userData.plumes = true; plumes.renderOrder = 2;
      group.add(plumes);
      return plumes;
    },
    get plumes() { return plumes; },
    frame({ time, rain: now, focus, span, pixel, light, dark = 1 }) {
      uniforms.airTime.value = still ? 0 : time; uniforms.airRain.value = now;
      uniforms.airAt.value.set(focus.x, 0, focus.z); uniforms.airSpan.value = span; uniforms.airPixel.value = pixel;
      uniforms.airLight.value.copy(light); uniforms.airNight.value = dark;
      rain.visible = splash.visible = now > 0.01 && showRain && !still;
      litter.visible = showLitter && now < 0.95;
    },
    show({ rainShare, litters }) {
      showRain = rainShare > 0; showLitter = litters;
      streaks.instanceCount = Math.round(R.streaks * rainShare); splashes.instanceCount = Math.round(R.splashes * rainShare);
      papers.instanceCount = look.litter.count;
    },
  };
}
