// test/feel_walk.test.js — slice CF-1, "see yourself walk" (specs/10, 3.1).
//
// Two layers. The rules are tested as plain functions; the wiring is tested in
// the real scene (feel_scene.js), because a tested function with no caller is
// not a feature.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { openScene, streetView, operative, at, json } from "./feel_scene.js";
import { headingOf, easeAngle, slewAlpha, stepLength, startGait, advanceGait, gaitPose } from "../client/js/motion.js";
import { massIndex, massBefore, figureBehindMass, createCutaway } from "../client/js/cutaway.js";
import { octantToRadians, azimuthFor } from "../client/js/scene.js";
import { walkOffset, doorFront, pavementOffset, ARRIVE_CLAMP } from "../client/js/models.js";
import {
  setTerrainTokens, buildGround, buildRoads, buildParks, buildBlocks, blockMassing,
  createSurface, surfaceHeightAt, hash2,
} from "../client/js/terrain3d.js";
import { makeWorld, REFERENCE_SEEDS } from "./helpers.js";

const tokens = json("client/assets/metadata/style_tokens.json");
const manifest = json("client/assets/metadata/asset_manifest.json");
const walk = tokens.walk;
const PITCH = Math.PI / 4;
const HIP = 0.44 * tokens.scale.figure;
setTerrainTokens(tokens.terrain);

const near = (a, b, tolerance, message) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${message}: ${a} is not within ${tolerance} of ${b}`);
const nearAngle = (a, b, tolerance, message) =>
  near(Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))), 0, tolerance, message);

test("a figure faces the way it moves, in all eight directions", () => {
  const steps = [[1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1]];
  steps.forEach(([dx, dy], octant) => {
    const t = headingOf(dx, dy);
    nearAngle(t, octantToRadians(octant), 1e-9, `octant ${octant} disagrees with the engine's facing`);
    // The model's front is +Z; turned by t it must point along the movement.
    const front = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), t);
    near(front.x, dx / Math.hypot(dx, dy), 1e-9, `octant ${octant} x`);
    near(front.z, dy / Math.hypot(dx, dy), 1e-9, `octant ${octant} z`);
  });
});

test("turning takes the short way round and is done in the token's time at any frame rate", () => {
  const deg = Math.PI / 180;
  const half = easeAngle(170 * deg, -170 * deg, 0.5);
  nearAngle(half, 180 * deg, 1e-9, "170 to -170 must pass through 180, not through 0");
  for (const fps of [30, 144]) {
    let g = startGait(0, 0, 0);
    for (let t = 0; t < walk.turnSeconds; t += 1 / fps) g = advanceGait(g, g.x + 0.47 / fps, 0, 1 / fps, walk);
    // The direction is believed after a hundredth of a cell, a frame or two.
    assert.ok(g.heading > 0.75 * Math.PI / 2, `at ${fps} fps only ${g.heading} of a quarter turn`);
  }
});

test("steps follow distance, never time", () => {
  const go = (distance, seconds, frames) => {
    let g = { ...startGait(0, 0), speed: distance / seconds };
    for (let i = 1; i <= frames; i++) g = advanceGait(g, (distance * i) / frames, 0, seconds / frames, walk);
    return g;
  };
  // The same walk at two frame rates takes the same steps.
  near(go(2, 4, 40).phase, go(2, 4, 400).phase, 0.05, "the frame rate changed the steps");
  near(go(2, 2 / 0.47, 200).phase, 2 / 0.13, 0.05, "two cells at MOVE");
  // Standing still for a minute takes none.
  const before = go(1, 2, 100);
  let still = before;
  for (let i = 0; i < 600; i++) still = advanceGait(still, before.x, before.z, 0.1, walk);
  assert.equal(still.phase, before.phase, "the legs kept walking on the spot");
  near(gaitPose(still, walk, HIP).leg, 0, 1e-6, "a standing figure must stand, not freeze in a stride");
});

