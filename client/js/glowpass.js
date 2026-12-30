// client/js/glowpass.js — light that is brighter than white shines beyond its edge (NV-3, S15).
//
// On the highest level only. The picture goes into a target with room above white, what is above white is
// spread at half and a quarter of the size, and the curve of grade.js runs at the end, once,
// instead of inside each material. Below that level the picture is drawn as ever, with the same curve, and
// the halos of glow.js are a little wider.
//
// THE TARGET HOLDS THE SCREEN'S OWN NUMBERS, only without a top. Every soft light and shade of this city is
// blended in those; in linear ones each would have another strength, and the two ways would not look alike.
// three.js writes them into a target only if it takes it for a headset's, hence the flag.

import * as THREE from "three";
import { CURVE, GRADE_UNIFORMS } from "./grade.js";

const TOP = 4;                        // nothing counts for more, so that one hot pixel does not flash
const WHOLE = "varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

export function createGlowPass(renderer, { strength, near }) {
  const plain = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const picture = new THREE.WebGLRenderTarget(1, 1, { ...plain, samples: 4, stencilBuffer: true, resolveDepthBuffer: false, resolveStencilBuffer: false, colorSpace: THREE.SRGBColorSpace });
  picture.isXRRenderTarget = true;
  const [half, across, down] = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(1, 1, { ...plain, depthBuffer: false }));
  const step = (uniforms, body) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: WHOLE, fragmentShader: `varying vec2 vAt; uniform sampler2D from; ${body}` });
  const bright = step({ from: { value: picture.texture }, one: { value: new THREE.Vector2() } }, `uniform vec2 one;
    vec3 over(vec2 d) { vec3 c = min(texture2D(from, vAt + d * one).rgb, ${TOP.toFixed(1)}); float m = max(c.r, max(c.g, c.b)); return c * (max(0.0, m - 1.0) / max(m, 1e-4)); }
    void main() { gl_FragColor = vec4(0.25 * (over(vec2(-1.0, -1.0)) + over(vec2(1.0, -1.0)) + over(vec2(-1.0, 1.0)) + over(vec2(1.0, 1.0))), 1.0); }`);
  // Nine pixels wide in five taps, because a tap between two pixels reads both.
  const blur = step({ from: { value: null }, one: { value: new THREE.Vector2() } }, `uniform vec2 one;
    vec3 both(float d) { return texture2D(from, vAt + one * d).rgb + texture2D(from, vAt - one * d).rgb; }
    void main() { gl_FragColor = vec4(texture2D(from, vAt).rgb * 0.227 + both(1.385) * 0.316 + both(3.231) * 0.0703, 1.0); }`);
  const last = step({ ...GRADE_UNIFORMS, from: { value: picture.texture }, close: { value: half.texture }, wide: { value: down.texture }, share: { value: new THREE.Vector2(strength * near, strength) } }, `
    uniform sampler2D close, wide; uniform vec2 share; ${CURVE}
    vec3 linear_(vec3 c) { return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, vec3(lessThanEqual(c, vec3(0.04045)))); }
    void main() {
      vec3 c = texture2D(from, vAt).rgb + texture2D(close, vAt).rgb * share.x + texture2D(wide, vAt).rgb * share.y;
      gl_FragColor = vec4(gradeMap(linear_(max(c, 0.0))), 1.0);
      #include <colorspace_fragment>
    }`);
  const screen = new THREE.Scene(), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), last), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), size = new THREE.Vector2();
  sheet.frustumCulled = false;
  screen.add(sheet);
  const draw = (material, to) => { sheet.material = material; renderer.setRenderTarget(to); renderer.render(screen, flat); };
  const everything = [picture, half, across, down, bright, blur, last, sheet.geometry];
  return {
    render(scene, camera) {
      const { x: w, y: h } = renderer.getDrawingBufferSize(size), { info, toneMapping } = renderer;
      if (picture.width !== w || picture.height !== h) {
        picture.setSize(w, h);
        half.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
        for (const t of [across, down]) t.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
      }
      info.autoReset = false;                    // its draw calls are counted with the picture's
      info.reset();
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
      bright.uniforms.one.value.set(1 / w, 1 / h);
      draw(bright, half);
      blur.uniforms.from.value = half.texture; blur.uniforms.one.value.set(4 / w, 0);
      draw(blur, across);
      blur.uniforms.from.value = across.texture; blur.uniforms.one.value.set(0, 4 / h);
      draw(blur, down);
      draw(last, null);
      renderer.toneMapping = toneMapping;
      info.autoReset = true;
    },
    free() { for (const x of everything) x.dispose(); },
  };
}
