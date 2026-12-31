// test/honest_lines.test.js — a line between two cells is clear both ways or not at all, and water
// stops neither sight nor shots (S03, S04; D75: Q75, Q78; era 18).

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { areaGridFor } from "../engine/areas.js";
import { hasLineOfSight, perceivedBy } from "../engine/detection.js";
import { buildView } from "../engine/view.js";
import { ITEM_DISRUPTOR, ITEM_SIDEARM } from "../engine/combat.js";
import { CMD_ADVANCE_TICK, CMD_USE_ITEM } from "../engine/commands.js";
import { DET_NOTICED } from "../engine/state.js";
import { aimMarks } from "../client/js/hand.js";
import { makeWorld, placeAgent, RULES } from "./helpers.js";

const STREET = 1, BLOCK = 4, WATER = 10, NEVER = 1_000_000;
// As far as anybody sees: a patrol in a tense district, at somebody who hurries.
const FARTHEST = 8;

const offsets = (reach) => {
  const out = [];
  for (let dy = 0; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    if (Math.abs(dx) + dy <= reach && (dy > 0 || dx > 0)) out.push([dx, dy]);
  }
  return out;
};
function oneWay(map, open, reach) {
  const found = [];
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
    if (!open(x, y)) continue;
    for (const [dx, dy] of offsets(reach)) {
      const u = x + dx, v = y + dy;
      if (u < 0 || u >= map.width || v >= map.height || !open(u, v)) continue;
      if (hasLineOfSight(map, x, y, u, v) !== hasLineOfSight(map, u, v, x, y)) found.push([x, y, u, v]);
    }
  }
  return found;
}

// Streets everywhere, nobody about; `tiles`: { "x,y": terrain }.
function plain(tiles = {}) {
  const s = makeWorld();
  const cells = s.map.cells.map(() => STREET);
  for (const [at, tile] of Object.entries(tiles)) { const [x, y] = at.split(",").map(Number); cells[y * s.size + x] = tile; }
  return Object.assign(s, { map: { ...s.map, cells }, patrols: [], cameras: [], beams: [], civilians: [] });
}
const patrolAt = (x, y, facing = 0) => ({ id: 0, districtId: 0, x, y, offX: 0, offY: 0, facing, route: [], routeIdx: 0, targetX: -1, targetY: -1, alertTicks: 0, stunnedUntil: 0 });
const cameraAt = (x, y) => ({ id: 0, siteId: 0, cellX: x, cellY: y, baseFacing: 0, span: 0, dwellTicks: 100, phase: 0, arc: 4, range: 9, disabledUntil: 0 });
const seenBy = (s) => perceivedBy(s, RULES.detection, RULES.agents, s.agents[0], 0);
const refusal = (s) => s.events.find((e) => e.type === "rejected")?.reason ?? null;
const armed = (s, slot, id = 0) => { s.agents[id].drawn = slot + 1; return s; };

test("Q78: no pair of street cells is clear in one direction only, 20 cities", () => {
  for (let seed = 1000; seed < 1020; seed++) {
    const s = makeWorld({ seed });
    assert.deepEqual(oneWay(s.map, (x, y) => !!s.reachable[y * s.size + x], FARTHEST).slice(0, 3), [], `seed ${seed}`);
  }
});

test("Q78: nor in a compound of any kind", () => {
  const seen = new Set();
  for (const seed of [4711, 90210]) {
    const s = makeWorld({ seed });
    for (const site of s.sites) {
      const { tiles } = areaGridFor(s, site.id, RULES.areas), { width, height } = RULES.areas;
      seen.add(site.type);
      assert.deepEqual(oneWay({ width, height, cells: tiles }, (x, y) => tiles[y * width + x] !== BLOCK, 6).slice(0, 3), [], `seed ${seed} site ${site.id}`);
    }
  }
  assert.ok(seen.size > 2);
});

