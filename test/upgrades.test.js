// test/upgrades.test.js — the three upgrades of the vendor do what the shop says (S02, S03,
// S09, S16; D80 Q64, Q109). Each through the value it changes, in play.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { apply } from "../engine/reducer.js";
import { hashState } from "../engine/snapshot.js";
import { hashStateLocal } from "./fixture_hash.js";
import { mirrorState } from "../engine/mirror.js";
import { buildView } from "../engine/view.js";
import { createHq } from "../engine/hq.js";
import { orderMove } from "../engine/agents.js";
import { perceivedBy } from "../engine/detection.js";
import { AGENT_INSIDE, STANCE_HURRY, STANCE_MOVE, STANCE_SNEAK } from "../engine/state.js";
import { CMD_ADVANCE_TICK, CMD_BUY_ITEM } from "../engine/commands.js";
import { makeWorld, placeAgent, runTicks, RULES } from "./helpers.js";

const MARKET = 1;
const CATALOG = RULES.payloads.shops.find((x) => x.id === "vendor").catalog;
const itemOf = (slot) => CATALOG.findIndex((i) => i.effect.slot === slot);

// Agents 0 and 1 of Firms 0 and 1 in the same empty place; only Firm 0 has bought `slots`.
function pair(...slots) {
  const s = makeWorld();
  s.patrols = []; s.cameras = []; s.beams = []; s.civilians = [];
  const spot = rowOf(s, 8);
  for (const id of [0, 1]) placeAgent(s, { agentId: id, firmId: id, cellX: spot.x, cellY: spot.y });
  s.firms[0].upgrades = slots;
  return { s, spot };
}
// The first of `n` street cells in a row.
function rowOf(s, n) {
  for (let y = 4; y < s.size - 4; y++) {
    for (let x = 4; x < s.size - 4 - n; x++) {
      if ([...Array(n)].every((_, i) => s.map.cells[y * s.size + x + i] === 1)) return { x, y };
    }
  }
  throw new Error("no street that long");
}
const patrolAt = (x, y) => ({ id: 0, districtId: 0, x, y, route: [], routeIdx: 0, targetX: -1, targetY: -1, alertTicks: 0, stunnedUntil: 0 });
const noticed = (s, id) => perceivedBy(s, RULES.detection, RULES.agents, s.agents[id], 0) !== null;

test("Q109: with soft-soled boots he is heard at one cell and no longer at two, walking", () => {
  const { s, spot } = pair("sneak");
  // Behind a wall, so that he can only be heard.
  s.map = { ...s.map, cells: s.map.cells.slice() };
  s.map.cells[spot.y * s.size + spot.x + 1] = 4;
  s.patrols = [patrolAt(spot.x + 2, spot.y)];
  const heard = (stance) => [0, 1].map((id) => {
    Object.assign(s.agents[id], { stance, moveProgress: 1 });
    return noticed(s, id);
  });
  assert.deepEqual(heard(STANCE_MOVE), [false, true]);
  assert.deepEqual(heard(STANCE_HURRY), [true, true], "running is as loud as before");
  assert.deepEqual(heard(STANCE_SNEAK), [false, false]);
  s.map.cells[spot.y * s.size + spot.x + 1] = 1;
  s.map.cells[(spot.y + 1) * s.size + spot.x] = 4;
  s.patrols = [patrolAt(spot.x, spot.y + 1)];
  assert.deepEqual(heard(STANCE_MOVE), [true, true], "at one cell he is heard all the same");
});

test("Q109: with the harness a load costs no speed; without it, as before", () => {
  const { s, spot } = pair("carry");
  const walked = (id, carryKind) => {
    const t = apply(s, { type: CMD_ADVANCE_TICK });
    Object.assign(t.agents[id], { carryKind, carryRef: -1 });
    orderMove(t, t.agents[id], spot.x + 6, spot.y);
    const from = t.agents[id].x;
    return runTicks(t, apply, 40).agents[id].x - from;
  };
  assert.equal(walked(0, 2), walked(0, 0));
  assert.ok(walked(1, 2) < walked(1, 0));
  assert.equal(walked(0, 0), walked(1, 0), "it is no faster than empty hands");
});

