// test/figures.test.js — nothing of our own hides a figure (FD-1, specs/12): not his ring, not the ball
// of light of a hit, not the paint on the road; and the marks still say what they said.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createSurface, surfaceHeightAt, setTerrainTokens } from "../client/js/terrain3d.js";
import { createGlowPass } from "../client/js/glowpass.js";
import { createPixelPass } from "../client/js/pixelpass.js";
import { FIGURE_HEIGHT, buildProcedural } from "../client/js/asset_factory.js";
import { bodyPose } from "../client/js/figure.js";
import { json, openScene, operative, streetView, at } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), SIZE = 16, TALL = FIGURE_HEIGHT * tokens.scale.figure;
setTerrainTokens(tokens.terrain);
const plaza = () => new Array(SIZE * SIZE).fill(6);
const rival = (more = {}) => ({ id: 5, firmId: 1, x: at(8), y: at(6), facing: 0, state: 1, detection: 0, drawn: 0, protected: 0, ...more });
const patrol = (more = {}) => ({ id: 1, x: 7, y: 8, offX: 0, offY: 0, facing: 0, alerted: 0, disabled: 0, ...more });
const walker = { id: 2, x: 6, y: 8, offX: 0, offY: 0, facing: 0, fleeing: 0 };
const FIGURES = ["agent", "rival", "patrol", "patrolAlert", "guard", "guardAlert", "guardDown"];
const figureOf = (o) => { for (let p = o; p; p = p.parent) if (FIGURES.includes(p.userData.role)) return p; return null; };
const meshes = (root) => { const out = []; root.traverseVisible((o) => { if (o.isMesh) out.push(o); }); return out; };
const isRing = (o) => o.userData.role === "hud" && o.geometry.type === "TorusGeometry";
const ringsIn = (stage, mark) => meshes(stage.scene).filter((o) => isRing(o) && (!mark || `#${o.material.color.getHexString().toUpperCase()}` === tokens.marks[mark]));

test("SCENE: a figure stands before every ring round people: he marks his pixels, the ring keeps off them, and nothing else does either", async () => {
  const stage = await openScene({ tiles: plaza(), size: SIZE });
  assert.equal(stage.canvas.asked.stencil, true, "the picture was not asked for the bits this needs");
  const view = streetView(SIZE, { agents: [operative(6, 6, { protectedTicks: 90, drawn: 3, aim: [{ kind: "agent", id: 5, cellX: 8, cellY: 6, blocked: null }] })], rivals: [rival()], patrols: [patrol(), patrol({ id: 2, x: 9, alerted: 1 }), patrol({ id: 3, x: 5, disabled: 1 })], civilians: [walker], hq: { cellX: 10, cellY: 10, cacheResources: 0 } });
  for (let i = 0; i < 3; i++) stage.draw(view);
  const all = meshes(stage.scene), rings = all.filter(isRing), of = new Set();
  assert.equal(rings.length, 8, "own, protected, rival, aimed at, three patrols, the tent");
  buildProcedural("agent").traverse((o) => { if (o.isMesh && o.name !== "tint") assert.ok(!o.material.stencilWrite, "the paint that everything built shares was changed"); });
  for (const { material: m } of rings) assert.ok(m.stencilWrite && m.stencilWriteMask === 0 && m.stencilFunc === THREE.NotEqualStencilFunc && m.stencilRef === 1);
  for (const o of all.filter((x) => !isRing(x))) {
    const figure = figureOf(o), { material: m } = o;
    if (!figure) { assert.ok(!m.stencilWrite, `${o.userData.role ?? o.name}, which is no figure, hides rings`); continue; }
    of.add(figure.userData.role);
    assert.ok(m.stencilWrite && m.stencilRef === 1 && m.stencilFunc === THREE.AlwaysStencilFunc && m.stencilZPass === THREE.ReplaceStencilOp && m.stencilZFail === THREE.KeepStencilOp, `${figure.userData.role}, ${o.parent.name}`);
  }
  for (const role of ["agent", "rival", "patrol"]) { const [him] = stage.people(role); assert.equal(`#${him.userData.outline.color.getHexString().toUpperCase()}`, tokens.marks[role === "agent" ? "agentUnseen" : role]); for (const o of meshes(him)) if (o.userData.role === "outline") assert.equal(o.material, him.userData.outline, "his outline has a colour nobody sets"); }
  assert.deepEqual([...of].sort(), ["agent", "guardDown", "patrol", "patrolAlert", "rival"]);
});

