// test/crowd.test.js — passers-by drawn all at once (CF-14): what they cost, that they walk like
// everybody else, and the twelve looks.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { crowdRound } from "../tools/stage_door.mjs";
import { createCrowd, lookOf, LOOKS, SHAPES } from "../client/js/crowd.js";
import { buildProcedural, FIGURE_HIP } from "../client/js/asset_factory.js";
import { octantToRadians } from "../client/js/scene.js";
import { buildView } from "../engine/view.js";
import { apply } from "../engine/reducer.js";
import { CMD_ADVANCE_TICK } from "../engine/commands.js";
import { makeWorld, placeAgent, RULES } from "./helpers.js";
import { json, openScene, operative, streetView } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { body, marks, walk, ground } = tokens;
const SIZE = 16, STREETS = new Array(SIZE * SIZE).fill(1);
const flat = async (zoom = 1) => { const stage = await openScene({ tiles: STREETS, size: SIZE }); stage.client.zoomBy(zoom); return stage; };
const him = [operative(8, 8)], tallOf = (id) => body.heights.least + (body.heights.most - body.heights.least) * lookOf(id).size;
// `n` of them in the middle of the picture, whatever `n` is.
const people = (n, more = {}) => Array.from({ length: n }, (_, id) => ({ id, x: 8 + (id % 2), y: 8 - (id % 3 === 0), offX: ((id * 37) % 200) - 100, offY: 0, facing: 0, fleeing: 0, ...more }));
// As a socket would bring it: ten views a second, each drawn for six frames.
function walkOn(stage, frames, civilians, each = () => {}) {
  for (let f = 0, view = null; f < frames; f++) {
    if (f % 6 === 0) view = streetView(SIZE, { tick: f / 6, agents: him, civilians: civilians(f / 6) });
    stage.draw(view);
    each(f);
  }
}
const along = (from, units, id = 0) => (tick) => { const u = units * tick + id * 53 + 128; return { id, x: from + Math.floor(u / 256), y: 8, offX: (u % 256) - 128, offY: 0, facing: 0, fleeing: 0 }; };
const parts = (stage) => { const out = []; stage.scene.traverseVisible((o) => { if (o.userData.part) out.push(o); }); return out; };
const callsOf = (stage, view, rain = 0) => { stage.client.stage({ rain }); for (let i = 0; i < 3; i++) stage.draw(view); return stage.client.inspect().renderer.info.render.calls; };

test("SCENE: three passers-by or three hundred cost the same fourteen calls", async () => {
  const stage = await flat(), cost = (n, rain) => callsOf(stage, streetView(SIZE, { agents: him, civilians: people(n) }), rain);
  for (const rain of [0, 1]) {
    const none = cost(0, rain), all = [20, 40, 300].map((n) => cost(n, rain) - none);
    assert.ok(all[0] > 5 && all[0] <= 14, `${all[0]} calls for them, rain ${rain}`);
    assert.deepEqual(all, [all[0], all[0], all[0]]);
    assert.equal(stage.crowd().length, 300, "somebody is not drawn");
  }
  assert.ok(cost(1, 0) - cost(0, 0) <= 8, "one alone costs more than he did as a figure");
});

test("SCENE: the forty of the stage scene are all in the picture, on a phone and in a window, and walk on", async () => {
  const state = makeWorld({ seed: 1000 }), a = placeAgent(state, { cellX: 7, cellY: 24 });
  crowdRound(state, 7, 24);
  assert.equal(new Set(state.civilians.map((c) => c.id)).size, 40);
  for (const c of state.civilians) assert.ok((c.offY === 0 && [0, 4].includes(c.facing)) || (c.offX === 0 && [2, 6].includes(c.facing)), `${c.id} looks across the street`);
  assert.equal(new Set(state.civilians.map((c) => c.facing)).size > 1 && new Set(state.civilians.map((c) => `${c.x},${c.y}`)).size, 4, "four cells of street, both ways");
  let next = state;
  for (let i = 0; i < 40; i++) next = apply(next, { type: CMD_ADVANCE_TICK });
  assert.ok(next.civilians.filter((c, i) => c.x !== state.civilians[i].x || c.offX !== state.civilians[i].offX || c.offY !== state.civilians[i].offY).length > 30, "they stand about like posts");
  const view = buildView(state, a.firmId, RULES.detection);
  assert.equal(view.civilians.length, 40, "the scene puts them where he sees them");
  for (const [width, height] of [[390, 844], [1280, 720]]) {
    const stage = await openScene({ tiles: Array.from(state.map.cells), size: state.size, seed: 1000, width, height });
    stage.draw(view);
    assert.equal(stage.crowd().length, 40, `${width}x${height}`);
  }
});

