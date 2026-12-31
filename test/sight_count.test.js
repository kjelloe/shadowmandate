// test/sight_count.test.js — how long he has been in sight and how long out of it are two counts, and
// each begins again when he is seen or lost (S03, S17; era 17). In the street and in a compound.

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { enterArea } from "../engine/areas.js";
import { hashState } from "../engine/snapshot.js";
import { hashStateLocal } from "./fixture_hash.js";
import { AGENT_INSIDE, DET_BURNED, DET_NOTICED, DET_UNSEEN } from "../engine/state.js";
import { CMD_ADVANCE_TICK, CMD_ENTER_BUILDING, CMD_EXIT_BUILDING } from "../engine/commands.js";
import { cellToWorld } from "../shared/fixedmath.js";
import { makeWorld, placeAgent, RULES } from "./helpers.js";

const { burnTicks, noticedDecayTicks, burnCooldownTicks } = RULES.detection;
const NEVER = 1_000_000_000;

// Somebody two steps from a watcher who sees him, or is put out and does not: `look`.
const SCENES = {
  "in the street, a patrol": () => {
    const s = makeWorld();
    s.map = { ...s.map, cells: s.map.cells.map(() => 1) };
    Object.assign(s, { cameras: [], beams: [], civilians: [] });
    s.patrols = [{ id: 0, districtId: 0, x: 30, y: 30, offX: 0, offY: 0, facing: 0, route: [], routeIdx: 0, targetX: -1, targetY: -1, alertTicks: 0, stunnedUntil: 0 }];
    placeAgent(s, { cellX: 32, cellY: 30, stance: 0 });
    return { s, look: (t, sees) => { t.patrols[0].stunnedUntil = sees ? 0 : NEVER; } };
  },
  "in the street, a camera": () => {
    const { s } = SCENES["in the street, a patrol"]();
    s.patrols = [];
    s.cameras = [{ id: 0, siteId: 0, cellX: 30, cellY: 30, facing: 0, arc: 8, range: 6, span: 0, dwellTicks: 100, phase: 0, disabledUntil: 0 }];
    return { s, look: (t, sees) => { t.cameras[0].disabledUntil = sees ? 0 : NEVER; } };
  },
  "in a compound, a guard": () => {
    const s = makeWorld();
    Object.assign(s, { patrols: [], cameras: [], beams: [], civilians: [] });
    const site = s.sites[0];
    placeAgent(s, { cellX: site.cellX, cellY: site.cellY, stance: 0 });
    assert.equal(enterArea(s, s.agents[0], RULES.areas), null);
    const area = s.areas.find((a) => a.id === s.agents[0].insideAreaId), { areaCol, areaRow } = s.agents[0];
    area.guards = [{ ...area.guards[0], x: areaCol, y: areaRow, downedUntil: 0 }];
    return { s, look: (t, sees) => { t.areas.find((a) => a.id === area.id).guards[0].downedUntil = sees ? 0 : NEVER; } };
  },
};
function scene(make) {
  const { s, look } = make();
  const w = { s, me: () => w.s.agents[0], look: (sees) => look(w.s, sees), tick: (n = 1) => { for (let i = 0; i < n; i++) w.s = apply(w.s, { type: CMD_ADVANCE_TICK }); } };
  // How many ticks until he is something else, at most `most`.
  w.until = (state, most) => { for (let n = 1; n <= most; n++) { w.tick(); if (w.me().detection === state) return n; } return null; };
  w.noticed = () => { w.look(true); assert.equal(w.until(DET_NOTICED, 1), 1, "the test needs him noticed"); };
  w.burned = () => { w.noticed(); assert.equal(w.until(DET_BURNED, burnTicks), burnTicks); };
  return w;
}

