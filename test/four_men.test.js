// test/four_men.test.js — a Firm has four men in the city at most, and whoever lands has one
// (S04, S05; D100/Q196; era 20).

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { captureAgent } from "../engine/combat.js";
import { CMD_ADVANCE_TICK, CMD_DROP_IN, CMD_PAY_BAIL, CMD_REDROP } from "../engine/commands.js";
import { STAGE_RETURN, STAGE_WORK } from "../engine/contracts.js";
import { findDropZones } from "../engine/citygen.js";
import { abandonedAgents, createHq, leadAgent, offerRecoveries, recall } from "../engine/hq.js";
import { AGENT_ABSENT, AGENT_ACTIVE, AGENT_DOWNED, AGENT_HELD, MAX_AGENTS, MAX_FIRMS, MEN_PER_FIRM } from "../engine/state.js";
import { hashState } from "../engine/snapshot.js";
import { hashStateLocal } from "./fixture_hash.js";
import { journalLine, toastsFor } from "../client/js/models.js";
import { relevantTo } from "../server/world.js";
import { centralDropZone, makeWorld, placeAgent, RULES } from "./helpers.js";

const F = 5;
const of = (s, type) => s.events.filter((e) => e.type === type);
const menOf = (s, firmId = F) => s.agents.filter((a) => a.firmId === firmId && a.state !== AGENT_ABSENT);

// Firm `firmId` leaves men in custody, one after another: `at` are the ticks.
function leaves(s, at, firmId = F) {
  const now = s.tick, ids = [];
  for (const tick of at) {
    const slot = s.agents.find((a) => a.state === AGENT_ABSENT);
    placeAgent(s, { agentId: slot.id, firmId, cellX: 20, cellY: 20 });
    slot.state = AGENT_DOWNED;
    s.tick = tick;
    assert.equal(captureAgent(s, slot, -1, RULES.detection, RULES.agents), null);
    ids.push(slot.id);
  }
  s.tick = now;
  s.firms[firmId].state = 0;
  return ids;
}
function lands(s, firmId = F) {
  const { cellX, cellY } = centralDropZone(s, findDropZones(s, RULES.citygen));
  return apply(s, { type: CMD_DROP_IN, firmId, cellX, cellY });
}
function city() { const s = makeWorld(); Object.assign(s, { patrols: [], cameras: [], beams: [], civilians: [], tick: 5000 }); return s; }

test("Q196: the places are enough for all Firms with four men each", () => {
  assert.equal(MEN_PER_FIRM, 4);
  assert.equal(MAX_AGENTS, MAX_FIRMS * MEN_PER_FIRM);
});

test("Q196: with three in custody nobody is let go; with four the one longest there is, whatever his number", () => {
  const s = city(), ids = leaves(s, [400, 100, 300]);
  let after = lands(s);
  assert.deepEqual(of(after, "operativeLetGo"), []);
  assert.equal(menOf(after).length, 4);
  assert.deepEqual(abandonedAgents(after, F).map((a) => a.id).sort(), [...ids].sort());

  const t = city(), four = leaves(t, [400, 100, 300, 200]);
  after = lands(t);
  assert.deepEqual(of(after, "operativeLetGo"), [{ type: "operativeLetGo", firmId: F, agentId: four[1] }]);
  assert.deepEqual(abandonedAgents(after, F).map((a) => a.id).sort(), [four[0], four[2], four[3]].sort());
  assert.equal(menOf(after).length, 4);
  const him = leadAgent(after, F);
  assert.equal(him.state, AGENT_ACTIVE);
  assert.equal(of(after, "firmDeployed")[0].agentId, him.id);
  assert.equal(after.firms[F].leadId, him.id);
});

test("Q196: nothing of him stays: not his cell, not the job to fetch him, not for whoever has his number next", () => {
  const s = city(), ids = leaves(s, [100, 200, 300, 400]);
  offerRecoveries(s, F, RULES.contracts);
  assert.equal(s.contractPool.filter((c) => c.recoverAgentId >= 0).length, 4);
  const debt = s.contractPool.find((c) => c.recoverAgentId === ids[0]).id;
  // One of the others was taken while he was on that very job.
  s.agents[ids[1]].contractIds = [debt];
  const after = lands(s);
  assert.ok(!after.contractPool.some((c) => c.id === debt));
  assert.ok(!after.offers.some((o) => o.contractIds.includes(debt)));
  assert.deepEqual(after.agents[ids[1]].contractIds, []);
  const [{ agentId }] = of(after, "firmDeployed");
  assert.equal(agentId, ids[0], "the test needs his number to be used again");
  assert.ok(!after.holdingSites.some((h) => h.heldAgentIds.includes(agentId)));
  assert.deepEqual([after.agents[agentId].holdingSiteId, after.agents[agentId].heldSince, after.agents[agentId].condition], [-1, 0, RULES.agents.conditionMax]);
  assert.deepEqual(after.contractPool.filter((c) => c.recoverAgentId >= 0).map((c) => c.recoverAgentId).sort(), ids.slice(1).sort());
  // And the job of a man who is still there goes on.
  const next = apply(after, { type: CMD_ADVANCE_TICK });
  assert.equal(next.contractPool.filter((c) => c.recoverAgentId >= 0).length, 3);
});

