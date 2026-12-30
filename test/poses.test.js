// test/poses.test.js — what somebody is at is seen in how he holds himself (FD-4, specs/12): at work on his
// knee, lying in one of three ways, crawling, with a case in his hand.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { bodyPose, WAYS, wayToLie } from "../client/js/figure.js";
import { FIGURE_HEIGHT, buildProcedural, buildOutline } from "../client/js/asset_factory.js";
import { json, openScene, operative, streetView, at } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), SIZE = 16, TALL = FIGURE_HEIGHT * tokens.scale.figure;
const plaza = () => new Array(SIZE * SIZE).fill(6);
const rival = (more = {}) => ({ id: 5, firmId: 1, x: at(8), y: at(6), facing: 0, state: 1, detection: 0, drawn: 0, protected: 0, ...more });
const boxOf = (figure) => { const box = new THREE.Box3(), part = new THREE.Box3(); figure.updateMatrixWorld(true); figure.traverseVisible((o) => { if (o.isMesh && o.userData.role !== "outline") box.union(part.setFromObject(o, true)); }); return box; };
// The middle of a joint's own meshes: not of its outline, nor of the case that hangs on an arm unseen.
const centre = (figure, name) => { figure.updateMatrixWorld(true); const box = new THREE.Box3(), part = new THREE.Box3(); for (const o of figure.getObjectByName(name).children) if (o.isMesh && o.userData.role !== "outline") box.union(part.setFromObject(o, true)); return box.getCenter(new THREE.Vector3()); };

// As the player sees it: flat, from 45 degrees above, the middle of him in one place.
const PX = 260, W = 90, H = 80;
function outline(figure, camera) {
  const on = new Uint8Array(W * H), v = new THREE.Vector3(), mid = boxOf(figure).getCenter(new THREE.Vector3()).applyMatrix4(camera.matrixWorldInverse);
  figure.traverseVisible((o) => {
    if (!o.isMesh || o.userData.role === "outline") return;
    const { index, attributes: { position: p } } = o.geometry, n = index ? index.count : p.count, see = (k) => { v.fromBufferAttribute(p, index ? index.getX(k) : k).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse); return [W / 2 + (v.x - mid.x) * PX, H / 2 + (v.y - mid.y) * PX]; };
    for (let i = 0; i < n; i += 3) {
      const [a, b, c] = [see(i), see(i + 1), see(i + 2)], side = ([ax, ay], [bx, by], x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax), span = (k, top) => [Math.max(0, Math.floor(Math.min(a[k], b[k], c[k]))), Math.min(top, Math.max(a[k], b[k], c[k]))];
      const [x0, x1] = span(0, W), [y0, y1] = span(1, H);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const s = [side(a, b, x + 0.5, y + 0.5), side(b, c, x + 0.5, y + 0.5), side(c, a, x + 0.5, y + 0.5)]; if (s.every((q) => q >= 0) || s.every((q) => q <= 0)) on[y * W + x] = 1; }
    }
  });
  return on;
}
const apart = (a, b) => { let both = 0, any = 0; for (let i = 0; i < a.length; i++) { both += a[i] & b[i]; any += a[i] | b[i]; } return 1 - both / any; };
const seenAs = (stage, role = "rival", i = 0) => { const { camera } = stage.client.inspect(); camera.updateMatrixWorld(); return outline(stage.people(role)[i], camera); };
const settled = async (view, n = 90) => { const stage = await openScene({ tiles: plaza(), size: SIZE }); for (let i = 0; i < n; i++) stage.draw(view); return stage; };
// One id for each way to lie.
const hashOf = (key) => { let h = 7; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 1 + (h % 9973); };
const idFor = (way) => { for (let id = 5; id < 500; id++) if (WAYS[wayToLie(hashOf(`rival:${id}`))] === way) return id; throw new Error(`nobody lies on his ${way}`); };

