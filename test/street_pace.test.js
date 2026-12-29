// test/street_pace.test.js — CE-1 (specs/10 3.2, D75/Q62, D77/Q80, era 16): everybody on the
// street walks at a person's pace, nobody jumps, and a patrol has a back.

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { CMD_ADVANCE_TICK } from "../engine/commands.js";
import { createInitialState, tileAt, AGENT_ACTIVE, AGENT_DOWNED } from "../engine/state.js";
import { generateCity } from "../engine/citygen.js";
import { convergePatrols, perceivedBy, hasLineOfSight } from "../engine/detection.js";
import { stepSpeed } from "../engine/agents.js";
import { TERRAIN_SPEED, isPassable, coverTier } from "../engine/terrain.js";
import { mirrorState } from "../engine/mirror.js";
import { buildView } from "../engine/view.js";
import { hashState } from "../engine/snapshot.js";
import { hashStateLocal } from "./fixture_hash.js";
import { onPavement, stepLength, gaitPose } from "../client/js/motion.js";
import { pavementOffset } from "../client/js/models.js";
import { FIGURE_HIP } from "../client/js/asset_factory.js";
import { json, openScene, streetView } from "./feel_scene.js";
import { makeWorld, placeAgent, RULES } from "./helpers.js";

const tokens = json("client/assets/metadata/style_tokens.json");

const PACE = RULES.pace, SEEDS = Array.from({ length: 20 }, (_, i) => 1000 + i * 137);
const tick = (s) => apply(s, { type: CMD_ADVANCE_TICK });
const at = (m) => [m.x * 256 + m.offX, m.y * 256 + m.offY];
const moved = (a, b) => { const [p, q] = [at(a), at(b)]; return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]); };
const DIR = { 0: [1, 0], 2: [0, -1], 4: [-1, 0], 6: [0, 1] };

test("nobody on foot moves more than his pace in one tick, over 20 cities, called out or not", () => {
  let rounds = 0, chases = 0, runs = 0;
  for (const seed of SEEDS) {
    let s = makeWorld({ seed });
    for (let t = 0; t < 900; t++) {
      const before = s;
      s = tick(s);
      if (t % 330 === 100) { const p = s.patrols[t % s.patrols.length]; convergePatrols(s, s.districts[p.districtId].coreX, s.districts[p.districtId].coreY, RULES.detection); }
      for (const [i, p] of s.patrols.entries()) {
        const was = before.patrols[i], chasing = was.alertTicks > 0, step = moved(was, p);
        assert.ok(step <= (chasing ? Math.ceil(PACE.patrol.alerted * 384 / 358) : PACE.patrol.round), `seed ${seed} tick ${t}: patrol ${p.id} moved ${step}`);
        assert.ok(isPassable(tileAt(s.map, p.x, p.y)), `seed ${seed}: patrol ${p.id} stands in a wall`);
        if (step) chasing ? chases++ : rounds++;
      }
      for (const [i, c] of s.civilians.entries()) {
        const step = moved(before.civilians[i], c), top = c.fleeTicks > 0 ? PACE.civilian.running[1] : PACE.civilian.stroll[1];
        assert.ok(step <= top, `seed ${seed} tick ${t}: passer-by ${c.id} moved ${step}`);
        if (c.fleeTicks > 0 && step) runs++;
      }
    }
  }
  assert.ok(rounds > 1e5 && chases > 1000, `rounds ${rounds}, chases ${chases}, running ${runs}`);
});

test("a round is walked at its pace: no stop, no hurry, corners included", () => {
  let s = makeWorld();
  const start = s.patrols.map(at), way = s.patrols.map(() => 0);
  for (let t = 0; t < 500; t++) { const was = s; s = tick(s); s.patrols.forEach((p, i) => { way[i] += moved(was.patrols[i], p); }); }
  assert.equal(start.length, s.patrols.length);
  // Net of the two or three places where the round turns round on its heel.
  for (const w of way) assert.ok(w > 495 * PACE.patrol.round && w <= 500 * PACE.patrol.round, `${w}`);
});