test("the plan's step lengths and cadences hold, and faster movers keep the top cadence", () => {
  for (const [speed, length, cadence] of [[0.2, 0.07, 2.9], [0.47, 0.13, 3.6], [0.74, 0.18, 4.1]]) {
    near(stepLength(speed, walk.steps), length, 1e-9, `step at ${speed}`);
    near(speed / stepLength(speed, walk.steps), cadence, 0.1, `cadence at ${speed}`);
  }
  near(3.3 / stepLength(3.3, walk.steps), 4.1, 0.1, "nobody takes twenty-five steps a second, however fast he is");
});

test("a teleport is not a walk", () => {
  const g = advanceGait({ ...startGait(0, 0, 1), phase: 3.4, speed: 0.4 }, 30, 0, 0.1, walk, { snap: 4 });
  assert.deepEqual([g.phase, g.speed, g.heading], [0, 0, 1]);
});

test("feet meet the drawn ground on every kind of tile", () => {
  // The drawn ground IS the reference: a ray from above onto the meshes the
  // client builds, against the function the figures stand on.
  const ray = new THREE.Raycaster();
  const seen = new Set();
  let onKerb = 0, onPaint = 0, onLawn = 0;
  for (const seed of REFERENCE_SEEDS) {
    const world = makeWorld({ seed }), { size } = world;
    const tiles = Array.from(world.map.cells);
    const districts = { owner: Array.from(world.districtOwner), traits: world.districts.map((d) => d.trait) };
    const surface = createSurface(tiles, size, seed, districts);
    const roads = buildRoads(tiles, size, seed), parks = buildParks(tiles, size, seed, districts);
    const flat = [buildGround(tiles, size, seed),
      ...roads.children.filter((m) => ["pavement", "paint"].includes(m.userData.role)),
      ...(parks?.children.filter((m) => !m.isInstancedMesh) ?? [])];
    flat.forEach((m) => m.updateMatrixWorld(true));
    // A few cells of every kind, and every lawn's neighbour rules with them.
    const byTile = new Map();
    tiles.forEach((t, i) => { if (!byTile.has(t)) byTile.set(t, []); byTile.get(t).push(i); });
    for (const [tile, cells] of byTile) {
      for (let k = 0; k < 90; k++) {
        const i = cells[Math.floor(hash2(seed, k, tile) * cells.length) % cells.length];
        const x = (i % size) + 0.02 + 0.96 * hash2(seed ^ 1, k, tile);
        const z = Math.floor(i / size) + 0.02 + 0.96 * hash2(seed ^ 2, k, tile);
        ray.set(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0));
        const hits = ray.intersectObjects(flat, false);
        assert.ok(hits.length, `no ground under ${x},${z}`);
        near(surfaceHeightAt(surface, x, z), hits[0].point.y, 0.003, `tile ${tile} at ${x.toFixed(3)},${z.toFixed(3)}`);
        seen.add(tile);
        const role = hits[0].object.userData.role;
        if (role === "pavement") onKerb++; else if (role === "paint") onPaint++; else if (role === "park") onLawn++;
      }
    }
  }
  assert.ok(seen.size >= 9, `only tile kinds ${[...seen]} were stood on`);
  assert.ok(onKerb > 20 && onPaint > 5 && onLawn > 0, `kerb ${onKerb}, paint ${onPaint}, lawn ${onLawn}: a surface was never tested`);
});

test("someone on a door cell stands at its street side, and a tap in front of the door is kept", () => {
  const size = 8, tiles = new Uint8Array(size * size).fill(4);
  for (let x = 0; x < size; x++) tiles[3 * size + x] = 1;
  tiles[4 * size + 2] = 5;      // a door south of the street, opening north
  assert.deepEqual(doorFront(tiles, size, 2, 4), { dx: 0, dz: -1 });
  assert.equal(doorFront(tiles, size, 3, 3), null);
  assert.deepEqual(walkOffset({ agents: [operative(2, 4)] }, tiles, size), { dx: 0, dz: -ARRIVE_CLAMP });
  const leaving = { agents: [operative(2, 4, { targetY: at(3) })] };
  assert.deepEqual(walkOffset(leaving, tiles, size, { dx: 0.1, dz: 0.2 }), { dx: 0, dz: -ARRIVE_CLAMP },
    "a tap at the back must not put him inside the premises");
  assert.deepEqual(walkOffset(leaving, tiles, size, { dx: 0.3, dz: -0.2 }), { dx: 0.3, dz: -0.2 },
    "a tap in front of the door is the truth");
});