test("SCENE: whoever is out of the picture costs nothing, and nobody is left behind when they go", async () => {
  const stage = await flat(), view = streetView(SIZE, { agents: him, civilians: people(6) });
  stage.draw({ ...view, civilians: [...view.civilians, { id: 50, x: 1, y: 1, offX: 0, offY: 0, facing: 0, fleeing: 0 }] });
  assert.equal(stage.crowd().length, 6);
  stage.draw(streetView(SIZE, { agents: him }));
  assert.equal(parts(stage).length, 0);
});

test("SCENE: they walk as everybody walks: the foot that carries him stays where it is, at every pace of the street and running", async () => {
  const PACE = json("data/pace.json").civilian;
  for (const [units, fleeing] of [[PACE.stroll[0], 0], [PACE.stroll[1], 0], [PACE.running[0], 1], [PACE.running[1], 1]]) {
    const stage = await flat(3), speed = (units * 10) / 256, planted = new Map();
    let slid = 0, level = 0, steps = 0;
    walkOn(stage, 240, (tick) => [0, 1].map((id) => ({ ...along(6, units, id)(tick), fleeing })), (f) => {
      if (f < 100) return;
      stage.crowd().forEach((p, i) => p.joints.legs.forEach((m, k) => {
        const foot = new THREE.Vector3(0, -FIGURE_HIP, 0).applyMatrix4(m), other = new THREE.Vector3(0, -FIGURE_HIP, 0).applyMatrix4(p.joints.legs[1 - k]), key = `${i}:${k}`;
        // The foot that is down is the one that goes back under him.
        const back = foot.x - p.position.x, was = planted.get(key);
        if (was && back < was.back && Math.abs(foot.y - other.y) < 0.012) { slid += Math.abs(foot.x - was.x); level = Math.max(level, Math.abs(Math.min(foot.y, other.y) - p.position.y)); steps++; }
        planted.set(key, { x: foot.x, back });
      }));
    });
    const drag = slid / steps / (speed / 60);
    assert.ok(steps > 100, `${steps} frames with a foot down`);
    assert.ok(drag < (fleeing ? 0.75 : 0.1), `${units}: a foot goes along with ${(drag * 100).toFixed(0)}% of his pace`);
    assert.ok(level < 0.02, `a foot is ${level} off the ground`);
  }
});

test("SCENE: each has a phase and a pace of his own, and is posed as the very same figure would be", async () => {
  const stage = await flat(3);
  walkOn(stage, 200, (tick) => Array.from({ length: 6 }, (_, id) => along(7, 4 + (id % 3), id)(tick)));
  const drawn = stage.crowd();
  assert.ok(new Set(drawn.map((p) => p.legs[0].toFixed(3))).size >= 5, "they march in step");
  drawn.forEach((p, id) => {
    const gait = stage.client.walker(`civ:${id}`);
    assert.ok(Math.abs(p.rotation.y - gait.heading) < 1e-4);
    assert.ok(Math.abs(p.legs[0] + p.legs[1]) < 1e-4, "one leg goes back as the other comes forward");
    assert.ok(Math.abs(p.scale - tokens.scale.figure * tallOf(id)) < 1e-6);
  });
});

test("SCENE: he looks where the engine says until he walks, leans when he runs, and keeps his legs still where motion is unwelcome", async () => {
  for (const facing of [0, 2, 4, 6]) {
    const stage = await flat();
    stage.draw(streetView(SIZE, { agents: him, civilians: people(1, { facing }) }));
    const [{ rotation }] = stage.crowd(), apart = rotation.y - octantToRadians(facing);
    assert.ok(Math.abs(Math.atan2(Math.sin(apart), Math.cos(apart))) < 1e-4, `facing ${facing}`);
  }
  const go = async (fleeing) => {
    const stage = await flat();
    let most = 0;
    walkOn(stage, 90, (tick) => [{ ...along(7, 10)(tick), fleeing }], () => { most = Math.max(most, Math.abs(stage.crowd()[0].legs[0])); });
    const [p] = stage.crowd(), upright = new THREE.Vector3(0, 1, 0).applyMatrix4(p.trunk).sub(new THREE.Vector3().applyMatrix4(p.trunk)).normalize();
    return { most, lean: upright.x };
  };
  const calm = await go(0), running = await go(1);
  assert.ok(running.lean > calm.lean + 0.05, `${calm.lean} and ${running.lean}`);
  assert.ok(calm.most > 0.2);
  globalThis.matchMedia = () => ({ matches: true });
  try { assert.equal((await go(0)).most, 0); } finally { delete globalThis.matchMedia; }
});

