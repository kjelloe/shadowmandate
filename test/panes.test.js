// test/panes.test.js — rooms behind the panes of safehouse, market, cover shop and tent (IN-5; S15, D59, D68, D83, D101): a picture behind glass, painted
// into the model of the house. It is dimmer than the door, wears no mark's colour, knows nothing, and costs no draw call.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildProcedural, setStyleTokens, countTriangles } from "../client/js/asset_factory.js";
import { json, openScene, operative, streetView } from "./feel_scene.js";
import { colourApart, shownPaint, hexParts, hueOf } from "../debugging/feel_lib.mjs";

const tokens = json("client/assets/metadata/style_tokens.json"), { panes, body, marks } = tokens;
setStyleTokens(tokens);
const HOUSES = { informant: "kioskTall", market: "kioskWide", coverShop: "kioskPeak" }, meshesOf = (g) => { const out = []; g.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };
const lightOf = (hex) => { const c = new THREE.Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
// Everything that shines of itself, as triangles: middle, normal, area, mean brightness.
function litOf(group) {
  const out = [];
  group.updateMatrixWorld(true);
  for (const o of meshesOf(group)) {
    if (!o.material.isMeshBasicMaterial) continue;
    const { position: p, color: c } = o.geometry.attributes, v = [0, 1, 2].map(() => new THREE.Vector3());
    for (let i = 0; i < p.count; i += 3) {
      v.forEach((w, k) => w.fromBufferAttribute(p, i + k).applyMatrix4(o.matrixWorld));
      const cross = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])), area = cross.length() / 2;
      out.push({ at: v[0].clone().add(v[1]).add(v[2]).divideScalar(3), n: cross.normalize(), area, light: [0, 1, 2].reduce((s, k) => s + 0.2126 * c.getX(i + k) + 0.7152 * c.getY(i + k) + 0.0722 * c.getZ(i + k), 0) / 3 });
    }
  }
  return out;
}

test("safehouse, market and cover shop each have a room of their own behind glass, on the door's side and on both sides beside it; the recess has none", () => {
  const seen = new Set();
  for (const [role, key] of Object.entries(HOUSES)) {
    const lit = litOf(buildProcedural(key)), sides = { front: 0, left: 0, right: 0 };
    for (const t of lit) {
      if (t.n.z > 0.99 && Math.abs(t.at.x) > 0.15) sides.front += t.area;
      if (t.n.x > 0.99 && t.at.x > 0.36) sides.right += t.area;
      if (t.n.x < -0.99 && t.at.x < -0.36) sides.left += t.area;
    }
    assert.ok(sides.left > 0.1 && sides.right > 0.1 && sides.front > 0.05, `${role}: ${JSON.stringify(sides)}`);
    // On the wall, one sheet a hair over the other: from the side nothing stands out of its frame.
    for (const t of lit) assert.ok(Math.abs(t.at.x) < 0.385 && t.at.z < 0.445, `${role}: a sheet stands ${t.at.x.toFixed(3)}, ${t.at.z.toFixed(3)} out`);
    seen.add(JSON.stringify(lit.filter((t) => t.at.x > 0.36).map((t) => [t.at.y, t.at.z, t.area].map((v) => v.toFixed(4)))));
  }
  assert.equal(seen.size, 3);
  assert.equal(litOf(buildProcedural("kioskNook")).filter((t) => Math.abs(t.at.x) > 0.14).length, 0, "the recess stays plain");
  assert.ok(countTriangles(buildProcedural("kioskNook")) <= 324);
});

