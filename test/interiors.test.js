// test/interiors.test.js — compounds as places (specs/13, S15): which place a site is, and that its things tell no lie about what the engine knows.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { KITS, PLACES, NEAR, HIGHEST, STRIP, KNEE, SIDES, WALL, DOOR, COVER, kitsOf, interiorPlan } from "../client/js/interior.js";
import { buildArea, setAreaTokens, WALL_H } from "../client/js/area3d.js";
import { clampCameraRect, clampMargin } from "../client/js/scene.js";
import { TRAIT_STYLES } from "../client/js/terrain3d.js";
import { gradeAt } from "../client/js/grade.js";
import { lightFrom } from "../client/js/lighting.js";
import { azimuthFor } from "../client/js/scene.js";
import { rawColour, paintColour, shownColour, shownPaint, brightnessOf, colourApart, hexParts } from "../debugging/feel_lib.mjs";
import { KIT_NAMES, PLAN_OF, TRAITS, areaShot, interiorStage, siteOf } from "../debugging/interior_lib.mjs";
import { areaEntryDoors, areaTemplateFor, buildAreaGrid } from "../engine/areas.js";
import { CMD_DROP_IN } from "../engine/commands.js";
import { apply } from "../engine/reducer.js";
import { findDropZones, generateCity } from "../engine/citygen.js";
import { buildView } from "../engine/view.js";
import { RULES, makeWorld } from "./helpers.js";
import { json, openScene } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { look, marks, areaPalette: P } = tokens, { width: W, height: H } = RULES.areas;
// CALM=1: the same house with its light turned down (tone.compounds), which is switched off as built.
const calm = () => setAreaTokens(P, { ...tokens.tone.compounds, on: !!process.env.CALM || tokens.tone.compounds.on });
calm();
const areaOf = (template, siteId) => { const g = buildAreaGrid(4711, siteId, RULES.areas, template); return { id: 0, siteId, template, width: W, height: H, tiles: Array.from(g.tiles), objective: g.objective, doors: areaEntryDoors(g.tiles, W, H) }; };
const atOf = ({ tiles }) => (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? WALL : tiles[y * W + x]);
const OPENS = Object.keys(RULES.areas.guests.hours);          // with guests in it, it is furnished in another way (IN-8)
// The places that share the four plans on each of them, on two sites; those with a plan of their own on that, on four (IN-6).
const HOUSES = KIT_NAMES.flatMap((kit) => (PLAN_OF[kit] > 3 ? [PLAN_OF[kit]] : [0, 1, 2, 3]).flatMap((template) => (template > 3 ? [3, 8, 1, 2] : [3, 8]).flatMap((siteId) => (OPENS.includes(kit) ? [false, true] : [false]).map((open) => {
  const area = areaOf(template, siteId), opened = [], group = buildArea(area, 0, 0, { look, kit, open, measure: true, patch: (m) => opened.push(m) }), [floor, walls, things] = group.children;
  return { name: `${kit} on plan ${template}, site ${siteId}${open ? ", open" : ""}`, kit, open, template, area, at: atOf(area), group, floor, walls, things, opened, ...group.userData };
}))));
const corners = ({ geometry }, each) => { const p = geometry.attributes.position.array; for (let i = 0; i < p.length; i += 3) each(p[i], p[i + 1], p[i + 2]); };
// How far a point over the floor is from the nearest wall.
const toWall = (at, x, z) => { let far = 9; for (let cz = Math.floor(z) - 1; cz <= Math.floor(z) + 1; cz++) for (let cx = Math.floor(x) - 1; cx <= Math.floor(x) + 1; cx++) if (at(cx, cz) === WALL) far = Math.min(far, Math.hypot(Math.max(cx - x, 0, x - cx - 1), Math.max(cz - z, 0, z - cz - 1))); return far; };
const meshesOf = (group) => { const out = []; group.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };

// ── Which place it is ──────────────────────────────────────────────────────

