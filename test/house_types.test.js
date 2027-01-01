// test/house_types.test.js — what a city builds (CV-2; specs/14, D103; S12, S15).
//
// Each city has one habit for each kind of district: rows of equal houses, long houses, great halls with their frame outside, courts,
// terraces, towers of one shape on a broad foot, or lots as before. Whatever it builds, the houses are the engine's cells, no street is
// hidden that was in sight before, and nothing on them covers a door, a window or a sign.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { blockMassing, buildBlocks, buildWindowData, baysOn, roadFeatures, setTerrainTokens, createSurface, surfaceHeightAt, SETBACK, SLOT_TEX, WIN_TEX, SHEET_SLOTS, MASSING_MAX_H } from "../client/js/terrain3d.js";
import { cityOf, cityTokens } from "../client/js/citylook.js";
import { TOPS, ROUND, highAt, capBoxes, wallsOf, cellsUnder, hallGround, frameLines, frameGround } from "../client/js/houses.js";
import { capShape, frameShape, manySided } from "../client/js/housetops.js";
import { dressingPlan, SPANS } from "../client/js/dressing.js";
import { boxOfThing, boxOfRail, boxOfSign, touches } from "../client/js/roofroom.js";
import { hungOn, roofRelief, wallRelief, FACES } from "../client/js/relief.js";
import { massIndex, massBefore } from "../client/js/cutaway.js";
import { createLoudness } from "../client/js/loudness.js";
import { azimuthFor } from "../client/js/scene.js";
import { makeWorld } from "./helpers.js";
import { json, openScene, operative, streetView } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { terrain, city: { houses: HABITS } } = tokens, { facade } = terrain, { storey, parapet } = facade;
const KINDS = Object.keys(terrain.districtStyles), SEEDS = Array.from({ length: 300 }, (_, i) => 1000 + i * 37), EPS = 1e-6;
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

// A real city with every kind on habit `n`, or without any (null); everything else of it as its seed has it.
const WORLDS = new Map();
function cityWith(seed, n) {
  if (!WORLDS.has(seed)) { const w = makeWorld({ seed }); WORLDS.set(seed, { size: w.size, tiles: Array.from(w.map.cells), districts: { owner: Array.from(w.districtOwner), traits: w.districts.map((d) => d.trait) }, sites: w.sites }); }
  const world = WORLDS.get(seed), own = cityOf(seed, tokens), t = cityTokens(n === null ? { ...tokens, city: { ...tokens.city, houses: {} } } : tokens, { ...own, houses: Object.fromEntries(KINDS.map((k) => [k, n ?? 0])) });
  setTerrainTokens(t.terrain);
  return { ...world, seed, n, tokens: t, ...blockMassing(world.tiles, world.size, seed, world.districts), at: (x, y) => (x < 0 || y < 0 || x >= world.size || y >= world.size ? -1 : world.tiles[y * world.size + x]) };
}
const roadBy = (c, x, y) => [1, 6].includes(c.at(x, y)), base = (c) => c.instances.filter((b) => !b.sub);
const CITIES = [0, 1, 2, 3].flatMap((n) => [4711, 1000].map((seed) => cityWith(seed, n)));
function dressed(c) {
  const { terrain: own, look, traffic, dressing } = c.tokens;
  setTerrainTokens(own);
  const surface = createSurface(c.tiles, c.size, c.seed, c.districts), cfg = { ...dressing, relief: own.relief, door: facade.door, styles: own.districtStyles, walls: own.walls, beacon: own.roofDecor.beacon, lampWarm: look.lamps.warm.glow, lampCool: look.lamps.cool.glow, storey, paints: traffic.paints };
  c.cfg = cfg;
  return (c.plan ??= dressingPlan({ tiles: c.tiles, size: c.size, seed: c.seed, districts: c.districts, blocks: c, roads: roadFeatures(c.tiles, c.size, c.seed, own.road), sites: c.sites, groundAt: (x, z) => surfaceHeightAt(surface, x, z) }, cfg));
}
const capsOf = (c) => [...new Map(base(c).filter((b) => b.cap).map((b) => [b.cap, b]))].map(([cap, b]) => ({ cap, b, cells: base(c).filter((o) => o.cap === cap) }));
const hallsOf = (c) => [...new Set(c.instances.map((b) => b.hall).filter(Boolean))];

// ── The draw ───────────────────────────────────────────────────────────────

test("a city draws one of four habits for each kind of district, each as often, and its colours, height and name are what they were", () => {
  for (const kind of KINDS) {
    assert.equal(HABITS[kind].length, 4, kind);
    for (let n = 0; n < 4; n++) { const share = SEEDS.filter((s) => cityOf(s, tokens).houses[kind] === n).length / SEEDS.length; assert.ok(share > 0.17 && share < 0.34, `${kind} ${n}: ${share}`); }
  }
  assert.ok(new Set(SEEDS.map((s) => JSON.stringify(cityOf(s, tokens).houses))).size > 250);
  const { sets, rise, name } = cityOf(1000, tokens);
  assert.deepEqual([Object.values(sets).join(""), rise.toFixed(2), name], ["120110", "0.97", "Fennemond"], "the houses took a draw from something else");
});