test("SCENE: hands at work: he is down on one knee, both hands before him, looks at the man, and nothing of him is under the ground", async () => {
  const man = rival({ state: 2 }), hands = { act: "capture", targetAgentId: 5, ticks: 2, of: 25 };
  for (const [x, y] of [[7, 6], [9, 6], [8, 5], [8, 7]]) {
    const show = (h) => streetView(SIZE, { agents: [operative(x, y, { facing: 2, hands: h })], rivals: [man] });
    const stands = await settled(show(null)), kneels = await settled(show(hands)), him = kneels.people("agent")[0], up = stands.people("agent")[0];
    const [low, high] = [boxOf(him), boxOf(up)];                  // which also brings his joints up to date
    assert.ok(centre(him, "head").y - kneels.client.walker("agent:0").level < 0.8 * TALL && low.max.y < high.max.y - 0.17 * TALL, "he works standing");
    assert.ok(low.min.y > high.min.y - 0.0035, `${((high.min.y - low.min.y) / TALL).toFixed(3)} of him is under the ground`);
    const there = kneels.people("rival")[0], shoes = kneels.client.walker("rival:5"), target = [shoes.x + Math.sin(shoes.head) * TALL / 2 - him.position.x, shoes.z + Math.cos(shoes.head) * TALL / 2 - him.position.z];
    const look = kneels.client.walker("agent:0").heading, off = Math.atan2(target[0], target[1]) - look;
    assert.ok(there && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.1, "he looks past the man he works on");
    for (const arm of ["armL", "armDown"]) { const p = centre(him, arm).sub(him.position); assert.ok(p.x * Math.sin(look) + p.z * Math.cos(look) > 0.15 * TALL, `${arm} hangs down`); }
    assert.ok(apart(seenAs(kneels, "agent"), seenAs(stands, "agent")) > 0.3);
  }
  // A rival too, and he gets up again.
  const stage = await settled(streetView(SIZE, { agents: [operative(4, 4)], rivals: [rival({ atHands: 1 })] })), down = boxOf(stage.people("rival")[0]).max.y;
  for (let i = 0; i < 60; i++) stage.draw(streetView(SIZE, { agents: [operative(4, 4)], rivals: [rival({ atHands: 0 })] }));
  assert.ok(boxOf(stage.people("rival")[0]).max.y > down + 0.15 * TALL);
});

test("SCENE: in a compound he kneels at the man as well", async () => {
  const width = 24, height = 16, area = { id: 3, width, height, tiles: new Array(width * height).fill(1), guards: [], terminals: [], occupants: [{ id: 7, firmId: 1, x: 4, y: 3, facing: 0, state: 2, carrying: 0, drawn: 0 }], doors: [], objective: { x: 12, y: 8 }, assetTaken: false };
  const show = (hands) => streetView(SIZE, { agents: [{ ...operative(6, 6, { hands }), insideAreaId: 3, areaCol: 3, areaRow: 3 }], areas: [area] });
  const [stands, kneels] = [await settled(show(null)), await settled(show({ act: "capture", targetAgentId: 7, ticks: 2, of: 25 }))].map((s) => ({ top: boxOf(s.people("agent")[0]).max.y, look: s.client.walker("aself:3").heading }));
  assert.ok(kneels.top < stands.top - 0.15 * TALL);
  assert.ok(Math.abs(Math.sin(kneels.look) - 1) < 0.15, `he looks ${kneels.look.toFixed(2)}, and the man lies to his right in the plan`);
});