const WORDS = { shop: "shop", restaurant: "restaurant", depot: "depot", "cold store": "coldstore", archive: "archive", laboratory: "laboratory", club: "club", bank: "bank", office: "office", "server hall": "serverhall", clinic: "clinic", studio: "studio", "power station": "power", "control room": "control", metro: "metro", "department store": "store", warehouse: "warehouse" };
test("which place stands where is the table of specs/13", () => {
  const rows = readFileSync(new URL("../specs/13_interiors_plan.md", import.meta.url), "utf8").split("\n"), columns = ["commercial", "residential", "industrial", "port", "government", "research"];
  assert.deepEqual([...columns].sort(), [...TRAIT_STYLES].sort());
  ["Cache", "Vault", "Lab", "Relay", "Transit", "Warehouse"].forEach((type, i) => {
    const cells = rows.findLast((l) => l.startsWith(`| **${type}** |`)).split("|").slice(2, 8).map((c) => c.trim().toLowerCase().split(", ").map((w) => WORDS[w]));
    columns.forEach((trait, k) => assert.deepEqual([...PLACES[i][trait]].sort(), cells[k].sort(), `${type} in ${trait}`));
  });
  assert.equal(new Set(PLACES.flatMap((row) => Object.values(row).flat())).size, 17, "a place nobody ever sees");
});

test("every place the table names is built, and no other", () => {
  assert.deepEqual(Object.keys(KITS).sort(), [...new Set(PLACES.flatMap((row) => Object.values(row).flat()))].sort());
  for (const kit of KIT_NAMES) assert.ok(P.interiors[kit]?.floor_hall && PLAN_OF[kit] !== undefined, kit);
});

const CITIES = Array.from({ length: 40 }, (_, i) => { const { sites, districts } = generateCity(1000 + 7 * i, 64, RULES.citygen); return { sites, traits: districts.map((d) => d.trait) }; });
const placesFor = (site, traits) => [...new Set(PLACES[site.type][TRAIT_STYLES[traits[site.districtId]]])];
const near = (a, b) => a.id !== b.id && Math.abs(a.cellX - b.cellX) + Math.abs(a.cellY - b.cellY) < NEAR;
test("every built place occurs in 40 cities, each site has one the table names, and nobody is like an older neighbour who could be another", () => {
  const met = new Set();
  let both = 0, pairs = 0;
  for (const { sites, traits } of CITIES) {
    const kits = kitsOf(sites, traits);
    for (const s of sites) {
      const kit = kits.get(s.id), beside = sites.filter((o) => o.id < s.id && near(o, s)), alike = (k) => beside.filter((o) => kits.get(o.id) === k).length;
      met.add(kit); pairs += alike(kit);
      assert.ok(placesFor(s, traits).includes(kit));
      for (const other of placesFor(s, traits)) { if (other !== kit) both++; assert.ok(alike(other) >= alike(kit), `site ${s.id} is a ${kit} beside ${alike(kit)} and could be a ${other}`); }
    }
  }
  assert.deepEqual([...met].sort(), [...KIT_NAMES].sort());
  assert.ok(both > 40 && pairs > 0, "nothing was put to the test");
});

test("two neighbours who are both one of two places are not the same one, whichever their numbers name", () => {
  for (let id = 0; id < 60; id += 2) {
    const sites = [id, id + 1].map((n, i) => ({ id: n, type: 0, districtId: 0, cellX: 4 + 6 * i, cellY: 4 })), far = [sites[0], { ...sites[1], cellX: 4 + NEAR }], traits = [TRAIT_STYLES.indexOf("commercial")];
    assert.equal(new Set(kitsOf(sites, traits).values()).size, 2);
    assert.equal(kitsOf(far, traits).get(id), kitsOf([sites[0]], traits).get(id), "he minds one who is far away");
  }
});

const landIn = (s, firmId) => {
  const zones = findDropZones(s, RULES.citygen), { cellX, cellY } = zones[(firmId * 5) % zones.length];
  return apply(s, { type: CMD_DROP_IN, firmId, cellX, cellY });
};
// D107 (Q240): the contracts add sites while the season runs, and a club does not become a bank for that.
test("a site keeps its place whatever comes up beside it later", () => {
  let other = 0;
  for (const { sites, traits } of CITIES) {
    const all = kitsOf(sites, traits);
    for (let n = 1; n <= sites.length; n++) for (const [id, kit] of kitsOf(sites.slice(0, n), traits)) assert.equal(kit, all.get(id), `site ${id} was a ${kit} among ${n}`);
    for (const s of sites) if (kitsOf([s], traits).get(s.id) !== all.get(s.id)) other++;
  }
  assert.ok(other > 5, `${other} mind their neighbours`);
});