test("SCENE: he stays at the spot that was tapped once he is there, on every kind of ground", async () => {
  const size = 16, open = new Array(size * size).fill(3);                         // a plaza
  const crossing = new Array(size * size).fill(1);
  const door = new Array(size * size).fill(4);
  for (let x = 0; x < size; x++) door[7 * size + x] = 1;
  door[8 * size + 8] = 5;                                                          // its door looks north
  for (const [name, tiles, hint] of [["plaza", open, { dx: -0.3, dz: 0.25 }], ["crossing", crossing, { dx: 0.3, dz: 0.2 }],
    ["door", door, { dx: 0.3, dz: -0.2 }]]) {
    const stage = await openScene({ tiles, size });
    stage.client.setMoveHint(hint);
    const walk = (y, seconds) => { for (let t = 0; t < seconds; t += 1 / 30) stage.draw(streetView(size, { agents: [operative(8, y, { targetX: at(8), targetY: at(8) })] }), 1 / 30); };
    walk(7, 0.5);                       // one cell is not time enough to get to the spot
    walk(8, 12);
    const { x, z } = stage.people("agent")[0].position;
    assert.ok(Math.hypot(x - 8.5 - hint.dx, z - 8.5 - hint.dz) < 0.02, `${name}: he stands at ${(x - 8.5).toFixed(2)}, ${(z - 8.5).toFixed(2)}`);
  }
});

test("patrols and passers-by keep to one pavement, inside their own cell", () => {
  const size = 8, tiles = new Uint8Array(size * size);
  for (let i = 0; i < size; i++) { tiles[3 * size + i] = 1; tiles[i * size + 5] = 1; }
  assert.deepEqual(pavementOffset(tiles, size, 2, 3, 1), { dx: 0, dz: 0.4 });
  assert.deepEqual(pavementOffset(tiles, size, 2, 3, 2), { dx: 0, dz: -0.4 });
  assert.deepEqual(pavementOffset(tiles, size, 5, 1, 1), { dx: 0.4, dz: 0 });
  assert.deepEqual(pavementOffset(tiles, size, 5, 3, 1), { dx: 0.4, dz: 0.4 }, "a junction keeps the corner");
  assert.deepEqual(pavementOffset(tiles, size, 1, 1, 1), { dx: 0, dz: 0 }, "off the road there is no kerb");
});

test("the hidden test agrees with a ray through the drawn buildings", () => {
  const seed = 4711, world = makeWorld({ seed }), { size } = world, tiles = Array.from(world.map.cells);
  const index = massIndex(blockMassing(tiles, size, seed).instances, size);
  const masses = buildBlocks(tiles, size, seed).children.filter((m) => m.userData.role === "mass");
  masses.forEach((m) => { m.updateMatrixWorld(true); });
  const ray = new THREE.Raycaster();
  const streets = tiles.flatMap((t, i) => (t === 1 ? [i] : []));
  let hidden = 0, open = 0;
  for (let k = 0; k < 160; k++) {
    const i = streets[Math.floor(hash2(seed, k, 9) * streets.length) % streets.length];
    const x = (i % size) + 0.1 + 0.8 * hash2(seed, k, 10), z = Math.floor(i / size) + 0.1 + 0.8 * hash2(seed, k, 11);
    const az = azimuthFor(k % 4);
    ray.set(new THREE.Vector3(x, 0.1, z),
      new THREE.Vector3(Math.sin(az) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(az) * Math.cos(PITCH)));
    // From inside the street no box is entered from within, so front faces do.
    const drawn = ray.intersectObjects(masses, false).length > 0;
    assert.equal(massBefore(index, x, 0.1, z, az, PITCH), drawn, `spot ${x.toFixed(2)},${z.toFixed(2)} view ${k % 4}`);
    drawn ? hidden++ : open++;
  }
  assert.ok(hidden > 30 && open > 30, `hidden ${hidden}, open ${open}: the sample proves nothing`);
});

