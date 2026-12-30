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
import { hidesStreet, ROOF_SIGNS } from "../client/js/signage.js";
import { createLoudness } from "../client/js/loudness.js";
import { massBefore, massIndex } from "../client/js/cutaway.js";
import { azimuthFor } from "../client/js/scene.js";
import { bakeStill, splitMesh, createPiles, pour } from "../client/js/bake.js";
import { weatherAt, hourAt } from "../client/js/atmosphere.js";
import { createQuality, startLevel } from "../client/js/quality.js";
import { bodyPose, glance } from "../client/js/figure.js";
import { buildView } from "../engine/view.js";
import { makeWorld, placeAgent } from "./helpers.js";
import { json, openScene, operative, streetView, at } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { terrain, look, walk } = tokens;
setTerrainTokens(terrain);
const cfg = { ...tokens.dressing, styles: terrain.districtStyles, walls: terrain.walls, beacon: terrain.roofDecor.beacon,
  lampWarm: terrain.road.lampWarm, lampCool: terrain.road.lampCool, storey: terrain.facade.storey, paints: tokens.traffic.paints };

const PLANS = [4711, 1000].map((seed) => {
  const world = makeWorld({ seed }), tiles = Array.from(world.map.cells), { size } = world;
  const districts = { owner: Array.from(world.districtOwner), traits: world.districts.map((d) => d.trait) };
  const surface = createSurface(tiles, size, seed, districts), blocks = blockMassing(tiles, size, seed, districts);
  const make = (more = {}) => dressingPlan({ tiles, size, seed, districts, blocks, roads: roadFeatures(tiles, size, seed, terrain.road),
    groundAt: (x, z) => surfaceHeightAt(surface, x, z) }, { ...cfg, loudness: { ...cfg.loudness, ...more } });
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
      const tall = { blade: s.count * s.cell, pylon: s.count * s.cell, tube: 0.014, gate: 0.016, trim: 0.016, post: s.long, mark: 0 }[s.kind] ?? s.high ?? s.cell;
      const low = s.y - tall / 2;
      assert.ok(Number.isFinite(low), `${s.kind} hangs nowhere`);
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

// ── Signage (D84) ──────────────────────────────────────────────────────────

const VIEWS4 = [0, 1, 2, 3].map(azimuthFor), onRoofs = (plan) => plan.signs.filter((s) => ROOF_SIGNS.includes(s.kind));
const traitAt = ({ districts, size }, x, y) => TRAIT_STYLES[districts.traits[districts.owner[y * size + x]]];

test("a sign on a roof covers nobody in the street whom its house does not cover already", () => {
  for (const { plan, tiles, size, blocks } of PLANS) {
    const index = massIndex(blocks.instances, size), signs = onRoofs(plan);
    assert.ok(signs.length >= 15, `${signs.length} roof signs`);
    for (const s of signs) {
      const tall = s.kind === "pylon" ? s.count * s.cell : s.high ?? s.cell, half = (s.kind === "pylon" ? s.cell : s.wide ?? s.count * s.cell) / 2;
      const ends = s.kind === "pylon" ? [[half, half], [half, -half], [-half, half], [-half, -half]] : [-1, 0, 1].map((k) => [s.nz * half * k, s.nx * half * k]);
      for (const azimuth of VIEWS4) for (const [ex, ez] of ends) for (let y = s.y - tall / 2; y <= s.y + tall / 2 + 1e-9; y += tall / 6) for (const up of [0.02, 0.16]) {
        const x = s.x + ex - Math.sin(azimuth) * (y - up), z = s.z + ez - Math.cos(azimuth) * (y - up), t = tiles[Math.floor(z) * size + Math.floor(x)];
        if (x < 0 || z < 0 || x >= size || z >= size || t === 4) continue;
        assert.ok(massBefore(index, x, up, z, azimuth, Math.PI / 4), `a ${s.kind} at ${s.x.toFixed(1)},${s.z.toFixed(1)} hides the street`);
      }
    }
  }
  // And the rule can say no: a tower of the same height beside the kerb.
  const street = (x, y) => (y === 5 ? 1 : 4), index = massIndex([{ x: 5, y: 6, x0: 5, x1: 6, z0: 6.2, z1: 7, h: 0.9 }], 12);
  assert.ok(hidesStreet(index, street, { x: 5.5, z: 6.3, half: 0.1, low: 0.9, high: 1.6 }));
});

// The sign faces of one sign, each with the way it looks.
function facesOf(sign) {
  const empty = { roof: [], front: [], kerb: [], wall: [], road: [], parked: [], over: [], studs: [], air: [], vents: [], lamps: [], signs: [sign] };
  const { group, emitters } = buildDressing(empty, cfg, { storey: terrain.facade.storey, uniforms: { glowTick: { value: 0 }, glowNight: { value: 1 } }, look, vehicle: null });
  const out = [], [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
  group.traverse((o) => {
    if (o.userData.role !== "sign") return;
    const { position } = o.geometry.attributes, { index } = o.geometry;
    for (let i = 0; i < index.count; i += 6) {
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(position, index.getX(i + k)));
      out.push(b.sub(a).cross(c.sub(a)).normalize().clone());
    }
  });
  return { faces: out, emitters };
}
test("a roof sign and a tube round a roof can be read from each of the four views", () => {
  const signs = PLANS.flatMap(({ plan }) => plan.signs);
  for (const kind of [...ROOF_SIGNS, "tube", "mark"]) {
    const sign = signs.find((s) => s.kind === kind && (kind !== "tube" || s.roof));
    assert.ok(sign, `no ${kind} in two cities`);
    const { faces } = facesOf(sign);
    VIEWS4.forEach((azimuth, quarter) => {
      const camera = new THREE.Vector3(Math.sin(azimuth), 1, Math.cos(azimuth)).normalize();
      assert.ok(faces.some((n) => n.dot(camera) > 0.45), `view ${quarter} sees the back of a ${kind}`);
      if (kind === "pylon") assert.equal(new Set(faces.filter((n) => n.dot(camera) > 0.45).map((n) => n.toArray().map(Math.round).join())).size, 2, "a tower has writing on every side");
    });
  }
});

test("what stands on a roof lights that roof, at its height and not beyond its edge", () => {
  for (const { plan, blocks, size } of PLANS) {
    const base = new Map(blocks.instances.filter((b) => !b.sub).map((b) => [b.y * size + b.x, b]));
    for (const s of onRoofs(plan)) {
      const b = base.get(Math.floor(s.z) * size + Math.floor(s.x)), [pool, ...more] = facesOf(s).emitters.filter((e) => e.pool);
      assert.ok(pool && !more.length);
      assert.ok(Math.abs(pool.floor - b.h) < 0.01, "its light hangs in the air");
      assert.ok(pool.x - pool.pool[0] >= b.x0 - 1e-6 && pool.x + pool.pool[0] <= b.x1 + 1e-6 && pool.z - pool.pool[1] >= b.z0 - 1e-6 && pool.z + pool.pool[1] <= b.z1 + 1e-6);
    }
  }
});

test("a house on a corner has its sign in both streets, the same one", () => {
  let corners = 0;
  for (const { plan, tiles, size, blocks } of PLANS) {
    const road = (x, y) => [1, 6].includes(tiles[y * size + x]);
    for (const d of blocks.decor.filter((o) => o.kind === "neon")) {
      const streets = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => road(d.x + dx, d.y + dy));
      if (streets.length < 2) continue;
      const hung = plan.signs.filter((s) => ["blade", "banner"].includes(s.kind) && Math.floor(s.x - s.nx * 0.2) === d.x && Math.floor(s.z - s.nz * 0.2) === d.y);
      if (!hung.length) continue;                    // too low a house for a sign
      corners++;
      const house = blocks.instances.find((b) => !b.sub && b.x === d.x && b.y === d.y);
      for (const s of hung.filter((o) => o.kind === "banner")) {
        const [mid, from, to] = s.nx ? [s.z, house.z0, house.z1] : [s.x, house.x0, house.x1], half = (s.count * s.cell) / 2;
        assert.ok(mid - half >= from - 0.01 && mid + half <= to + 0.01, "two boards run into each other round the corner");
      }
      for (const [dx, dy] of streets) assert.ok(hung.some((s) => s.nx === dx && s.nz === dy), `${d.x},${d.y}: nothing toward ${dx},${dy}`);
      assert.equal(new Set(hung.map((s) => [s.hex, s.picture, s.v].join())).size, 1);
    }
  }
  assert.ok(corners > 20, `${corners} corners`);
});

test("a tube along a ledge ends where a board hangs over it", () => {
  let tubes = 0;
  for (const { plan } of PLANS) {
    const cell = (s) => [Math.floor(s.x - s.nx * 0.1), Math.floor(s.z - s.nz * 0.1), s.nx, s.nz].join();
    const boards = new Map(plan.signs.filter((s) => ["banner", "screen"].includes(s.kind)).map((s) => [cell(s), s]));
    for (const t of plan.signs.filter((s) => s.kind === "tube" && !s.roof)) {
      const board = boards.get(cell(t));
      tubes++;
      assert.ok(!board || Math.abs(board.y - t.y) > (board.high ?? board.cell) / 2, "a tube through the writing");
    }
  }
  assert.ok(tubes > 40, `${tubes} tubes on ledges`);
});

test("a tube never gets thinner than two pixels and a bit, on a phone too, and stays where it is", async () => {
  // One along x and one along z: the two long sides move apart, and nothing else moves.
  for (const [nx, nz] of [[0, 1], [1, 0]]) {
    const sign = { kind: "tube", x: 5, y: 1, z: 5, nx, nz, long: 0.6, hex: "#FF3FA4", v: 0, mode: "steady", style: "commercial" };
    const { group } = buildDressing({ roof: [], front: [], kerb: [], wall: [], road: [], parked: [], over: [], studs: [], air: [], vents: [], lamps: [], signs: [sign] }, cfg,
      { storey: terrain.facade.storey, uniforms: { glowTick: { value: 0 }, glowNight: { value: 1 } }, look, vehicle: null });
    const all = [];
    group.traverse((o) => {
      if (o.userData.role !== "sign") return;
      const { position, pulse } = o.geometry.attributes;
      for (let i = 0; i < position.count; i++) if (pulse.getW(i)) all.push({ side: nx ? position.getX(i) - 5 : position.getZ(i) - 5, way: pulse.getW(i) });
      const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader };
      o.material.onBeforeCompile(shader);
      assert.match(shader.vertexShader, /if \(pulse\.w != 0\.0\)[\s\S]*glowPixel[\s\S]*transformed\.x \+= more; else transformed\.z \+= more/);
      assert.ok(shader.uniforms.glowPixel);
    });
    assert.equal(all.length, 4);
    for (const { side, way } of all) assert.ok(Math.abs(way) === (nx ? 1 : 2) && Math.sign(way) === Math.sign(side), `${side} moves ${way}`);
  }
  assert.ok(look.signs.thinnest >= 2, "a line of one pixel shimmers");
  // Thickness counts in dots of the canvas, not in pixels of the page.
  (globalThis.window ??= {}).devicePixelRatio = 2;
  try {
    const stage = await openScene({ tiles: PLANS[0].tiles, size: PLANS[0].size, seed: 4711, districts: PLANS[0].districts, width: 390, height: 844 });
    stage.client.setQuality("high");
    stage.draw(streetView(PLANS[0].size, { agents: [operative(20, 20)] }));
    let dot = null;
    stage.scene.traverse((o) => {
      if (o.userData.role !== "sign" || !o.geometry.attributes.pulse) return;
      const shader = { uniforms: {}, vertexShader: "", fragmentShader: "" };
      o.material.onBeforeCompile(shader);
      dot = shader.uniforms.glowPixel.value;
    });
    assert.ok(Math.abs(dot - stage.client.inspect().shownCells / 780) < 1e-6, `${dot}`);
  } finally { globalThis.window.devicePixelRatio = 1; }
});