test("in a city people land in, no compound changes its place or its plan", () => {
  let added = 0, beside = 0;
  for (let seed = 1000; seed < 1024; seed++) {
    let state = makeWorld({ seed });
    const traits = state.districts.map((d) => d.trait), before = kitsOf(state.sites, traits), plans = state.sites.map(({ id }) => areaTemplateFor(state, id));
    for (let firmId = 0; firmId < 4; firmId++) state = landIn(state, firmId);
    const late = state.sites.slice(before.size), after = kitsOf(state.sites, traits);
    added += late.length;
    for (const [id, kit] of before) {
      assert.equal(after.get(id), kit, `city ${seed}, site ${id}`);
      assert.equal(areaTemplateFor(state, id), plans[id]);
      beside += late.some((o) => near(o, state.sites[id]));
    }
  }
  assert.ok(added > 20 && beside > 20, `${added} came up, ${beside} had one beside them`);
});

test("every seat gets the same places from what it is sent, in whatever order, and later too", () => {
  const state = makeWorld(), traits = state.districts.map((d) => d.trait), sent = [0, 1, 5].map((seat) => JSON.parse(JSON.stringify(buildView(state, seat, state.rules.detection).sites)));
  const all = sent.map((sites) => [...kitsOf(sites, traits)]);
  assert.ok(all[0].length > 5);
  for (const kits of all) assert.deepEqual(kits, all[0]);
  assert.deepEqual([...kitsOf([...sent[0]].reverse(), traits)], all[0]);
  assert.deepEqual([...kitsOf(sent[0].map((s) => ({ ...s, status: 1, alarmStage: 3 })), traits)], all[0], "an alarm changes the house");
});

test("the page builds the place that the table names, of the district and the type it was sent", async () => {
  const { state, setup } = interiorStage(), stage = await openScene(setup);
  for (const [i, kit] of KIT_NAMES.entries()) {
    stage.draw(areaShot(state, { kit, at: [6, 13], id: 200 + i }));
    const [house] = meshesOf(stage.scene).map((o) => o.parent).filter((o) => o.userData.kit);
    assert.equal(house?.userData.kit, kit);
  }
});

// ── What stands in it ──────────────────────────────────────────────────────

test("nothing comes nearer than a fifth of a cell to a line one walks along", () => {
  for (const { name, at, solids } of HOUSES) {
    assert.ok(solids.length > 500);
    for (const [x0, y0, z0, x1, , z1, from] of solids) {
      if (y0 > 0.2) continue;
      for (let y = Math.floor(z0) - 1; y <= Math.floor(z1) + 1; y++) for (let x = Math.floor(x0) - 1; x <= Math.floor(x1) + 1; x++) {
        if (at(x, y) === WALL) continue;
        for (const [dx, dy] of SIDES) {
          if (at(x + dx, y + dy) === WALL) continue;
          const [ax, bx] = [x + 0.5, x + 0.5 + dx / 2].sort((a, b) => a - b), [az, bz] = [y + 0.5, y + 0.5 + dy / 2].sort((a, b) => a - b), free = Math.max(x0 - bx, ax - x1, z0 - bz, az - z1);
          assert.ok(free >= 0.2 - 1e-6, `${name}: ${from} at ${x0.toFixed(2)}, ${z0.toFixed(2)} is ${free.toFixed(3)} from the way through ${x}, ${y}`);
        }
      }
    }
  }
});

