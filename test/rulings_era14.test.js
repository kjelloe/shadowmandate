// test/rulings_era14.test.js — rulings of era 14 that were built and that no test held: found by
// undoing them one at a time in a scratch copy (audit of 2026-12-29).

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { CMD_ADVANCE_TICK, CMD_USE_ITEM } from "../engine/commands.js";
import { ITEM_SUPPRESSOR } from "../engine/combat.js";
import { stepAiFirms } from "../engine/ai_firms.js";
import { createHq } from "../engine/hq.js";
import { AGENT_ACTIVE, AGENT_DOWNED, DET_BURNED } from "../engine/state.js";
import { makeWorld, placeAgent, quietCell, reachableDestination, RULES } from "./helpers.js";

test("Q160, D91: a suppressor that fails on a partner ends the pact and costs standing, like one that works", () => {
  const s = makeWorld(), from = quietCell(s), at = reachableDestination(s, from, 1);
  s.patrols = []; s.cameras = [];
  placeAgent(s, { agentId: 0, firmId: 0, cellX: from.x, cellY: from.y }).detection = DET_BURNED;
  placeAgent(s, { agentId: 1, firmId: 1, cellX: at.x, cellY: at.y });
  s.pacts.push({ firmA: 1, firmB: 0, expiresTick: 1e6 });
  const after = apply(s, { type: CMD_USE_ITEM, agentId: 0, slot: ITEM_SUPPRESSOR, targetAgentId: 1 });
  assert.ok(after.events.some((e) => e.type === "subdueFailed"), "the test needs it to fail");
  assert.equal(after.agents[1].state, AGENT_ACTIVE);
  assert.deepEqual(after.pacts, []);
  assert.equal(after.firms[0].reputation, -RULES.standoff.pactBreakReputation);
  assert.ok(after.events.some((e) => e.type === "pactBroken" && e.byFirmId === 0));
});

test("D91: the AI Firm that fights takes a rival who lies as good as at its feet, and does not cross the street for one", () => {
  for (const [cells, takes] of [[2, true], [3, false], [5, false]]) {
    const s = makeWorld(), n = s.size;
    let at = null;
    for (let y = 8; y < n - 8 && !at; y++) for (let x = 8; x < n - 14 && !at; x++) {
      if ([...Array(9)].every((_, i) => s.reachable[y * n + x - 1 + i])) at = { x, y };
    }
    s.patrols = []; s.cameras = []; s.civilians = [];
    s.rules = { ...RULES, contracts: { ...RULES.contracts, poolPerSlot: 0 } };
    placeAgent(s, { agentId: 0, firmId: 0, cellX: at.x, cellY: at.y });
    Object.assign(placeAgent(s, { agentId: 1, firmId: 1, cellX: at.x + cells, cellY: at.y }), { state: AGENT_DOWNED, condition: 0 });
    s.hqs.push(createHq(s.nextHqId++, 0, at.x, at.y));
    Object.assign(s.firms[0], { isAi: 1, hqId: 0, aiPersonality: RULES.ai_firms.personalities.findIndex((p) => p.standoffPolicy === "engage") });
    let state = s, begun = false;
    for (let i = 0; i < 200 && !begun; i++) {
      const played = stepAiFirms(state, s.rules, apply);
      begun = played.events.some((e) => e.type === "handsStarted" && e.act === "capture");
      state = apply(played.state, { type: CMD_ADVANCE_TICK });
    }
    assert.equal(begun, takes, `${cells} cells away`);
  }
});