test("only shops write in light all over their roofs; near a border a district falls silent, and no two signs crowd", () => {
  const share = {};
  for (const city of PLANS) {
    const { plan, size, blocks } = city, seen = new Set();
    for (const s of onRoofs(plan)) {
      const x = Math.floor(s.x), y = Math.floor(s.z), own = traitAt(city, x, y);
      (share[own] ??= [0, 0])[0]++;
      for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
        assert.ok(!seen.has((y + dy) * size + x + dx), "two roof signs side by side");
        if (x + dx >= 0 && y + dy >= 0 && x + dx < size && y + dy < size) assert.equal(traitAt(city, x + dx, y + dy), own, "a roof sign at the border of a district");
      }
      seen.add(y * size + x);
    }
    for (const b of blocks.instances) if (!b.sub) (share[b.style] ??= [0, 0])[1]++;
  }
  const of = (style) => share[style][0] / share[style][1];
  for (const style of TRAIT_STYLES) if (style !== "commercial") assert.ok(of(style) < of("commercial") / 3, `${style} ${of(style).toFixed(3)}, commercial ${of("commercial").toFixed(3)}`);
  assert.equal(share.government[0] + share.residential[0], 0);
});

// ── How loud one view may be (D85/Q142; the limits are D97's) ────────────────────────────────────

