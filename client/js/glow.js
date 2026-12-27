// client/js/glow.js — light that is drawn, not computed (S15): the halo round a lamp
// or a sign, its colour on the wall and the paving beside it, and its reflection in
// wet ground. No real light and no blur pass: each is a soft square per emitter, all
// emitters of the city in three draw calls, faded and flickering in the shader.
//
// THE REFLECTION IS GEOMETRY, NOT TRACING. The camera looks down at one fixed tilt,
// so the mirror image of a lamp h above the ground lies on the ground h / tan(tilt)
// nearer to the camera. The shader puts the square there for any of the four views.
//
// Standing emitters come from the static city. Moving ones (createSprites) are pushed
// each frame by whoever draws the thing that shines, so nothing out of view can shine.

import * as THREE from "three";
import { createCutaway, CUT_LEFT } from "./cutaway.js";

// How an emitter behaves in time. "faulty" and the two blinks keep the pace of the
// lamp heads, which the scene switches by the world tick.
export const GLOW_MODES = { steady: 0, blinkA: 1, blinkB: 2, neon: 3, beacon: 4, run: 5, paint: 6 };

const PULSE = `
  uniform float glowTick, glowNight, glowWet, glowStrength, glowStill;
  float glowPulse(float mode, float phase) {
    if (mode < 0.5) return 1.0;
    float odd = mod(floor(glowTick / 6.0), 2.0);
    if (mode < 1.5) return 1.0 - odd;
    if (mode < 2.5) return odd;
    // Light that walks along the writing is the same amount of light. And under reduced
    // motion, or on a slow machine, nothing flickers (the lamps' blink is the scene's).
    if (mode > 4.5 || glowStill > 0.5) return 0.85;
    float t = glowTick / 10.0 + phase * 40.0;
    // A tube that is failing: dim to half, never out (specs/10, 5.4).
    if (mode < 3.5) { float at = mod(t, 9.0 + 14.0 * phase); return at < 1.3 && mod(at, 0.55) > 0.33 ? 0.5 : 1.0; }
    return 0.25 + 0.75 * smoothstep(0.55, 0.95, 0.5 + 0.5 * sin(t * 3.1));
  }`;
const SOFT = `
  varying vec2 vAt; varying vec3 vShine; varying float vShare;
  float softDisc() { float d = length(vAt); return pow(max(0.0, 1.0 - d), 2.2); }`;
const OUT = `
    #include <colorspace_fragment>`;

const material = (uniforms, vertexShader, fragmentShader, extra = {}) => new THREE.ShaderMaterial({
  uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false,
  blending: THREE.AdditiveBlending, ...extra,
});

const square = () => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
const instanced = (data, width) => new THREE.InstancedBufferAttribute(new Float32Array(data), width);