test("the pace is data: another block, another street", () => {
  const rules = { ...RULES, pace: { ...PACE, patrol: { round: 17, alerted: 40 }, civilian: { stroll: [2, 2], running: [3, 3] } } };
  let s = createInitialState({ seed: 4711, size: 64, rules, city: generateCity(4711, 64, RULES.citygen) });
  let was = s, way = 0;
  for (let t = 0; t < 300; t++) { was = s; s = tick(s); way += moved(was.patrols[0], s.patrols[0]); }
  // Whole, but for a turn on his heel: what is left of a tick at a corner is walked after it.
  assert.ok(way <= 300 * 17 && way > 300 * 17 - 3 * 34, `${way} of ${300 * 17}`);
  assert.ok(s.civilians.every((c, i) => moved(was.civilians[i], c) <= 2));
});

test("whoever is after you beats MOVE and loses to HURRY, on every ground he can stand on", () => {
  for (const tile of Object.keys(TERRAIN_SPEED).map(Number).filter(isPassable)) {
    const s = makeWorld();
    s.map.cells.fill(tile);
    s.patrols = [{ ...s.patrols[0], x: 10, y: 10, offX: 0, offY: 0, alertTicks: 99, targetX: 20, targetY: 10 }];
    const me = placeAgent(s, { cellX: 40, cellY: 40 });
    const speed = (stance) => stepSpeed(s, RULES.agents, Object.assign(me, { stance }));
    const chase = moved(s.patrols[0], tick(s).patrols[0]);
    assert.ok(speed(1) < chase && chase < speed(2), `tile ${tile}: MOVE ${speed(1)}, patrol ${chase}, HURRY ${speed(2)}`);
    if (![8, 9].includes(tile)) assert.ok(PACE.patrol.round < speed(1), `tile ${tile}: a round outruns MOVE`);   // rounds keep off yards and broken ground
  }
});

test("a sneaking operative keeps step with the passers-by on a street", () => {
  const s = makeWorld(), me = placeAgent(s, { cellX: 5, cellY: 5, stance: 0 });
  s.map.cells.fill(1);
  const sneak = stepSpeed(s, RULES.agents, me);
  assert.ok(PACE.civilian.stroll[0] <= sneak && sneak <= PACE.civilian.stroll[1]);
});

test("a round has no gaps: every step is one cell, the last back to the first too", () => {
  for (const seed of SEEDS) for (const size of [64, 128]) {
    if (size === 128 && seed > 1500) continue;
    for (const p of generateCity(seed, size, RULES.citygen).patrols) p.route.forEach((a, i) => {
      const b = p.route[(i + 1) % p.route.length];
      assert.equal(Math.abs(a.x - b.x) + Math.abs(a.y - b.y), 1, `seed ${seed} patrol ${p.id}: ${a.x},${a.y} to ${b.x},${b.y}`);
    });
  }
});

test("on the first tick every patrol already faces the way he goes", () => {
  for (const seed of SEEDS) {
    const s = makeWorld({ seed }), next = tick(s);
    s.patrols.forEach((p, i) => {
      const [dx, dy] = DIR[p.facing], [a, b] = [at(p), at(next.patrols[i])];
      assert.deepEqual([Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])], [dx, dy], `seed ${seed} patrol ${p.id}`);
    });
  }
});