test("a habit leans to some forms and has none of the others, and no two of one kind are alike", () => {
  for (const [kind, all] of Object.entries(HABITS)) {
    for (const h of all) { const w = Object.values(h.forms); assert.ok(Math.max(...w) / w.reduce((a, b) => a + b, 0) >= 0.75 && w.length <= 2, `${kind}: ${h.name}`); }
    for (const key of ["forms", "glass"]) assert.ok(new Set(all.map((h) => (key === "forms" ? JSON.stringify([Object.keys(h.forms)[0], h.tower?.shape, (h[Object.keys(h.forms)[0]] ?? {}).top?.shape]) : h[key]))).size === 4, `${kind}: two with the same ${key}`);
  }
  for (const h of Object.values(HABITS).flat()) assert.ok((h.walls.out ?? 0) <= 0.035, `${h.name}: piers over the pavement`);
  for (const h of HABITS.government) assert.ok(!h.roofs.ridges && !h.roofs.teeth && ![h.row, h.long].some((o) => ["saw", "monitor"].includes(o?.top?.shape)), "an office of state has no shed roof");
  for (const h of HABITS.commercial) assert.ok(h.tower && !h.roofs.ridges && !h.roofs.teeth && !h.long && !h.row && !(ROUND[h.tower.top?.shape] ?? []).length, `${h.name}: an office has a tower with a flat top`);
});

test("without a habit a block is carved as it always was", () => {
  setTerrainTokens(terrain);
  const { tiles, size, districts } = CITIES[0], plain = blockMassing(tiles, size, 4711, districts);
  assert.ok(plain.instances.every((b) => !b.cap && !b.hall && b.form === undefined));
});

// ── The houses are the engine's cells ──────────────────────────────────────

test("every cell of a block is in one house, and every house on a street has a door of its own", () => {
  for (const c of CITIES) {
    const seen = new Map();
    for (const b of base(c)) { assert.equal(c.at(b.x, b.y), 4); seen.set(b.y * c.size + b.x, (seen.get(b.y * c.size + b.x) ?? 0) + 1); }
    c.tiles.forEach((t, i) => assert.equal(seen.get(i) ?? 0, t === 4 ? 1 : 0));
    const doors = c.decor.filter((d) => d.kind === "door"), at = new Map(base(c).map((b) => [`${b.x},${b.y}`, b.lot])), fronts = new Set(base(c).filter((b) => FACES.some(([dx, dy]) => roadBy(c, b.x + dx, b.y + dy))).map((b) => b.lot));
    assert.deepEqual(new Set(doors.map((d) => at.get(`${d.x},${d.y}`))), fronts);
    assert.equal(doors.length, fronts.size);
  }
});

test("a row is of equals: same size, height, paint and roof, and no gap between them", () => {
  let rows = 0;
  for (const c of CITIES) {
    const all = new Map();
    for (const b of base(c)) if (b.form === "row") all.set(b.like, [...(all.get(b.like) ?? []), b]);
    for (const cells of all.values()) {
      const lots = Map.groupBy(cells, (b) => b.lot);
      assert.ok(lots.size >= 2); rows++;
      for (const key of ["storeys", "paint", "tone"]) assert.equal(new Set(cells.map((b) => b[key])).size, 1, key);
      assert.equal(new Set([...lots.values()].map((l) => l.length)).size, 1, "one is larger");
      assert.equal(new Set(cells.map((b) => JSON.stringify([b.cap.shape, b.cap.axis, b.cap.rise, b.cap.turned]))).size, 1);
      for (const b of cells) for (const [dx, dy, gap] of [[1, 0, b.x + 1 - b.x1], [0, 1, b.y + 1 - b.z1]]) if (c.at(b.x + dx, b.y + dy) === 4) assert.ok(gap < 0, "a gap in a row looks like a way");
    }
  }
  assert.ok(rows > 60, `${rows} rows`);
});

test("a hall stands only where a block has the ground for it", () => {
  const block = (w, h) => Array.from({ length: w * h }, (_, i) => [i % w, Math.floor(i / w)]), cfg = HABITS.port.find((h) => h.hall).hall;
  assert.equal(hallGround(block(3, 3), cfg), null); assert.equal(hallGround(block(9, 1), cfg), null); assert.equal(hallGround(block(4, 2), cfg), null);
  assert.equal(hallGround(block(5, 2), cfg).length, 10); assert.equal(hallGround(block(9, 9), cfg).length, 35);
  // With a corner bitten out of it.
  const bitten = hallGround(block(6, 4).filter(([x, y]) => x || y), cfg);
  assert.ok(bitten.length === 20 && !bitten.some(([x, y]) => !x && !y));
  const halls = CITIES.flatMap(hallsOf);
  assert.ok(halls.length > 12, `${halls.length}`);
  for (const h of halls) assert.ok((h.x1 - h.x0) * (h.z1 - h.z0) > 7.5);
});

// ── How high ───────────────────────────────────────────────────────────────

test("no street front with its roof is higher than the highest of its kind, or than four storeys, and no house goes over the cap", () => {
  for (const c of CITIES) for (const b of c.instances) {
    assert.ok((b.lift ?? 0) + b.h + (b.cap?.rise ?? 0) <= MASSING_MAX_H + EPS);
    if (b.sub || !b.storeys || !FACES.some(([dx, dy]) => roadBy(c, b.x + dx, b.y + dy))) continue;
    const [, hi] = terrain.districtStyles[b.style].storeys.front;
    assert.ok(b.storeys >= 2 && b.storeys <= hi, `${b.style} ${b.form}: ${b.storeys} storeys`);
    assert.ok(b.h + (b.cap?.rise ?? 0) <= Math.max(hi, 4) * storey + 2 * parapet + EPS, `${b.style} ${b.form}: ${b.h + b.cap?.rise}`);
  }
});

test("houses hide no more of the streets than they did", () => {
  const hidden = (c) => { const index = massIndex(c.instances, c.size); let n = 0, all = 0; for (let y = 2; y < c.size - 2; y++) for (let x = 2; x < c.size - 2; x++) if (roadBy(c, x, y)) for (let q = 0; q < 4; q++) { all++; if (massBefore(index, x + 0.5, 0.1, y + 0.5, azimuthFor(q), Math.PI / 4)) n++; } return n / all; };
  const before = [4711, 1000].map((seed) => hidden(cityWith(seed, null)));
  for (const n of [0, 1, 2, 3]) { const now = [4711, 1000].map((seed) => hidden(CITIES.find((c) => c.seed === seed && c.n === n))); assert.ok(mean(now) <= mean(before) + EPS, `habit ${n}: ${mean(now).toFixed(3)}, before ${mean(before).toFixed(3)}`); }
});

