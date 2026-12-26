// test/dressing.test.js — what stands about, hangs over and shines (CF-6, S15), the
// air (CF-7), and how it is packed for the card.
//
// The honesty rule: scenery may not stand where people stand, look like something to
// use, or know more than the static city.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { blockMassing, roadFeatures, setTerrainTokens, createSurface, surfaceHeightAt, TRAIT_STYLES } from "../client/js/terrain3d.js";
import { dressingPlan, buildDressing, DISTRICT_PICTURES, PARKED_AT, THING_KINDS } from "../client/js/dressing.js";
import { buildSignData, glyphStrokes, GLYPHS, PICTURES } from "../client/js/signs.js";
import { bakeStill, splitMesh, createPiles, pour } from "../client/js/bake.js";
import { weatherAt, hourAt } from "../client/js/atmosphere.js";
import { createQuality, startLevel } from "../client/js/quality.js";
import { bodyPose, glance } from "../client/js/figure.js";
import { makeWorld } from "./helpers.js";
import { json, openScene, operative, streetView, at } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { terrain, look, walk } = tokens;
setTerrainTokens(terrain);
const cfg = { ...tokens.dressing, styles: terrain.districtStyles, walls: terrain.walls, beacon: terrain.roofDecor.beacon,
  lampWarm: terrain.road.lampWarm, lampCool: terrain.road.lampCool, storey: terrain.facade.storey, paints: tokens.traffic.paints };

const PLANS = [4711, 1000].map((seed) => {
  const world = makeWorld({ seed }), tiles = Array.from(world.map.cells), { size } = world;
  const districts = { owner: Array.from(world.districtOwner), traits: world.districts.map((d) => d.trait) };
  const surface = createSurface(tiles, size, seed, districts), blocks = blockMassing(tiles, size, seed, districts);
  const make = () => dressingPlan({ tiles, size, seed, districts, blocks, roads: roadFeatures(tiles, size, seed, terrain.road),
    groundAt: (x, z) => surfaceHeightAt(surface, x, z) }, cfg);
  return { seed, tiles, size, districts, blocks, make, plan: make() };
});
const cellOf = ({ tiles, size }, t) => tiles[Math.floor(t.z) * size + Math.floor(t.x)];
const offCentre = (t) => Math.max(Math.abs((t.x % 1) - 0.5), Math.abs((t.z % 1) - 0.5));

test("nothing on the ground stands where somebody can stand", () => {
  for (const city of PLANS) {
    const { plan } = city;
    assert.ok(plan.front.length > 200 && plan.kerb.length > 100 && plan.parked.length > 40, "the streets are bare");
    for (const t of plan.front) assert.equal(cellOf(city, t), 4, `${t.kind} stands on ground people walk on`);
    for (const t of plan.kerb) {
      assert.ok([1, 6].includes(cellOf(city, t)));
      assert.ok(offCentre(t) >= 0.3, `${t.kind} inside the ring round a cell's centre`);
    }
    for (const t of plan.parked) {
      assert.equal(cellOf(city, t), 1, "parked off the street");
      const half = 0.0525;               // of a car's width
      assert.ok(Math.abs(offCentre(t) - PARKED_AT) < 1e-6 && PARKED_AT - half >= 0.2, "a parked car reaches into the ring");
    }
  }
});

test("what hangs over a street hangs above everybody, and signs begin above a head", () => {
  for (const { plan } of PLANS) {
    assert.ok(plan.over.length > 10);
    for (const t of plan.over) assert.ok(t.y - 0.09 >= 0.5, `a cable at ${t.y}`);
    for (const s of plan.signs) {
      const low = s.y - (s.kind === "blade" ? s.count * s.cell : s.high ?? s.cell) / 2;
      assert.ok(low >= (s.kind === "blade" ? 0.25 : 0.18), `${s.kind} begins at ${low.toFixed(2)}`);
    }
  }
});

