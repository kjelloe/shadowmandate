// client/js/pixelpass.js — the pixel look, a SETTING that is off by default
// (D75/Q56). The scene is drawn small, then shown large in square pixels with
// few colour steps and an ordered dither between them. It changes the picture
// only: the camera, taps and everything the view holds stay as they are.

import * as THREE from "three";
import { CURVE, GRADE_UNIFORMS } from "./grade.js";

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function createPixelPass(renderer, cfg) {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType, stencilBuffer: true,
  });
  const material = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    toneMapped: false,              // it runs the curve itself; three.js would put a second one in, and a program with two is none
    uniforms: {
      ...GRADE_UNIFORMS,
      picture: { value: target.texture },
      grid: { value: new THREE.Vector2(1, 1) },
      steps: { value: cfg.steps },
    },
    vertexShader: "varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      varying vec2 vAt;
      uniform sampler2D picture;
      uniform vec2 grid;
      uniform float steps;
      ${CURVE}
      const float bayer[16] = float[16](${BAYER.map((v) => `${v}.0`).join(", ")});
      void main() {
        gl_FragColor = vec4(gradeMap(texture2D(picture, vAt).rgb), 1.0);
        #include <colorspace_fragment>
        ivec2 cell = ivec2(vAt * grid) % 4;
        float nudge = (bayer[cell.y * 4 + cell.x] + 0.5) / 16.0;
        gl_FragColor.rgb = floor(gl_FragColor.rgb * steps + nudge) / steps;
      }`,
  });
  const screen = new THREE.Scene();
  screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new THREE.Vector2();
  return {
    render(scene, camera) {
      renderer.getSize(size);
      const w = Math.max(1, Math.round(size.x / cfg.pixel)), h = Math.max(1, Math.round(size.y / cfg.pixel));
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      material.uniforms.grid.value.set(w, h);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(screen, flat);
    },
  };
}