test("a roof with a shape hides him like a wall, so the cut-away opens it", () => {
  const cap = { shape: "gable", axis: "x", rise: 0.2, y: 0.6, x0: 5, x1: 6, z0: 5, z1: 6 }, b = { x: 5, y: 5, x0: 5, x1: 6, z0: 5, z1: 6, h: 0.6 };
  const behind = (house) => massBefore(massIndex([house], 12), 5.5, 0.1, 3.55, 0, Math.atan(0.35));
  assert.ok(!behind(b) && behind({ ...b, cap }));
  for (const shape of Object.keys(TOPS)) for (const { x0, x1, z0, z1, lift, h } of capBoxes({ ...b, cap: { ...cap, shape } })) assert.ok(x0 >= 5 && x1 <= 6 && z0 >= 5 - EPS && z1 <= 6 + EPS && lift === 0.6 && h <= 0.2 + EPS);
  assert.ok(Math.abs(highAt({ shape: "saw" }, 0.4) - 0.5) < EPS && Math.abs(highAt({ shape: "saw", turned: true }, 0.6) - 0.5) < EPS);
});

test("the sites keep the fronts that say what they are", () => {
  // Two of these cities have low houses beside their sites, and no wall but theirs.
  const seeds = [4711, 1000, 1037, 1185], told = (n) => new Set(seeds.flatMap((seed) => { const c = CITIES.find((o) => o.seed === seed && o.n === n) ?? cityWith(seed, n); return dressed(c).fronts.map((f) => `${seed} ${f.siteId}`); }));
  const before = [...told(null)];
  assert.ok(before.length >= 55, `${before.length}`);
  for (const n of [0, 1, 2, 3]) { const now = told(n), lost = before.filter((s) => !now.has(s)); assert.ok(lost.length <= 2, `habit ${n}: ${lost}`); }
});

// ── Towers ─────────────────────────────────────────────────────────────────

const TRADES = { commercial: ["steps", "slab", "twin", "many"], government: [null, "drum", "clock", null], research: [null, null, "round", null] };
// The same city with one kind of district all over it.
const allOver = (seed, n, kind) => { const w = cityWith(seed, n), districts = { ...w.districts, traits: w.districts.traits.map(() => KINDS.indexOf(kind)) }; return { ...w, districts, plan: undefined, ...blockMassing(w.tiles, w.size, seed, districts) }; };
const TOWNS = Object.entries(TRADES).flatMap(([kind, shapes]) => shapes.flatMap((shape, n) => (shape ? [{ kind, shape, c: allOver(4711, n, kind) }] : [])));

test("a tower stands on its own house, away from every street, piece upon piece, and each habit has a shape of its own", () => {
  for (const { kind, shape, c } of TOWNS) {
    const cells = new Map(base(c).map((b) => [`${b.x},${b.y}`, b])), towers = Map.groupBy(c.instances.filter((b) => b.up !== undefined), (b) => `${b.x},${b.y}`);
    assert.ok(towers.size > 60, `${kind} ${shape}: ${towers.size} towers`);
    for (const pieces of towers.values()) {
      const [first] = pieces, under = first.cells.map((p) => cells.get(p.join()));
      assert.equal(first.tower, shape);
      assert.equal(new Set(under.map((b) => `${b.lot} ${b.storeys}`)).size, 1, "its foot is not one level roof");
      for (const [x, y] of first.cells) for (const [dx, dy] of FACES) assert.ok(!roadBy(c, x + dx, y + dy), "a tower on a street");
      const xs = first.cells.map(([x]) => x), ys = first.cells.map(([, y]) => y);
      pieces.forEach((p, i) => {
        assert.ok(p.x0 > Math.min(...xs) && p.x1 < Math.max(...xs) + 1 && p.z0 > Math.min(...ys) && p.z1 < Math.max(...ys) + 1, "over the rim of its cells");
        const below = pieces[i - 1], foot = below ? below.lift + below.h : Math.min(...under.map((b) => b.h));
        assert.ok(Math.abs(p.lift - foot) < EPS, "a gap in a tower");
        if (below) assert.ok(p.x0 > below.x0 && p.x1 < below.x1 && p.z0 > below.z0 && p.z1 < below.z1, "wider than what it stands on");
        assert.equal(p.last, i === pieces.length - 1);
      });
    }
    // No two in each other's way.
    const all = [...towers.values()].map(([first]) => first);
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (shape !== "twin" && a.lot === b.lot) for (const [x, y] of a.cells) for (const [u, v] of b.cells) assert.ok(Math.max(Math.abs(x - u), Math.abs(y - v)) > 1, "two towers side by side"); }));
    const seen = new Set(); for (const { cells: own } of all) for (const p of own) { assert.ok(!seen.has(p.join())); seen.add(p.join()); }
  }
  const pieces = (shape) => TOWNS.find((t) => t.shape === shape).c.instances.filter((b) => b.up !== undefined);
  assert.ok(pieces("steps").some((b) => b.up && !b.last)); assert.ok(pieces("slab").some((b) => Math.max(b.x1 - b.x0, b.z1 - b.z0) > 5 * Math.min(b.x1 - b.x0, b.z1 - b.z0)));
  for (const shape of ["many", "drum", "round"]) assert.ok(pieces(shape).every((b) => b.cut > 0)); for (const shape of ["steps", "slab", "twin", "clock"]) assert.ok(pieces(shape).every((b) => !b.cut));
  // Twins are alike.
  const c = TOWNS.find((t) => t.shape === "twin").c, tops = Map.groupBy(c.instances.filter((b) => b.up !== undefined && b.last), (b) => b.lot);
  assert.ok([...tops.values()].filter((l) => l.length >= 2 && l.some((a) => l.some((b) => a !== b && Math.abs(a.lift - b.lift) < 0.01 && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) <= 2))).length > 30, "no twins");
});