// The same city with nothing taken out and nothing added.
const unruled = (city) => city.make({ most: Infinity, quiet: -1 });
// Under a limit that every city runs into: hardly a view of these two comes near the real one.
const TIGHT = 2.2, tight = (city) => city.make({ most: TIGHT });
function loudnessOf({ tiles, size, blocks }, plan) {
  const road = (x, y) => x >= 0 && y >= 0 && x < size && y < size && [1, 6].includes(tiles[y * size + x]);
  const loud = createLoudness({ road, size, index: massIndex(blocks.instances, size) }, cfg.loudness);
  loud.add(loud.weigh(plan.signs));
  return loud;
}
const insideOf = (city, style, { held, where }) => held.filter((_, i) => {
  const x = Math.floor(where[i].x), y = Math.floor(where[i].z);
  return [-3, 0, 3].every((dx) => [-3, 0, 3].every((dy) => x + dx >= 0 && y + dy >= 0 && x + dx < city.size && y + dy < city.size && traitAt(city, x + dx, y + dy) === style));
});
const meanOf = (list) => list.reduce((a, b) => a + b, 0) / list.length;

test("the weights say what the pictures say: strong colour of signs, counted by dbg_feel.mjs (WEIGH) in the light of NV-3, before the rule", () => {
  // [seed, x, z, view, percent of the picture that was counted]: for each kind and each colour of sign the view it has most to itself, and the loudest.
  const COUNTED = [[1000, 7.1, 11.5, 2, 0.5], [4711, 24.5, 14.5, 0, 0.43], [4711, 20.9, 20.5, 1, 2.07], [1000, 17.9, 12.5, 0, 1.47], [4711, 42.5, 28.5, 0, 1.19], [1000, 23.5, 7.5, 0, 0.91], [4711, 40.5, 24.5, 2, 1.06],
    [1000, 18.5, 24.1, 2, 1.33], [4711, 42.1, 54.5, 1, 0.53], [1000, 9.5, 24.9, 2, 0.31], [1000, 31.5, 7.1, 0, 1.17], [1000, 3.5, 31.5, 2, 0.17], [1000, 19.5, 7.9, 1, 3.89]];
  const loud = new Map(PLANS.map((city) => [city.seed, loudnessOf(city, unruled(city))]));
  for (const [seed, x, z, view, counted] of COUNTED) {
    const { held, where } = loud.get(seed), at = where.findIndex((p) => p.view === view && Math.abs(p.x - x) < 0.02 && Math.abs(p.z - z) < 0.02);
    assert.ok(at >= 0, `nobody stands at ${x},${z}`);
    assert.ok(Math.abs(held[at] - counted) < 0.4, `${seed} ${x},${z} view ${view}: ${held[at].toFixed(2)}, counted ${counted}`);
  }
});