// `emitters`: [{ x, y, z, tall, radius, color, strength, mode, phase, wall: [nx, nz] | null, floor }]
//   tall: half its height; floor: height of the ground under it; wall: which way the
//   wall it hangs on faces; post: it is the head of a lamp post. pool: [half, half], it only
//   lights a flat patch of that size at `floor` (a roof). tube: a long light, lying along its
//   wall: no halo, and no reflection, which would lie on the road like paint. far: the first to go when a machine
//   is slow. `look`: tokens.look.glow.
// `noise`: citylook's texture. `things`, `posts`: the scene's cut-aways for what stands
// about and for lamp posts (cutaway.js): A LIGHT IS OPENED WITH WHAT SHINES.
export function createGlow(emitters, look, noise, { things = null, posts = null } = {}) {
  const shut = createCutaway({ clear: 0, dither: 0 });
  const uniforms = {
    ...(things ?? shut).uniforms, cutPostRadii: (posts ?? shut).uniforms.cutRadii,
    glowTick: { value: 0 }, glowNight: { value: 1 }, glowWet: { value: 0 }, glowStrength: { value: 1 },
    glowToward: { value: new THREE.Vector2(0, 1) }, glowClimb: { value: 1 }, glowNoise: { value: noise },
    glowDay: { value: look.day }, glowStill: { value: 0 },
  };
  const group = new THREE.Group(), color = new THREE.Color();
  let mirrorOn = true;
  const geometry = (list) => {
    const g = square(), at = [], shine = [], shape = [], wall = [], size = [];
    for (const e of list) {
      color.set(e.color);
      at.push(e.x, e.y, e.z, e.floor ?? 0);
      shine.push(color.r * e.strength, color.g * e.strength, color.b * e.strength);
      shape.push(e.radius, e.tall ?? 0, GLOW_MODES[e.mode ?? "steady"], e.phase ?? 0);
      wall.push(e.wall?.[0] ?? 0, e.wall?.[1] ?? 0, e.width ?? 0, e.post ? 1 : 0);
      size.push(e.pool?.[0] ?? 0, e.pool?.[1] ?? 0);
    }
    g.setAttribute("glowAt", instanced(at, 4));
    g.setAttribute("glowShine", instanced(shine, 3));
    g.setAttribute("glowShape", instanced(shape, 4));
    g.setAttribute("glowWall", instanced(wall, 4));
    g.setAttribute("glowPool", instanced(size, 2));
    g.instanceCount = list.length;
    return g;
  };
  const HEAD = `
    attribute vec4 glowAt, glowShape, glowWall; attribute vec3 glowShine; attribute vec2 glowPool;
    uniform vec2 glowToward; uniform float glowClimb, glowDay;
    ${PULSE}${CUT_LEFT}
    varying vec2 vAt; varying vec3 vShine; varying float vShare; varying vec3 vWorld;
    float shine() { return glowPulse(glowShape.z, glowShape.w) * mix(glowDay, 1.0, glowNight) * glowStrength * cutLeft(glowAt.xyz, glowWall.w, dot(glowWall.xy, glowToward) < 0.0 ? 1.6 : 1.0); }`;
  const add = (name, list, vertex, fragment, extra) => {
    if (!list.length) return null;
    // What a slow machine leaves out stands last.
    list = [...list.filter((e) => !e.far), ...list.filter((e) => e.far)];
    const mesh = new THREE.Mesh(geometry(list), material({ ...uniforms, glowStrength: { value: look[name] } }, HEAD + vertex, fragment, extra));
    mesh.frustumCulled = false;
    mesh.userData.role = "glow"; mesh.userData.glow = name; mesh.userData.near = list.filter((e) => !e.far).length; mesh.userData.all = list.length; mesh.userData.live = true;
    group.add(mesh);
    return mesh;
  };

  // The halo faces the camera, in front of all of what shines: a long board stands askew
  // to it, and where it came through, the light ended at a line across the writing. A sign on the far side
  // of its house stays behind the house.
  const halo = add("halo", emitters.filter((e) => !e.pool && !e.tube), `
    void main() {
      vShine = glowShine * shine(); vAt = position.xy; vWorld = glowAt.xyz;
      vec4 mv = viewMatrix * vec4(glowAt.xyz, 1.0);
      mv.xy += position.xy * vec2(glowShape.x + glowWall.z * 0.7, glowShape.x + glowShape.y * 0.75);
      mv.z += 0.12 + (dot(glowWall.xy, glowToward) < 0.0 ? 0.0 : 0.75 * (glowShape.y + glowWall.z));
      gl_Position = projectionMatrix * mv;
    }`, `${SOFT}
    void main() { gl_FragColor = vec4(vShine * softDisc(), 1.0);${OUT}
    }`);

  // On the wall behind it.
  const wash = add("wash", emitters.filter((e) => e.wall), `
    void main() {
      vShine = glowShine * shine(); vAt = position.xy;
      vec3 along = vec3(-glowWall.y, 0.0, glowWall.x);
      vec3 p = glowAt.xyz + vec3(glowWall.x, 0.0, glowWall.y) * 0.006
        + along * position.x * (glowShape.x * 1.7 + glowWall.z) + vec3(0.0, position.y * (glowShape.x * 1.7 + glowShape.y), 0.0);
      vWorld = p;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`, `${SOFT} varying vec3 vWorld;
    void main() { if (vWorld.y < 0.03) discard; gl_FragColor = vec4(vShine * softDisc(), 1.0);${OUT}
    }`,
  { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });

  // On the paving in front of it, for what hangs low enough to light it.
  const spill = add("spill", emitters.filter((e) => e.pool || (e.wall && e.y - (e.tall ?? 0) < 0.75)), `
    void main() {
      bool pool = glowPool.x > 0.0;
      vShine = glowShine * shine() * (pool ? 1.0 : smoothstep(0.9, 0.2, glowAt.y - glowShape.y)); vAt = position.xy;
      vec2 along = vec2(-glowWall.y, glowWall.x);
      vec2 p = glowAt.xz + glowWall.xy * (0.17 + position.y * 0.24) + along * position.x * (0.2 + glowWall.z);
      if (pool) p = glowAt.xz + position.xy * glowPool.xy;
      vWorld = vec3(p.x, glowAt.w + 0.006, p.y);
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
    }`, `${SOFT}
    void main() { gl_FragColor = vec4(vShine * softDisc(), 1.0);${OUT}
    }`,
  { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide });

  // In wet ground: long toward the camera, broken up by the hollows the water lies in.
  const mirror = add("mirror", emitters.filter((e) => !e.pool && !e.tube && e.y < look.mirrorBelow), `
    void main() {
      vShine = glowShine * shine() * glowWet; vAt = position.xy;
      vec2 across = vec2(glowToward.y, -glowToward.x);
      float high = (glowAt.y - glowAt.w) * glowClimb;
      vec2 p = glowAt.xz + glowToward * (high + position.y * (glowShape.y * glowClimb + glowShape.x * 0.85))
        + across * position.x * (glowShape.x * 0.46 + glowWall.z * 0.6);
      vWorld = vec3(p.x, glowAt.w + 0.005, p.y);
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
    }`, `${SOFT} varying vec3 vWorld; uniform sampler2D glowNoise; uniform float glowTick;
    void main() {
      float wave = texture2D(glowNoise, vWorld.xz * vec2(1.9, 2.3) + glowTick * 0.0011).g;
      float broken = smoothstep(0.30, 0.62, texture2D(glowNoise, vWorld.xz * 0.23).r * 0.8 + wave * 0.3);
      vec2 at = vAt + vec2((wave - 0.5) * 0.7, 0.0);
      float d = max(0.0, 1.0 - length(at));
      gl_FragColor = vec4(vShine * d * d * (0.45 + 0.75 * broken), 1.0);${OUT}
    }`, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide });

  return {
    group, uniforms, parts: { halo, wash, spill, mirror },
    frame({ tick, dark, wet, toward, tilt, still = false }) {
      uniforms.glowStill.value = still ? 1 : 0;
      uniforms.glowTick.value = tick; uniforms.glowNight.value = dark; uniforms.glowWet.value = wet;
      uniforms.glowToward.value.set(toward.x, toward.z);
      uniforms.glowClimb.value = 1 / Math.tan(tilt);
      if (mirror) mirror.visible = mirrorOn && wet > 0.01;
    },
    show({ halos, mirrors, far = true }) {
      for (const m of [halo, wash, spill, mirror]) if (m) m.geometry.instanceCount = far ? m.userData.all : m.userData.near;
      if (halo) halo.visible = halos;
      if (wash) wash.visible = halos;
      mirrorOn = mirrors;
      if (mirror) mirror.visible = mirrors;
    },
  };
}

