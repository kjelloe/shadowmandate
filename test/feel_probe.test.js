// test/feel_probe.test.js — the arithmetic of debugging/dbg_feel.mjs. A probe
// that miscounts would judge every later slice of specs/10 wrongly.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CLASSES, TILE_CLASS, GROUND_CLASSES, seededRandom, roadAxis, pickSpots, pickWalks, spotsInside,
  percentile, pictureShares, hiddenStats, wallToWall, jumpStats, arrivalTimes,
} from "../debugging/feel_lib.mjs";
import { TILE_COUNT } from "../engine/terrain.js";
import { findPath } from "../engine/pathfind.js";
import { makeWorld } from "./helpers.js";

test("every engine tile and every group maps to a class that is counted", () => {
  assert.equal(TILE_CLASS.length, TILE_COUNT);
  for (const c of [...TILE_CLASS, ...GROUND_CLASSES]) assert.ok(CLASSES.includes(c), c);
  assert.ok(CLASSES.length * 10 < 256, "the class codes no longer fit in one colour channel");
});

test("shares add up, and a frame with no pixels is an error, not a zero", () => {
  const s = pictureShares({ road: 10, pavement: 5, alley: 5, wall: 30, window: 5, roof: 40, void: 5 });
  assert.equal(s.ground, 20);
  assert.equal(s.otherGround, 5);
  assert.equal(s.face, 35);
  assert.equal(s.ground + s.face + s.roof + s.void, 100);
  assert.throws(() => pictureShares({}));
  assert.throws(() => hiddenStats([]));
});

test("hidden means less than a fifth, and the bar for CF-1 is 60%", () => {
  const h = hiddenStats([0, 0.19, 0.2, 0.6, 1]);
  assert.deepEqual([h.underFifth, h.gone, h.atLeast60, h.whole], [40, 20, 40, 20]);
  assert.equal(percentile([3, 1, 2]), 2);
  assert.equal(percentile([]), null);
});

test("wall to wall is the free width, and null beside open ground", () => {
  const north = { x0: 0, x1: 4, z0: 0, z1: 1.8 }, south = { x0: 0, x1: 4, z0: 3.2, z1: 5 };
  assert.ok(Math.abs(wallToWall([north, south], 2, 2.5, 0) - 1.4) < 1e-9);
  assert.equal(wallToWall([north], 2, 2.5, 0), null);
});

test("spots stand at the kerb of a street and walks step three-quarters of a cell", () => {
  const world = makeWorld(), tiles = Array.from(world.map.cells), { size } = world;
  const spots = pickSpots(tiles, size, 40, seededRandom());
  assert.deepEqual(spots, pickSpots(tiles, size, 40, seededRandom()), "the sample must repeat");
  for (const s of spots) {
    const axis = roadAxis(tiles, size, Math.floor(s.x), Math.floor(s.y));
    const off = [Math.abs((s.x % 1) - 0.5), Math.abs((s.y % 1) - 0.5)];
    assert.ok(axis < 0 ? off[0] + off[1] < 1e-9 : Math.abs(off[axis === 0 ? 1 : 0] - 0.4) < 1e-9);
  }
  const [route] = pickWalks(tiles, size, 1, seededRandom(), (a, b) => findPath(world.map, a[0], a[1], b[0], b[1]));
  const along = Math.hypot(route[1].x - route[0].x, route[1].y - route[0].y);
  assert.ok(Math.abs(along - 0.75) < 1e-9, `first step ${along}`);
});

test("a glide is even, and a slideshow of the same length is not", () => {
  const glide = jumpStats(Array(60).fill(2)), steps = jumpStats(Array.from({ length: 60 }, (_, i) => (i % 6 ? 0 : 12)));
  assert.equal(glide.uneven, 0);
  assert.equal(glide.mean, steps.mean);
  assert.ok(steps.uneven > 1.5, `uneven ${steps.uneven}`);
  assert.equal(steps.worst, 12);
  assert.throws(() => jumpStats([]));
  const at = arrivalTimes(400, seededRandom(5));
  assert.ok(at.every((t, i) => !i || t >= at[i - 1]), "views in order");
  assert.ok(at.some((t, i) => i && t - at[i - 1] > 140), "no view was ever late");
});

test("a place inside a district has nothing but that district round it, and no place counts twice", () => {
  const world = makeWorld(), tiles = Array.from(world.map.cells), { size } = world;
  const districts = { owner: world.districtOwner, traits: world.districts.map((d) => d.trait) };
  const inside = spotsInside(pickSpots(tiles, size, 1500, seededRandom(4242)), size, districts, 5);
  assert.ok(Object.keys(inside).length >= 3, `${Object.keys(inside)}`);
  for (const [trait, spots] of Object.entries(inside)) {
    assert.ok(spots.length && spots.length <= 5);
    assert.equal(new Set(spots.map((s) => `${Math.floor(s.x)},${Math.floor(s.y)}`)).size, spots.length);
    for (const s of spots) for (const dx of [-3, 0, 3]) for (const dy of [-3, 0, 3]) {
      assert.equal(String(districts.traits[districts.owner[(Math.floor(s.y) + dy) * size + Math.floor(s.x) + dx]]), trait);
    }
  }
});