test("called out he walks the streets to the place, waits there, and walks back to his round", () => {
  let s = makeWorld();
  const p0 = s.patrols[0], left = () => s.patrols[0];
  // A street some way off his round, round a corner.
  let goal = null;
  for (let y = 1; y < 63 && !goal; y++) for (let x = 1; x < 63; x++) {
    const d = Math.abs(x - p0.x) + Math.abs(y - p0.y);
    if (tileAt(s.map, x, y) === 1 && s.reachable[y * 64 + x] && d > 7 && d <= 10 && x !== p0.x && y !== p0.y && !hasLineOfSight(s.map, p0.x, p0.y, x, y)
      && !p0.route.some((r) => r.x === x && r.y === y)) { goal = { x, y }; break; }
  }
  assert.ok(goal);
  s.patrols = [p0];
  convergePatrols(s, goal.x, goal.y, { ...RULES.detection, burnCooldownTicks: 900 });
  let there = -1, stood = 0;
  for (let t = 0; t < 900; t++) { const was = s; s = tick(s); if (left().x === goal.x && left().y === goal.y && left().offX === 0 && left().offY === 0) { if (there < 0) there = t; if (moved(was.patrols[0], left()) === 0) stood++; } }
  assert.ok(there > 0, "he never got there");
  assert.ok(stood > 100, "he did not wait");
  let back = -1;
  for (let t = 0; t < 3000 && back < 0; t++) { const was = s; s = tick(s); assert.ok(moved(was.patrols[0], left()) <= PACE.patrol.round); if (p0.route.some((r) => r.x === left().x && r.y === left().y) && left().routeIdx !== p0.routeIdx) back = t; }
  assert.ok(back > 0, "he never went on with his round");
});

// A square of open street, a patrol in the middle looking east, an operative somewhere.
function square({ dx, dy, stance = 0, walking = false, facing = 0, tile = 1, more = {} }) {
  const s = makeWorld();
  s.map.cells.fill(tile); s.cameras = []; s.beams = []; s.civilians = [];
  s.patrols = [{ id: 0, districtId: 0, x: 30, y: 30, offX: 0, offY: 0, facing, route: [], routeIdx: 0, targetX: -1, targetY: -1, alertTicks: 0, stunnedUntil: 0, ...more }];
  const me = placeAgent(s, { cellX: 30 + dx, cellY: 30 + dy, stance });
  if (walking) { me.moveProgress = 1; me.targetX = me.x + 2560; }
  return { s, me };
}
const notices = (o) => { const { s, me } = square(o); return !!perceivedBy(s, RULES.detection, RULES.agents, me, 0); };
const reach = (dir, stance, o = {}) => { for (let d = 12; d > 0; d--) if (notices({ dx: dir[0] * d, dy: dir[1] * d, stance, ...o })) return d; return 0; };

test("Q80: a patrol sees as far as ever in front and to the side, and half as far behind", () => {
  for (const facing of [0, 2, 4, 6]) {
    const [fx, fy] = DIR[facing], ahead = [fx, fy], behind = [-fx, -fy], left = [fy, -fx], right = [-fy, fx];
    for (const [stance, front, back] of [[1, 6, 3], [0, 5, 2], [2, 7, 4]]) {
      assert.equal(reach(ahead, stance, { facing }), front, `ahead, stance ${stance}`);
      assert.equal(reach(left, stance, { facing }), front, "left"); assert.equal(reach(right, stance, { facing }), front, "right");
      assert.equal(reach(behind, stance, { facing }), back, `behind, stance ${stance}`);
    }
  }
});

test("Q80: ears have no front: what is heard is heard behind him as well", () => {
  // In an alley, cover hides whoever stands behind him; his steps give him away.
  const alley = { tile: 2, dx: -2, dy: 0 };
  assert.equal(coverTier(2), 2);
  assert.equal(notices({ ...alley, stance: 1 }), false, "standing");
  assert.equal(notices({ ...alley, stance: 1, walking: true }), true, "MOVE is heard at two cells");
  assert.equal(notices({ ...alley, stance: 0, walking: true }), false, "SNEAK is not");
  assert.equal(notices({ tile: 2, dx: -4, dy: 0, stance: 2, walking: true }), true, "HURRY is heard at four");
});