// ── Moving light and dust ──────────────────────────────────────────────────
// A fixed number of soft squares, written anew each frame. `flat` ones lie on the
// ground and can be drawn out along a direction; the others face the camera.
export function createSprites(capacity, { additive = true } = {}) {
  const g = square(), arrays = {};
  for (const [name, width] of [["at", 3], ["shine", 4], ["shape", 4]]) {
    arrays[name] = new Float32Array(capacity * width);
    const attribute = new THREE.InstancedBufferAttribute(arrays[name], width);
    attribute.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(`sprite_${name}`, attribute);
  }
  g.instanceCount = 0;
  const mat = material({}, `
    attribute vec3 sprite_at; attribute vec4 sprite_shine, sprite_shape;
    varying vec2 vAt; varying vec4 vShine; varying float vHard;
    void main() {
      vShine = sprite_shine; vAt = position.xy; vHard = sprite_shape.w >= 2.0 ? 1.0 : 0.0;
      float flat_ = mod(sprite_shape.w, 2.0);
      if (flat_ > 0.5) {
        vec2 dir = vec2(sin(sprite_shape.z), cos(sprite_shape.z));
        vec2 p = position.y * sprite_shape.y * dir + position.x * sprite_shape.x * vec2(dir.y, -dir.x);
        gl_Position = projectionMatrix * viewMatrix * vec4(sprite_at + vec3(p.x, 0.0, p.y), 1.0);
      } else {
        float s = sin(sprite_shape.z), c = cos(sprite_shape.z);
        vec4 mv = viewMatrix * vec4(sprite_at, 1.0);
        vec2 p = position.xy * sprite_shape.xy;
        mv.xy += vec2(p.x * c - p.y * s, p.x * s + p.y * c);
        gl_Position = projectionMatrix * mv;
      }
    }`, `
    varying vec2 vAt; varying vec4 vShine; varying float vHard;
    void main() {
      float d = length(vAt), soft = pow(max(0.0, 1.0 - d), 1.7);
      float share = mix(soft, smoothstep(1.0, 0.7, d), vHard) * vShine.a;
      gl_FragColor = ${additive ? "vec4(vShine.rgb * share, 1.0)" : "vec4(vShine.rgb, share)"};
     ${OUT}
    }`, { blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = additive ? 2 : 1;
  mesh.userData.role = "glow"; mesh.userData.live = true;
  const colors = new Map();
  const partsOf = (hex) => {
    if (!colors.has(hex)) { const c = new THREE.Color(hex); colors.set(hex, [c.r, c.g, c.b]); }
    return colors.get(hex);
  };
  let n = 0;
  return {
    mesh,
    get count() { return n; },
    clear() { n = 0; },
    // `wide` and `long` are half sizes; `turn` turns it, on the ground or on the screen.
    push(x, y, z, hex, share, wide, long = wide, turn = 0, { flat = false, hard = false } = {}) {
      if (n >= capacity || share <= 0.002) return;
      const rgb = partsOf(hex), i = n * 4;
      arrays.at[n * 3] = x; arrays.at[n * 3 + 1] = y; arrays.at[n * 3 + 2] = z;
      arrays.shine[i] = rgb[0]; arrays.shine[i + 1] = rgb[1]; arrays.shine[i + 2] = rgb[2]; arrays.shine[i + 3] = share;
      arrays.shape[i] = wide; arrays.shape[i + 1] = long; arrays.shape[i + 2] = turn; arrays.shape[i + 3] = (flat ? 1 : 0) + (hard ? 2 : 0);
      n++;
    },
    send() {
      g.instanceCount = n;
      mesh.visible = n > 0;
      if (n) for (const name of Object.keys(arrays)) g.attributes[`sprite_${name}`].needsUpdate = true;
    },
  };
}