test("each district has things and pictures of its own", () => {
  const all = PLANS.flatMap(({ plan }) => plan.front.concat(plan.roof.filter((t) => t.kind !== "rim"), plan.kerb));
  const kinds = Object.fromEntries(TRAIT_STYLES.map((s) => [s, new Set(all.filter((t) => t.style === s).map((t) => t.kind))]));
  const pictures = Object.values(DISTRICT_PICTURES).flat();
  assert.equal(new Set(pictures).size, pictures.length, "two districts show the same picture");
  for (const p of pictures) assert.ok(PICTURES.includes(p), p);
  for (const style of TRAIT_STYLES) {
    const own = [...kinds[style]].filter((k) => TRAIT_STYLES.every((other) => other === style || !kinds[other].has(k)));
    assert.ok(kinds[style].size >= 6, `${style}: only ${[...kinds[style]]}`);
    assert.ok(own.length >= 1, `${style} has nothing no other district has`);
  }
  for (const { kind } of all) assert.ok(THING_KINDS.includes(kind), `nothing builds a ${kind}`);
});

test("the plan is the same on every machine, and another city's is not", () => {
  const [a, b] = PLANS;
  assert.deepEqual(a.make(), a.plan);
  assert.notDeepEqual(a.plan.front, b.plan.front);
});

test("the plan becomes a few meshes, whatever it holds", () => {
  const [{ plan }] = PLANS;
  const { group, emitters } = buildDressing(plan, cfg, { storey: terrain.facade.storey, uniforms: { glowTick: { value: 0 }, glowNight: { value: 1 } }, look,
    vehicle: () => new THREE.BoxGeometry(0.1, 0.1, 0.3).setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(72).fill(0.2), 3)) });
  assert.ok(group.children.length <= 40, `${group.children.length} meshes`);
  assert.ok(emitters.length > plan.lamps.length, "no sign shines");
  for (const e of emitters) assert.ok(Number.isFinite(e.x + e.y + e.z) && /^#/.test(e.color), JSON.stringify(e));
});

test("the glyphs are strokes on a grid, all different, and the sheet holds them", () => {
  const drawn = Array.from({ length: GLYPHS }, (_, g) => glyphStrokes(g).map((s) => s.map(Math.round).join()).sort().join("|"));
  assert.equal(new Set(drawn).size, GLYPHS, "two glyphs are the same");
  const data = buildSignData();
  let lit = 0;
  for (let i = 0; i < data.length; i += 4) lit += data[i] > 128;
  assert.ok(lit / (data.length / 4) > 0.15 && lit / (data.length / 4) < 0.6);
});

// ── Packing ────────────────────────────────────────────────────────────────

test("what stands still is poured into few meshes, triangle for triangle and in its colours", () => {
  const group = new THREE.Group(), box = new THREE.BoxGeometry(0.2, 0.2, 0.2), m = new THREE.Matrix4();
  const many = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ color: new THREE.Color(0.2, 0.4, 0.6) }), 40);
  for (let i = 0; i < 40; i++) many.setMatrixAt(i, m.makeTranslation(i, 0, 3));
  const moving = new THREE.InstancedMesh(box.clone(), new THREE.MeshLambertMaterial(), 2);
  moving.userData.live = true;
  group.add(many, moving);
  bakeStill(group, () => new THREE.MeshLambertMaterial({ vertexColors: true }), 16);
  const baked = group.children.filter((o) => o !== moving);
  assert.ok(group.children.includes(moving), "what moves was baked too");
  assert.equal(baked.length, 3, "forty cells are three chunks");
  assert.equal(baked.reduce((n, o) => n + o.geometry.index.count, 0), 40 * box.index.count);
  const { color, normal } = baked[0].geometry.attributes;
  assert.ok(Math.abs(color.getX(0) - 0.2) < 0.003 && Math.abs(color.getZ(0) - 0.6) < 0.003);
  // Three bytes to a corner cost a frame ten times what four do: the driver copies them.
  for (const a of [color, normal]) assert.equal((a.itemSize * a.array.BYTES_PER_ELEMENT) % 4, 0, "corners that start between words");
});