test("offices are as high as before they had habits, have as many towers, and hide no more of the street", () => {
  const heights = (c) => { const high = new Map(); for (const b of c.instances) if (b.storeys) for (const [x, y] of cellsUnder(b)) high.set(`${x},${y}`, Math.max(high.get(`${x},${y}`) ?? 0, (b.lift ?? 0) + b.h)); return [...high.values()].sort((a, b) => b - a); };
  const of = (c) => { const all = heights(c), index = massIndex(c.instances, c.size); let n = 0, whole = 0; for (let y = 2; y < c.size - 2; y++) for (let x = 2; x < c.size - 2; x++) if (roadBy(c, x, y)) for (let q = 0; q < 4; q++) { whole++; if (massBefore(index, x + 0.5, 0.1, y + 0.5, azimuthFor(q), Math.PI / 4)) n++; }
    return { all: mean(all), tenth: mean(all.slice(0, all.length / 10)), towers: c.regions.filter((r) => { const own = new Set(r.cells.map((p) => p.join())); return c.instances.some((b) => (b.lift ?? 0) + b.h >= 7 * storey && own.has(`${b.x},${b.y}`)); }).length, hidden: n / whole }; };
  const before = of(allOver(4711, null, "commercial"));
  for (const { kind, shape, c } of TOWNS) if (kind === "commercial") {
    const now = of(c);
    assert.ok(now.all > before.all * 0.95 && now.tenth > before.tenth * 0.98 && now.towers > before.towers * 0.9, `${shape}: ${JSON.stringify([now, before])}`);
    assert.ok(now.hidden < before.hidden * 0.6, `${shape} hides ${now.hidden.toFixed(3)}, before ${before.hidden.toFixed(3)}`);
  }
});

test("what stands on a roof along a street is no higher than it is in from the edge", () => {
  let domes = 0, attics = 0;
  for (const { c } of TOWNS) { const cells = new Map(base(c).map((b) => [`${b.x},${b.y}`, b]));
    for (const p of c.instances) if (p.tower && p.up === undefined) {
      const b = cells.get(`${p.x},${p.y}`), inside = ([x, z]) => Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z), boxes = [{ ...p, lift: p.lift }, ...(p.cap ? capBoxes(p) : [])];
      p.cap ? domes++ : attics++;
      for (const o of boxes) assert.ok(o.lift + o.h - b.h <= inside([o.x0, (o.z0 + o.z1) / 2]) + 0.03, `${(o.lift + o.h - b.h).toFixed(3)} up, ${inside([o.x0, (o.z0 + o.z1) / 2]).toFixed(3)} in`);
    } }
  assert.ok(domes > 100 && attics > 100, `${domes} domes, ${attics} attics`);
});

test("a tower with many corners is closed, looks outward, and counts where one looks for what stands before him", () => {
  const box = { x0: 2, x1: 3.6, z0: 5, z1: 6.6, cut: 0.4 }, walls = wallsOf(box);
  assert.equal(walls.length, 8);
  for (const [[ax, az], [bx, bz], [nx, nz]] of walls) {
    const mid = [(ax + bx) / 2 - 2.8, (az + bz) / 2 - 5.8];
    assert.ok(nx * mid[0] + nz * mid[1] > 0.7 && Math.abs(nx * (bx - ax) + nz * (bz - az)) < EPS, "it looks in");
    // Left to right for whoever stands before it.
    assert.ok((bx - ax) * nz - (bz - az) * nx > 0);
    assert.equal(walls.filter(([p]) => Math.hypot(p[0] - bx, p[1] - bz) < EPS).length, 1, "a gap at a corner");
  }
  assert.equal(wallsOf({ ...box, cut: 0 }).length, 4);
  const ways = new Set();
  for (const { shape, c } of TOWNS) {
    const index = massIndex(c.instances, c.size);
    for (const b of c.instances) if (b.up !== undefined) for (const [x, y] of b.cells) assert.ok(index.byCell.get(y * c.size + x).includes(b), "one can see through it");
    for (const b of c.instances.filter((o) => o.cut).slice(0, 40)) manySided(b, c.tokens.terrain.relief, storey, (corners, n) => {
      const mid = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2], at = [mean(corners.map((p) => p[0])) - mid[0], mean(corners.map((p) => p[2])) - mid[1]];
      if (Math.abs(n[1]) < EPS) { ways.add(`${Math.round(n[0] * 10)},${Math.round(n[2] * 10)}`); if (corners.every((p) => p[1] <= b.lift + b.h + EPS)) assert.ok(n[0] * at[0] + n[2] * at[1] > 0, `${shape} looks in`); }
      for (const [px, py, pz] of corners) assert.ok(px >= b.x0 - 0.0351 && px <= b.x1 + 0.0351 && pz >= b.z0 - 0.0351 && pz <= b.z1 + 0.0351 && py >= b.lift - EPS && py <= b.lift + b.h + 0.031);
    });
    for (const { cap } of c.instances.filter((b) => b.cap && ROUND[b.cap.shape]).slice(0, 40)) {
      const boxes = capBoxes({ cap }); let up = 0;
      if (cap.shape !== "crown") assert.ok(Math.max(...boxes.map((o) => o.lift + o.h)) > cap.y + cap.rise * 0.75, `one sees through a ${cap.shape}`);
      for (const o of boxes) assert.ok(o.x0 >= cap.x0 && o.x1 <= cap.x1 && o.z0 >= cap.z0 && o.z1 <= cap.z1 && o.lift >= cap.y - EPS && o.lift + o.h <= cap.y + cap.rise + EPS);
      capShape(cap, terrain.relief, (corners, n) => { assert.ok(n[1] >= -EPS); for (const [px, py, pz] of corners) { up = Math.max(up, py); assert.ok(px >= cap.x0 - EPS && px <= cap.x1 + EPS && pz >= cap.z0 - EPS && pz <= cap.z1 + EPS && py >= cap.y - EPS); } });
      assert.ok(Math.abs(up - cap.y - cap.rise) < EPS, `${cap.shape} is not as high as it says`);
    }
  }
  assert.equal(ways.size, 8);
  // Its roof has the shape of its walls, and covers all of it.
  const { c } = TOWNS.find((t) => t.shape === "round");
  setTerrainTokens(c.tokens.terrain);
  const [{ geometry: { index, attributes: { position: p } } }] = buildBlocks(c.tiles, c.size, c.seed, c.districts).children.filter((o) => o.userData.role === "mass");
  for (const b of c.instances.filter((o) => o.cut).slice(0, 5)) {
    let area = 0;
    for (let i = 0; i < index.count; i += 3) { const at = [0, 1, 2].map((k) => index.getX(i + k)); if (at.every((k) => Math.abs(p.getY(k) - b.lift - b.h) < 1e-4 && p.getX(k) > b.x0 - 1e-4 && p.getX(k) < b.x1 + 1e-4 && p.getZ(k) > b.z0 - 1e-4 && p.getZ(k) < b.z1 + 1e-4)) { const [u, v, w] = at.map((k) => [p.getX(k), p.getZ(k)]); area += Math.abs((v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0])) / 2; } }
    assert.ok(Math.abs(area - ((b.x1 - b.x0) * (b.z1 - b.z0) - 2 * b.cut ** 2)) < 1e-3, `${area.toFixed(3)} of its roof`);
  }
});