test("SCENE: three ways to lie, by his number: each on the ground, none in it, and told apart by the outline", async () => {
  const seen = {}, faces = {};
  for (const way of WAYS) {
    const stage = await settled(streetView(SIZE, { agents: [operative(4, 4)], rivals: [rival({ id: idFor(way), state: 2, facing: 1 })] })), him = stage.people("rival")[0], box = boxOf(him), floor = stage.client.walker(`rival:${idFor(way)}`).level;
    assert.ok(box.max.y - floor < 0.42 * TALL, `${way}: ${((box.max.y - floor) / TALL).toFixed(2)} of a man high`);
    assert.ok(box.min.y > floor - 0.012, `${way}: ${(floor - box.min.y).toFixed(3)} under the ground`);
    assert.ok(centre(him, "head").y - floor < 0.3 * TALL && centre(him, "legL").y - floor < 0.3 * TALL);
    seen[way] = seenAs(stage);
    if (way === "side") { const front = new THREE.Vector3(0, 0, 1).transformDirection(him.matrixWorld), hip = centre(him, "upper"); for (const [n, by] of [["head", 0.1], ["legL", 0.05]]) assert.ok(centre(him, n).sub(hip).dot(front) > by * TALL, `on his side he lies like a board: ${n}`); }
    faces[way] = new THREE.Vector3(0, 0, 1).transformDirection(him.matrixWorld).y;
  }
  for (const way of WAYS) {
    const id = idFor(way), stage = await settled(streetView(SIZE, { agents: [operative(4, 4)], rivals: [rival({ id, state: 2, facing: 4 })] })), mid = boxOf(stage.people("rival")[0]).getCenter(new THREE.Vector3());
    let ring = null; stage.scene.traverseVisible((o) => { if (o.userData.role === "hud" && `#${o.material.color.getHexString().toUpperCase()}` === tokens.marks.rival) ring = o; });
    assert.ok(Math.hypot(ring.position.x - mid.x, ring.position.z - mid.z) < 0.12 * TALL, `${way}: his ring is ${(Math.hypot(ring.position.x - mid.x, ring.position.z - mid.z) / TALL).toFixed(2)} of a man from the middle of him`);
  }
  for (const [a, b] of [["back", "side"], ["back", "front"], ["side", "front"]]) assert.ok(apart(seen[a], seen[b]) > 0.2, `${a} and ${b}: ${apart(seen[a], seen[b]).toFixed(2)}`);
  assert.ok(faces.back > 0.95 && faces.front < -0.95 && Math.abs(faces.side) < 0.1);
  const ways = Array.from({ length: 300 }, (_, id) => wayToLie(hashOf(`rival:${id}`)));
  for (const w of [0, 1, 2]) assert.ok(ways.filter((x) => x === w).length > 70);
});

test("SCENE: whoever crawls goes head first on his front, by turns with his arms as he gets on, whichever way he fell, and lies still when he does", async () => {
  for (const way of WAYS) for (const [dx, dy] of [[1, 0], [0, -1], [-1, 1]]) {
    const stage = await openScene({ tiles: plaza(), size: SIZE }), id = idFor(way), l = Math.hypot(dx, dy), role = "rival";
    const views = [], show = (k) => views[k] ??= streetView(SIZE, { tick: k, agents: [operative(4, 12)], rivals: [rival({ id, state: 2, facing: 3, x: at(8) + Math.round((dx / l) * 4 * k), y: at(8) + Math.round((dy / l) * 4 * k) })] });
    const him = () => stage.people(role)[0], ahead = () => { him().updateMatrixWorld(true); const v = centre(him(), "head").sub(centre(him(), "legL")); return (v.x * dx + v.z * dy) / l / TALL; };
    const reach = () => ["armL", "armDown"].map((n) => { const v = centre(him(), n).sub(him().position); return (v.x * dx + v.z * dy) / l / TALL; });
    for (let i = 0; i < 40; i++) stage.draw(show(0));
    let turns = 0, was = 0; const lead = [];
    for (let f = 0; f < 60 * 6; f++) {
      stage.draw(show(Math.floor(f / 6)));
      if (f < 150) continue;
      assert.ok(ahead() > 0.5, `${way}, ${dx},${dy}: his head is ${ahead().toFixed(2)} before his legs, frame ${f}`);
      assert.ok(new THREE.Vector3(0, 0, 1).transformDirection(him().matrixWorld).y < -0.9, `${way}: he crawls on his back`);
      const [a, b] = reach(), first = Math.sign(a - b); lead.push(a - b);
      if (first && was && first !== was) turns++; was = first || was;
    }
    // A step of a crawl is as long as one of a sneak: 3.5 s at 0.16 cells a second.
    assert.ok(turns >= 5 && turns <= 11, `his arms change ${turns} times`);
    assert.ok(Math.max(...lead) > 0.045 && Math.min(...lead) < -0.045, `${Math.min(...lead).toFixed(3)} to ${Math.max(...lead).toFixed(3)}`);
    const last = show(59); for (let i = 0; i < 60; i++) stage.draw(last);
    const [a, b] = reach(); assert.ok(Math.abs(a - b) < 0.05, "he rows on the spot");
    assert.ok(new THREE.Vector3(0, 0, 1).transformDirection(him().matrixWorld).y < -0.9, "he turned back when he stopped");
  }
});