test("no view holds more strong colour than it may, in no street, in none of the four; the average stays in its band", () => {
  assert.ok(cfg.loudness.most <= 4.2, "the estimate runs up to 0.9 low, and the limit is 5 (D97)");
  for (const city of PLANS) {
    const before = loudnessOf(city, unruled(city)), after = loudnessOf(city, city.plan), under = loudnessOf(city, tight(city));
    assert.ok(Math.max(...before.held) > TIGHT + 1, "this city had no loud corner to begin with");
    assert.ok(Math.max(...under.held) <= TIGHT + 1e-6, `${Math.max(...under.held)} under a limit of ${TIGHT}`);
    after.held.forEach((h, i) => assert.ok(h <= cfg.loudness.most + 1e-6, `${JSON.stringify(after.where[i])}: ${h.toFixed(2)}%`));
    for (const view of [0, 1, 2, 3]) assert.ok(after.where.some((w) => w.view === view));
    const [was, now] = [before, after].map((l) => insideOf(city, "commercial", l).sort((a, b) => a - b)), tenth = Math.floor(now.length / 10);
    assert.ok(now.length > 300);
    assert.ok(meanOf(now) >= 1 && meanOf(now) <= 1.8, `${city.seed}: ${meanOf(now).toFixed(2)}% on average`);
    // The quiet views do not pay for the loud ones.
    assert.ok(meanOf(now.slice(0, tenth)) >= meanOf(was.slice(0, tenth)), `${city.seed}: the quietest tenth ${meanOf(was.slice(0, tenth)).toFixed(2)} -> ${meanOf(now.slice(0, tenth)).toFixed(2)}`);
  }
});