test("towers of offices write in light on their own roof, a clock tower shows the time to four sides, government has no neon", () => {
  for (const { kind, shape, c } of TOWNS) {
    const plan = dressed(c), own = plan.signs.filter((s) => s.on);
    if (kind !== "commercial" || shape === "many") assert.equal(own.length, 0); else assert.ok(own.length > 40, `${shape}: ${own.length}`);
    for (const s of own) {
      const t = s.on, top = t.lift + t.h, long = s.kind === "tube" ? 0 : (s.count * s.cell) / 2;
      assert.ok(s.x - Math.abs(s.nz) * long >= t.x0 && s.x + Math.abs(s.nz) * long <= t.x1 && s.z - Math.abs(s.nx) * long >= t.z0 && s.z + Math.abs(s.nx) * long <= t.z1, "over the edge of its tower");
      assert.ok(s.y > top && s.y < top + 0.25);
      assert.equal(new Set(own.filter((o) => o.on.lot === t.lot).map((o) => o.hex)).size, 1, "a tower in two colours");
    }
    const names = plan.signs.filter((s) => ["pylon", "crown", "billboard"].includes(s.kind)).map((s) => [Math.floor(s.x), Math.floor(s.z)]), seen = new Set(names.map(String));
    for (const [x, z] of names) for (const [dx, dz] of [...FACES, [1, 1], [1, -1]]) assert.ok(!seen.has(`${x + dx},${z + dz}`), "two names side by side");
    if (kind === "government") assert.ok(plan.signs.every((s) => !["pylon", "crown", "billboard", "tube", "blade", "banner", "screen"].includes(s.kind)));
    const clocks = plan.signs.filter((s) => s.picture === "clock"), towers = c.instances.filter((b) => b.tower === "clock");
    assert.equal(clocks.length, towers.length * 4);
    for (const s of clocks) assert.ok(towers.some((b) => s.y - s.cell / 2 > b.lift && s.y + s.cell / 2 < b.lift + b.h && Math.min(Math.abs(s.x - b.x0), Math.abs(s.x - b.x1), Math.abs(s.z - b.z0), Math.abs(s.z - b.z1)) < 0.013));
    const crowns = c.instances.filter((b) => b.cap?.shape === "crown");
    for (const { cap } of crowns) assert.ok(plan.lamps.some((l) => l.hex === c.cfg.beacon && Math.abs(l.y - cap.y - cap.rise - 0.02) < EPS && l.x < cap.x1 && l.z < cap.z1));
  }
});

// ── What is drawn of them ──────────────────────────────────────────────────

test("a shaped roof stays over its house, looks outward, and is no steeper toward a street than the camera", () => {
  const seen = new Set();
  for (const c of CITIES) for (const { cap } of capsOf(c)) {
    seen.add(cap.shape + (cap.hip ? " hip" : ""));
    const mid = [(cap.x0 + cap.x1) / 2, (cap.z0 + cap.z1) / 2], chimneys = (cap.chimneys ?? []).map((k) => k.high);
    capShape(cap, terrain.relief, (corners, n) => {
      assert.ok(Math.abs(Math.hypot(...n) - 1) < EPS && n[1] >= -EPS, "it looks down");
      for (const [x, y, z] of corners) assert.ok(x >= cap.x0 - 0.0021 && x <= cap.x1 + 0.0021 && z >= cap.z0 - 0.0021 && z <= cap.z1 + 0.0021 && y >= cap.y - EPS && y <= cap.y + cap.rise + Math.max(0.0141, ...chimneys) + EPS);
      const x = mean(corners.map((p) => p[0])), z = mean(corners.map((p) => p[2]));
      if (Math.abs(n[1]) < EPS && [cap.x0, cap.x1].some((v) => Math.abs(v - x) < 0.003)) assert.ok(n[0] * (x - mid[0]) >= -EPS, "a gable looks in");
      if (Math.abs(n[1]) < EPS && [cap.z0, cap.z1].some((v) => Math.abs(v - z) < 0.003)) assert.ok(n[2] * (z - mid[1]) >= -EPS, "a gable looks in");
    });
    // Along a street no higher than it is in from the eaves; a gable end has paid with a storey.
    const wide = cap.axis === "x" ? cap.z1 - cap.z0 : cap.x1 - cap.x0;
    if (["gable", "vault"].includes(cap.shape)) for (let s = 0.02; s < 1; s += 0.02) assert.ok(cap.rise * highAt(cap, s) <= Math.min(s, 1 - s) * wide * 1.15 + 0.002, `${cap.shape} at ${s.toFixed(2)}`);
  }
  assert.deepEqual([...seen].sort(), ["gable", "gable hip", "monitor", "saw", "vault"]);
});