// (0,0) to (3,1): from one end the walk passes (1,0) and (2,1), from the other (2,1), (1,0) or a neighbour of them.
function halfOpen() {
  for (const at of ["31,30", "31,31", "32,30", "32,31", "33,30", "33,31"]) for (const [x, y] of [[33, 31], [32, 32], [34, 31], [31, 33], [32, 33]]) {
    const { map } = plain({ [at]: BLOCK }), clear = walked(map, 30, 30, x, y), back = walked(map, x, y, 30, 30);
    if (clear !== back) return { at, x, y };
  }
  throw new Error("no corner that the walk rounds differently");
}
// The walk alone, as it was read until era 17.
function walked(map, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), err = dx - dy, x = x0, y = y0;
  while (x !== x1 || y !== y1) {
    if ((x !== x0 || y !== y0) && map.cells[y * map.width + x] === BLOCK) return false;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += Math.sign(x1 - x0); }
    if (e2 < dx) { err += dx; y += Math.sign(y1 - y0); }
  }
  return true;
}

test("Q78: round a corner where one of two would see the other, neither does", () => {
  const { at, x, y } = halfOpen();
  for (const [from, to] of [[[30, 30], [x, y]], [[x, y], [30, 30]]]) {
    for (const tiles of [{}, { [at]: BLOCK }]) {
      const s = plain(tiles), open = !tiles[at];
      placeAgent(s, { cellX: to[0], cellY: to[1], stance: 0 });
      // Facing him, so that his back has no part in it.
      s.patrols = [0, 1, 2, 3, 4, 5, 6, 7].map((facing) => ({ ...patrolAt(...from, facing), id: facing }));
      assert.equal(!!seenBy(s), open, `patrol from ${from}, ${at}`);
      Object.assign(s, { patrols: [], cameras: [cameraAt(...from)] });
      assert.equal(!!seenBy(s), open, `camera from ${from}, ${at}`);
    }
  }
});

test("Q75: a patrol and a camera look across water, and a building still stops them", () => {
  for (const [tile, sees] of [[STREET, true], [WATER, true], [BLOCK, false]]) {
    const s = plain({ "31,30": tile, "32,30": tile });
    placeAgent(s, { cellX: 33, cellY: 30, stance: 0 });
    s.patrols = [patrolAt(30, 30)];
    assert.equal(!!seenBy(s), sees, `patrol, terrain ${tile}`);
    assert.equal(apply(s, { type: CMD_ADVANCE_TICK }).agents[0].detection === DET_NOTICED, sees);
    Object.assign(s, { patrols: [], cameras: [cameraAt(30, 30)] });
    assert.equal(!!seenBy(s), sees, `camera, terrain ${tile}`);
  }
});

test("one building is enough, also right beside him, and what stands on a wall sees from it", () => {
  for (const [far, wall] of [[32, 31], [33, 31], [33, 32]]) {
    const { map } = plain({ [`${wall},30`]: BLOCK });
    assert.deepEqual([hasLineOfSight(map, 30, 30, far, 30), hasLineOfSight(map, far, 30, 30, 30)], [false, false], `${far} behind ${wall}`);
  }
  const s = plain({ "30,30": BLOCK });
  placeAgent(s, { cellX: 33, cellY: 30, stance: 0 });
  s.cameras = [cameraAt(30, 30)];
  assert.ok(seenBy(s), "a camera on a building is not blinded by it");
});

test("Q75: both weapons reach across a canal, and he can shoot back", () => {
  const s = plain({ "31,30": WATER });
  placeAgent(s, { agentId: 0, firmId: 0, cellX: 30, cellY: 30 });
  placeAgent(s, { agentId: 1, firmId: 1, cellX: 32, cellY: 30 });
  for (const [id, other] of [[0, 1], [1, 0]]) {
    const shot = apply(armed(structuredClone(s), ITEM_SIDEARM, id), { type: CMD_USE_ITEM, agentId: id, slot: ITEM_SIDEARM, targetAgentId: other });
    assert.equal(refusal(shot), null);
    assert.ok(shot.agents[other].condition < s.agents[other].condition);
  }
  s.patrols = [patrolAt(32, 30)];
  const out = apply(armed(s, ITEM_DISRUPTOR), { type: CMD_USE_ITEM, agentId: 0, slot: ITEM_DISRUPTOR, patrolId: 0 });
  assert.ok(out.patrols[0].stunnedUntil > out.tick);
});

