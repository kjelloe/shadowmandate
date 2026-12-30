// test/shapes.test.js — each kind of person has an outline of his own (FD-3, specs/12). Measured as the
// player sees it: everybody drawn flat from 45 degrees above, in eight directions, feet in one place.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildProcedural, setStyleTokens, FIGURE_HEIGHT } from "../client/js/asset_factory.js";
import { SHAPES, lookOf } from "../client/js/crowd.js";
import { json, openScene, operative, streetView } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { body } = tokens;
setStyleTokens(tokens);
const WIDE = 64, HIGH = 72, UNIT = 44;                                              // pixels; so many to one of the model
export function outline(figure, heading, size = 1) {
  figure.getObjectByName("armRaised")?.removeFromParent();
  figure.rotation.y = heading; figure.scale.setScalar(size); figure.updateMatrixWorld(true);
  const on = new Uint8Array(WIDE * HIGH), v = new THREE.Vector3();
  figure.traverse((o) => {
    if (!o.isMesh) return;
    const { index, attributes: { position: p } } = o.geometry, n = index ? index.count : p.count;
    const see = (k) => { v.fromBufferAttribute(p, index ? index.getX(k) : k).applyMatrix4(o.matrixWorld); return [WIDE / 2 + v.x * UNIT, 10 + (v.y - v.z) * Math.SQRT1_2 * UNIT]; };
    for (let i = 0; i < n; i += 3) {
      const [a, b, c] = [see(i), see(i + 1), see(i + 2)], side = ([ax, ay], [bx, by], x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
      for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y < Math.min(HIGH, Math.max(a[1], b[1], c[1])); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x < Math.min(WIDE, Math.max(a[0], b[0], c[0])); x++) {
        const s = [side(a, b, x + 0.5, y + 0.5), side(b, c, x + 0.5, y + 0.5), side(c, a, x + 0.5, y + 0.5)];
        if (s.every((q) => q >= 0) || s.every((q) => q <= 0)) on[y * WIDE + x] = 1;
      }
    }
  });
  return on;
}
export const apart = (a, b) => { let both = 0, any = 0; for (let i = 0; i < a.length; i++) { both += a[i] & b[i]; any += a[i] | b[i]; } return 1 - both / any; };
const ROUND = Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4), mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const all = (key, size) => ROUND.map((h) => outline(buildProcedural(key), h, size)), differ = (a, b) => mean(a.map((o, k) => apart(o, b[k])));
const { least, most } = body.heights;

test("a patrol is told from every passer-by by the outline alone, the tallest too, and so is an operative", () => {
  const patrol = all("patrol"), agent = all("agent");
  for (const shape of SHAPES) for (const size of [least, most]) {
    const him = all(shape, size), [p, a] = [differ(patrol, him), differ(agent, him)];
    assert.ok(p >= 0.25, `${shape}, ${size} tall, is ${p.toFixed(2)} from a patrol`);
    assert.ok(a >= 0.18, `${shape}, ${size} tall, is ${a.toFixed(2)} from an operative`);
  }
  assert.ok(differ(patrol, agent) >= 0.2, `patrol and operative: ${differ(patrol, agent).toFixed(2)}`);
  assert.ok(differ(all("rival"), agent) < 0.02, "a rival is the same kind of man, and only his colour says whose");
});

test("the two newer cuts are cuts: each differs from the others among the passers-by", () => {
  const plain = all("civilian");
  assert.ok(differ(plain, all("civilianCoat")) > 0.14 && differ(plain, all("civilianSkirt")) > 0.05);
  const low = (key) => { const f = buildProcedural(key); f.updateMatrixWorld(true); return new THREE.Box3().setFromObject(f.getObjectByName("skirt")).min.y; };
  assert.ok(low("civilianSkirt") < low("civilianCoat") - 0.03 && low("civilianCoat") < low("civilian") - 0.05);
});