test("a shaped roof is closed: what looks along the house at each end is the whole of its outline", () => {
  const area = ([a, b, c, d]) => { const x = (p, q, r) => (q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1]); return Math.abs(x(a, b, c) + x(a, c, d)) / 2; };
  for (const shape of Object.keys(TOPS)) for (const hip of shape === "gable" ? [false, true] : [false]) for (const turned of [false, true]) {
    const cap = { shape, hip, turned, axis: "x", rise: 0.2, y: 0.8, x0: 3, x1: 8, z0: 2, z1: 4, wall: 1 }, ends = [0, 0]; let outline = 0;
    capShape(cap, terrain.relief, (corners, n) => { if (Math.abs(n[0]) > 0.05) ends[n[0] > 0 ? 1 : 0] += area(corners); });
    for (let s = 0.0005; s < 1; s += 0.001) outline += highAt(cap, s) * 0.2 * 2 * 0.001;
    for (const e of ends) assert.ok(Math.abs(e - outline) < outline * 0.02, `${shape}: ${e.toFixed(3)} of ${outline.toFixed(3)}`);
  }
});

test("nothing stands on a shaped roof but what is planned for it (roof_slopes.test.js), and nothing on a hall touches its frames", () => {
  let checked = 0;
  for (const c of CITIES) {
    const plan = dressed(c), capped = new Set(base(c).filter((b) => b.cap).map((b) => b.y * c.size + b.x)), cellOf = (t) => Math.floor(t.z) * c.size + Math.floor(t.x);
    const things = plan.roof.filter((t) => t.kind !== "rim").map((t) => [t, boxOfThing(t, SPANS[t.kind])]).concat(plan.rails.filter((t) => t.kind === "roof").map((t) => [t, boxOfRail(t)]), plan.signs.map((s) => [s, boxOfSign(s)]).filter(([, box]) => box));
    for (const [t] of things) assert.ok(t.cap || !capped.has(cellOf(t)), `a ${t.kind} on a shaped roof`);
    for (const d of c.decor) if (["mast", "tank", "garden"].includes(d.kind)) assert.ok(!capped.has(d.y * c.size + d.x));
    assert.ok(!c.instances.some((b) => b.sub && capped.has(b.y * c.size + b.x)));
    for (const b of base(c)) if (b.cap) roofRelief(b, plan.roofs, { size: c.size, pads: new Map() }, c.cfg.relief, () => assert.fail("a flat roof's relief under a shaped one"));
    for (const hall of hallsOf(c)) for (const box of frameGround(hall, c.cfg.frames)) for (const [t, own] of things) if (own.x1 > hall.x0 && own.x0 < hall.x1 && own.z1 > hall.z0 && own.z0 < hall.z1) { checked++; assert.ok(!touches(box, own, 0), `a ${t.kind} in a frame`); }
  }
  assert.ok(checked > 200, `${checked}`);
  // Behind long houses there is no crowd of small tops; where a block is lots as before they may stand.
  const c = CITIES.find((o) => o.n === 3 && o.seed === 4711), all = { ...c.districts, traits: c.districts.traits.map(() => KINDS.indexOf("government")) };
  setTerrainTokens(c.tokens.terrain);
  const tops = blockMassing(c.tiles, c.size, c.seed, all).instances.filter((b) => b.sub).length;
  assert.ok(tops < 80, `${tops} small tops`);
});

test("a post stands on the strip before a street, clear of doors, signs and shops; the girders cover no street", () => {
  let posts = 0;
  for (const c of CITIES) {
    const plan = dressed(c), { frames, relief } = c.cfg, hung = hungOn({ ...plan, posts: [] }, c.decor, facade, storey);
    assert.ok(frames.out + 0.05 < SETBACK, "it stands on the pavement");
    for (const t of plan.posts) {
      posts++;
      const cx = Math.floor(t.x - t.nx * 0.1), cy = Math.floor(t.z - t.nz * 0.1), along = t.nx ? t.z : t.x, side = t.nx > 0 ? 0 : t.nx < 0 ? 1 : t.nz > 0 ? 2 : 3;
      for (const half of [-frames.half, frames.half]) { const [x, y] = t.nx ? [cx, Math.floor(along + half)] : [Math.floor(along + half), cy]; assert.equal(c.at(x, y), 4); assert.ok(roadBy(c, x + t.nx, y + t.nz), "a post where people walk"); }
      for (const h of hung.get(`${side},${cx},${cy}`) ?? []) assert.ok(h.to <= along - frames.half + EPS || h.from >= along + frames.half - EPS, `a post before ${JSON.stringify(h)}`);
      for (const f of plan.front) assert.ok(Math.hypot(f.x - t.x, f.z - t.z) > 0.12, `a ${f.kind} in a post`);
    }
    for (const hall of hallsOf(c)) {
      const own = plan.posts.filter((t) => t.hall === hall); let highest = 0;
      frameShape(hall, own, frames, relief.shades, (corners, n) => {
        assert.ok(Math.abs(Math.hypot(...n) - 1) < EPS);
        for (const [x, y, z] of corners) {
          const inside = Math.min(x - hall.x0, hall.x1 - x, z - hall.z0, hall.z1 - z), up = y - hall.y;
          // Before the wall it is as far below the roof as it is out, on the roof no higher than it is in: at 45 degrees it hides nothing.
          const across = hall.axis === "x" ? Math.min(z - hall.z0, hall.z1 - z) : Math.min(x - hall.x0, hall.x1 - x);
          assert.ok(inside >= -frames.out - EPS && up <= across + EPS, `${up.toFixed(3)} up, ${across.toFixed(3)} in`);
          assert.equal(c.at(Math.floor(Math.max(hall.x0 + 0.02, Math.min(hall.x1 - 0.02, x))), Math.floor(Math.max(hall.z0 + 0.02, Math.min(hall.z1 - 0.02, z)))), 4);
          highest = Math.max(highest, up);
        }
      });
      assert.ok(highest >= 0.1); assert.ok(frameLines(hall, frames).length >= 4);
    }
  }
  assert.ok(posts > 50, `${posts} posts`);
});