test("a house is closed from above, and nothing of it is spent on what looks at the ground", () => {
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
  for (const key of [...Object.values(HOUSES), "kioskNook"]) {
    const group = buildProcedural(key); group.updateMatrixWorld(true);
    for (let x = -0.33; x <= 0.33; x += 0.06) for (let z = -0.33; z <= 0.33; z += 0.06) {
      ray.set(new THREE.Vector3(x, 3, z), down);
      assert.ok(ray.intersectObject(group, true)[0]?.point.y > 0.51, `${key} is open at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
    if (key === "kioskNook") continue;
    for (const o of meshesOf(group)) { const n = o.geometry.attributes.normal; for (let i = 0; i < n.count; i++) assert.ok(n.getY(i) > -0.995, `${key}: a side nobody sees`); }
  }
});

test("the door still wins: no room is half as bright as the light behind the leaves, and none hangs before the door", () => {
  const door = lightOf(body.indoors);
  for (const [role, key] of Object.entries(HOUSES)) {
    const all = litOf(buildProcedural(key)), room = all.filter((t) => Math.abs(t.at.x) > 0.14), light = (l) => l.reduce((s, t) => s + t.light * t.area, 0) / l.reduce((s, t) => s + t.area, 0);
    assert.ok(room.length > 20, role);
    assert.ok(light(room) < 0.5 * door, `${role}: ${(light(room) / door).toFixed(2)} of the door`);
    assert.ok(light(room) > 0.05 * door, `${role}: nothing is seen of it by night`);
    // What is before the opening is the door's own light, at the depth it always had.
    for (const t of all) if (Math.abs(t.at.x) < 0.13 && t.at.z > 0.3) assert.ok(t.at.z < 0.3725, `${role}: a picture before its door`);
  }
});

test("a pane costs no draw call: a house is drawn in fewer than before, and both tents in as many", () => {
  for (const key of [...Object.values(HOUSES), "kioskNook"]) assert.ok(meshesOf(buildProcedural(key)).length <= 5, `${key}: ${meshesOf(buildProcedural(key)).length} meshes`);
  assert.equal(meshesOf(buildProcedural("fieldHq")).length, 2);
});

test("the tent has its picture on two opposite sides, on the canvas and not behind it, and shows no goods", () => {
  const group = buildProcedural("fieldHq"), map = new THREE.Color(panes.rooms.tent.map), at = [], ray = new THREE.Raycaster();
  group.updateMatrixWorld(true);
  for (const o of meshesOf(group)) { const { position: p, color: c } = o.geometry.attributes; if (c) for (let i = 0; i < p.count; i++) if (Math.abs(c.getX(i) - map.r) + Math.abs(c.getY(i) - map.g) + Math.abs(c.getZ(i) - map.b) < 1e-4) at.push(new THREE.Vector3().fromBufferAttribute(p, i)); }
  const sides = [at.filter((v) => v.x > 0), at.filter((v) => v.x < 0)];
  for (const side of sides) {
    assert.ok(side.length >= 6);
    const middle = side.reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(side.length), out = new THREE.Vector3(Math.sign(middle.x), 1, 0).normalize();
    ray.set(middle.clone().addScaledVector(out, 2), out.clone().negate());
    assert.ok(Math.abs(ray.intersectObject(group, true)[0].distance - 2) < 0.02, "the canvas hides it");
  }
  assert.deepEqual(Object.keys(panes.rooms.tent).sort(), ["floor", "lamp", "map", "stool", "table"]);
});

test("the pictures wear no colour that means something, and hold nobody", () => {
  const all = Object.entries(panes.rooms).flatMap(([room, own]) => Object.entries(own).flatMap(([what, hex]) => [hex].flat().map((h) => [`${room} ${what}`, h])));
  assert.ok(all.length > 30);
  for (const [what, hex] of all) for (const [mark, m] of Object.entries(marks)) if (hueOf(hexParts(m)).saturation >= 0.3)
    assert.ok(colourApart(shownPaint(hex), shownPaint(m)) >= 0.04, `${what} ${hex} is near the mark ${mark} ${m}`);
  for (const [what, hex] of all) assert.ok(colourApart(shownPaint(hex), shownPaint(body.skin)) >= 0.04, `${what} has the colour of skin`);
});

test("SCENE: a tent looks the same whoever has it, and a house the same whatever goes on in it", async () => {
  const of = (group) => meshesOf(group).filter((o) => o.name !== "tint").map((o) => [...o.geometry.attributes.position.array, ...(o.geometry.attributes.color?.array ?? [])]);
  const SIZE = 16, tiles = Array.from({ length: SIZE * SIZE }, (_, i) => (Math.floor(i / SIZE) === 8 || i % SIZE === 8 ? 1 : 4)); tiles[9 * SIZE + 4] = 5;
  const stage = await openScene({ tiles, size: SIZE });
  const base = { agents: [operative(4, 6)], buildings: [{ id: 0, kind: 1, cellX: 4, cellY: 9 }] }, look = (more) => { stage.draw(streetView(SIZE, { ...base, ...more })); return of(stage.people("market")[0]); };
  const quiet = look({});
  for (const more of [{ heat: 5 }, { night: 1 }, { sites: [{ id: 1, type: 1, cellX: 3, cellY: 9, status: 1, alarmStage: 2 }] }]) assert.deepEqual(look(more), quiet);
  stage.draw(streetView(SIZE, { ...base, hq: { cellX: 2, cellY: 6, perimeterRadius: 4 }, rivalHqs: [{ cellX: 6, cellY: 6 }] }));
  assert.deepEqual(of(stage.people("ownHq")[0]), of(stage.people("rivalHq")[0]));
});