test("the long coat ends at the calf and is narrow at the waist; a patrol is broad and stands apart", () => {
  const figure = buildProcedural("agent"), part = (f, name) => (f.updateMatrixWorld(true), new THREE.Box3().setFromObject(f.getObjectByName(name), true)), coat = part(figure, "skirt");
  assert.ok(coat.min.y < 0.2 && coat.min.y > 0.1, `it ends at ${coat.min.y.toFixed(2)}`);
  // The cloth itself, and not only its edging: one piece from the waist to the calf.
  let cloth = Infinity; const at = new THREE.Vector3();
  for (const o of figure.getObjectByName("skirt").children) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) { const three = [0, 1, 2].map((k) => at.clone().fromBufferAttribute(p, i + k).applyMatrix4(o.matrixWorld)), ys = three.map((q) => q.y); if (Math.max(...ys) > 0.65 && three.some((q) => Math.abs(q.x) > 0.1)) cloth = Math.min(cloth, ...ys); } }
  assert.ok(cloth < 0.2, `the cloth ends at ${cloth.toFixed(2)}`);
  const across = (f, from, to) => { let w = 0; const v = new THREE.Vector3(); f.updateMatrixWorld(true); for (const name of ["skirt", "upper"]) for (const o of f.getObjectByName(name).children) if (o.isMesh) for (let i = 0; i < o.geometry.attributes.position.count; i++) { v.fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.matrixWorld); if (v.y > from && v.y < to) w = Math.max(w, Math.abs(v.x)); } return 2 * w; };
  assert.ok(across(figure, 0.7, 0.76) < 0.75 * across(figure, 0.98, 1.1) && across(figure, 0.7, 0.76) < 0.72 * across(figure, 0.1, 0.25), "his waist is as wide as he is");
  const patrol = buildProcedural("patrol"), stance = (f) => f.getObjectByName("legR").position.x - f.getObjectByName("legL").position.x;
  assert.ok(across(patrol, 1.02, 1.16) > 1.15 * across(figure, 1.02, 1.16) && Math.abs(stance(patrol)) > 1.3 * Math.abs(stance(figure)));
  assert.ok(FIGURE_HEIGHT === 1.455);
});

test("SCENE: passers-by are of seven heights, each keeps his own, and nobody is taller than an operative", async () => {
  const SIZE = 16, stage = await openScene({ tiles: new Array(SIZE * SIZE).fill(1), size: SIZE }), ids = [3, 0, 1, 2, 4, 5, 6, 40];
  const view = streetView(SIZE, { agents: [operative(8, 8)], civilians: ids.map((id, i) => ({ id, x: 8, y: 8, offX: i * 28 - 100, offY: 0, facing: 0, fleeing: 0 })) });
  for (let i = 0; i < 3; i++) stage.draw(view);
  const sizes = stage.crowd().map((p) => p.scale / tokens.scale.figure);
  sizes.forEach((s, i) => assert.ok(Math.abs(s - (least + (most - least) * lookOf(ids[i]).size)) < 1e-6, `${ids[i]}: ${s}`));
  assert.equal(new Set(sizes.slice(0, 7).map((s) => s.toFixed(4))).size, 7);
  assert.ok(Math.max(...sizes) <= 1 + 1e-9 && Math.min(...sizes) > 0.85);
});

test("SCENE: the shortest walks on feet that hold the ground as well as the tallest, and his umbrella is of his size", async () => {
  const SIZE = 16, HIP = 0.44, small = [0, 7, 14].find((id) => lookOf(id).size === 0), tall = [2, 9].find((id) => lookOf(id).size === 1);
  assert.ok(small !== undefined && tall !== undefined);
  const drag = async (id) => {
    const stage = await openScene({ tiles: new Array(SIZE * SIZE).fill(1), size: SIZE }), foot = (m) => new THREE.Vector3(0, -HIP, 0).applyMatrix4(m), was = [null, null];
    let slid = 0, n = 0, view = null;
    for (let f = 0; f < 260; f++) {
      if (f % 6 === 0) { const u = 4 * (f / 6) + 128; view = streetView(SIZE, { tick: f / 6, agents: [operative(8, 8)], civilians: [{ id, x: 8 + Math.floor(u / 256), y: 8, offX: (u % 256) - 128, offY: 0, facing: 0, fleeing: 0 }] }); }
      stage.draw(view);
      if (f < 80) continue;
      const [p] = stage.crowd();
      p.joints.legs.forEach((m, k) => { const now = foot(m), back = now.x - p.position.x; if (was[k] && back < was[k].back) { slid += Math.abs(now.x - was[k].x); n++; } was[k] = { x: now.x, back }; });
    }
    return slid / n / ((4 * 10) / 256 / 60);
  };
  const [s, t] = [await drag(small), await drag(tall)];
  assert.ok(s < t + 0.02 && s < 0.08, `the short man's foot goes along with ${(100 * s).toFixed(1)}% of his pace, the tall one's with ${(100 * t).toFixed(1)}%`);
  const stage = await openScene({ tiles: new Array(SIZE * SIZE).fill(1), size: SIZE }), m = new THREE.Matrix4(), over = [];
  stage.client.stage({ rain: 1 });
  for (let id = 0; id < 140; id++) {
    for (let i = 0; i < 2; i++) stage.draw(streetView(SIZE, { agents: [operative(8, 8)], civilians: [{ id, x: 8, y: 8, offX: 0, offY: 0, facing: 0, fleeing: 0 }] }));
    stage.scene.traverseVisible((o) => { if (o.userData.part === "umbrella" && o.count) { o.getMatrixAt(0, m); over.push([lookOf(id).size, m.getMaxScaleOnAxis()]); } });
  }
  assert.ok(over.length > 40);
  const of = (size) => over.find(([q]) => q === size)[1];
  assert.ok(Math.abs(of(0) / of(1) - least / most) < 1e-6);
});