test("the pictures that are drawn before the screen have the same bits", () => {
  const targets = [], renderer = { info: { reset() {} }, getDrawingBufferSize: (v) => v.set(8, 8), getSize: (v) => v.set(8, 8), setRenderTarget: (t) => { if (t) targets.push(t); }, render() {} };
  createGlowPass(renderer, tokens.look.glow.pass).render(null, null);
  assert.ok(targets[0].stencilBuffer && targets.slice(1).every((t) => !t.stencilBuffer));
  assert.ok(!targets[0].resolveDepthBuffer && !targets[0].resolveStencilBuffer, "depth and stencil are copied out of the smoothed picture, and nobody reads them");
  targets.length = 0;
  createPixelPass(renderer, tokens.pixelPass).render(null, null);
  assert.ok(targets[0].stencilBuffer);
});

// Everything as it lies on the screen, in cells.
const flat = (camera) => { camera.updateMatrixWorld(); const wide = camera.right - camera.left, high = camera.top - camera.bottom, v = new THREE.Vector3(); return (o, i) => { v.fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.matrixWorld).project(camera); return [(v.x * wide) / 2, (v.y * high) / 2]; }; };
const side = ([ax, ay], [bx, by], [px, py]) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
const within = ([a, b, c], p) => { const s = [side(a, b, p), side(b, c, p), side(c, a, p)]; return s.every((x) => x > 0) || s.every((x) => x < 0); };

test("SCENE: the point of a patrol's ring is whole in the picture whichever way he looks, calm and called out, near and far", async () => {
  for (const zoom of [3.5, 14]) for (const alerted of [0, 1]) {
    const stage = await openScene({ tiles: plaza(), size: SIZE }), { camera, shownCells } = stage.client.inspect();
    stage.client.zoomBy(zoom / shownCells);
    for (let facing = 0; facing < 8; facing++) {
      for (let i = 0; i < 40; i++) stage.draw(streetView(SIZE, { tick: i, agents: [operative(6, 6)], patrols: [patrol({ facing, alerted })] }));
      stage.scene.updateMatrixWorld(true);
      const [ring] = ringsIn(stage, alerted ? "patrolAlert" : "patrol"), figure = stage.people(alerted ? "patrolAlert" : "patrol")[0], see = flat(camera);
      const light = Array.from({ length: ring.geometry.attributes.color.count }, (_, i) => i).filter((i) => ring.geometry.attributes.color.getX(i) > 0.5), point = light.slice(-3).map((i) => see(ring, i));
      const grid = []; for (let a = 0; a <= 8; a++) for (let b = 0; a + b <= 8; b++) grid.push([0, 1].map((k) => (point[0][k] * a + point[1][k] * b + point[2][k] * (8 - a - b)) / 8));
      let hidden = 0;
      for (const o of meshes(figure)) {
        if (o.userData.role === "outline") continue;
        const { index, attributes: { position } } = o.geometry, n = index ? index.count : position.count, corner = (k) => see(o, index ? index.getX(k) : k);
        for (let k = 0; k < n; k += 3) { const t = [corner(k), corner(k + 1), corner(k + 2)]; for (const p of grid) if (within(t, p)) hidden++; }
      }
      assert.equal(hidden, 0, `facing ${facing}, alerted ${alerted}, ${zoom} cells: he stands on his point`);
      // No farther out than it must: beside him it stays at the ring.
      const feet = figure.position.clone().project(camera), wide = camera.right - camera.left, foot = [(point[1][0] + point[2][0]) / 2 - (feet.x * wide) / 2, (point[1][1] + point[2][1]) / 2 - (feet.y * (camera.top - camera.bottom)) / 2];
      const away = Math.hypot(foot[0], foot[1] / Math.sin(Math.PI / 4)) / ring.scale.x;
      if (foot[1] < Math.abs(foot[0]) * 0.8) assert.ok(away < 0.95, `facing ${facing}: ${away.toFixed(2)} from him`);
      assert.ok(away * ring.scale.x < 1.3 * TALL + 0.8 * ring.scale.x, "the point has lost its ring");
    }
  }
});

// ── A hit ──────────────────────────────────────────────────────────────────
const shotAt = (from, to) => ({ type: "shotFired", agentId: 0, slot: 2, fromX: at(from[0]), fromY: at(from[1]), cellX: to[0], cellY: to[1], hit: 1, targetAgentId: 5 });
const hands = (figure) => { figure.updateMatrixWorld(true); return ["armL", "armDown"].map((n) => new THREE.Box3().setFromObject(figure.getObjectByName(n)).max.y - figure.position.y); };
const crown = (figure) => new THREE.Box3().setFromObject(figure.getObjectByName("head")).getCenter(new THREE.Vector3());

