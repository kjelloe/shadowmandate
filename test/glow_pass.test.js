// test/glow_pass.test.js — the glow of the highest level (NV-3, S15): what is drawn into what, and that
// nothing of it is left on when a slower level takes over.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createGlowPass } from "../client/js/glowpass.js";
import { CURVE } from "../client/js/grade.js";
import { json, openScene, operative, streetView } from "./feel_scene.js";

const { look } = json("client/assets/metadata/style_tokens.json");
function pretender(width = 640, height = 360) {
  const drawn = [], renderer = { toneMapping: THREE.CustomToneMapping, target: null, resets: 0, info: { autoReset: true, reset() { renderer.resets++; } },
    getDrawingBufferSize: (v) => v.set(width, height), setRenderTarget(t) { renderer.target = t; },
    render(scene) { drawn.push({ scene, target: renderer.target, tone: renderer.toneMapping, counting: renderer.info.autoReset, material: scene.children[0]?.material }); } };
  return { renderer, drawn };
}

test("the picture first, without the curve, with room above white; the curve once, at the end, on the screen", () => {
  const { renderer, drawn } = pretender(), pass = createGlowPass(renderer, look.glow.pass), city = new THREE.Scene();
  pass.render(city, null);
  assert.equal(drawn.length, 5);
  const [picture, half, across, down, screen] = drawn;
  assert.equal(picture.scene, city);
  assert.ok(picture.target.texture.type === THREE.HalfFloatType && picture.target.samples === 4);
  assert.ok(picture.target.isXRRenderTarget && picture.target.texture.colorSpace === THREE.SRGBColorSpace, "blended in other numbers than on the screen");
  assert.equal(screen.target, null);
  assert.deepEqual([picture, half, across, down].map((d) => [d.target.width, d.target.height]), [[640, 360], [320, 180], [160, 90], [160, 90]]);
  assert.ok(drawn.every((d) => d.tone === THREE.NoToneMapping), "the curve twice");
  assert.deepEqual(drawn.map((d) => !!d.material?.fragmentShader.includes(CURVE)), [false, false, false, false, true]);
  assert.equal(renderer.toneMapping, THREE.CustomToneMapping, "a picture without the pass has the curve in its materials again");
  assert.ok(renderer.resets === 1 && drawn.every((d) => !d.counting) && renderer.info.autoReset, "its draw calls are counted together");
});

test("only what is above white shines", () => {
  const { renderer, drawn } = pretender();
  createGlowPass(renderer, look.glow.pass).render(new THREE.Scene(), null);
  assert.match(drawn[1].scene.children[0].geometry.type, /Plane/);
  // Each step's material is put on the one sheet just before it is drawn.
  assert.match(drawn[1].material.fragmentShader, /max\(0\.0, m - 1\.0\)/);
  assert.ok(look.glow.pass.strength > 0 && look.glow.pass.near < 1);
});

test("SCENE: without the pass the halos are wider, on the highest level they are not", async () => {
  const size = 12, stage = await openScene({ tiles: Array.from({ length: size * size }, (_, i) => (Math.floor(i / size) === 5 ? 1 : 4)), size }), { city, renderer } = stage.client.inspect();
  const wideAt = (level) => { stage.client.setQuality(level); stage.draw(streetView(size, { agents: [operative(5, 5)] })); return city.glow.uniforms.glowWide.value; };
  assert.equal(wideAt("high"), 1);
  for (const level of ["medium", "low"]) assert.equal(wideAt(level), look.glow.wider);
  assert.equal(renderer.toneMapping, THREE.CustomToneMapping);
});