test("a mesh cut into chunks keeps every triangle, and a wall stays with its house", () => {
  const piles = createPiles(1000);
  for (let i = 0; i < 32; i++) pour(piles, new THREE.BoxGeometry(1, 1, 1), new THREE.Matrix4().makeTranslation(i + 0.5, 0.5, 0.5), new THREE.Color(1, 1, 1));
  const [geometry] = piles.geometries(), whole = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()), group = new THREE.Group();
  const count = geometry.index.count;
  group.add(whole);
  const parts = splitMesh(whole, 16);
  assert.equal(parts.length, 2);
  assert.equal(parts.reduce((n, p) => n + p.geometry.index.count, 0), count);
});

// ── Hour, weather, quality, bodies ─────────────────────────────────────────

test("it rains a fifth of the time, the same rain for everybody, and it comes and goes softly", () => {
  const w = look.weather;
  let wetTicks = 0, last = weatherAt(0, 7, w);
  for (let t = 0; t < w.everyTicks * 10; t += 5) {
    const now = weatherAt(t, 7, w);
    assert.deepEqual(now, weatherAt(t, 7, w));
    assert.ok(Math.abs(now.rain - last.rain) < 0.1 && Math.abs(now.wet - last.wet) < 0.1, `the weather jumps at tick ${t}`);
    assert.ok(now.rain >= 0 && now.rain <= 1 && now.wet >= 0 && now.wet <= 1);
    if (now.rain > 0.5) wetTicks += 5;
    last = now;
  }
  const share = wetTicks / (w.everyTicks * 10);
  assert.ok(share > 0.15 && share < 0.22, `${(100 * share).toFixed(0)}% rain`);
  assert.notDeepEqual([1, 2, 3, 4].map((k) => weatherAt(k * 2900, 7, w)), [1, 2, 3, 4].map((k) => weatherAt(k * 2900, 8, w)), "every city has the same weather");
});

test("the night is dark from its first tick to nearly its last, and dusk runs up to it", () => {
  const hour = (night, phaseMille) => hourAt({ night, phaseMille }, look.dusk);
  assert.equal(hour(1, 0).dark, 1);
  assert.equal(hour(1, 800).dark, 1);
  assert.equal(hour(0, 500).dark, 0);
  assert.ok(hour(0, 999).dark > 0.98, "the light jumps when the night begins");
  assert.ok(Math.abs(hour(1, 1000).dark - hour(0, 0).dark) < 0.01, "the light jumps when the day begins");
  assert.ok(hour(0, 955).dusk > 0.9 && hour(1, 500).dusk === 0 && hour(0, 500).dusk === 0);
  assert.deepEqual([hourAt({ night: 1 }, look.dusk).dark, hourAt({ night: 0 }, look.dusk).dark], [1, 0], "a view that names no phase");
});

test("a slow machine is given less to draw, a fast one keeps it, and the look does not swing", () => {
  const run = (q, ms, seconds) => { let changes = 0; for (let t = 0; t < seconds; t += ms / 1000) if (q.frame(ms / 1000)) changes++; return changes; };
  assert.equal(startLevel(), 2);
  assert.equal(startLevel({ coarse: true }), 1);
  const fast = createQuality(2);
  assert.equal(run(fast, 16.7, 60), 0);
  const slow = createQuality(2);
  run(slow, 45, 20);
  assert.equal(slow.name, "low");
  // Fast at the lower level, slow at the higher one: it tries again once and stays down.
  const between = createQuality(2);
  let changes = 0;
  for (let i = 0; i < 200; i++) changes += run(between, between.level === 2 ? 40 : 16, 2);
  assert.equal(between.level, 1);
  assert.ok(changes <= 3, `the look changed ${changes} times`);
  const one = createQuality(2);
  run(one, 16, 4); one.frame(0.2); run(one, 16, 4);
  assert.equal(one.level, 2, "one hiccup is not a slow machine");
  const fixed = createQuality(2);
  fixed.fix("low");
  run(fixed, 16, 60);
  assert.equal(fixed.name, "low", "a level that was asked for does not wander");
});