test("S04: nobody shoots AT water: there is nobody on it", () => {
  const s = plain({ "31,30": WATER, "32,30": WATER });
  placeAgent(s, { cellX: 30, cellY: 30 });
  for (const slot of [ITEM_SIDEARM, ITEM_DISRUPTOR]) {
    for (const cellX of [31, 32]) assert.equal(refusal(apply(armed(structuredClone(s), slot), { type: CMD_USE_ITEM, agentId: 0, slot, cellX, cellY: 30 })), "no_line_of_fire");
  }
});

test("what the page marks as in reach can be hit, and what it marks as blocked is refused for that reason", () => {
  // Every street cell round a stretch of quay in a real city, with the rules' own range and a longer one.
  const base = makeWorld({ seed: 1000 }), n = base.size, wide = structuredClone(RULES);
  wide.combat.items.sidearm.range = wide.combat.items.disruptor.range = 5;
  const quays = [];
  for (let y = 6; y < n - 6; y++) for (let x = 6; x < n - 6; x++) {
    if (base.reachable[y * n + x] && base.map.cells[y * n + x + 1] === WATER) quays.push([x, y]);
  }
  assert.ok(quays.length > 3, "the test needs a port");
  const answers = { clear: 0, blocked: 0 };
  for (const rules of [RULES, wide]) for (const [x, y] of quays.slice(0, 6)) for (const [dx, dy] of offsets(5)) for (const slot of [ITEM_SIDEARM, ITEM_DISRUPTOR]) {
    if (!base.reachable[(y + dy) * n + x + dx]) continue;
    const s = { ...base, rules, agents: base.agents.map((a) => ({ ...a, contractIds: [] })), patrols: slot === ITEM_DISRUPTOR ? [patrolAt(x + dx, y + dy)] : [], cameras: [], beams: [], civilians: [] };
    placeAgent(s, { agentId: 0, firmId: 0, cellX: x, cellY: y });
    if (slot === ITEM_SIDEARM) placeAgent(s, { agentId: 1, firmId: 1, cellX: x + dx, cellY: y + dy });
    armed(s, slot);
    const [mark] = aimMarks(buildView(s, 0, rules.detection));
    if (!mark) continue;
    const shot = apply(s, { type: CMD_USE_ITEM, agentId: 0, slot, ...(slot === ITEM_SIDEARM ? { targetAgentId: 1 } : { patrolId: 0 }) });
    assert.equal(refusal(shot), mark.blocked, `${x},${y} to ${dx},${dy}`);
    answers[mark.blocked ? "blocked" : "clear"]++;
  }
  assert.ok(answers.clear > 30 && answers.blocked > 30, JSON.stringify(answers));
});

test("between two houses that touch at a corner nobody looks and nobody shoots, and past one house he does", () => {
  const both = { "31,30": BLOCK, "30,31": BLOCK };
  for (const [tiles, clear] of [[both, false], [{ "31,30": BLOCK }, true], [{ "30,31": BLOCK }, true], [{ "31,30": WATER, "30,31": BLOCK }, true]]) {
    const s = plain(tiles), { map } = s, says = JSON.stringify(tiles);
    for (const [far, near] of [[31, 30], [32, 29], [33, 28]]) {
      assert.equal(hasLineOfSight(map, near, near, far, far), clear, says);
      assert.equal(hasLineOfSight(map, far, far, near, near), clear, says);
    }
    placeAgent(s, { cellX: 31, cellY: 31, stance: 0 });
    s.patrols = [patrolAt(30, 30)];
    assert.equal(!!seenBy(s), clear, says);
    s.patrols = [];
    placeAgent(s, { agentId: 1, firmId: 1, cellX: 30, cellY: 30 });
    const shot = apply(armed(s, ITEM_SIDEARM), { type: CMD_USE_ITEM, agentId: 0, slot: ITEM_SIDEARM, targetAgentId: 1 });
    assert.equal(refusal(shot), clear ? null : "no_line_of_fire", says);
  }
});