test("Q196: a replacement makes room the same way, and costs what it did", () => {
  const s = city(), ids = leaves(s, [100, 200, 300, 400]);
  const hq = createHq(s.nextHqId++, F, 20, 20);
  s.hqs.push(hq);
  Object.assign(s.firms[F], { state: 1, hqId: hq.id, reputation: 50 });
  const after = apply(s, { type: CMD_REDROP, firmId: F });
  assert.deepEqual(of(after, "operativeLetGo").map((e) => e.agentId), [ids[0]]);
  assert.equal(of(after, "agentRedropped").length, 1);
  assert.equal(after.firms[F].reputation, 50 - RULES.combat.bail.redropReputationHit);
  assert.equal(menOf(after).length, 4);
});

test("Q196: with four free men there is no fifth: refused, and nothing has changed", () => {
  const s = city();
  for (const id of [0, 1, 2, 3]) placeAgent(s, { agentId: id, firmId: F, cellX: 20 + id, cellY: 20 });
  s.firms[F].state = 0;
  const no = lands(s);
  assert.deepEqual(of(no, "rejected").map((e) => e.reason), ["no_place_left"]);
  assert.equal(hashState(no), hashState(s));
  assert.equal(no.hqs.length, 0);
});

test("Q196: nobody lands without a man, however many every Firm has left behind", () => {
  let s = city();
  for (let f = 0; f < MAX_FIRMS; f++) if (f !== F) leaves(s, [1, 2, 3, 4], f);
  leaves(s, [10, 20, 30, 40]);
  assert.ok(s.agents.every((a) => a.state === AGENT_HELD));
  for (let i = 0; i < 6; i++) {
    s = lands(s);
    assert.equal(of(s, "rejected").length, 0);
    const him = leadAgent(s, F);
    assert.equal(him?.state, AGENT_ACTIVE, `landing ${i}`);
    him.state = AGENT_DOWNED;
    captureAgent(s, him, -1, RULES.detection, RULES.agents);
    recall(s, s.firms[F], RULES.detection, RULES.agents);
    s.tick += 100;
  }
  assert.equal(menOf(s).length, 4);
  assert.ok([...Array(MAX_FIRMS).keys()].every((f) => menOf(s, f).length === 4), "the others have what they had");
});

test("Q196: whoever has been bought out does not count as in custody, nor from when he was taken before", () => {
  const s = city(), ids = leaves(s, [100, 200, 300]), hq = createHq(s.nextHqId++, F, 20, 20);
  s.hqs.push(hq);
  Object.assign(s.firms[F], { state: 1, hqId: hq.id });
  const out = apply(s, { type: CMD_PAY_BAIL, firmId: F, agentId: ids[0], bank: 1000 });
  assert.deepEqual([out.agents[ids[0]].state, out.agents[ids[0]].heldSince], [AGENT_ACTIVE, 0]);
});

test("Q196: since when he is there is state: hashed, and in both hashers", () => {
  const s = city(), [id] = leaves(s, [700]);
  assert.equal(s.agents[id].heldSince, 700);
  const other = structuredClone(s);
  other.agents[id].heldSince = 701;
  assert.notEqual(hashState(other), hashState(s));
  assert.notEqual(hashStateLocal(other), hashStateLocal(s));
  assert.equal(hashStateLocal(s), hashState(s));
});

test("Q196: his Firm is told, and nobody else", () => {
  const event = { type: "operativeLetGo", firmId: F, agentId: 3 };
  assert.deepEqual([F, 0].map((f) => relevantTo(event, f, () => F)), [true, false]);
  assert.equal(toastsFor([event], F)[0].key, "toast.letGo");
  assert.equal(journalLine(event, F).key, "journal.letGo");
});