test("bodies: a sneak is lower and quieter than a run, and a head that means something stays put", () => {
  const pose = (more) => bodyPose({ going: 1, crouch: 0, hurry: 0, swing: 0.5, phase: 0.5, fall: 0, time: 3, seed: 5, cfg: walk, still: false, ...more });
  assert.ok(pose({ crouch: 1 }).lean > pose({ hurry: 1 }).lean && pose({ hurry: 1 }).lean > pose({}).lean);
  assert.ok(Math.abs(pose({ hurry: 1 }).arm) > Math.abs(pose({ crouch: 1 }).arm) * 2, "a sneaking man swings his arms like a runner");
  let turned = 0;
  for (let t = 0; t < 60; t += 0.1) {
    turned = Math.max(turned, Math.abs(pose({ going: 0, time: t }).look));
    assert.equal(pose({ going: 0, time: t, looks: false }).look, 0, "a guard's head left his facing");
    assert.equal(pose({ going: 0, time: t, armed: true }).look, 0);
    const still = pose({ going: 0, swing: 0, time: t, still: true });
    assert.ok(still.sway === 0 && still.breathe === 0 && still.look === 0, "reduced motion, and he fidgets");
  }
  assert.ok(turned > 0.3, "nobody ever looks round");
  assert.equal(glance(12, 4), glance(12, 4));
});

// ── In the real scene ──────────────────────────────────────────────────────

const SIZE = 16;
const street = (trait = 2) => {
  const tiles = new Array(SIZE * SIZE).fill(4);
  for (let x = 0; x < SIZE; x++) tiles[8 * SIZE + x] = 1;
  tiles[9 * SIZE + 4] = 5;
  return { tiles, size: SIZE, districts: { owner: new Array(SIZE * SIZE).fill(0), traits: [trait] } };
};
const rival = (more = {}) => ({ id: 5, x: at(5), y: at(8), facing: 0, state: 1, detection: 0, ...more });

test("SCENE: FOG — a door opens for the player's own people and stays shut for anybody else", async () => {
  const stage = await openScene(street());
  const leaf = (view) => {
    for (let i = 0; i < 60; i++) stage.draw(streetView(SIZE, { buildings: [{ id: 0, kind: 1, cellX: 4, cellY: 9 }], ...view }));
    return stage.people("market")[0].getObjectByName("leafR").position.x;
  };
  const shut = leaf({ agents: [operative(12, 8)] });
  const own = leaf({ agents: [operative(4, 9)] });
  assert.ok(own > shut + 0.08, "his own door does not open");
  const other = leaf({ agents: [operative(12, 8)], rivals: [rival({ x: at(4), y: at(9) })] });
  assert.ok(Math.abs(other - shut) < 1e-3, "a door told that a rival stands there");
});

// Everything that shines, by what it was given this frame.
function shining(stage) {
  let n = 0;
  stage.scene.traverseVisible((o) => { if (o.userData.role === "glow" && o.geometry.attributes.sprite_at) n += o.geometry.instanceCount; });
  return n;
}

test("SCENE: FOG — a flourish only where the player saw it end, beside one of his own", async () => {
  const quiet = async (own) => {
    const stage = await openScene(street()), down = rival({ state: 2 });
    for (let i = 0; i < 30; i++) stage.draw(streetView(SIZE, { agents: [own], rivals: [down] }));
    const before = shining(stage);
    stage.draw(streetView(SIZE, { agents: [own] }));
    stage.draw(streetView(SIZE, { agents: [own] }));
    return shining(stage) - before;
  };
  assert.ok(await quiet(operative(5, 8, { x: at(5) + 90 })) > 0, "taken beside him, and nothing is seen");
  assert.ok(await quiet(operative(13, 8)) <= 0, "light where somebody left the view by himself");
});

test("SCENE: stunned means arcs, and they end with it", async () => {
  const stage = await openScene(street());
  const count = (patrols) => { for (let i = 0; i < 12; i++) stage.draw(streetView(SIZE, { agents: [operative(12, 8)], patrols })); return shining(stage); };
  const none = count([]), stunned = count([{ id: 1, x: 11, y: 8, alerted: 0, disabled: 1 }]), after = count([{ id: 1, x: 11, y: 8, alerted: 0, disabled: 0 }]);
  assert.ok(stunned > none, "no arcs");
  assert.equal(after, none);
});