test("one shoulder behind a corner already counts as hidden", () => {
  const index = massIndex([{ x: 3, y: 3, x0: 3, x1: 4, z0: 3, z1: 4, h: 2 }], 8);
  const az = azimuthFor(0);   // the camera stands to the south-east
  assert.ok(figureBehindMass(index, 2.9, 0, 2.9, 0.18, az, PITCH), "behind the block");
  assert.ok(!figureBehindMass(index, 4.1, 0, 4.1, 0.18, az, PITCH), "in front of it");
  // Beside the line of sight that grazes the corner: his middle is clear of it,
  // his shoulder (0.024 cells out) is not.
  const x = 3.015, z = 1.985;
  assert.ok(!massBefore(index, x + 0, 0.09, z, az, PITCH), "his middle is in the open");
  assert.ok(figureBehindMass(index, x, 0, z, 0.18, az, PITCH), "his shoulder is not");
});

test("the cut-away reaches both kinds of building material", () => {
  const cutaway = createCutaway(tokens.cutaway);
  for (const lib of ["lambert", "basic"]) {
    const material = {};
    cutaway.patch(material);
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib[lib].vertexShader, fragmentShader: THREE.ShaderLib[lib].fragmentShader };
    material.onBeforeCompile(shader);
    assert.match(shader.vertexShader, /vCutPos = /, `${lib}: three.js moved the vertex hook`);
    assert.match(shader.fragmentShader, /discard;/, `${lib}: three.js moved the fragment hook`);
    assert.ok(shader.uniforms.cutRadii, `${lib}: the hole has no size`);
  }
});

// ── In the real scene ──────────────────────────────────────────────────────

const SIZE = 16;
function crossing() {
  const tiles = new Array(SIZE * SIZE).fill(4);
  for (let i = 0; i < SIZE; i++) { tiles[8 * SIZE + i] = 1; tiles[i * SIZE + 8] = 1; }
  return tiles;
}
const nextTo = (cells) => (k) => cells + (k * 12) / 256;    // MOVE, a tick apart

function legs(figure) {
  if (figure.legs) return figure.legs;
  const out = [];
  figure.traverse((o) => { if (/^leg[LR]$/.test(o.name)) out.push(o.rotation.x); });
  return out;
}

const seen = (stage, role) => (role === "civilian" ? stage.crowd() : stage.people(role));

test("SCENE: everybody turns and steps, and stands still when still", async () => {
  const stage = await openScene({ tiles: crossing(), size: SIZE });
  const east = nextTo(3);
  const swing = { agent: 0, rival: 0, patrol: 0, civilian: 0 };
  let view = null;
  for (let k = 0; k < 40; k++) {
    const x = Math.round(east(k) * 256 + 128);
    const cell = Math.floor(x / 256);
    view = streetView(SIZE, {
      tick: k,
      agents: [operative(3, 8, { x, targetX: at(13), facing: 0 })],
      // Facing is wrong on purpose: what turns them is where they go. A patrol's is what he sees with (Q80).
      rivals: [{ id: 5, x, y: at(8), facing: 2, state: 1, detection: 0 }],
      patrols: [{ id: 1, x: cell, y: 8, offX: x - at(cell), offY: 0, facing: 0, alerted: 0 }],
      civilians: [{ id: 1, x: cell, y: 8, offX: x - at(cell), offY: 0, facing: 2, fleeing: 0 }],
    });
    for (let f = 0; f < 6; f++) {
      stage.draw(view);
      for (const role of Object.keys(swing)) {
        const [l, r] = legs(seen(stage, role)[0]);
        swing[role] = Math.max(swing[role], Math.abs(l));
      }
    }
  }
  for (const role of Object.keys(swing)) {
    nearAngle(seen(stage, role)[0].rotation.y, Math.PI / 2, 0.25, `${role} walks east`);
    assert.ok(swing[role] > 0.3, `${role}: the legs never moved (${swing[role]})`);
  }
  for (let f = 0; f < 240; f++) stage.draw({ ...view, agents: [{ ...view.agents[0], targetX: view.agents[0].x }] });
  for (const role of Object.keys(swing)) {
    near(legs(seen(stage, role)[0])[0], 0, 0.02, `${role} stopped in mid-stride`);
  }
});