test("SCENE: whoever is hit throws up his arms and is thrown away from the shooter, from whichever side, and stands again", async () => {
  for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) for (const facing of [0, 2, 5]) {
    const stage = await openScene({ tiles: plaza(), size: SIZE }), me = [8 - dx, 8 - dy], view = streetView(SIZE, { agents: [operative(...me)], rivals: [rival({ x: at(8), y: at(8), facing })] });
    for (let i = 0; i < 40; i++) stage.draw(view);
    const him = () => stage.people("rival")[0], before = { hands: hands(him()), crown: crown(him()), at: him().position.clone() };
    assert.ok(before.hands.every((h) => h < 0.8 * TALL));
    stage.client.shot(shotAt(me, [8, 8]), view);
    let most = { up: 0, gone: 0, step: 0 };
    for (let t = 0; t < 0.6; t += 1 / 60) {
      stage.draw(view);
      const c = crown(him()).sub(before.crown), l = Math.hypot(dx, dy), gone = (c.x * dx + c.z * dy) / l, astray = Math.abs(c.x * dy - c.z * dx) / l;
      if (gone > most.gone) { most.gone = gone; assert.ok(astray < 0.5 * gone + 0.004, `${dx},${dy}, facing ${facing}: thrown aside`); }
      most.up = Math.max(most.up, Math.min(...hands(him())));
      most.step = Math.max(most.step, ((him().position.x - before.at.x) * dx + (him().position.z - before.at.z) * dy) / l);
    }
    assert.ok(most.up > 0.85 * TALL, `his arms come up to ${(most.up / TALL).toFixed(2)} of him`);
    assert.ok(most.gone > 0.03, `${dx},${dy}, facing ${facing}: his head goes ${most.gone.toFixed(3)} the way of the shot`);
    assert.ok(most.step > 0.01 && most.step < 0.05);
    for (let i = 0; i < 30; i++) stage.draw(view);
    hands(him()).forEach((h, i) => assert.ok(Math.abs(h - before.hands[i]) < 0.01));
    assert.ok(him().position.distanceTo(before.at) < 1e-3, "the engine did not move him");
  }
});

test("SCENE: the light where a shot lands is smaller than his trunk and gone before his arms are down", async () => {
  const stage = await openScene({ tiles: plaza(), size: SIZE }), view = streetView(SIZE, { agents: [operative(6, 6)], rivals: [rival()] });
  for (let i = 0; i < 20; i++) stage.draw(view);
  stage.client.shot(shotAt([6, 6], [8, 6]), view);
  const trunk = 0.17 * tokens.scale.figure, balls = () => meshes(stage.scene).filter((o) => o.renderOrder === 6 && o.geometry.type === "IcosahedronGeometry" && o.position.distanceTo(new THREE.Vector3(stage.people("rival")[0].position.x, o.position.y, stage.people("rival")[0].position.z)) < 0.1);
  let seen = 0, last = 0;
  for (let t = 0; t < 0.5; t += 1 / 60) { stage.draw(view); for (const b of balls()) { seen++; last = t; assert.ok(b.scale.x < 0.95 * trunk, `${b.scale.x} at ${t.toFixed(2)} s`); } }
  assert.ok(seen > 3, "nobody sees where it landed");
  assert.ok(last < 0.2, `it stands for ${last.toFixed(2)} s`);
  assert.ok(tokens.shot.flinchMs >= 2 * tokens.shot.ballMs);
});

test("SCENE: with a weapon in his hand that arm comes up too, and where nothing may move the light stands long enough to be read", async () => {
  const stage = await openScene({ tiles: plaza(), size: SIZE }), view = streetView(SIZE, { agents: [operative(6, 6)], rivals: [rival({ facing: 4, drawn: 3 })] }), arm = () => { const f = stage.people("rival")[0]; f.updateMatrixWorld(true); return new THREE.Box3().setFromObject(f.getObjectByName("held3")).getCenter(new THREE.Vector3()).y; };
  for (let i = 0; i < 20; i++) stage.draw(view);
  const level = arm();
  stage.client.shot(shotAt([6, 6], [8, 6]), view);
  for (let i = 0; i < 9; i++) stage.draw(view);
  assert.ok(arm() > level + 0.15 * TALL, `${level} to ${arm()}`);
  globalThis.matchMedia = () => ({ matches: true });
  try {
    const quiet = await openScene({ tiles: plaza(), size: SIZE });
    quiet.draw(view); quiet.client.shot(shotAt([6, 6], [8, 6]), view); quiet.draw(view, 0.4);
    assert.equal(meshes(quiet.scene).filter((o) => o.geometry.type === "IcosahedronGeometry").length, 1);
  } finally { delete globalThis.matchMedia; }
});