test("SCENE: umbrellas go up in the rain, one at most for each passer-by who is drawn", async () => {
  const stage = await openScene(street());
  const people = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, x: i + 2, y: 8, facing: 0, fleeing: i === 0 ? 1 : 0 }));
  const up = (rain, civilians) => {
    stage.client.stage({ rain });
    stage.draw(streetView(SIZE, { agents: [operative(12, 8)], civilians }));
    return stage.people("umbrella").length;
  };
  assert.equal(up(0, people), 0);
  const open = up(1, people);
  assert.ok(open > 2 && open < people.length, `${open} umbrellas for ${people.length} people`);
  assert.equal(up(1, []), 0);
});

test("SCENE: at the lowest level the streets still have cars, lamps and signs, and the rain can be switched off", async () => {
  const stage = await openScene(street());
  const { city } = stage.client.inspect();
  stage.client.setQuality("low");
  stage.client.stage({ rain: 1 });
  stage.draw(streetView(SIZE, { agents: [operative(8, 8)] }));
  assert.equal(stage.client.quality(), "low");
  assert.equal(city.glow.parts.halo.visible, false);
  assert.ok(city.air.rain.visible && city.air.rain.geometry.instanceCount < look.rain.streaks / 2);
  let signs = 0;
  stage.scene.traverseVisible((o) => { if (o.userData.role === "sign") signs++; });
  assert.ok(signs > 0);
  stage.client.setRain(false);
  stage.draw(streetView(SIZE, { agents: [operative(8, 8)] }));
  assert.equal(city.air.rain.visible, false);
  stage.client.setQuality("high"); stage.client.setRain(true);
  stage.draw(streetView(SIZE, { agents: [operative(8, 8)] }));
  assert.ok(city.air.rain.geometry.instanceCount === look.rain.streaks && city.glow.parts.halo.visible);
});

test("SCENE: nothing on the ground, on a wall or in the air covers the operative", async () => {
  // Every material that can stand between him and the camera has the hole in it, open
  // wherever he is. What has not is named here, with the reason.
  const stage = await openScene(street(0));
  for (let i = 0; i < 30; i++) stage.draw(streetView(SIZE, { agents: [operative(8, 8)] }));
  const FREE = new Set(["ground", "pavement", "frontage", "paint", "shade"]);      // flat on the ground
  const checked = new Set();
  stage.client.inspect().city.group.traverse((o) => {
    if (!o.isMesh || checked.has(o.material) || FREE.has(o.userData.role)) return;
    if (o.material.blending === THREE.AdditiveBlending) return;                    // light adds, it hides nothing
    if (o.userData.role === "glow" && !o.userData.plumes) return;                  // drops, litter, shade of cars: thin
    if (o.material.transparent && o.userData.live && !o.userData.role) return;     // cones and pools of the lamps
    checked.add(o.material);
    if (o.userData.role === undefined || o.userData.role === "train") return;      // lamp heads, half a cell up; the train, three quarters
    const lib = o.material.isMeshBasicMaterial ? "basic" : "lambert";
    const shader = { ...THREE.ShaderLib[lib], uniforms: {} };
    o.material.onBeforeCompile(shader);
    assert.match(shader.fragmentShader, /cutShare/, `${o.userData.role} is never opened`);
  });
  assert.ok(checked.size >= 4, `${checked.size} materials looked at`);
});

test("SCENE: on a tall phone the rain falls over the whole picture", async () => {
  const stage = await openScene({ ...street(), width: 390, height: 844 });
  stage.client.stage({ rain: 1 });
  stage.draw(streetView(SIZE, { agents: [operative(8, 8)] }));
  const { city, camera } = stage.client.inspect();
  // The furthest ground in the picture along either axis, against half the box of drops.
  const far = (camera.top / Math.SQRT1_2) * Math.SQRT1_2 + camera.right * Math.SQRT1_2;
  const reach = (city.air.uniforms.airSpan.value * 1.45) / 2;
  assert.ok(reach >= far * 0.95, `drops reach ${reach.toFixed(1)} cells, the picture ${far.toFixed(1)}`);
});