test("SCENE: figures stand on the drawn ground, not in it", async () => {
  const tiles = crossing();
  const stage = await openScene({ tiles, size: SIZE });
  const surface = createSurface(tiles, SIZE, 4711);
  const view = streetView(SIZE, {
    agents: [operative(4, 8, { y: at(8) + 102, targetY: at(8) + 102 })],
    patrols: [{ id: 1, x: 5, y: 8, offX: 0, offY: 0, facing: 0, alerted: 0 }], civilians: [{ id: 2, x: 6, y: 8, offX: 0, offY: 0, facing: 0, fleeing: 0 }],
  });
  for (let f = 0; f < 60; f++) stage.draw(view);
  for (const role of ["agent", "patrol", "civilian"]) {
    const { position } = seen(stage, role)[0];
    const lift = position.y - surfaceHeightAt(surface, position.x, position.z);
    assert.ok(lift > -0.003 && lift < 0.003 + walk.bob, `${role} stands ${lift} off the ground`);
    assert.ok(position.y > 0.04, `${role} is not on the pavement (${position.y})`);
  }
});

test("SCENE: a swinging foot never goes through the pavement, in any stance", async () => {
  const tiles = crossing(), surface = createSurface(tiles, SIZE, 4711);
  for (const [stance, speed] of [[0, 0.2], [1, 0.47], [2, 0.74]]) {
    const stage = await openScene({ tiles, size: SIZE });
    let lowest = Infinity;
    for (let k = 0; k < 240; k++) {
      const x = Math.round((3.5 + (speed * k) / 60) * 256);
      stage.draw(streetView(SIZE, { agents: [operative(3, 8, { x, targetX: at(13), stance, facing: 0 })] }));
      const figure = stage.people("agent")[0];
      figure.updateMatrixWorld(true);
      // Kerb steps are eased over a few frames; the crossing itself is level.
      const level = surfaceHeightAt(surface, figure.position.x, figure.position.z);
      if (k > 200) lowest = Math.min(lowest, new THREE.Box3().setFromObject(figure).min.y - level);
    }
    assert.ok(lowest > -0.003, `stance ${stance}: a foot is ${-lowest} cells under the ground`);
  }
});

test("SCENE: buildings open for the hidden operative and for nobody else", async () => {
  const tiles = crossing();
  for (let y = 10; y < SIZE; y++) for (let x = 10; x < SIZE; x++) tiles[y * SIZE + x] = 3;
  const stage = await openScene({ tiles, size: SIZE });
  let shader = null;
  stage.scene.traverse((o) => {
    if (o.userData.role !== "mass" || shader) return;
    shader = { uniforms: {}, vertexShader: "", fragmentShader: "" };
    o.material.onBeforeCompile(shader);
  });
  const open = () => shader.uniforms.cutRadii.value.x / tokens.cutaway.clear;
  const settle = (view) => { for (let f = 0; f < 60; f++) stage.draw(view); };
  // The camera looks from the south-east: the south kerb is behind that block.
  settle(streetView(SIZE, { agents: [operative(4, 8, { y: at(8) + 102, targetY: at(8) + 102 })] }));
  near(open(), 1, 0.02, "he is hidden and the wall stayed shut");
  const square = operative(13, 13);     // nothing between him and the camera
  const hiddenOther = streetView(SIZE, { agents: [square], rivals: [{ id: 5, x: at(4), y: at(8) + 102, facing: 0, state: 1, detection: 0 }] });
  settle(hiddenOther);
  near(open(), 0, 0.02, "a hidden rival opened a wall");
  settle(streetView(SIZE, { agents: [operative(4, 8, { y: at(8) + 102, targetY: at(8) + 102 })] }));
  near(open(), 1, 0.02, "the hole does not open again");
  settle(streetView(SIZE));
  near(open(), 0, 0.02, "a city without an operative must be whole");
});

