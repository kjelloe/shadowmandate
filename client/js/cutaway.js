// client/js/cutaway.js — seeing your own operative behind a building (specs/10,
// 3.1). Two halves: a pure test for "does building mass stand between him and
// the camera", and one small addition to the building materials that drops the
// fragments in the way.
//
// IT CANNOT SHOW WHAT FOG HIDES. It only removes building fragments that are
// already on the player's own screen, around his own operative. Everything
// behind them is drawn from the view the server sent, which holds nothing he
// may not see; this file never reads the view.

import * as THREE from "three";
import { capBoxes, cellsUnder } from "./houses.js";

// `instances` are blockMassing's boxes: cell, extents, height, lift.
export function massIndex(instances, size) {
  const byCell = new Map();
  let top = 0;
  for (const b of instances) {
    for (const [x, y] of cellsUnder(b)) {
      const key = y * size + x;
      if (!byCell.has(key)) byCell.set(key, []);
      byCell.get(key).push(b, ...(b.cap ? capBoxes(b) : []));
    }
    top = Math.max(top, (b.lift ?? 0) + b.h + (b.cap?.rise ?? 0));
  }
  return { byCell, size, top };
}

// Does the straight line from this point to the camera meet a building box?
// Parameterised by ground distance t: the camera is orthographic, so every
// line of sight climbs at the pitch.
export function massBefore(index, x, y, z, azimuth, pitch) {
  const dx = Math.sin(azimuth), dz = Math.cos(azimuth), climb = Math.tan(pitch);
  const far = (index.top - y) / climb;
  if (far <= 0) return false;
  const span = (a, b) => [Math.floor(Math.min(a, b)), Math.floor(Math.max(a, b))];
  const [cx0, cx1] = span(x, x + dx * far), [cz0, cz1] = span(z, z + dz * far);
  for (let cz = cz0; cz <= cz1; cz++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      for (const b of index.byCell.get(cz * index.size + cx) ?? []) {
        let near = 0, end = far;
        const clip = (from, step, lo, hi) => {
          if (Math.abs(step) < 1e-9) { if (from < lo || from > hi) end = -1; return; }
          const a = (lo - from) / step, c = (hi - from) / step;
          near = Math.max(near, Math.min(a, c)); end = Math.min(end, Math.max(a, c));
        };
        const lift = b.lift ?? 0;
        clip(x, dx, b.x0, b.x1);
        clip(z, dz, b.z0, b.z1);
        clip(y, climb, lift, lift + b.h);
        if (near < end) return true;
      }
    }
  }
  return false;
}

// Any part of a standing figure, not just its middle: head, waist and feet,
// and both shoulders.
export function figureBehindMass(index, x, y, z, height, azimuth, pitch) {
  const side = height * 0.13, rx = Math.cos(azimuth) * side, rz = -Math.sin(azimuth) * side;
  return [[0, 0.05], [0, 0.5], [0, 0.98], [1, 0.7], [-1, 0.7]].some(([s, up]) =>
    massBefore(index, x + rx * s, y + height * up, z + rz * s, azimuth, pitch));
}

// The hole itself, once for whatever is cut: needs `vec3 cutD`, from him to the point in
// question; `then` may use cutShare, 0 (stays) to 1 (gone).
const HOLE = "uniform vec3 cutAt, cutRight, cutUp; uniform vec2 cutToward, cutRadii;";
const within = (radii, then) => `
            if (dot(cutD.xz, cutToward) > 0.02) {
              float cutR = length(vec2(dot(cutD, cutRight), dot(cutD, cutUp)));
              float cutShare = 1.0 - smoothstep(${radii}.x, max(${radii}.y, ${radii}.x + 0.0001), cutR);
              ${then}
            }`;
// For light (glow.js): how much is left of a thing that hangs at a point, so that its
// light goes when it goes. Lamp posts have a narrower hole than everything else. `wide`:
// a sign on the far wall of a house that is opened is behind that house, so nobody sees
// it even where the hole in signs has ended; its light has to go a little sooner.
export const CUT_LEFT = `
    ${HOLE} uniform vec2 cutPostRadii;
    float cutLeft(vec3 at, float post, float wide) {
      vec3 cutD = at - cutAt; vec2 cutRim = mix(cutRadii, cutPostRadii, post) * wide; float left = 1.0;
      ${within("cutRim", "left = 1.0 - cutShare;")}
      return left;
    }`;

export function createCutaway(cfg) {
  const uniforms = {
    cutAt: { value: new THREE.Vector3() },
    cutRight: { value: new THREE.Vector3(1, 0, 0) },
    cutUp: { value: new THREE.Vector3(0, 1, 0) },
    cutToward: { value: new THREE.Vector2(0, 1) },
    cutRadii: { value: new THREE.Vector2(0, 0) },
    cutLow: { value: -99 },   // indoors: what lies flat on the floor hides nobody and is not opened
  };
  return {
    uniforms,
    // How far the hole is open: 0 (whole buildings) to 1 (its token size).
    open(share) {
      uniforms.cutRadii.value.set(cfg.clear, cfg.dither).multiplyScalar(share);
    },
    aim(x, y, z, azimuth, pitch) {
      const s = Math.sin(azimuth), c = Math.cos(azimuth);
      uniforms.cutAt.value.set(x, y, z);
      uniforms.cutRight.value.set(c, 0, -s);
      uniforms.cutUp.value.set(-s * Math.sin(pitch), Math.cos(pitch), -c * Math.sin(pitch));
      uniforms.cutToward.value.set(s, c);
    },
    // "In the way" is measured on the GROUND, toward the camera. Plain depth
    // would also cut the wall behind him: high up, it is nearer to a tilted
    // camera than his feet are.
    // Walls are solid, so they thin out grain by grain. Smoke is transparent and
    // simply gets thinner; the pattern on it was a grainy rim.
    patch(material) {
      const cut = material.transparent
        ? "diffuseColor.a *= 1.0 - cutShare;" : "if (cutShare > cutGrain(gl_FragCoord.xy)) discard;";
      const before = material.onBeforeCompile;
      material.onBeforeCompile = function (shader, renderer) {
        before?.call(this, shader, renderer);
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vCutPos;")
          .replace("#include <project_vertex>", `#include <project_vertex>
            vec4 cutPos = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              cutPos = instanceMatrix * cutPos;
            #endif
            vCutPos = (modelMatrix * cutPos).xyz;`);
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>
            varying vec3 vCutPos;
            ${HOLE} uniform float cutLow;
            // A 4 x 4 ordered pattern, 0 to 15/16.
            float cutHalf(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
            float cutGrain(vec2 a) { return cutHalf(a * 0.5) * 0.25 + cutHalf(a); }`)
          .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
            vec3 cutD = vCutPos - cutAt;${within("cutRadii", `if (cutD.y > cutLow) { ${cut} }`)}`);
      };
      material.needsUpdate = true;
    },
  };
}