test("SCENE: where nothing may move, whoever crawls lies the right way at once and his arms are still", async () => {
  globalThis.matchMedia = () => ({ matches: true });
  try {
    const stage = await openScene({ tiles: plaza(), size: SIZE }), id = idFor("back"), arms = new Set();
    for (let f = 0; f < 120; f++) { stage.draw(streetView(SIZE, { tick: Math.floor(f / 6), agents: [operative(4, 12)], rivals: [rival({ id, state: 2, x: at(8) + 4 * Math.floor(f / 6) })] })); if (f > 60) arms.add(stage.people("rival")[0].getObjectByName("armL").rotation.x.toFixed(4)); }
    assert.ok(new THREE.Vector3(0, 0, 1).transformDirection(stage.people("rival")[0].matrixWorld).y < -0.9);
    assert.equal(arms.size, 1);
  } finally { delete globalThis.matchMedia; }
});

test("SCENE: what he brings back is in his hand, and only that: no case for a man freed, none when he is down, and one call", async () => {
  const cases = (stage, role) => stage.people(role).map((f) => { let n = 0; f.traverseVisible((o) => { if (o.isMesh && o.parent.name === "case") n++; }); return n; });
  for (const [kind, want] of [[0, 0], [1, 1], [2, 1], [3, 0], [7, 1]]) {
    const stage = await settled(streetView(SIZE, { agents: [operative(6, 6, { carryKind: kind })], rivals: [rival()] }), 4);
    assert.deepEqual([cases(stage, "agent"), cases(stage, "rival")], [[want], [0]], `kind ${kind}`);
    const [him] = stage.people("agent"); him.traverse((o) => { if (o.isMesh && o.parent.name === "case") assert.ok(o.renderOrder > 3 && o.material.stencilWrite, "his own outline, or a ring, shows on it"); });
  }
  assert.deepEqual(cases(await settled(streetView(SIZE, { agents: [operative(6, 6, { carryKind: 1, state: 2 })] }), 4), "agent"), [0]);
  // In a compound the view says who has something: there it is seen on others as well.
  const width = 24, height = 16, occupant = (id, x, carrying) => ({ id, firmId: 1, x, y: 4, facing: 0, state: 1, carrying, drawn: 0 });
  const area = { id: 3, width, height, tiles: new Array(width * height).fill(1), guards: [], terminals: [], occupants: [occupant(7, 6, 7), occupant(8, 8, 0)], doors: [], objective: { x: 12, y: 8 }, assetTaken: false };
  const stage = await settled(streetView(SIZE, { agents: [{ ...operative(6, 6, { carryKind: 7 }), insideAreaId: 3, areaCol: 3, areaRow: 3 }], areas: [area] }), 4);
  assert.deepEqual([cases(stage, "agent"), cases(stage, "rival").sort()], [[1], [0, 1]]);
  // The arm that carries swings less than the other.
  const pose = (laden) => bodyPose({ going: 1, crouch: 0, hurry: 0, swing: 0.5, phase: 0.5, fall: 0, time: 3, seed: 5, cfg: tokens.walk, still: false, laden });
  assert.ok(Math.abs(pose(1).armL) < 0.5 * Math.abs(pose(0).armL) && pose(1).armR === pose(0).armR);
});

test("a figure is built empty-handed, and his outline behind a wall never shows a case he may not have", () => {
  const figure = buildProcedural("rival"), goods = figure.getObjectByName("case");
  assert.equal(goods.visible, false);
  const reach = () => { figure.updateMatrixWorld(true); let n = 0; const box = new THREE.Box3().setFromObject(goods).expandByScalar(0.005), v = new THREE.Vector3(); figure.traverse((o) => { if (o.userData.role !== "outline") return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (box.containsPoint(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)) && v.x > 0.17 && v.y < 0.54) n++; }); return n; };
  buildOutline(figure);
  assert.equal(reach(), 0);
});