test("what is too loud goes whole, and what is added stays out of the next district's pictures", () => {
  const name = (s) => [s.kind, s.x, s.y, s.z, s.nx, s.nz].join();
  for (const city of PLANS) {
    const all = unruled(city).signs, plan = tight(city), kept = new Set(plan.signs.map(name)), known = new Set(all.concat(all.flatMap((s) => s.instead?.flat() ?? [])).map(name)), pieces = new Map();
    // A tube's `v` is its house's: whatever the pieces are called, no house keeps half its tubes.
    for (const s of all) if (s.kind === "tube") pieces.set(`house ${s.v}`, [...(pieces.get(`house ${s.v}`) ?? []), kept.has(name(s))]);
    for (const s of all) if (s.piece) pieces.set(s.piece, [...(pieces.get(s.piece) ?? []), kept.has(name(s))]);
    for (const [piece, list] of pieces) assert.equal(new Set(list).size, 1, `half of ${piece} is left`);
    assert.ok([...pieces.values()].some(([k]) => !k), "nothing went");
    for (const s of all) if (!s.piece) assert.ok(kept.has(name(s)), `a ${s.kind} is no loud sign`);
    const added = plan.signs.filter((s) => !known.has(name(s)));
    assert.ok(added.length > 5, `${added.length} added`);
    for (const s of added) {
      const x = Math.floor(s.x - s.nx * 0.1), y = Math.floor(s.z - s.nz * 0.1);
      for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) {
        if (x + dx < 0 || y + dy < 0 || x + dx >= city.size || y + dy >= city.size) continue;
        assert.equal(traitAt(city, x + dx, y + dy), "commercial", `a ${s.kind} at ${x},${y} added three cells from another district`);
      }
    }
  }
});