test("every form of window has its glass where the light is read from, and no pier or ledge lies before any", () => {
  for (const form of ["plain", "band", "tall", "pair"]) for (const scale of [1, 2]) {
    const data = buildWindowData(5, { ...terrain.windows, density: 1, form }, scale), i = ((SLOT_TEX / 2) * WIN_TEX + SLOT_TEX / 2 - 3) * 4;
    assert.equal(data[i + 3], 255, `${form} ${scale}`);
    for (let k = 0; k < SHEET_SLOTS; k++) for (let y = 0; y < SLOT_TEX; y++) assert.equal(data[(y * WIN_TEX + k * SLOT_TEX) * 4 + 3], 0, `${form}: glass at the rim of its slot`);
  }
  let walls = 0;
  for (const c of CITIES.filter((o) => o.seed === 1000)) {
    const plan = dressed(c), hung = hungOn(plan, c.decor, facade, storey);
    for (const b of c.instances) FACES.forEach((dir, side) => {
      const { bays, pane } = baysOn(b, dir), [from, to] = dir[0] ? [b.z0, b.z1] : [b.x0, b.x1], slot = (to - from) / bays;
      assert.ok(Math.abs(pane.from + pane.to - 1) < EPS, "a pier stands on the line between two bays");
      wallRelief(b, side, plan.roofs, { hung, storey, bays, pane }, c.cfg.relief, (corners) => {
        const ls = corners.map((p) => (dir[0] ? p[2] : p[0])), ys = corners.map((p) => p[1]), [l0, l1, y0, y1] = [Math.min(...ls), Math.max(...ls), Math.min(...ys), Math.max(...ys)]; walls++;
        for (let s = b.sub ? 0 : 1; s < b.storeys; s++) { if (y1 <= (b.lift ?? 0) + (s + pane.sill) * storey + EPS || y0 >= (b.lift ?? 0) + (s + pane.head) * storey - EPS) continue; for (let i = 0; i < bays; i++) assert.ok(l1 <= from + (i + pane.from) * slot + EPS || l0 >= from + (i + pane.to) * slot - EPS, `${b.style} ${b.form}, habit ${c.n}`); }
      });
    });
  }
  assert.ok(walls > 10000);
});

// ── The kind of district is still read ─────────────────────────────────────

test("works smoke, and shops are as bright as the ruling says, whatever is built there", () => {
  for (const c of CITIES) {
    const plan = dressed(c), smoke = c.decor.filter((d) => d.kind === "smoke");
    if (base(c).filter((b) => b.style === "industrial").length > 150) assert.ok(smoke.filter((d) => d.style === "industrial").length >= 2, `habit ${c.n} of ${c.seed}: ${smoke.length} plumes`);
    // Over the chimney of a mill as over a stack.
    if (c.n === 3 && c.seed === 4711) assert.ok(smoke.some((d) => capsOf(c).some(({ cap }) => cap.chimneys?.[0].smoke && d.x + 0.5 > cap.x0 && d.x + 0.5 < cap.x1 && d.y + 0.5 > cap.z0 && d.y + 0.5 < cap.z1)), "no mill smokes");
    for (const d of smoke) { const b = base(c).find((o) => d.x + 0.5 >= o.x0 && d.x + 0.5 <= o.x1 && d.y + 0.5 >= o.z0 && d.y + 0.5 <= o.z1); assert.ok(b && d.top > b.h + 0.3, "smoke out of nothing"); }
    const loud = createLoudness({ road: (x, y) => roadBy(c, x, y), size: c.size, index: massIndex(c.instances, c.size) }, c.cfg.loudness), trait = Object.fromEntries(KINDS.map((k) => [k, true]));
    loud.add(loud.weigh(plan.signs));
    assert.ok(trait.commercial && Math.max(...loud.held) <= c.cfg.loudness.most + EPS, `${Math.max(...loud.held)}`);
    const styleAt = (x, y) => base(c).length && c.at(x, y) !== -1 && c.districts.traits[c.districts.owner[y * c.size + x]] === 2;
    const inside = loud.held.filter((_, i) => [-3, 0, 3].every((dx) => [-3, 0, 3].every((dy) => styleAt(Math.floor(loud.where[i].x) + dx, Math.floor(loud.where[i].z) + dy))));
    if (inside.length > 300) assert.ok(mean(inside) >= 0.95 && mean(inside) <= 1.8, `habit ${c.n} of ${c.seed}: ${mean(inside).toFixed(2)}% strong colour`);
  }
});

