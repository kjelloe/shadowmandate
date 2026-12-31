// test/five_jobs.test.js — five jobs for everybody who is there, whatever others owe or have come to
// (S06; D18, D51; era 20).

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { CMD_ADVANCE_TICK } from "../engine/commands.js";
import { poolTarget, rebuildOffers, recoveryContractFor, refillPool } from "../engine/contracts.js";
import { createHq } from "../engine/hq.js";
import { MAX_FIRMS } from "../engine/state.js";
import { makeWorld, placeAgent, RULES } from "./helpers.js";

const { contracts: C, detection: D } = RULES, SHOWN = C.offersShown;
const isRescue = (c) => (c.recoverAgentId ?? -1) >= 0;
const jobs = (s, firmId) => s.offers.find((o) => o.firmId === firmId).contractIds.map((id) => s.contractPool.find((c) => c.id === id)).filter((c) => !isRescue(c));

// `n` Firms in the city, one after another, each with an HQ and the tier `tierOf` says.
function city(n, { seed = 4711, tierOf = () => 1 } = {}) {
  const s = makeWorld({ seed });
  refillPool(s, C, D);
  for (let f = 0; f < n; f++) {
    const { entranceX, entranceY } = s.buildings[(f * 7) % s.buildings.length], hq = createHq(s.nextHqId++, f, entranceX, entranceY);
    s.hqs.push(hq);
    Object.assign(s.firms[f], { state: 1, hqId: hq.id, tierUnlocked: tierOf(f) });
    rebuildOffers(s, C, D);
  }
  return s;
}

test("D18: a full city, and everybody has five jobs he may take, the first to land and the last", () => {
  for (const seed of [4711, 1000, 1001, 2000]) {
    const s = city(MAX_FIRMS, { seed });
    for (let f = 0; f < MAX_FIRMS; f++) {
      const board = jobs(s, f);
      assert.equal(board.length, SHOWN, `seed ${seed}, Firm ${f}`);
      assert.ok(board.every((c) => c.tier <= 1));
    }
    const plain = s.offers.flatMap((o) => o.contractIds).filter((id) => !s.contractPool.find((c) => c.id === id).contested);
    assert.equal(new Set(plain).size, plain.length, "still nobody shares an ordinary one");
  }
});

test("D18: what is made for a newcomer is work he may take, and nothing else", () => {
  const above = (s) => s.contractPool.filter((c) => c.tier > 1).length, s = city(0), before = above(s);
  assert.ok(before > 0);
  assert.equal(above(city(MAX_FIRMS)), before);
});

test("D18: of the tiers they have come to, and the pool does not grow for it for ever", () => {
  let s = city(MAX_FIRMS, { tierOf: (f) => 1 + (f % 4) });
  for (let f = 0; f < MAX_FIRMS; f++) assert.ok(jobs(s, f).length === SHOWN && jobs(s, f).every((c) => c.tier <= 1 + (f % 4)));
  const size = s.contractPool.length;
  for (let i = 0; i < 50; i++) s = apply(s, { type: CMD_ADVANCE_TICK });
  assert.equal(s.contractPool.length, size);
  assert.ok(size <= poolTarget(s, C) + MAX_FIRMS * SHOWN);
});

test("D51: what is owed for men in custody takes no job from anybody", () => {
  const s = city(3), ordinary = () => s.contractPool.filter((c) => !isRescue(c)).length;
  assert.equal(ordinary(), poolTarget(s, C));
  for (let id = 0; id < 40; id++) {
    Object.assign(placeAgent(s, { agentId: id, firmId: 9, cellX: 5, cellY: 5 }), { state: 3, holdingSiteId: s.holdingSites[0].id });
    recoveryContractFor(s, 9, C, s.agents[id]);
  }
  // Ten jobs are done.
  s.contractPool = s.contractPool.filter((c, i) => isRescue(c) || i >= 10);
  refillPool(s, C, D);
  assert.equal(ordinary(), poolTarget(s, C));
});

test("a city without work stays without", () => {
  const s = makeWorld(), none = { ...C, poolPerSlot: 0 }, hq = createHq(0, 0, 20, 20);
  s.hqs.push(hq);
  Object.assign(s.firms[0], { state: 1, hqId: 0 });
  refillPool(s, none, D); rebuildOffers(s, none, D);
  assert.equal(s.contractPool.length, 0);
});