test("a man thrown back is no other man: nothing of the pose is left when it is over, and one who falls keeps his arms down", () => {
  const cfg = tokens.walk, calm = { going: 0, crouch: 0, hurry: 0, swing: 0, phase: 0, fall: 0, time: 3, seed: 4, cfg, still: false };
  assert.deepEqual(bodyPose({ ...calm, thrown: 0 }), bodyPose(calm));
  const up = bodyPose({ ...calm, thrown: 1, push: { ahead: -1, side: 0 } });
  assert.ok(up.throwArms > 2 && up.lean < -0.3 && up.nod < -0.2);
  for (const way of [0, 1, 2]) {
    const [hit, not] = [1, 0].map((thrown) => bodyPose({ ...calm, thrown, push: { ahead: -1, side: 0 }, fall: 1, way }));
    for (const n of ["armL", "armR", "armOut", "lean", "nod", "legL"]) assert.ok(Math.abs(hit[n] - not[n]) < 1e-9, `${n}, way ${way}`);
  }
});

// ── Whoever lies ───────────────────────────────────────────────────────────
const middleOf = (figure) => { const box = new THREE.Box3(), part = new THREE.Box3(); figure.updateMatrixWorld(true); figure.traverseVisible((o) => { if (o.isMesh && o.userData.role !== "outline") box.union(part.setFromObject(o, true)); }); return box.getCenter(new THREE.Vector3()); };
const beside = (ring, p) => Math.hypot(ring.position.x - p.x, ring.position.z - p.z);

test("SCENE: the ring of whoever lies is round the middle of him, whichever way he fell, and round his feet when he stands", async () => {
  for (const facing of [0, 1, 3, 6]) {
    const stage = await openScene({ tiles: plaza(), size: SIZE });
    const show = (down) => streetView(SIZE, { agents: [operative(6, 6, { facing, state: down ? 2 : 1, protectedTicks: 90 })], rivals: [rival({ facing, state: down ? 2 : 1, protected: 1 })], patrols: [patrol({ facing, disabled: down })] });
    for (let i = 0; i < 20; i++) stage.draw(show(0));
    for (const [role, mark] of [["agent", "agentUnseen"], ["rival", "rival"], ["patrol", "patrol"]]) assert.ok(beside(ringsIn(stage, mark)[0], stage.people(role)[0].position) < 1e-6, `${role} stands`);
    for (let i = 0; i < 90; i++) stage.draw(show(1));
    for (const [role, mark] of [["agent", "agentUnseen"], ["agent", "protected"], ["rival", "rival"], ["rival", "protected"], ["guardDown", "guardDown"]]) {
      const figure = stage.people(role)[0], off = Math.min(...ringsIn(stage, mark).map((ring) => beside(ring, middleOf(figure))));
      assert.ok(off < 0.2 * TALL, `${role}, facing ${facing}: ${mark} is ${(off / TALL).toFixed(2)} of a man from the middle of him`);
    }
    // His shade, and what flickers over a patrol that has been put out.
    const under = (role) => middleOf(stage.people(role)[0]);
    const shades = meshes(stage.scene).filter((o) => o.material.alphaMap && o.material.opacity === tokens.ground.shade.opacity && o.geometry.type === "CircleGeometry" && !o.isInstancedMesh);
    for (const role of ["agent", "rival", "guardDown"]) assert.ok(shades.some((o) => beside(o, under(role)) < 0.2 * TALL), `${role} has left his shade behind`);
    const arcs = []; stage.scene.traverseVisible((o) => { const g = o.geometry; if (o.renderOrder === 7 && g?.attributes.sprite_at) for (let i = 0; i < g.instanceCount; i++) arcs.push(new THREE.Vector3().fromBufferAttribute(g.attributes.sprite_at, i)); });
    const halo = arcs.at(-1), him = under("guardDown");
    assert.ok(arcs.length > 3 && Math.hypot(halo.x - him.x, halo.z - him.z) < 0.2 * TALL, "the arcs are round his boots");
  }
});