test("there are twenty looks, every one of them comes round, and neighbours differ", () => {
  const name = (id) => { const { shape, coat } = lookOf(id); return `${shape}/${coat}`; };
  assert.equal(LOOKS, 20);
  assert.equal(body.streetwear.length, LOOKS / SHAPES.length);
  for (const from of [0, 7, 960]) assert.equal(new Set(Array.from({ length: 20 }, (_, i) => name(from + i))).size, 20);
  for (let id = 0; id < 40; id++) assert.ok(lookOf(id).shape !== lookOf(id + 1).shape && lookOf(id).coat !== lookOf(id + 1).coat && lookOf(id).size !== lookOf(id + 1).size, `${id} and the next`);
});

test("none of the twenty can be taken for an operative, a patrol or a rival", () => {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), far = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
  for (const [i, hex] of body.streetwear.entries()) {
    for (const coat of ["coat", "coatDark", "trouser"]) assert.ok(far(hex, body[coat]) > 18, `${hex} is the ${coat} of an operative or a patrol`);
    for (const m of ["patrol", "patrolAlert", "patrolDown", "rival", "agentUnseen", "agentNoticed", "agentBurned"]) assert.ok(far(hex, marks[m]) > 60, `${hex} is the band of ${m}`);
    for (const other of body.streetwear.slice(i + 1)) assert.ok(far(hex, other) > 17, `${hex} and ${other} are one coat`);
  }
  const low = (key) => new THREE.Box3().setFromObject(buildProcedural(key).getObjectByName("skirt")).min.y;
  for (const shape of SHAPES) {
    assert.ok(low(shape) > low("agent") + 0.2 && low(shape) > low("rival") + 0.2, `${shape} wears the long coat`);
    assert.ok(!buildProcedural(shape).getObjectByName("head").children.some((o) => o.name === "tint"), "a cap in a colour of its own is a patrol's");
  }
});

test("SCENE: his coat has his colour and his face has not", async () => {
  const stage = await flat();
  const walkers = people(12);
  stage.draw(streetView(SIZE, { agents: him, civilians: walkers }));
  const colours = [], c = new THREE.Color();
  for (const o of parts(stage).filter((p) => p.userData.part === "upper")) for (let i = 0; i < o.count; i++) { o.getColorAt(i, c); colours.push(`#${c.getHexString().toUpperCase()}`); }
  assert.deepEqual([...new Set(colours)].sort(), [...body.streetwear].sort());
  assert.equal(colours.length, 12);
  const [trunk] = parts(stage).filter((p) => p.userData.part === "upper"), { worn } = trunk.geometry.attributes;
  assert.ok(worn.array.includes(0) && worn.array.includes(1));
  // The sleeves too (Q184), and of the arm nothing else; not the hem and not the legs.
  const byPart = (name) => parts(stage).filter((p) => p.userData.part === name);
  for (const arm of ["armL", "armDown"]) {
    const [sleeves] = byPart(arm), { worn: sleeve, position, color } = sleeves.geometry.attributes, dyes = (o) => Array.from({ length: o.count }, (_, i) => { o.getColorAt(i, c); return `#${c.getHexString().toUpperCase()}`; });
    assert.deepEqual(dyes(sleeves), walkers.map(({ id }) => body.streetwear[lookOf(id).coat]), arm);
    const lowest = (is) => Math.min(...sleeve.array.reduce((ys, w, i) => (w === is ? [...ys, position.getY(i)] : ys), []));
    assert.ok(lowest(0) < lowest(1) - 0.02, "his hand stays a hand");
    // What is not dyed is the box of his hand and the dark rim (FD-2). The folds are the coat's colour, on average.
    const rim = new THREE.Color(body.rim), plain = Array.from({ length: color.count }, (_, i) => i).filter((i) => !sleeve.array[i]), dyed = Array.from({ length: color.count }, (_, i) => i).filter((i) => sleeve.array[i]);
    assert.equal(plain.filter((i) => Math.abs(color.getX(i) - rim.r) > 1e-4).length, 36, "one box, the hand");
    assert.ok(dyed.every((i) => color.getX(i) === color.getY(i) && color.getY(i) === color.getZ(i)), "a fold has a colour of its own");
    const share = dyed.reduce((sum, i) => sum + color.getX(i), 0) / dyed.length;
    assert.ok(share > 0.88 && share < 1.12, `his sleeve is ${share.toFixed(2)} of his coat's colour`);
  }
  assert.ok(byPart("leg").every((o) => !o.instanceColor));
  assert.equal(byPart("skirt").filter((o) => o.instanceColor).length, 1, "of the three hems only the coat that stands off has his coat's colour");
  const shader = { vertexShader: "#include <common>\n#include <color_vertex>" };
  trunk.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /mix\(vec3\(1\.0\), instanceColor, worn\)/);
});

