// test/cloth.test.js — how a figure is drawn (FD-2, specs/12): folds, a pale edge, a dark rim, a front and a back.
// Read from the meshes that are drawn, not from the tokens they are made of.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildProcedural, buildOutline, setStyleTokens, countTriangles, applyTint, setHeld } from "../client/js/asset_factory.js";
import { SHAPES } from "../client/js/crowd.js";
import { json } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { body } = tokens;
setStyleTokens(tokens);
const KINDS = ["agent", "rival", "patrol", ...SHAPES], CALLS = { agent: 11, rival: 11, patrol: 9, civilian: 10, civilianHood: 10, civilianHat: 10, civilianSkirt: 10, civilianCoat: 11 };
const light = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b, rim = new THREE.Color(body.rim), RIM = light(rim.r, rim.g, rim.b);
// Every triangle of a joint's own meshes: its corners there, its colour, its area, and the way it is turned.
function faces(joint) {
  const out = [], v = () => new THREE.Vector3();
  for (const o of joint.children) {
    if (!o.isMesh || o.userData.role === "outline") continue;
    o.updateMatrix();
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, { position: p, color: c } = geo.attributes, { r, g, b } = o.material.color;
    if (c) assert.ok(o.material.vertexColors, "its corners are painted and nobody looks at them");
    for (let i = 0; i < p.count; i += 3) {
      const at = [0, 1, 2].map((k) => v().fromBufferAttribute(p, i + k).applyMatrix4(o.matrix)), turned = at[1].clone().sub(at[0]).cross(at[2].clone().sub(at[0])), area = turned.length() / 2;
      const own = c ? [0, 1, 2].map((k) => light(c.getX(i + k) * r, c.getY(i + k) * g, c.getZ(i + k) * b)) : [0, 0, 0].fill(light(r, g, b));
      out.push({ at, area, turned: turned.normalize(), shade: (own[0] + own[1] + own[2]) / 3, tint: o.name === "tint", dark: own.every((x) => Math.abs(x - RIM) < 1e-4) });
    }
  }
  return out;
}
const boxOf = (list) => new THREE.Box3().setFromPoints(list.flatMap((f) => f.at)), jointOf = (figure, name) => figure.getObjectByName(name);

test("cloth is painted: folds side by side, lighter above than at the foot, and no shade has more than half of it", () => {
  for (const kind of KINDS) for (const name of ["skirt", "legL", ...(kind.startsWith("civ") ? ["armL"] : ["armL", "upper"])]) {
    const cloth = faces(jointOf(buildProcedural(kind), name)).filter((f) => !f.dark && Math.abs(f.turned.y) < 0.5), whole = cloth.reduce((a, f) => a + f.area, 0), kept = new Map();
    for (const f of cloth) { const k = Math.round(Math.log(f.shade + 1e-3) / 0.12); kept.set(k, (kept.get(k) ?? 0) + f.area); }
    assert.ok(Math.max(...kept.values()) < 0.5 * whole, `${kind}, ${name}: one shade on ${(100 * Math.max(...kept.values()) / whole).toFixed(0)}%`);
  }
  const skirt = faces(jointOf(buildProcedural("agent"), "skirt")).filter((f) => !f.dark && f.area > 0.01), half = (up) => { const l = skirt.filter((f) => f.at.filter((p) => p.y > -0.2).length >= 2 === up); return l.reduce((a, f) => a + f.shade, 0) / l.length; };
  assert.ok(half(true) > 1.1 * half(false), "as light at the hem as at the belt");
});

test("everybody has a dark rim, round every part of him, thin on head, hands and boots, and it is not a mesh more", () => {
  for (const kind of KINDS) {
    const figure = buildProcedural(kind);
    let meshes = 0; figure.traverse((o) => { if (o.isMesh && o.parent.name !== "case") meshes++; });       // what he carries is drawn while he does
    assert.ok(meshes <= CALLS[kind], `${kind} is ${meshes} draw calls`);
    for (const name of ["legL", "legR", "skirt", "armL", "armDown", "upper", "head"]) {
      const all = faces(jointOf(figure, name)), dark = all.filter((f) => f.dark);
      assert.ok(dark.length >= 12, `${kind}, ${name} has no rim`);
      const [out, own] = [boxOf(dark), boxOf(all.filter((f) => !f.dark))], over = [out.max.x - own.max.x, own.min.x - out.min.x];
      if (name.startsWith("arm")) over.splice(0, 2, Math.max(...over));                   // toward his side the trunk is next to it
      if (name === "upper") over.length = 0;                                              // a lamp or a bag stands out there
      for (const w of over) assert.ok(w > 0.006 && w < (["upper", "skirt"].includes(name) ? 0.02 : 0.013), `${kind}, ${name}: ${w.toFixed(3)} wide`);
      // Inside out: only what lies behind the figure is drawn, or it would paint him black.
      const mid = out.getCenter(new THREE.Vector3());
      if (name === "head") assert.ok(dark.filter((f) => f.turned.dot(f.at[0].clone().add(f.at[1]).add(f.at[2]).divideScalar(3).sub(mid)) < 0).length > 0.8 * dark.length, `${kind}: the rim of his head hides it`);
    }
    // Nothing under his feet.
    assert.ok(new THREE.Box3().setFromObject(figure).min.y > -0.002, `${kind} stands in the ground`);
  }
});