test("SCENE: nobody is drawn, turned or outlined who is not in the view", async () => {
  const stage = await openScene({ tiles: crossing(), size: SIZE });
  const full = streetView(SIZE, {
    agents: [operative(4, 8)], rivals: [{ id: 5, x: at(6), y: at(8), facing: 0, state: 1, detection: 0 }],
    patrols: [{ id: 1, x: 7, y: 8, offX: 0, offY: 0, facing: 0, alerted: 0 }], civilians: [{ id: 2, x: 5, y: 8, offX: 0, offY: 0, facing: 0, fleeing: 0 }],
  });
  const silhouettes = () => {
    let n = 0;
    stage.scene.traverseVisible((o) => { if (o.userData.role === "outline") n++; });
    return n / 3;                     // one for the body, one per leg
  };
  stage.draw(full);
  assert.equal(silhouettes(), 3, "operative, rival and patrol; a passer-by gets none");
  // They leave the view: the same frame loses them, silhouette and all.
  stage.draw(streetView(SIZE, { agents: full.agents }));
  assert.equal(silhouettes(), 1);
  for (const role of ["rival", "patrol", "civilian"]) assert.equal(seen(stage, role).length, 0, role);
});

test("only people whose ring shows through walls are outlined", () => {
  const outlined = Object.entries(manifest.figures).filter(([, e]) => e.outline).map(([k]) => k);
  assert.ok(outlined.includes("agent") && !outlined.includes("civilian"), String(outlined));
});

test("SCENE: the pixel look is off until asked for, and changes no figure", async () => {
  const stage = await openScene({ tiles: crossing(), size: SIZE });
  const { renderer } = stage.client.inspect();
  const drawn = [];
  const render = renderer.render.bind(renderer);
  renderer.render = (scene, camera) => { drawn.push([scene === stage.scene, renderer.getRenderTarget()?.width ?? 0]); render(scene, camera); };
  const view = streetView(SIZE, { agents: [operative(4, 8)] });
  stage.draw(view);
  assert.deepEqual(drawn, [[true, 0]], "the plain picture goes straight to the screen");
  const before = stage.people("agent")[0].position.clone();
  drawn.length = 0;
  stage.client.setPixelLook(true);
  stage.draw(view);
  assert.deepEqual(drawn, [[true, 640 / tokens.pixelPass.pixel], [false, 0]], "drawn small, then shown large");
  assert.ok(stage.people("agent")[0].position.distanceTo(before) < 1e-6);
  drawn.length = 0;
  stage.client.setPixelLook(false);
  stage.draw(view);
  assert.deepEqual(drawn, [[true, 0]], "it cannot be switched off again");
});

test("SCENE: premises stand back in their building, with the door to the street", async () => {
  const tiles = crossing();
  tiles[9 * SIZE + 4] = 5;            // south of the street: the door looks north
  tiles[4 * SIZE + 7] = 5;            // west of the other street: it looks east
  const stage = await openScene({ tiles, size: SIZE });
  stage.draw(streetView(SIZE, {
    agents: [operative(4, 9)],
    buildings: [{ id: 0, kind: 1, cellX: 4, cellY: 9 }, { id: 1, kind: 1, cellX: 7, cellY: 4 }],
  }));
  const [north, east] = stage.people("market");
  assert.ok(north.position.z > 9.5 && east.position.x < 7.5, "a kiosk stands in the open, not in the wall");
  nearAngle(north.rotation.y, Math.PI, 1e-6, "the door that looks north");
  nearAngle(east.rotation.y, Math.PI / 2, 1e-6, "the door that looks east");
  // He waits in front of the counter, never inside it.
  const box = new THREE.Box3().setFromObject(north), me = stage.people("agent")[0].position;
  assert.ok(!box.containsPoint(me.clone().setY(0.1)), "the operative stands inside the kiosk");
});