test("the plan is the same on every machine, and another city's is not", () => {
  const [a, b] = PLANS;
  assert.deepEqual(a.make(), a.plan);
  assert.notDeepEqual(a.plan.front, b.plan.front);
});

test("SCENE: the fullest view there is, in the port on a small window, keeps to 120 draw calls", async () => {
  const state = makeWorld({ seed: 1000 }), { size } = state, tiles = Array.from(state.map.cells);
  const stage = await openScene({ tiles, size, seed: 1000, districts: { owner: Array.from(state.districtOwner), traits: state.districts.map((d) => d.trait) } });
  const a = placeAgent(state, { cellX: 7, cellY: 24 }), { renderer } = stage.client.inspect();
  Object.assign(a, { insideAreaId: -1, insideBuildingId: -1 });
  const view = { ...buildView(state, 0, state.rules.detection), night: true };
  assert.ok(view.patrols.length + view.civilians.length >= 3, "nobody is about");
  for (let quarter = 0; quarter < 4; quarter++) {
    for (let i = 0; i < 8; i++) stage.draw(view, 0.5);
    // A browser draws up to three more than this stand-in does.
    assert.ok(renderer.info.render.calls > 60 && renderer.info.render.calls <= 117, `view ${quarter}: ${renderer.info.render.calls}`);
    stage.client.rotateBy(1);
  }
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
  const people = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, x: 11 + (i % 3), y: 8, facing: 0, fleeing: i === 0 ? 1 : 0 }));
  const up = (rain, civilians) => {
    stage.client.stage({ rain });
    stage.draw(streetView(SIZE, { agents: [operative(12, 8)], civilians }));
    let n = 0;
    stage.scene.traverseVisible((o) => { if (o.userData.role === "umbrella") n += o.count; });
    return n;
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

test("SCENE: signs stand still under reduced motion and on a slow machine, which also leaves out the light of roofs first", async () => {
  const state = async (level, reduced) => {
    globalThis.matchMedia = (q) => ({ matches: reduced && q.includes("reduced-motion") });
    try {
      const stage = await openScene(street());
      stage.client.setQuality(level);
      stage.draw(streetView(SIZE, { agents: [operative(8, 8)] }));
      const { city } = stage.client.inspect(), stills = [];
      stage.scene.traverse((o) => {
        if (o.userData.role !== "sign" || !o.geometry.attributes.pulse) return;
        const shader = { ...THREE.ShaderLib.basic, uniforms: {} };
        o.material.onBeforeCompile(shader);
        assert.match(shader.vertexShader, /if \(glowStill > 0\.5\) \{ vPulse = 1\.0; signT = 0\.0; \}/);
        stills.push(shader.uniforms.glowStill.value);
      });
      const { halo, wash, spill } = city.glow.parts;
      assert.ok(stills.length && stills.every((v) => v === city.glow.uniforms.glowStill.value), "the signs and their light disagree");
      return { still: stills[0], far: city.emitters.filter((e) => e.far).length, drawn: [halo, wash, spill].map((m) => m.geometry.instanceCount), all: [halo, wash, spill].map((m) => m.userData.all), near: city.emitters.filter((e) => !e.far).length, visible: halo.visible };
    } finally { delete globalThis.matchMedia; }
  };
  const high = await state("high", false), medium = await state("medium", false), reduced = await state("high", true);
  assert.ok(high.far > 0, "no light on roofs or ledges");
  assert.deepEqual([high.still, medium.still, reduced.still], [0, 1, 1]);
  assert.deepEqual(high.drawn, high.all);
  assert.deepEqual(reduced.drawn, reduced.all, "reduced motion is not less light");
  assert.ok(medium.visible && medium.drawn[0] === medium.near && medium.drawn.every((n, i) => n < medium.all[i]), `${medium.drawn} of ${medium.all}`);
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