test("SCENE: in a compound too", async () => {
  const width = 24, height = 16, guard = (down) => ({ id: 0, x: 5, y: 4, facing: 1, down, alerted: 0 });
  const area = (down) => ({ id: 3, width, height, tiles: new Array(width * height).fill(1), guards: [guard(down)], terminals: [], occupants: [{ id: 7, x: 7, y: 4, state: down ? 2 : 1 }], doors: [], objective: { x: 12, y: 8 }, assetTaken: false });
  const stage = await openScene({ tiles: plaza(), size: SIZE });
  for (let i = 0; i < 90; i++) stage.draw(streetView(SIZE, { agents: [{ ...operative(6, 6), insideAreaId: 3, areaCol: 3, areaRow: 3 }], areas: [area(1)] }));
  for (const [role, mark] of [["guardDown", "guardDown"], ["rival", "rival"]]) assert.ok(beside(ringsIn(stage, mark)[0], middleOf(stage.people(role)[0])) < 0.2 * TALL, role);
});

// ── Feet ───────────────────────────────────────────────────────────────────
test("SCENE: no paint and no kerb hides anybody's feet, in any view, and nobody floats", async () => {
  const tiles = new Array(SIZE * SIZE).fill(4);
  for (let i = 0; i < SIZE; i++) { tiles[8 * SIZE + i] = 1; tiles[i * SIZE + 8] = 1; tiles[3 * SIZE + i] = 6; }
  for (let x = 1; x < 7; x++) for (let y = 9; y < 12; y++) tiles[y * SIZE + x] = 2;              // open ground beside the street
  const surface = createSurface(tiles, SIZE, 4711), ground = (x, z) => surfaceHeightAt(surface, x, z);
  let steps = 0, behind = 0;
  for (let quarter = 0; quarter < 4; quarter++) {
    const stage = await openScene({ tiles, size: SIZE }), turn = Math.PI / 4 + (quarter * Math.PI) / 2, toward = [Math.sin(turn), Math.cos(turn)];
    stage.client.rotateBy(quarter);
    for (let i = 0; i < 60; i++) stage.draw(streetView(SIZE, { agents: [operative(8, 8)] }));
    for (const [cx, cy] of [[7, 8], [8, 7], [9, 8], [8, 9], [8, 8], [4, 8], [4, 3], [8, 3], [3, 9], [5, 9]]) for (let u = -120; u <= 120; u += 34) for (let v = -124; v <= 120; v += 30) {
      const x = at(cx) + u, y = at(cy) + v, view = streetView(SIZE, { agents: [operative(8, 8)], rivals: [rival({ id: 100 + steps, x, y })] });
      stage.draw(view);
      const { x: px, y: level, z: pz } = stage.people("rival")[0].position;
      let hides = 0;
      for (let d = 0.004; d < 0.07; d += 0.004) hides = Math.max(hides, ground(px + toward[0] * d, pz + toward[1] * d) - level - d);
      if (Math.max(...[0.01, 0.03].map((d) => ground(px + toward[0] * d, pz + toward[1] * d))) > ground(px, pz) + 0.02) behind++;
      steps++;
      assert.ok(hides < 0.006, `view ${quarter}, ${(px).toFixed(2)},${(pz).toFixed(2)}: ${hides.toFixed(3)} of him is under what lies before him`);
      assert.ok(level - ground(px, pz) < 0.068 && level >= ground(px, pz) - 0.003, `${level} over ground of ${ground(px, pz)}`);
    }
  }
  assert.ok(behind > 30, `only ${behind} of ${steps} places are behind anything`);
});

test("SCENE: over a crossing he goes level, not up and down over every stripe", async () => {
  const tiles = new Array(SIZE * SIZE).fill(4);
  for (let i = 0; i < SIZE; i++) { tiles[8 * SIZE + i] = 1; tiles[i * SIZE + 8] = 1; }
  const stage = await openScene({ tiles, size: SIZE }), heights = [];
  for (let k = 0; k < 300; k++) { stage.draw(streetView(SIZE, { tick: Math.floor(k / 6), agents: [operative(4, 4)], rivals: [rival({ x: at(8) - 100 + Math.round(k * 0.66), y: at(7) + 70 })] })); if (k > 60) heights.push(stage.client.walker("rival:5").level); }
  assert.ok(Math.max(...heights) - Math.min(...heights) < 0.012, `${Math.min(...heights)} to ${Math.max(...heights)}`);
});