// The point of a ring that has one: the corner that stands out from it.
function tipOf(mesh) {
  const at = mesh.geometry.attributes.position, edge = mesh.geometry.attributes.color;
  // Its dark edge stands a little further out and is no point of its own.
  const far = (i) => (edge && edge.getX(i) < 0.5 ? 0 : Math.hypot(at.getX(i), at.getY(i)));
  let tip = 0, second = 0;
  for (let i = 1; i < at.count; i++) if (far(i) > far(tip)) tip = i;
  for (let i = 0; i < at.count; i++) if (i !== tip) second = Math.max(second, far(i));
  return mesh.geometry.type === "TorusGeometry" && far(tip) > 1.3 * second ? new THREE.Vector3(at.getX(tip), at.getY(tip), 0) : null;
}
test("SCENE: the ring of a calm patrol has a dark edge all round, point and all, and is one mesh", async () => {
  const stage = await openScene({ tiles: crossing(), size: SIZE });
  stage.draw(streetView(SIZE, { tick: 1, agents: [operative(4, 8)], patrols: [{ id: 1, x: 5, y: 8, offX: 0, offY: 0, facing: 0, alerted: 0, disabled: 0 }] }));
  let ring = null;
  stage.scene.traverseVisible((o) => { if (o.userData.role === "hud" && tipOf(o)) ring = o; });
  const { position: at, color } = ring.geometry.attributes, all = Array.from({ length: at.count }, (_, k) => k), isDark = (k) => color.getX(k) < 0.5;
  // The point: the last three corners of each colour. Behind it the round part.
  const [light, dark] = [false, true].map((edge) => all.filter((k) => isDark(k) === edge));
  const [tip, left, right] = dark.slice(-3).map((k) => [at.getX(k), at.getY(k)]);
  const inside = ([ax, ay], [bx, by], [px, py]) => ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / Math.hypot(bx - ax, by - ay);
  for (const k of light.slice(-3)) for (const [a, b] of [[tip, left], [left, right], [right, tip]]) assert.ok(inside(a, b, [at.getX(k), at.getY(k)]) > 0.02, `corner ${k}`);
  const reach = (list, pick) => pick(...list.slice(0, -3).map((k) => Math.hypot(at.getX(k), at.getY(k))));
  assert.ok(reach(dark, Math.max) > reach(light, Math.max) + 0.03 && reach(dark, Math.min) < reach(light, Math.min) - 0.03);
  assert.ok(ring.material.vertexColors, "the colours of the corners count");
  assert.ok(color.getX(ring.geometry.index.getX(0)) < 0.5, "and the edge is drawn first, or it covers the ring");
});
test("SCENE: a patrol's body and the point on its ring say which way it looks, whichever way that is", async () => {
  const stage = await openScene({ tiles: crossing(), size: SIZE });
  for (const [facing, dx, dz] of [[0, 1, 0], [2, 0, -1], [4, -1, 0], [6, 0, 1]]) {
    const patrol = { id: 1, x: 5, y: 8, offX: 0, offY: 0, facing, alerted: 0, disabled: 0 };
    for (let k = 0; k < 40; k++) stage.draw(streetView(SIZE, { tick: k, agents: [operative(4, 8)], patrols: [patrol] }));
    const body = stage.people("patrol")[0];
    nearAngle(body.rotation.y, Math.atan2(dx, dz), 0.05, `body, facing ${facing}`);
    const beaked = () => { const out = []; stage.scene.traverseVisible((o) => { if (o.userData.role === "hud" && tipOf(o)) out.push(o); }); return out; };
    const [ring, ...more] = beaked();
    assert.equal(more.length, 0);
    ring.updateMatrixWorld(true);
    const out = tipOf(ring).applyMatrix4(ring.matrixWorld).sub(body.position), far = Math.hypot(out.x, out.z);
    near(out.x / far, dx, 0.05, "the point, x"); near(out.z / far, dz, 0.05, "the point, z");
    stage.draw(streetView(SIZE, { tick: 99, agents: [operative(4, 8)], patrols: [{ ...patrol, disabled: 1 }] }));
    assert.equal(beaked().length, 0, "a man who lies there looks nowhere");
  }
});