test("Q109: with jammer II a camera makes him out at 80% of its reach, and his picture shows that reach", () => {
  const { s, spot } = pair("jammer");
  const range = 5, near = Math.trunc((range * RULES.upgrades.jammer.cameraReachPct) / 100);
  assert.equal(near, 4);
  s.cameras = [{ id: 0, siteId: 0, districtId: 0, cellX: spot.x, cellY: spot.y, baseFacing: 0, span: 0, arc: 1, range, dwellTicks: 10, phase: 0, disabledUntil: 0 }];
  const seenAt = (d) => [0, 1].map((id) => { s.agents[id].x = (spot.x + d) * 256 + 128; return noticed(s, id); });
  assert.deepEqual(seenAt(range), [false, true]);
  assert.deepEqual(seenAt(near), [true, true]);
  assert.deepEqual([0, 1].map((f) => buildView(s, f, RULES.detection).cameras[0].range), [near, range]);
});

function atTheVendor(more = {}) {
  const { s } = pair(), shop = s.buildings.find((b) => b.kind === MARKET);
  Object.assign(s.agents[0], { x: shop.entranceX * 256 + 128, y: shop.entranceY * 256 + 128, state: AGENT_INSIDE, insideBuildingId: shop.id });
  s.hqs.push(createHq(s.nextHqId++, 0, shop.entranceX, shop.entranceY));
  Object.assign(s.firms[0], more);
  return s;
}
const buy = (s, slot, bank) => apply(s, { type: CMD_BUY_ITEM, agentId: 0, itemIdx: itemOf(slot), ...(bank === undefined ? {} : { bank }) });

test("Q64: bought once, owned by the Firm, whoever plays it: a person's from the bank, an AI's from its cache", () => {
  for (const slot of ["sneak", "carry", "jammer"]) {
    const bought = buy(atTheVendor(), slot, 200);
    assert.deepEqual(bought.firms[0].upgrades, [slot]);
    assert.equal(buy(bought, slot, 200).events[0].reason, "already_owned");
    const ai = atTheVendor({ isAi: 1 });
    ai.hqs[0].cacheResources = 200;
    const theirs = buy(ai, slot);
    assert.deepEqual(theirs.firms[0].upgrades, [slot]);
    assert.equal(theirs.hqs[0].cacheResources, 200 - CATALOG[itemOf(slot)].cost);
    assert.deepEqual(buildView(theirs, 0, RULES.detection).firm.upgrades, [slot]);
  }
});

test("Q109: which upgrade a Firm has is in the hash and in the copies, for it changes what happens", () => {
  const { s } = pair(), hashes = [[], ["sneak"], ["carry"], ["jammer"], ["sneak", "carry"], ["carry", "sneak"]].map((upgrades) => {
    s.firms[0].upgrades = upgrades;
    assert.equal(hashState(s), hashStateLocal(s));
    assert.deepEqual(mirrorState(s).firms[0].upgrades, upgrades);
    return hashState(s);
  });
  assert.equal(new Set(hashes).size, hashes.length);
  const saved = JSON.parse(JSON.stringify({ ...s, rules: undefined }));
  assert.equal(hashState({ ...saved, rules: s.rules }), hashState(s), "and in what a save holds");
});

test("Q109: the three values are read in one place", () => {
  const code = (f) => readFileSync(new URL(`../engine/${f}`, import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  assert.ok(!/carry\.speedMul/.test(code("agents.js")) && !/stances\[stance\]\.noiseRadius/.test(code("detection.js")));
  assert.ok(!/\.upgrades/.test(code("agents.js") + code("detection.js") + code("cameras.js")), "asked through engine/upgrades.js only");
});