test("SCENE: everybody has his patch of shade under him", async () => {
  const stage = await flat();
  stage.draw(streetView(SIZE, { agents: him, civilians: people(40) }));
  const [shade] = parts(stage).filter((p) => p.userData.part === "shade");
  assert.equal(shade.count, 40);
  assert.equal(shade.material.opacity, ground.shade.opacity);
  assert.ok(shade.material.transparent && !shade.material.depthWrite && shade.material.alphaMap);
  for (const p of stage.crowd()) for (const leg of p.joints.legs) assert.ok(Math.hypot(leg.elements[12] - p.position.x, leg.elements[14] - p.position.z) < 0.02);
});

test("SCENE: ten minutes of people who come and go leave nothing behind", async () => {
  const stage = await flat(), { renderer } = stage.client.inspect(), seenBy = () => { let n = 0; stage.scene.traverse(() => n++); return [n, renderer.info.memory.geometries, renderer.info.memory.textures]; };
  const view = (k) => streetView(SIZE, { tick: k, agents: him, civilians: people((k * 7) % 90).map((c) => ({ ...c, id: c.id + k })) });
  stage.client.stage({ rain: 1 });
  for (let k = 0; k < 600; k++) stage.draw(view(k), 0.1);
  const early = seenBy();
  for (let k = 600; k < 6000; k++) stage.draw(view(k), 0.1);
  assert.deepEqual(seenBy(), early);
  assert.equal(stage.client.walker("civ:300"), null, "whoever is gone is forgotten");
});

test("SCENE: a batch that grows keeps who is in it and gives the old one back", async () => {
  const stage = await flat(), gone = [];
  stage.scene.traverse((o) => { if (o.userData.part) o.addEventListener("dispose", () => gone.push(o.userData.part)); });
  stage.draw(streetView(SIZE, { agents: him, civilians: people(33) }));
  assert.equal(stage.crowd().length, 33);
  assert.ok(gone.includes("leg") && gone.includes("shade"));
  const legs = [];
  stage.scene.traverse((o) => { if (o.userData.part === "leg") legs.push(o); });
  assert.equal(legs.length, 1);
  for (const p of stage.crowd()) assert.ok(p.scale > 0.05, "one of them was lost in the move");
});

// Without the scene: a crowd in a room of its own.
function room() {
  const parent = new THREE.Group(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100), crowd = createCrowd(parent, { tokens, manifest: json("client/assets/metadata/asset_manifest.json") });
  camera.position.z = 5;
  crowd.begin(camera);
  const all = (part) => parent.children.filter((o) => o.userData.part === part);
  return { crowd, camera, all, parent, one: (id, x) => { const look = lookOf(id), g = crowd.puppet(look); g.position.set(x, 0, 0); crowd.add(look, x, 0, 0); } };
}
const corners = (geometry, matrix) => { const p = geometry.attributes.position, i = geometry.index; return Array.from({ length: i ? i.count : p.count }, (_, k) => new THREE.Vector3().fromBufferAttribute(p, i ? i.getX(k) : k).applyMatrix4(matrix)); };