test("a patrol that is out stands where he was, sees nobody, takes nobody and hears no call", () => {
  let s = makeWorld();
  const p = s.patrols[0];
  s.patrols = [{ ...p, stunnedUntil: 50 }];
  const me = placeAgent(s, { cellX: p.x, cellY: p.y });
  assert.equal(perceivedBy(s, RULES.detection, RULES.agents, me, 0), null);
  assert.equal(convergePatrols(s, p.x, p.y, RULES.detection), 0);
  Object.assign(me, { state: AGENT_DOWNED, condition: 0 });
  for (let t = 0; t < 48; t++) s = tick(s);
  assert.equal(moved(p, s.patrols[0]), 0);
  assert.equal(s.agents[0].state, AGENT_DOWNED, "taken by a man who lies there himself");
  for (let t = 0; t < 6; t++) s = tick(s);
  assert.ok(moved(p, s.patrols[0]) > 0, "he never got up");
  assert.notEqual(s.agents[0].state, AGENT_DOWNED, "awake, he takes whoever lies beside him");
});

test("the view says which way a patrol in sight faces and where in his cell he is, and no more", () => {
  const s = makeWorld(), p = s.patrols[0];
  placeAgent(s, { cellX: p.x, cellY: p.y });
  const { patrols } = buildView(s, 0, RULES.detection), mine = patrols.find((q) => q.id === p.id);
  assert.deepEqual(Object.keys(mine).sort(), ["alerted", "disabled", "facing", "id", "offX", "offY", "x", "y"]);
  assert.equal(mine.facing, p.facing);
  assert.ok(s.patrols.length > patrols.length, "one far away is not sent");
  const later = tick(tick(tick(s))), c = later.civilians.find((o) => o.offX || o.offY);
  placeAgent(later, { cellX: c.x, cellY: c.y });
  const crowd = buildView(later, 0, RULES.detection).civilians.find((o) => o.id === c.id);
  assert.deepEqual([crowd.offX, crowd.offY], [c.offX, c.offY]);
});

test("where in his cell a man is, and which way a patrol faces, are in both hashes and in the copy", () => {
  for (const [list, field] of [["patrols", "offX"], ["patrols", "offY"], ["patrols", "facing"], ["civilians", "offX"], ["civilians", "offY"]]) {
    const a = makeWorld(), b = makeWorld();
    b[list][0][field] += 2;
    assert.notEqual(hashState(a), hashState(b), `${list}.${field} is not hashed`);
    assert.equal(hashState(b), hashStateLocal(b));
    const next = tick(b);
    next[list][0][field] += 1;
    assert.notEqual(next[list][0], b[list][0]);
  }
});

test("a mirrored city walks its rounds as the mirror image, to the 256th", () => {
  // At a pace that stops him on the very edge of a cell, where the two could differ.
  const rules = { ...RULES, pace: { ...PACE, patrol: { round: 16, alerted: 32 } } };
  let a = createInitialState({ seed: 1548, size: 64, rules, city: generateCity(1548, 64, RULES.citygen) });
  for (let t = 0; t < 37; t++) a = tick(a);       // everybody between two cells
  let b = mirrorState(a);
  a.civilians.forEach((c, i) => assert.equal(b.civilians[i].offX, (-c.offX) | 0));
  for (let t = 0; t < 400; t++) { a = tick(a); b = tick(b); }
  const m = mirrorState(a);
  for (const [i, p] of m.patrols.entries()) for (const k of ["x", "y", "offX", "offY", "facing", "routeIdx"]) assert.equal(b.patrols[i][k], p[k], `patrol ${i} ${k}`);
});

// ── What is drawn ─────────────────────────────────────────────────────────