test("the outline behind walls is made of the rims: no smaller than he is, and far fewer triangles", () => {
  for (const kind of ["agent", "rival", "patrol"]) {
    const figure = buildProcedural(kind), own = countTriangles(figure), before = new THREE.Box3().setFromObject(figure, true);
    buildOutline(figure);
    let lines = 0; const box = new THREE.Box3(), part = new THREE.Box3();
    figure.traverse((o) => { if (o.userData.role !== "outline") return; lines += o.geometry.attributes.position.count / 3; box.union(part.setFromObject(o, true)); });
    assert.ok(lines < 0.62 * own && lines > 150, `${kind}: ${lines} of ${own}`);
    for (const k of ["x", "y", "z"]) assert.ok(box.max[k] > before.max[k] - 0.012 && box.min[k] < before.min[k] + 0.012, `${kind} is cut off along ${k}`);
    // The right way out again, or a figure behind a wall would be seen from inside.
    figure.traverse((o) => {
      if (o.userData.role !== "outline" || !/^leg/.test(o.parent.name)) return;
      const p = o.geometry.attributes.position, [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
      let volume = 0; for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); volume += a.dot(b.cross(c)); }
      assert.ok(volume > 0, `${o.parent.name} is inside out`);
    });
  }
});

test("before and behind differ on everybody", () => {
  const sides = (joint) => { const all = faces(joint).filter((f) => !f.dark); const side = (s) => all.filter((f) => f.turned.z * s > 0.6 && f.at.every((p) => p.z * s > 0)); return [side(1), side(-1)]; };
  const palest = (l) => Math.max(...l.map((f) => f.shade)), mean = (l) => l.reduce((a, f) => a + f.shade * f.area, 0) / l.reduce((a, f) => a + f.area, 0);
  for (const kind of ["agent", "rival"]) {
    const [front, back] = sides(jointOf(buildProcedural(kind), "skirt")), tall = (l) => l.filter((f) => boxOf([f]).getSize(new THREE.Vector3()).y > 0.2);
    assert.ok(palest(tall(front)) > 2 * palest(tall(back)), `${kind}: no edge down the front of his coat`);
    assert.ok(faces(jointOf(buildProcedural(kind), "skirt")).some((f) => f.dark && f.turned.z < -0.6 && f.at.every((p) => Math.abs(p.x) < 0.03)), `${kind}: no slit behind`);
  }
  // The cloth itself is darker behind: the same side of the coat, before and behind.
  for (const kind of ["agent", "rival", "patrol"]) { const [front, back] = sides(jointOf(buildProcedural(kind), "skirt")).map((l) => mean(l.filter((f) => f.area > 0.008 && f.at.some((p) => Math.abs(p.x) > 0.05)))); assert.ok(back < 0.93 * front, `${kind}: ${back} behind, ${front} before`); }
  for (const kind of SHAPES) { const [front, back] = sides(jointOf(buildProcedural(kind), "upper")); assert.ok(palest(front.filter((f) => !f.tint)) > 0.15 && mean(front) !== mean(back), kind); }
  const bars = (dir) => faces(jointOf(buildProcedural("patrol"), "upper")).filter((f) => f.tint && f.turned.z * dir > 0.9 && f.at[0].z * dir > 0).reduce((a, f) => a + f.area, 0);
  assert.ok(bars(-1) > bars(1) + 0.008, "a patrol's back is his front");
});

test("what a runtime tint may touch is still one colour's business: the band of a state takes it, painted or not", () => {
  for (const kind of KINDS) {
    const figure = buildProcedural(kind);
    assert.ok(applyTint(figure, "#FF0000") > 0);
    figure.traverse((o) => { if (o.isMesh && o.name === "tint" && !kind.startsWith("civ")) assert.ok(!o.geometry.attributes.color, `${kind}: the band of his state is shaded, and says it in two colours`); });
  }
  const agent = buildProcedural("agent"); setHeld(agent, 3);
  assert.ok(jointOf(agent, "armRaised").visible && !jointOf(agent, "armDown").visible);
});

test("whoever lies with his feet to the camera shows the lining of his coat, no hole; and he keeps to a thousand triangles", () => {
  for (const kind of KINDS) {
    const figure = buildProcedural(kind), cloth = faces(jointOf(figure, "skirt")).filter((f) => !f.dark), { min, max } = boxOf(cloth), foot = cloth.filter((f) => f.turned.y < -0.99 && f.at.every((p) => p.y < min.y + 0.05));
    // The hem is an octagon.
    const whole = 0.78 * (max.x - min.x) * (max.z - min.z), closed = foot.reduce((a, f) => a + f.area, 0);
    assert.ok(closed > 0.8 * whole, `${kind}: ${(100 * closed / whole).toFixed(0)}% of the hem is closed`);
    for (const f of foot) assert.ok(f.shade > RIM * 2, `${kind}: a lining as dark as the hole`);
    assert.ok(countTriangles(figure) <= 1000, `${kind}: ${countTriangles(figure)}`);
  }
});