test("each of the five shapes has every corner of the figure it was, in its place and turned to the same light", () => {
  for (const id of [0, 1, 2, 3, 4]) {
    const { crowd, one, parent } = room(), shape = SHAPES[lookOf(id).shape], was = buildProcedural(shape), want = [], got = [], m = new THREE.Matrix4(), up = [], ups = [];
    const lit = (geometry, matrix, out) => { const flat = geometry.index ? geometry.toNonIndexed() : geometry, turn = new THREE.Matrix3().getNormalMatrix(matrix), n = flat.attributes.normal; for (let i = 0; i < n.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(n, i).applyMatrix3(turn).normalize()); };
    one(id, 1); crowd.send();
    was.scale.setScalar(tokens.scale.figure * tallOf(id)); was.position.x = 1; was.updateMatrixWorld(true);
    was.traverse((o) => { if (o.isMesh) { want.push(...corners(o.geometry, o.matrixWorld)); lit(o.geometry, o.matrixWorld, up); } });
    for (const o of parent.children) if (o.visible && o.userData.role === "civilian") for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); got.push(...corners(o.geometry, m)); lit(o.geometry, m, ups); }
    assert.equal(got.length, want.length, shape);
    for (const [from, to] of [[got, want], [want, got], [ups, up], [up, ups]]) assert.ok(from.every((a) => to.some((b) => a.distanceToSquared(b) < 1e-10)), shape);
  }
});

test("a batch that grows in the middle of a picture has kept everybody, and all of it goes to the card", () => {
  const { crowd, one, all, camera } = room(), m = new THREE.Matrix4(), c = new THREE.Color();
  for (let id = 0; id < 100; id++) one(id, id / 100);
  crowd.send();
  const [shade] = all("shade"), xs = Array.from({ length: shade.count }, (_, i) => { shade.getMatrixAt(i, m); return m.elements[12]; });
  xs.forEach((x, id) => assert.ok(Math.abs(x - id / 100) < 1e-6, `${id} was lost in the move`));
  for (const o of all("upper")) for (let i = 0; i < o.count; i++) { o.getColorAt(i, c); assert.ok(c.r + c.g + c.b > 0, "a coat was"); }
  const [leg] = all("leg"), { version, updateRanges } = leg.instanceMatrix;
  assert.ok(version > 0);
  assert.deepEqual(updateRanges, [{ start: 0, count: 200 * 16 }]);
  assert.ok([...all("upper")].every((o) => o.instanceColor.version > 0 && !o.frustumCulled), "three.js would leave out a batch by where its people stood first");
  crowd.begin(camera); one(0, 0); crowd.send();
  assert.equal(leg.instanceMatrix.version, version + 1);
  assert.deepEqual(leg.instanceMatrix.updateRanges, [{ start: 0, count: 2 * 16 }]);
});

test("an umbrella opens, over the one who holds it", () => {
  const { crowd, all } = room(), m = new THREE.Matrix4(), size = (i) => { all("umbrella")[0].getMatrixAt(i, m); return m.getMaxScaleOnAxis(); };
  crowd.umbrella(1, 0, 0, 0.5, 2, tokens.look.umbrellas[0]); crowd.umbrella(2, 0, 0, 1, 2, tokens.look.umbrellas[0]); crowd.send();
  assert.ok(Math.abs(size(0) * 2 - size(1)) < 1e-6 && size(1) > 0.1);
  assert.equal(m.elements[12], 2);
});

test("SCENE: whoever goes into a compound leaves the street's people behind", async () => {
  const width = 24, height = 16, compound = { id: 3, width, height, tiles: new Array(width * height).fill(1), guards: [], terminals: [], occupants: [], doors: [], objective: { x: 12, y: 8 }, assetTaken: false };
  const stage = await flat(), view = streetView(SIZE, { agents: him, civilians: people(12) });
  stage.draw(view);
  assert.equal(stage.crowd().length, 12);
  stage.draw({ ...view, agents: [{ ...view.agents[0], insideAreaId: 3, areaCol: 3, areaRow: 3 }], areas: [compound] });
  assert.equal(parts(stage).length, 0);
});

test("SCENE: in the rain somebody who runs holds no umbrella", async () => {
  const stage = await flat(), umbrellas = (fleeing) => { for (let i = 0; i < 3; i++) stage.draw(streetView(SIZE, { agents: him, civilians: people(12, { fleeing }) })); return parts(stage).filter((o) => o.userData.part === "umbrella").reduce((n, o) => n + o.count, 0); };
  stage.client.stage({ rain: 1 });
  assert.ok(umbrellas(0) > 3);
  assert.equal(umbrellas(1), 0);
});
