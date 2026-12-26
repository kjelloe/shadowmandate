// test/ai_rhythm.test.js — an AI's Firm stays away for a while between two sorties
// (S07, D81/Q114).

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { CMD_ACTIVATE_EVAC, CMD_ADVANCE_TICK, CMD_DROP_IN, CMD_EXTRACT } from "../engine/commands.js";
import { refillPool, rebuildOffers } from "../engine/contracts.js";
import { stepAiFirms } from "../engine/ai_firms.js";
import { hashState } from "../engine/snapshot.js";
import { hqOf } from "../engine/hq.js";
import { RULES, makeWorld } from "./helpers.js";

const { pauseMinTicks: MIN, pauseMaxTicks: MAX } = RULES.ai_firms.deployment;
const MINUTE = 600;

// Firm 5 in the city, about to leave it.
function leaving(seed, isAi) {
  const s = makeWorld({ seed, size: 48 }), at = s.buildings.find((b) => b.kind === 0);
  s.firms[5].isAi = isAi;
  const landed = apply(s, { type: CMD_DROP_IN, firmId: 5, cellX: at.entranceX, cellY: at.entranceY });
  const up = apply(landed, { type: CMD_ACTIVATE_EVAC, firmId: 5 });
  hqOf(up, 5).evacTicks = 0;
  return up;
}
const left = (seed, isAi = 1) => apply(leaving(seed, isAi), { type: CMD_EXTRACT, firmId: 5 });

test("Q114: the pause is one to ten minutes, and in the data", () => {
  assert.deepEqual([MIN, MAX], [1 * MINUTE, 10 * MINUTE]);
});

test("Q114: after a sortie an AI Firm stays away one to ten minutes, never the same twice, from the state alone", () => {
  const waits = [];
  for (let seed = 1; seed <= 40; seed++) {
    const s = left(seed);
    assert.equal(s.firms[5].state, 0);
    waits.push(s.firms[5].aiNextDeployTick - s.tick);
    assert.equal(hashState(left(seed)), hashState(s), "it is not repeatable");
  }
  assert.ok(waits.every((w) => w >= MIN && w <= MAX), waits.join());
  assert.ok(new Set(waits).size > 35, "a fixed pause is a mark too");
  assert.ok(Math.min(...waits) < MIN + (MAX - MIN) / 5 && Math.max(...waits) > MAX - (MAX - MIN) / 5, "the range is not used");
});

test("Q114: a person's Firm rolls nothing", () => {
  const before = leaving(7, 0), after = left(7, 0);
  assert.equal(after.firms[5].aiNextDeployTick, 0);
  assert.deepEqual(after.rng, before.rng);
});

test("Q114: over a long day no AI Firm is back sooner, and all of them do come back", () => {
  let s = makeWorld({ seed: 1685 });
  refillPool(s, RULES.contracts, RULES.detection);
  rebuildOffers(s, RULES.contracts, RULES.detection);
  for (const id of [0, 1, 2]) Object.assign(s.firms[id], { isAi: 1, aiPersonality: id });
  const gone = new Map(), waits = [];
  for (let i = 0; i < 30000; i++) {
    const ai = stepAiFirms(s, RULES, apply);
    s = apply(ai.state, { type: CMD_ADVANCE_TICK });
    for (const e of ai.events) {
      if (e.type === "firmExtracted") gone.set(e.firmId, s.tick);
      if (e.type === "firmDeployed" && gone.has(e.firmId)) { waits.push(s.tick - gone.get(e.firmId)); gone.delete(e.firmId); }
    }
  }
  assert.ok(waits.length >= 3, `${waits.length} returns: the test proves nothing`);
  assert.ok(waits.every((w) => w >= MIN && w <= MAX + RULES.ai_firms.decisionCadence), waits.join());
  for (const [firmId, at] of gone) assert.ok(s.tick - at <= MAX + RULES.ai_firms.decisionCadence, `Firm ${firmId} never came back`);
});