for (const [where, make] of Object.entries(SCENES)) {
  test(`S03, ${where}: noticed, he is burned after ${burnTicks} ticks in sight, however long he was out of it before`, () => {
    for (const gap of [0, 1, 10, burnTicks - 2, burnTicks, noticedDecayTicks - 1]) {
      const w = scene(make);
      w.noticed();
      w.look(false); w.tick(gap);
      assert.equal(w.me().detection, DET_NOTICED);
      w.look(true);
      assert.equal(w.until(DET_BURNED, 60), burnTicks, `after ${gap} ticks out of sight`);
    }
  });

  test(`S03, ${where}: a glimpse and another do not add up, and neither do the pauses between them`, () => {
    const w = scene(make);
    w.noticed();
    for (let i = 0; i < 8; i++) {
      w.look(false); w.tick(noticedDecayTicks - 1);
      w.look(true); w.tick(burnTicks - 1);
      assert.equal(w.me().detection, DET_NOTICED, `time ${i}`);
    }
    w.look(false);
    assert.equal(w.until(DET_UNSEEN, 60), noticedDecayTicks);
  });

  test(`S03, ${where}: burned, he cools after ${burnCooldownTicks} ticks out of sight, not while he is watched`, () => {
    const w = scene(make);
    w.burned();
    w.tick(burnCooldownTicks + 20);
    assert.equal(w.me().detection, DET_BURNED);
    w.look(false);
    assert.equal(w.until(DET_NOTICED, 400), burnCooldownTicks);
    assert.equal(w.until(DET_UNSEEN, 60), noticedDecayTicks, "and from there as anybody who was noticed");
  });

  test(`S03, ${where}: one look at a burned man, and he waits all of it again`, () => {
    const w = scene(make);
    w.burned();
    w.look(false); w.tick(burnCooldownTicks - 1);
    w.look(true); w.tick();
    w.look(false);
    assert.equal(w.until(DET_NOTICED, 400), burnCooldownTicks);
  });
}

test("S03: whether he was in sight is state: in both hashes, and a copy of its own", () => {
  const w = scene(SCENES["in the street, a patrol"]);
  w.noticed();
  assert.equal(w.me().inSight, 1);
  const before = w.s, hash = hashState(before);
  const other = { ...before, agents: before.agents.map((a) => (a.id === 0 ? { ...a, inSight: 0 } : a)) };
  assert.notEqual(hashState(other), hash);
  assert.notEqual(hashStateLocal(other), hashStateLocal(before));
  assert.equal(hashStateLocal(before), hash);
  w.look(false); w.tick();
  assert.deepEqual([before.agents[0].inSight, w.me().inSight, hashState(w.s) === hashStateLocal(w.s)], [1, 0, true]);
});

test("D38: a burned man does not cool in a shop: the count stands still in there, and goes on outside", () => {
  const w = scene(SCENES["in the street, a patrol"]);
  w.burned();
  w.look(false); w.tick(burnCooldownTicks - 5);
  const { state } = w.me();
  Object.assign(w.me(), { state: AGENT_INSIDE, insideBuildingId: 0 });
  w.tick(50);
  assert.equal(w.me().detection, DET_BURNED);
  Object.assign(w.me(), { state, insideBuildingId: -1, x: cellToWorld(32), y: cellToWorld(30) });
  assert.equal(w.until(DET_NOTICED, 400), 5);
});

test("Q197: a building ends the count towards a burn, through its door, however short he was in it", () => {
  for (const inside of [1, 600]) {
    const w = scene(SCENES["in the street, a patrol"]), [shop] = w.s.buildings;
    Object.assign(shop, { entranceX: 32, entranceY: 30 });
    w.noticed(); w.tick(burnTicks - 1);
    assert.equal(w.me().detection, DET_NOTICED, "the test needs him nearly burned");
    w.s = apply(w.s, { type: CMD_ENTER_BUILDING, agentId: 0 });
    assert.equal(w.me().state, AGENT_INSIDE);
    w.tick(inside);
    w.s = apply(w.s, { type: CMD_EXIT_BUILDING, agentId: 0 });
    assert.equal(w.until(DET_BURNED, 60), burnTicks, `after ${inside} ticks inside`);
  }
});

test("Q197, D38: what a burned man has waited out of sight he has still waited when he comes out", () => {
  const w = scene(SCENES["in the street, a patrol"]), [shop] = w.s.buildings;
  Object.assign(shop, { entranceX: 32, entranceY: 30 });
  w.burned();
  w.look(false); w.tick(burnCooldownTicks - 5);
  w.s = apply(w.s, { type: CMD_ENTER_BUILDING, agentId: 0 });
  w.tick(100);
  assert.equal(w.me().detection, DET_BURNED);
  w.s = apply(w.s, { type: CMD_EXIT_BUILDING, agentId: 0 });
  assert.equal(w.until(DET_NOTICED, 400), 5);
});