// ── Two cities ─────────────────────────────────────────────────────────────

test("two cities build different houses in the same kind of district, where they built the same before", () => {
  const seeds = [1000, 1037, 1074, 1111, 1148, 1185, 1222, 1259], type = (b) => `${b.form ?? ""} ${b.cap?.shape ?? ""}`;
  const mixes = seeds.map((seed) => { const w = cityWith(seed, 0), own = cityTokens(tokens, cityOf(seed, tokens)); setTerrainTokens(own.terrain); const out = {}; for (const b of base(blockMassing(w.tiles, w.size, seed, w.districts))) { const mix = (out[b.style] ??= {}); mix[type(b)] = (mix[type(b)] ?? 0) + 1; mix.all = (mix.all ?? 0) + 1; } return out; });
  const apart = (a, b) => { const keys = new Set([...Object.keys(a), ...Object.keys(b)]); keys.delete("all"); return [...keys].reduce((s, k) => s + Math.abs((a[k] ?? 0) / a.all - (b[k] ?? 0) / b.all), 0) / 2; }, all = [];
  mixes.forEach((a, i) => mixes.slice(i + 1).forEach((b) => KINDS.forEach((k) => { if (a[k]?.all >= 60 && b[k]?.all >= 60) all.push(apart(a[k], b[k])); })));
  assert.ok(all.length > 40 && mean(all) >= 0.5, `${mean(all).toFixed(2)} over ${all.length}`);
});

test("SCENE: houses cost no draw call, are there at every level, and open with the rest of the house", async () => {
  // Vaulted halls at its port, flat ones in its works.
  const { tiles, size, districts } = cityWith(1518, null), count = (scene) => { const out = { mass: [], all: 0 }; scene.traverse((o) => { if (o.isMesh) out.all++; if (o.isMesh && o.userData.role === "mass") out.mass.push(o); }); return out; };
  const stage = await openScene({ tiles, size, seed: 1518, districts }), { mass, all } = count(stage.scene);
  const { city } = stage.client.inspect(), halls = city.plan.posts.length;
  assert.ok(halls > 0, "this city has no hall");
  assert.equal(new Set(mass.map((o) => `${o.material.uuid} ${o.userData.chunk}`)).size, mass.length, "a mesh beside the houses'");
  assert.ok(all < 400);
  stage.client.setQuality("low");
  // The lowest level draws the first part of each mesh: the highest corner of the roofs is in it.
  const cap = city.mass && [...city.mass.byCell.values()].flat().map((b) => b.cap).find((o) => o?.shape === "vault");
  assert.ok(cap);
  let found = false;
  for (const o of mass) { const { index, attributes: { position: p } } = o.geometry; for (let i = 0; i < Math.min(index.count, o.geometry.drawRange.count) && !found; i++) { const k = index.getX(i); if (Math.abs(p.getY(k) - cap.y - cap.rise) < 1e-3 && p.getX(k) >= cap.x0 - 0.01 && p.getX(k) <= cap.x1 + 0.01 && p.getZ(k) >= cap.z0 - 0.01 && p.getZ(k) <= cap.z1 + 0.01) found = true; } }
  assert.ok(found, "its roof is gone at the lowest level");
  const [post] = city.plan.posts;
  assert.ok(mass.some(({ geometry: { index, attributes: { position: p }, drawRange } }) => { for (let i = 0; i < Math.min(index.count, drawRange.count); i++) { const k = index.getX(i); if (Math.abs(p.getY(k)) < 1e-3 && Math.hypot(p.getX(k) - post.x, p.getZ(k) - post.z) < 0.1 && (p.getX(k) - post.x) * post.nx + (p.getZ(k) - post.z) * post.nz >= tokens.dressing.frames.out - 1e-3) return true; } return false; }), "no post under a frame");
  stage.draw(streetView(size, { agents: [operative(8, 8)] }));
  for (const { material } of mass) { const shader = { ...THREE.ShaderLib.lambert, uniforms: {} }; material.onBeforeCompile(shader); assert.match(shader.fragmentShader, /if \(cutShare > cutGrain\(gl_FragCoord\.xy\)\) discard/); }
});

test("SCENE: domes and towers with many corners are there at every level", async () => {
  // The government of this city builds domed halls; here it has all of the city.
  const { tiles, size, districts } = cityWith(1361, null), own = { ...districts, traits: districts.traits.map(() => KINDS.indexOf("government")) };
  assert.equal(HABITS.government[cityOf(1361, tokens).houses.government].tower?.shape, "drum");
  const stage = await openScene({ tiles, size, seed: 1361, districts: own }), corners = [];
  stage.client.setQuality("low");
  stage.scene.traverse((o) => { if (o.isMesh && o.userData.role === "mass") { const { index, attributes: { position: p }, drawRange } = o.geometry; for (let i = 0; i < Math.min(index.count, drawRange.count); i++) { const k = index.getX(i); corners.push([p.getX(k), p.getY(k), p.getZ(k)]); } } });
  const drums = [...new Set([...stage.client.inspect().city.mass.byCell.values()].flat())].filter((b) => b.tower === "drum").slice(0, 5), has = (x, y, z, near) => corners.some((p) => Math.abs(p[0] - x) < near && Math.abs(p[1] - y) < 1e-3 && Math.abs(p[2] - z) < near);
  assert.equal(drums.length, 5);
  for (const { cap, lift, h, x1, z1, cut } of drums) {
    assert.ok(has((cap.x0 + cap.x1) / 2, cap.y + cap.rise, (cap.z0 + cap.z1) / 2, 0.08), "no dome");
    assert.ok(has(x1 + terrain.relief.eaves.out, lift + h - terrain.relief.eaves.over, z1 - cut, 0.03), "no bar round its walls");
  }
});