test("what stands on cover is no higher than 0.3, on open floor it lies under the knee, and only beside a wall may a thing be tall", () => {
  assert.ok(HIGHEST <= 0.3 && KNEE <= 0.06 && STRIP <= 0.3);
  for (const { name, at, things } of HOUSES) corners(things, (x, y, z) => {
    const t = at(Math.floor(x), Math.floor(z)), beside = [[1e-3, 0], [-1e-3, 0], [0, 1e-3], [0, -1e-3]].map(([a, b]) => at(Math.floor(x + a), Math.floor(z + b)));
    if (beside.includes(WALL)) return;
    if (y >= WALL_H - 0.01) return assert.ok(toWall(at, x, z) < 0.13, `${name}: over the floor at ${x}, ${z}`);
    if (t === DOOR || y <= KNEE + 1e-6 || toWall(at, x, z) <= STRIP + 1e-4) return;
    assert.ok(t === COVER || beside.concat([[0.02, 0], [-0.02, 0], [0, 0.02], [0, -0.02]].map(([a, b]) => at(Math.floor(x + a), Math.floor(z + b)))).some((o) => o === COVER || o === DOOR), `${name}: ${y.toFixed(3)} high on open floor at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    assert.ok(y <= HIGHEST + 1e-6, `${name}: ${y.toFixed(3)} high on cover at ${x.toFixed(2)}, ${z.toFixed(2)}`);
  });
});

test("what lies on open floor lies where four cells of it meet, and lifts nothing onto cover or before the objective", () => {
  for (const { name, at, plan, area } of HOUSES) {
    assert.ok(plan.low.length >= 10, `${name}: ${plan.low.length}`);
    for (const o of plan.low) {
      for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) assert.ok(![WALL, DOOR, COVER].includes(at(o.x + dx, o.z + dy)), `${name}: ${o.kind} at ${o.x}, ${o.z}`);
      assert.ok(Math.max(Math.abs(o.x - area.objective.x - 0.5), Math.abs(o.z - area.objective.y - 0.5)) >= 1, `${name}: ${o.kind} at the objective`);
    }
  }
});

test("every cell of cover has furniture in it, and the same painted edge on the floor beside it", () => {
  for (const { name, at, solids, floor } of HOUSES) {
    const paint = new Set(); corners(floor, (x, y, z) => { if (Math.abs(y - 0.0055) < 1e-4) paint.add(`${x.toFixed(2)},${z.toFixed(2)}`); });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y) === COVER) {
      const here = solids.filter((b) => b[6] === "island" && b[3] > x && b[0] < x + 1 && b[5] > y && b[2] < y + 1);
      assert.ok(here.length >= 4 && Math.max(...here.map((b) => b[4])) > 0.07, `${name}: nothing to be behind at ${x}, ${y}`);
      for (const [dx, dy] of SIDES) if (![WALL, DOOR, COVER].includes(at(x + dx, y + dy))) assert.ok(paint.has(`${(x + 0.5 + dx * 0.6 + (dx ? -0.014 : -0.5)).toFixed(2)},${(y + 0.5 + dy * 0.6 + (dy ? -0.014 : -0.5)).toFixed(2)}`), `${name}: no edge beside ${x}, ${y}`);
    }
  }
});

test("a wall blocks sight where the engine has one: full height, a back behind every niche, and no wall anywhere else", () => {
  for (const { name, at, walls, plan } of HOUSES) {
    const { position } = walls.geometry.attributes, index = walls.geometry.index.array, tall = new Map();
    // The boxes of the walls, from their upright faces.
    for (let i = 0; i < index.length; i += 6) {
      const p = [0, 1, 2, 5].map((k) => new THREE.Vector3().fromBufferAttribute(position, index[i + k])), xs = p.map((v) => v.x), ys = p.map((v) => v.y), zs = p.map((v) => v.z);
      if (Math.max(...ys) - Math.min(...ys) < 1) continue;
      const x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2, [a, b] = [Math.min(...ys), Math.max(...ys)];
      assert.ok(a === 0 && Math.abs(b - WALL_H) < 1e-6);
      const inside = [[1e-3, 0], [-1e-3, 0], [0, 1e-3], [0, -1e-3]].map(([dx, dz]) => [Math.floor(x + dx), Math.floor(z + dz)]).filter(([cx, cz]) => at(cx, cz) === WALL);
      assert.ok(inside.length, `${name}: a wall over the floor at ${x}, ${z}`);
      for (const [cx, cz] of inside) tall.set(`${cx},${cz}`, [...(tall.get(`${cx},${cz}`) ?? []), [x, z]]);
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y) === WALL && SIDES.some(([dx, dy]) => at(x + dx, y + dy) !== WALL && x + dx >= 0 && y + dy >= 0 && x + dx < W && y + dy < H)) assert.ok(tall.get(`${x},${y}`)?.length, `${name}: one sees through ${x}, ${y}`);
    // And no side of it is missing that somebody can look at.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y) === WALL) for (const [side, [dx, dy]] of SIDES.entries()) {
      if (at(x + dx, y + dy) === WALL || plan.niches.some((n) => n.side === side && (side % 2 ? x === n.x && y >= n.y && y < n.y + n.long : y === n.y && x >= n.x && x < n.x + n.long))) continue;
      assert.ok(tall.get(`${x},${y}`).some(([fx, fz]) => Math.abs(dx ? fx - x - 0.5 - dx / 2 : fz - y - 0.5 - dy / 2) < 1e-3), `${name}: the wall at ${x}, ${y} is open on side ${side}`);
    }
    for (const n of plan.niches) {
      const [nx, nz] = SIDES[n.side];
      for (let i = 0; i < n.long; i++) {
        const [x, y] = n.side % 2 ? [n.x, n.y + i] : [n.x + i, n.y];
        assert.ok(at(x, y) === WALL && ![WALL, DOOR].includes(at(x + nx, y + nz)), `${name}: ${n.kind} looks at no room`);
        assert.ok(1 - n.deep >= (at(x - nx, y - nz) === WALL ? 0.25 : 0.37), `${name}: ${n.kind} leaves no wall`);
        // What is left of it stands behind the thing, not before it.
        for (const [fx, fz] of tall.get(`${x},${y}`)) if (Math.abs(nx ? fz - y - 0.5 : fx - x - 0.5) < 0.3) assert.ok((nx ? (nx > 0 ? x + 1 - fx : fx - x) : nz > 0 ? y + 1 - fz : fz - y) >= n.deep - 1e-4, `${name}: ${n.kind} is behind its own wall`);
      }
    }
    const cells = plan.niches.flatMap((n) => Array.from({ length: n.long }, (_, i) => (n.side % 2 ? `${n.x},${n.y + i}` : `${n.x + i},${n.y}`)));
    assert.equal(new Set(cells).size, cells.length, `${name}: two things in one wall`);
  }
});

test("a man in cover is not hidden by what covers him: from every side most of him is seen over it", () => {
  const body = [-0.032, 0, 0.032].flatMap((u) => Array.from({ length: 9 }, (_, k) => [u, 0.01 + k * 0.02])), worst = {};
  const hit = (b, x, y, z, dx, dz) => { let t0 = 1e-4, t1 = 9; for (const [p, d, lo, hi] of [[x, dx, b[0], b[3]], [y, 1, b[1], b[4]], [z, dz, b[2], b[5]]]) { const a = (lo - p) / d, c = (hi - p) / d; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); } return t0 < t1; };
  for (const { kit, at, solids } of HOUSES) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (at(x, y) !== COVER) continue;
    const list = solids.filter((b) => b[6] === "island" && b[3] > x - 1 && b[0] < x + 2 && b[5] > y - 1 && b[2] < y + 2);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
      const dx = sx * Math.SQRT1_2, dz = sz * Math.SQRT1_2, share = body.filter(([u, up]) => list.some((b) => hit(b, x + 0.5 + u * dz, up, y + 0.5 - u * dx, dx, dz))).length / body.length;
      worst[kit] = Math.max(worst[kit] ?? 0, share);
    }
  }
  for (const [kit, share] of Object.entries(worst)) assert.ok(share <= 0.5, `${kit} hides ${(100 * share).toFixed(0)}% of him`);
});

test("nothing in a compound sweeps, blinks or watches; the dance floor of an open club alone changes, and under reduced motion nothing does", () => {
  for (const { name, kit, group, open } of HOUSES) {
    const modes = new Set();
    for (const o of meshesOf(group)) if (o.geometry.attributes.pulse) for (let i = 0, { pulse } = o.geometry.attributes; i < pulse.count; i++) modes.add(pulse.getX(i));
    // 0 is steady and 6 is paint; 5 runs.
    assert.ok([...modes].every((m) => m === 0 || m === 6 || (m === 5 && kit === "club" && open)), `${name}: ${[...modes]}`);
    if (kit === "club") assert.equal(modes.has(5), open);
  }
  for (const kit of ["club", "metro"]) {
    const { group } = HOUSES.find((h) => h.kit === kit), seen = new Set();
    group.traverse((o) => { for (const m of [o.material].flat().filter(Boolean)) { const s = m.uniforms ? m : { ...THREE.ShaderLib.lambert, uniforms: {} }; if (!m.uniforms) m.onBeforeCompile(s); for (const [n, u] of Object.entries(s.uniforms)) if (/glowStill|cityFlow|cityTime|cityWater/.test(n)) seen.add([n, u]); } });
    const read = (tick, still) => { group.userData.frame({ tick, focus: { x: 0, z: 0 }, toward: { x: 0, z: 1 }, span: 6, pixel: 0.01, tilt: 0.8, still }); return Object.fromEntries([...seen].map(([n]) => n).map((n) => [n, [...new Set([...seen].filter(([o]) => o === n).map(([, u]) => u.value?.w ?? u.value))].join()])); };
    assert.equal(read(10, true).glowStill, "1"); assert.equal(read(50, false).glowStill, "0");
    assert.equal(read(10, true).cityFlow, read(900, true).cityFlow); assert.equal(read(900, true).cityWater, "0", "rings on a floor that stands still");
  }
});

// ── That it is a place ─────────────────────────────────────────────────────

test("what tells the place is in the hall on two sides that look different ways, and the objective has its reason beside it", () => {
  for (const { name, kit, plan, area } of HOUSES) {
    const { large, goal } = KITS[kit], sides = new Set(plan.niches.filter((n) => n.kind === large.kind && n.zone === "hall").map((n) => n.side)), reason = plan.niches.find((n) => n.kind === goal.kind && n.zone === "goal");
    assert.ok(sides.size >= 2, `${name}: ${large.kind} on ${sides.size}`);
    assert.ok(reason, `${name}: no ${goal.kind}`);
    assert.ok(Math.hypot(reason.x + 0.5 - area.objective.x - 0.5, reason.y + 0.5 - area.objective.y - 0.5) < 7, name);
  }
});

test("something of the place is in every view at six cells, wherever one stands and from each of the four sides", () => {
  const { pitch } = tokens.camera, half = [3, 3 * (720 / 1280)];
  let least = 99, where = "";
  for (const { name, kit, at, plan } of HOUSES) {
    const { pipes } = KITS[kit].plain, wallAt = (side, x, y, up) => [x + 0.5 + SIDES[side][0] * 0.5, y + 0.5 + SIDES[side][1] * 0.5, up, side];
    const things = [...plan.plain.filter((f) => pipes || f.hangs.some((k) => k !== "strip")).map((f) => wallAt(f.side, f.x, f.y, 0.5)), ...plan.blocks.map((b) => [b.x, b.z, 0.1]), ...plan.low.map((o) => [o.x, o.z, 0]), ...plan.stands.map((s) => [s.x, s.z, 0.1]),
      ...plan.opens.filter((o) => o.kind === "dance").flatMap((o) => Array.from({ length: (o.x1 - o.x0) * (o.y1 - o.y0) }, (_, i) => [o.x0 + 0.5 + (i % (o.x1 - o.x0)), o.y0 + 0.5 + Math.floor(i / (o.x1 - o.x0)), 0])),
      ...plan.niches.flatMap((n) => Array.from({ length: n.long }, (_, i) => (n.side % 2 ? wallAt(n.side, n.x, n.y + i, 0.3) : wallAt(n.side, n.x + i, n.y, 0.3))))];
    for (let quarter = 0; quarter < 4; quarter++) {
      const turn = azimuthFor(quarter), sin = Math.sin(turn), cos = Math.cos(turn), rise = pitch ? Math.sin((pitch * Math.PI) / 180) : Math.SQRT1_2, margin = clampMargin(half[0], half[1], Math.PI / 4, turn);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (at(x, y) === WALL) continue;
        const c = clampCameraRect({ x: x + 0.5, y: y + 0.5 }, W, H, margin, margin);
        // A thing in a wall is seen from before that wall only.
        const n = things.filter(([tx, tz, up, side]) => { const dx = tx - c.x, dz = tz - c.y; return (side === undefined || SIDES[side][0] * sin + SIDES[side][1] * cos > 0) && Math.abs(dx * cos - dz * sin) < half[0] - 0.2 && Math.abs((dx * sin + dz * cos) * rise - up * rise) < half[1] - 0.2; }).length;
        if (n < least) { least = n; where = `${name}, ${x}, ${y}, quarter ${quarter}`; }
      }
    }
  }
  assert.ok(least >= 2, `${least} in ${where}`);
});

test("no two places have the same floor, wall, large thing or islands", () => {
  const kits = Object.entries(KITS);
  for (const [i, [a, k]] of kits.entries()) for (const [b, o] of kits.slice(i + 1)) {
    assert.notEqual(k.large.kind, o.large.kind, `${a}, ${b}`);
    assert.ok(k.islands.flat().every((n) => !o.islands.flat().includes(n)), `${a} and ${b} share an island`);
    assert.ok(colourApart(shownPaint(P.interiors[a].floor_hall), shownPaint(P.interiors[b].floor_hall)) > 0.02 || k.floor.hall !== o.floor.hall, `the floors of ${a} and ${b}`);
  }
});

// Each place beside the one it could be taken for, with its own lamps on: with them out (P.shut) its floor and its things tell it. The light is what the lamps throw on the floor of the hall, mean over the four plans.
const ALIKE = [["bank", "office"], ["archive", "office"], ["store", "shop"], ["clinic", "laboratory"], ["serverhall", "laboratory"], ["control", "power"], ["depot", "warehouse"], ["coldstore", "warehouse"], ["studio", "club"], ["depot", "metro"], ["serverhall", "control"]];
const uniformsOf = (mesh) => { const s = { ...THREE.ShaderLib.lambert, uniforms: {} }; mesh.material.onBeforeCompile(s); return s.uniforms; };
function lightOf(kit) {
  const sum = [0, 0, 0];
  for (const { floor, plan } of HOUSES.filter((h) => h.kit === kit && (h.open || !P.shut[kit]))) {
    const { data, width, height } = uniformsOf(floor).cityLamps.value.image, step = width / W;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (plan.zones[Math.floor(y / step) * W + Math.floor(x / step)] === "hall") for (let c = 0; c < 3; c++) sum[c] += (data[(y * width + x) * 4 + c] / 255) ** 2;
  }
  return sum.map((v) => 180 * Math.sqrt(v / Math.max(...sum)));
}
test("a place that could be taken for another has another floor, another light, another large thing, and next to nothing in common with it", () => {
  const lights = new Map([...new Set(ALIKE.flat())].map((kit) => [kit, lightOf(kit)])), wordsOf = (k) => [...k.islands.flat(), ...k.low.kinds, k.goal.kind, k.large.kind, ...k.lies.map((o) => o.kind)];
  for (const [a, b] of ALIKE) {
    const [k, o] = [KITS[a], KITS[b]], floors = colourApart(shownPaint(P.interiors[a].floor_hall), shownPaint(P.interiors[b].floor_hall)), light = colourApart(lights.get(a), lights.get(b));
    assert.ok(floors >= 0.05, `the floors of ${a} and ${b}: ${floors.toFixed(3)}`);
    assert.ok(light >= 0.035, `the light of ${a} and ${b}: ${light.toFixed(3)}`);
    assert.deepEqual(wordsOf(k).filter((n) => wordsOf(o).includes(n)), [], `${a} and ${b}`);
    // Of the walls that have something in them, no more than a tenth has what the other place has too.
    const other = new Set([...Object.values(o.walls).flat(), o.goal, o.large].map((n) => n.kind));
    let all = 0, shared = 0;
    for (const { plan } of HOUSES.filter((h) => h.kit === a)) for (const n of plan.niches) { all += n.long; if (other.has(n.kind)) shared += n.long; }
    assert.ok(shared <= 0.1 * all, `${a} has ${shared} of ${all} cells of wall like ${b}`);
  }
});

test("mist lies in the cold store and in no other place, no thicker than was measured", () => {
  assert.ok(HOUSES.some((h) => h.kit === "coldstore"));
  for (const { name, kit, floor, walls, group } of HOUSES) for (const mesh of [floor, walls]) {
    const map = uniformsOf(mesh).cityMist.value;
    assert.equal(!!map, kit === "coldstore", name);
    if (!map) continue;
    group.userData.frame({ tick: 40, focus: { x: 0, z: 0 }, toward: { x: 0, z: 1 }, span: 6, pixel: 0.01, tilt: 0.8, still: true });
    const { cityMistTone, cityMistOwn, cityFlow } = uniformsOf(mesh), most = Math.max(...map.image.data.filter((_, i) => i % 4 === 0)) / 255;
    assert.ok(most > 0.3 && most <= 0.46, `${name}: ${most}`);
    assert.ok(cityMistTone.value.w > 0 && cityMistOwn.value > 1 && cityFlow.value === 0, name);
  }
});

test("every face of every thing looks the way it is lit, on whichever wall it hangs", () => {
  for (const { name, things, walls } of HOUSES) for (const { geometry } of [things, walls]) {
    const { position: { array: p }, normal: { array: n } } = geometry.attributes, e = geometry.index.array; let wrong = 0;
    for (let i = 0; i < e.length; i += 3) {
      const [a, b, c] = [e[i] * 3, e[i + 1] * 3, e[i + 2] * 3], [ux, uy, uz, vx, vy, vz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2], p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]], q = e[i] * 4;
      if ((uy * vz - uz * vy) * n[q] + (uz * vx - ux * vz) * n[q + 1] + (ux * vy - uy * vx) * n[q + 2] < 0) wrong++;
    }
    assert.equal(wrong, 0, `${name}: ${wrong} inside out`);
  }
});

// ── Marks before mood ──────────────────────────────────────────────────────

test("every floor is well brighter than a coat (the rule is 15, wanted are 28), by day and by night, away from any lamp", () => {
  for (const kit of KIT_NAMES) for (const [hour, light, dark] of [["day", tokens.lightingDay, 0], ["night", tokens.lighting, 1]]) {
    const own = { ...P.interiors.common, ...P.interiors[kit] }, grade = gradeAt({ ...look.grade, districts: { compound: own.grade } }, { compound: 1 }, dark), view = { light, angles: tokens.lighting, azimuth: azimuthFor(0), place: lightFrom, grade }, wet = KITS[kit].wet;
    const bright = (hex, k = 1) => brightnessOf(shownColour(rawColour(hex, k), [0, 1, 0], view)), coat = brightnessOf(shownColour(paintColour(tokens.body.coat), [0, 0.5, 0.866], view));
    for (const name of ["floor_hall", "floor_goal", "floor_room", "island", "inlay", ...KITS[kit].lies.flatMap((o) => ({ carpet: ["rug"], sterile: ["sterile"], zone: ["zoneA", "zoneB"], rosette: ["zoneA"], railfield: ["border", "zoneA"], catwalk: ["rug"], tapegrid: ["setfloor"], coldaisle: ["zoneA", "zoneB"], sector: ["zoneA", "zoneB"], tramrails: ["sett"], drainline: ["icefloor"] })[o.kind] ?? [])]) if (own[name]) assert.ok(bright(own[name], 0.97 * (1 - look.wet.darker * wet * 0.75)) - coat >= 28, `${kit} by ${hour}: ${name} is ${bright(own[name]).toFixed(0)}, a coat ${coat.toFixed(0)}`);
  }
});

test("no lamp and no lit thing in a compound has the colour of a mark", () => {
  const MARKS = ["agentNoticed", "agentBurned", "rival", "protected", "patrolAlert", "keyMark", "ownHq", "objective", "guestRuns"], far = (hex, m) => colourApart(shownPaint(hex), shownPaint(marks[m])), lit = new Set();
  for (const [kind, parts] of Object.entries(P.interiors.common.lights)) for (const [part, hex] of Object.entries(parts)) for (const m of MARKS) assert.ok(far(hex, m) >= 0.08, `${kind} ${part} is ${far(hex, m).toFixed(3)} from ${m}`);
  const source = readFileSync(new URL("../client/js/furniture.js", import.meta.url), "utf8");
  for (const [, name] of source.matchAll(/p\.lit\([^;]*?"(?:w|-w|u|-u)", [^;]*?, "(\w+)"/g)) lit.add(name);
  assert.ok(lit.size > 6);
  for (const kit of KIT_NAMES) for (const name of [...lit, "danceA", "danceB", KITS[kit].plain.strip, KITS[kit].plain.sign].filter(Boolean)) { const hex = P.interiors[kit][name] ?? P.interiors.common[name]; if (hex) for (const m of MARKS) assert.ok(far(hex, m) >= 0.08, `${kit}: ${name} is ${far(hex, m).toFixed(3)} from ${m}`); }
});

// ── What it costs ──────────────────────────────────────────────────────────

test("a compound stays in its budget, in the meshes it had, in reach of the cut-away, and is the same whenever he comes", () => {
  calm();                                // a scene has read the tokens since
  for (const { name, group, floor, walls, things, opened, kit, area, open } of HOUSES) {
    let triangles = 0; for (const o of meshesOf(group)) { const n = o.geometry.instanceCount; triangles += ((o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3) * (Number.isFinite(n) ? n : 1); }
    assert.ok(triangles <= 116000, `${name}: ${Math.round(triangles)} triangles`);       // and four people in 120,000
    assert.ok(meshesOf(group).length <= 8, `${name}: ${meshesOf(group).length} meshes`);
    assert.ok([walls, things].every((m) => opened.includes(m.material)) && !opened.includes(floor.material));
    if (area.siteId === 3) meshesOf(buildArea({ ...area, id: 77 }, 0, 0, { look, kit, open })).forEach((m, i) => assert.deepEqual(m.geometry.attributes.position.array, meshesOf(group)[i].geometry.attributes.position.array, name));
  }
});

test("a place of any plan is built without a look too, and one without a kit is a warehouse", () => {
  for (const kit of KIT_NAMES) assert.equal(buildArea(areaOf(PLAN_OF[kit], 5), 0, 0, { kit }).children.length, 3);
  assert.equal(buildArea(areaOf(0, 5), 0, 0, {}).userData.kit, "warehouse");
  assert.deepEqual(TRAITS.length, TRAIT_STYLES.length); assert.equal(typeof siteOf("metro").id, "number");
});