const roads = (s) => (x, y) => pavementOffset(s.map.cells, s.size, x, y, 1);
test("drawn on the pavement nobody jumps: not at the edge of a cell, not at a corner, not across a street", () => {
  let far = 0;
  for (const seed of SEEDS.slice(0, 6)) {
    let s = makeWorld({ seed });
    for (let t = 0; t < 900; t++) {
      const was = s; s = tick(s);
      for (const [list, top] of [["patrols", PACE.patrol.round], ["civilians", PACE.civilian.running[1]]]) s[list].forEach((m, i) => {
        const a = onPavement(was[list][i], roads(s)), b = onPavement(m, roads(s));
        far = Math.max(far, Math.hypot(a.x - b.x, a.z - b.z) * 256 / top);
        assert.ok(Math.hypot(b.x - m.x - 0.5, b.z - m.y - 0.5) < 0.95, "drawn away from where he is");
      });
    }
  }
  assert.ok(far > 0.9 && far < 1.9, `the longest drawn step is ${far} of his pace`);
});

// How far a foot is dragged in one step, in cells: how far it gets from where it was put down in
// front of him until it leaves the ground behind.
function slide(speed) {
  const hip = FIGURE_HIP * tokens.scale.figure, step = stepLength(speed, tokens.walk.steps);
  const foot = (phase) => phase * step + hip * Math.sin(gaitPose({ speed, phase, going: 1 }, tokens.walk, hip).leg);
  let far = 0;
  for (let i = 0; i <= 200; i++) far = Math.max(far, Math.abs(foot(0.5 + i / 200) - foot(0.5)));
  return far;
}
test("feet hold the ground at the pace of the street, and for an operative who sneaks", () => {
  const cells = (units) => (units * 10) / 256;
  for (const units of [...PACE.civilian.stroll, PACE.patrol.round]) assert.ok(slide(cells(units)) < 0.1 * stepLength(cells(units), tokens.walk.steps), `${units}: ${slide(cells(units))}`);
  assert.ok(slide(10 / 3) > 0.5, "the pace of era 15, or this measures nothing");
});

test("every passer-by has a pace of his own and keeps it", () => {
  let s = makeWorld({ seed: 1548 });
  const steps = s.civilians.map(() => []);
  for (let t = 0; t < 400; t++) { const was = s; s = tick(s); s.civilians.forEach((c, i) => { if (!c.fleeTicks) steps[i].push(moved(was.civilians[i], c)); }); }
  const own = steps.map((all) => {
    // All but the few ticks in which he turns on his heel or has nowhere to go.
    const pace = Math.max(...all), at = all.filter((n) => n === pace).length;
    assert.ok(at > 0.9 * all.length, `${at} of ${all.length} at ${pace}`);
    return pace;
  });
  assert.deepEqual([...new Set(own)].sort(), PACE.civilian.stroll);
});

test("the triangle on the radar stands where the patrol is and points where he looks", async () => {
  await openScene({ tiles: new Uint8Array(16 * 16).fill(1), size: 16 });      // loads the marks
  const { createMinimap } = await import("../client/js/minimap.js");
  const seen = [], ctx = new Proxy({}, { get: (o, k) => o[k] ?? (k === "beginPath" ? () => seen.push([]) : k === "lineTo" ? (x, y) => seen.at(-1).push([x, y]) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const radar = createMinimap({ getContext: () => ctx, clientWidth: 160, width: 160, height: 160 });
  for (const facing of [0, 2, 4, 6]) {
    seen.length = 0;
    radar.draw(streetView(16, { agents: [], patrols: [{ id: 1, x: 5, y: 8, offX: 64, offY: -64, facing, alerted: 0, disabled: 0 }] }));
    const [points, ...more] = seen.filter((p) => p.length === 3);
    assert.equal(more.length, 0);
    const [x, y] = [5.25 * 10, 7.75 * 10], tip = points.reduce((a, b) => (Math.hypot(b[0] - x, b[1] - y) > Math.hypot(a[0] - x, a[1] - y) ? b : a));
    const [dx, dy] = DIR[facing], far = Math.hypot(tip[0] - x, tip[1] - y);
    assert.ok(far > 2 && far < 4 && Math.abs((tip[0] - x) / far - dx) < 0.01 && Math.abs((tip[1] - y) / far - dy) < 0.01, `facing ${facing}: ${points}`);
  }
});
