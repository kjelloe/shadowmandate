// test/slots.test.js — an id names one thing for as long as anybody may still use it
// (S05, S08): HQ ids are never given twice, and whoever lands in an agent slot that
// somebody has just left takes over nothing of his.

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { CMD_DROP_IN, CMD_EXTRACT } from "../engine/commands.js";
import { createAgent, AGENT_ABSENT, FIRM_EVACUATING } from "../engine/state.js";
import { EVAC_RUNNING, extract, hqOf, leadAgent } from "../engine/hq.js";
import { findDropZones } from "../engine/citygen.js";
import { spawnAiFirms, stepAiFirms } from "../engine/ai_firms.js";
import { refillPool, rebuildOffers } from "../engine/contracts.js";
import { hashState } from "../engine/snapshot.js";
import { hashStateLocal } from "./fixture_hash.js";
import { makeWorld, RULES } from "./helpers.js";

function land(state, firmId) {
  const zone = findDropZones(state, RULES.citygen).find((z) => state.hqs.every((h) =>
    Math.abs(h.cellX - z.cellX) + Math.abs(h.cellY - z.cellY) > 16));
  const next = apply(state, { type: CMD_DROP_IN, firmId, cellX: zone.cellX, cellY: zone.cellY });
  assert.ok(hqOf(next, firmId), JSON.stringify(next.events));
  return next;
}
function leave(state, firmId) {
  Object.assign(hqOf(state, firmId), { evacActive: EVAC_RUNNING, evacTicks: 0 });
  state.firms[firmId].state = FIRM_EVACUATING;
  const next = apply(state, { type: CMD_EXTRACT, firmId });
  assert.equal(next.firms[firmId].state, 0);
  return next;
}

test("a Firm that leaves takes its own HQ along and nobody else's", () => {
  let s = [0, 1].reduce(land, makeWorld());
  s = land(leave(s, 0), 2);
  assert.notEqual(hqOf(s, 1).id, hqOf(s, 2).id);
  hqOf(s, 1).cacheResources = 90;
  s = leave(s, 2);
  assert.equal(hqOf(s, 1)?.cacheResources, 90, "his HQ went with somebody else's");
  assert.equal(s.firms[1].hqId, hqOf(s, 1).id);
});

test("an HQ's id is never given again, so a bought location does not turn into a new HQ", () => {
  let s = makeWorld();
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    s = land(s, i % 2);
    const { id } = hqOf(s, i % 2);
    assert.ok(!seen.has(id), `id ${id} was used before`);
    seen.add(id);
    s = leave(s, i % 2);
  }
});

test("what the next HQ and the next raid will be called is in the hash, in both twins", () => {
  const s = makeWorld();
  for (const field of ["nextHqId", "nextRaidId"]) {
    const other = { ...s, [field]: s[field] + 1 };
    assert.notEqual(hashState(other), hashState(s), field);
    assert.equal(hashStateLocal(other), hashState(other), field);
  }
});

test("AI Firms coming and going for a whole day: no two HQs of one id, and none is lost", () => {
  let s = makeWorld({ seed: 90210 });
  spawnAiFirms(s, RULES, 3);
  refillPool(s, RULES.contracts, RULES.detection);
  rebuildOffers(s, RULES.contracts, RULES.detection);
  for (let t = 0; t < 12000; t++) {
    s = apply(stepAiFirms(s, RULES, apply).state, { type: 1 });
    assert.equal(new Set(s.hqs.map((h) => h.id)).size, s.hqs.length, `tick ${t}`);
    for (const f of s.firms) assert.equal(f.state !== 0, !!hqOf(s, f.id), `Firm ${f.id} at tick ${t}`);
  }
});

// ── Agent slots: a list of fixed length, so a slot is used again ───────────

const TRACES = { stance: 2, detection: 2, detectTimer: 5, inSight: 1, disguiseId: 3, moveProgress: 7, facing: 6, waitUntilDark: 1, areaCool: 9,
  insideBuildingId: 4, downTicks: 8, itemReadyTick: 90000, disruptorFullTick: 90000, drawn: 1, retreatUntil: 90000, standUntil: 90000 };

test("whoever lands in a slot somebody has left starts like anybody else", () => {
  const clean = land(makeWorld(), 1);
  const expected = leadAgent(clean, 1);
  let s = land(makeWorld(), 0);
  const slot = leadAgent(s, 0).id;
  Object.assign(leadAgent(s, 0), TRACES);
  s = leave(s, 0);
  assert.deepEqual(s.agents[slot], createAgent(slot), "an empty slot has nothing in it");
  Object.assign(s.agents[slot], TRACES);                 // from a state saved before this rule
  s = land(s, 1);
  const agent = leadAgent(s, 1);
  assert.equal(agent.id, slot);
  assert.deepEqual({ ...agent, x: 0, y: 0, targetX: 0, targetY: 0 }, { ...expected, x: 0, y: 0, targetX: 0, targetY: 0 });
});

test("somebody who flies home leaves no talk, no bike and no beam behind in his name", () => {
  let s = [0, 1].reduce(land, makeWorld());
  const [a, b] = [leadAgent(s, 0), leadAgent(s, 1)];
  s.standoffs.push({ id: s.nextStandoffId++, agentA: a.id, agentB: b.id, ticksLeft: 50, choiceA: -1, choiceB: -1 });
  s.vehicles.push({ id: 0, kind: 0, firmId: -1, x: a.x, y: a.y, riderAgentId: a.id, facing: 0, moveProgress: 0 });
  a.vehicleId = 0;
  s.beams[0].inside = [a.id, b.id];
  s = leave(s, 0);
  assert.equal(s.standoffs.length, 0);
  const ended = s.events.find((e) => e.type === "standoffEnded");
  assert.deepEqual([ended?.firmA, ended?.firmB], [0, 1], "both are told, by the names they had");
  assert.equal(s.vehicles[0].riderAgentId, -1);
  assert.deepEqual(s.beams[0].inside, [b.id]);
  assert.ok(s.agents.every((x) => x.id === b.id || x.state === AGENT_ABSENT));
});

test("extract refuses without touching anything when the dropship is not there", () => {
  const s = land(makeWorld(), 0), before = hashState(s);
  assert.deepEqual(extract(s, 0, RULES.hq), { error: "not_evacuating" });
  assert.equal(hashState(s), before);
});
