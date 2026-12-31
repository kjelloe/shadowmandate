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
import { roomLight } from "./citylook.js";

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
// THE REFLECTION IS LIGHT ON THE GROUND, NOT SOMETHING THAT LIES THERE (NV-2): a narrow bright core and a wide
// faint skirt, thinner along its length until nothing is left, and broken by the ground itself: the grain of
// wet stone, a few hundredths of a cell, brighter where a hollow holds water, dark along the joints of the
// slabs. The grain is fixed to the ground, so nothing crawls while the picture moves; only the way it is
// drawn out follows the camera. `at`: -1 to 1, y toward the camera. x: the core, y: the skirt.
const RAGGED = `
  uniform sampler2D glowNoise, glowWater; uniform vec2 glowToward; uniform float glowRich;
  vec2 ragged(vec2 at, vec2 world) {
    vec2 drawn = vec2(dot(world, vec2(glowToward.y, -glowToward.x)) * 3.3, dot(world, glowToward) * 4.1);
    float grain = texture2D(glowNoise, drawn).g, dust = 0.5, hollow = texture2D(glowNoise, world * 0.23).r, uneven = 0.5;
    if (glowRich > 0.5) { dust = texture2D(glowNoise, world * 1.3).b; uneven = texture2D(glowNoise, world * 0.9).g; }
    float x = at.x + (grain - 0.5) * 0.34 + (uneven - 0.5) * 0.5, y = at.y + 0.25, near = max(0.0, 1.0 - abs(at.y));
    float along = exp(-y * y * 3.2) * smoothstep(0.0, 0.45, near), side = smoothstep(0.0, 0.35, 1.0 - abs(at.x));
    float glitter = smoothstep(0.36, 0.72, grain * 0.62 + dust * 0.38);
    vec2 slab = abs(fract(world * 4.0 + 0.5) - 0.5);
    float wet = (0.55 + 0.65 * smoothstep(0.36, 0.60, hollow)) * (1.0 - 0.55 * (1.0 - smoothstep(0.012, 0.06, min(slab.x, slab.y))));
    // On open water no slab breaks it, and no hollow.
    if (texelFetch(glowWater, ivec2(floor(world)), 0).g > 0.5) wet = 0.9;
    return along * side * wet * vec2(exp(-x * x * 16.0) * (0.30 + 1.10 * glitter), exp(-x * x * 3.4) * (0.14 + 0.50 * glitter));
  }
  // The core pales, the skirt is deeper than the light itself.
  vec3 inWater(vec3 shine, vec2 share) {
    float top = max(max(shine.r, shine.g), max(shine.b, 1e-4)); vec3 hue = shine / top;
    return min(top, 1.0) * (pow(hue, vec3(0.8)) * share.x + pow(hue, vec3(1.25)) * share.y);
  }`;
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
//   is slow. self: how much of its halo and of its light on the wall it has, where they would lie over its own writing. pane: a lit room, by its place on the window sheet: it shows in wet ground and nowhere else. `look`: tokens.look.glow.
// `noise`: citylook's texture. `water`: mistMap's, whose green says where water is. `things`, `posts`: the scene's cut-aways for what stands
// about and for lamp posts (cutaway.js): A LIGHT IS OPENED WITH WHAT SHINES.
// `flat`: all of it hangs flat on walls, so nothing of a wall that faces away is seen, its halo neither.
let dry = null;
const noWater = () => { if (!dry) { dry = new THREE.DataTexture(new Uint8Array(4), 1, 1); dry.needsUpdate = true; } return dry; };
export function createGlow(emitters, look, noise, { things = null, posts = null, flat = false, water = noWater() } = {}) {
  const shut = createCutaway({ clear: 0, dither: 0 });
  const uniforms = {
    ...(things ?? shut).uniforms, cutPostRadii: (posts ?? shut).uniforms.cutRadii,
    glowTick: { value: 0 }, glowNight: { value: 1 }, glowWet: { value: 0 }, glowStrength: { value: 1 },
    glowToward: { value: new THREE.Vector2(0, 1) }, glowClimb: { value: 1 }, glowNoise: { value: noise }, glowWater: { value: water },
    glowDay: { value: look.day }, glowStill: { value: 0 }, glowWide: { value: 1 }, glowRich: { value: 1 },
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
      size.push(...(e.pool ?? (e.pane ? [-1 - e.pane[0], e.pane[1]] : [0, 0])));       // a pool, a room (below 0), or neither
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
    uniform vec2 glowToward; uniform float glowClimb, glowDay, glowWide;
    ${PULSE}${CUT_LEFT}
    varying vec2 vAt; varying vec3 vShine; varying float vShare; varying vec3 vWorld;
    ${look.life ? roomLight(look.life) : "float roomLight(vec2 room, float seconds) { return 1.0; }"}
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
  const dimmer = (e) => (e.self === undefined ? e : { ...e, strength: e.strength * e.self });
  const halo = add("halo", emitters.filter((e) => !e.pool && !e.tube && !e.pane).map(dimmer), `
    void main() {
      vShine = glowShine * shine()${flat ? " * step(0.0, dot(glowWall.xy, glowToward))" : ""}; vAt = position.xy; vWorld = glowAt.xyz;
      vec4 mv = viewMatrix * vec4(glowAt.xyz, 1.0);
      mv.xy += position.xy * vec2(glowShape.x * glowWide + glowWall.z * 0.7, glowShape.x * glowWide + glowShape.y * 0.75);
      mv.z += 0.12 + (dot(glowWall.xy, glowToward) < 0.0 ? 0.0 : 0.75 * (glowShape.y + glowWall.z));
      gl_Position = projectionMatrix * mv;
    }`, `${SOFT}
    void main() { gl_FragColor = vec4(vShine * softDisc(), 1.0);${OUT}
    }`);

  // On the wall behind it.
  const wash = add("wash", emitters.filter((e) => e.wall && !e.pane).map(dimmer), `
    void main() {
      // A wall that faces away is not seen, not even through the hole that opens round him.
      vShine = glowShine * shine() * step(0.0, dot(glowWall.xy, glowToward)); vAt = position.xy;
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
  const spill = add("spill", emitters.filter((e) => !e.pane && (e.pool || (e.wall && e.y - (e.tall ?? 0) < 0.75))), `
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
      vShine = glowShine * shine() * glowWet${flat ? " * step(0.0, dot(glowWall.xy, glowToward))" : ""} * (glowPool.x < 0.0 ? roomLight(vec2(-1.0 - glowPool.x, glowPool.y) + floor(glowAt.xz * 0.9) * 17.0, glowTick / 10.0) : 1.0); vAt = position.xy;
      vec2 across = vec2(glowToward.y, -glowToward.x);
      float high = (glowAt.y - glowAt.w) * glowClimb;
      // Longer than the mirror image, and more of it on the near side: uneven ground draws a light out.
      float reach = (glowShape.y * glowClimb + glowShape.x * 0.85) * ${look.stretch.toFixed(2)};
      vec2 p = glowAt.xz + glowToward * (high + reach * (0.3 + position.y)) + across * position.x * (glowShape.x * 1.35 + glowWall.z * 0.9 + 0.03);
      vWorld = vec3(p.x, glowAt.w + 0.005, p.y);
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
    }`, `${SOFT} varying vec3 vWorld; ${RAGGED}
    void main() { gl_FragColor = vec4(inWater(vShine, ragged(vAt, vWorld.xz)), 1.0); }`,
  // Laid on like a second exposure: the brighter the ground is already, the less it adds, and the ground shows through.
  { blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide });

  return {
    group, uniforms, parts: { halo, wash, spill, mirror },
    frame({ tick, dark, wet, toward, tilt, still = false }) {
      uniforms.glowStill.value = still ? 1 : 0;
      uniforms.glowTick.value = tick; uniforms.glowNight.value = dark; uniforms.glowWet.value = wet;
      uniforms.glowToward.value.set(toward.x, toward.z);
      uniforms.glowClimb.value = 1 / Math.tan(tilt);
      if (mirror) mirror.visible = mirrorOn && wet > 0.01;
    },
    // `wide`: the halos do alone what the glow of glowpass.js does on the highest level.
    show({ halos, mirrors, far = true, wide = false, rich = true }) {
      uniforms.glowRich.value = rich ? 1 : 0;
      uniforms.glowWide.value = wide ? look.wider : 1;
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
// `wet` ones, for a batch that was given citylook's `noise`, are broken up like the reflections.
export function createSprites(capacity, { additive = true, noise = null, water = null } = {}) {
  const g = square(), arrays = {};
  for (const [name, width] of [["at", 3], ["shine", 4], ["shape", 4]]) {
    arrays[name] = new Float32Array(capacity * width);
    const attribute = new THREE.InstancedBufferAttribute(arrays[name], width);
    attribute.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(`sprite_${name}`, attribute);
  }
  g.instanceCount = 0;
  const uniforms = noise ? { glowNoise: { value: noise }, glowWater: { value: water ?? noWater() }, glowToward: { value: new THREE.Vector2(0, 1) }, glowRich: { value: 0 } } : {};
  const mat = material(uniforms, `
    attribute vec3 sprite_at; attribute vec4 sprite_shine, sprite_shape;
    varying vec2 vAt, vGround; varying vec4 vShine; varying float vHard, vWet;
    void main() {
      vShine = sprite_shine; vAt = position.xy; vGround = sprite_at.xz;
      vWet = step(4.0, sprite_shape.w); vHard = step(2.0, mod(sprite_shape.w, 4.0));
      float flat_ = mod(sprite_shape.w, 2.0);
      if (flat_ > 0.5) {
        vec2 dir = vec2(sin(sprite_shape.z), cos(sprite_shape.z));
        vec2 p = position.y * sprite_shape.y * dir + position.x * sprite_shape.x * vec2(dir.y, -dir.x);
        vGround += p;
        gl_Position = projectionMatrix * viewMatrix * vec4(sprite_at + vec3(p.x, 0.0, p.y), 1.0);
      } else {
        float s = sin(sprite_shape.z), c = cos(sprite_shape.z);
        vec4 mv = viewMatrix * vec4(sprite_at, 1.0);
        vec2 p = position.xy * sprite_shape.xy;
        mv.xy += vec2(p.x * c - p.y * s, p.x * s + p.y * c);
        gl_Position = projectionMatrix * mv;
      }
    }`, `
    varying vec2 vAt, vGround; varying vec4 vShine; varying float vHard, vWet;${noise ? RAGGED : ""}
    void main() {${noise ? `
      if (vWet > 0.5) { gl_FragColor = vec4(inWater(vShine.rgb * vShine.a, ragged(vAt, vGround)), 1.0); return; }` : ""}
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
    toward({ x, z }) { uniforms.glowToward?.value.set(x, z); },
    clear() { n = 0; },
    // `wide` and `long` are half sizes; `turn` turns it, on the ground or on the screen.
    push(x, y, z, hex, share, wide, long = wide, turn = 0, { flat = false, hard = false, wet = false } = {}) {
      if (n >= capacity || share <= 0.002) return;
      const rgb = partsOf(hex), i = n * 4;
      arrays.at[n * 3] = x; arrays.at[n * 3 + 1] = y; arrays.at[n * 3 + 2] = z;
      arrays.shine[i] = rgb[0]; arrays.shine[i + 1] = rgb[1]; arrays.shine[i + 2] = rgb[2]; arrays.shine[i + 3] = share;
      arrays.shape[i] = wide; arrays.shape[i + 1] = long; arrays.shape[i + 2] = turn; arrays.shape[i + 3] = (flat ? 1 : 0) + (hard ? 2 : 0) + (wet ? 4 : 0);
      n++;
    },
    send() {
      g.instanceCount = n;
      mesh.visible = n > 0;
      if (n) for (const name of Object.keys(arrays)) g.attributes[`sprite_${name}`].needsUpdate = true;
    },
  };
}
