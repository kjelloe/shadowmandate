// test/give_up.test.js — a job that is let go of leaves nothing behind (S06, D81/Q115),
// and on a contested one each Firm goes its own way, the first to finish wins (Q118).

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply, copyState } from "../engine/reducer.js";
import {
  CMD_ABANDON_CONTRACT, CMD_ACCEPT_CONTRACT, CMD_ACTIVATE_EVAC, CMD_ADVANCE_TICK, CMD_ENTER_AREA, CMD_EXTRACT,
} from "../engine/commands.js";
import {
  KIND_ACQUISITION, KIND_COURIER, KIND_DEFEND, KIND_EXTRACTION, KIND_SABOTAGE, KIND_SURVEILLANCE,
  STAGE_OFFERED, STAGE_RETURN, STAGE_TRAVEL, STAGE_WORK, noteBurn, rebuildOffers, refillPool,
} from "../engine/contracts.js";
import { CARRY_AREA_ASSET } from "../engine/areas.js";
import { aiLawfulView, spawnAiFirms, stepAiFirms } from "../engine/ai_firms.js";
import { createHq, hqOf, offerRecoveries } from "../engine/hq.js";
import { jobOf, isOn } from "../engine/jobs.js";
import { workingAt } from "../engine/security.js";
import { stepRaids } from "../engine/raids.js";
import { hashState } from "../engine/snapshot.js";
import { mirrorState } from "../engine/mirror.js";
import { buildView } from "../engine/view.js";
import { relevantTo, World } from "../server/world.js";
import { cellToWorld } from "../shared/fixedmath.js";
import { hashStateLocal } from "./fixture_hash.js";
import { RULES, makeWorld, placeAgent } from "./helpers.js";

const TYPES = RULES.contracts.types;
const TIERS = { tierUnlocked: 4 };

// Firms 0 and 1 in a city without patrols, one agent each, HQs in two corners.
function city() {
  const s = makeWorld();
  s.patrols = []; s.cameras = []; s.beams = []; s.civilians = [];
  for (const site of s.sites) site.securityTier = 0;
  for (const id of [0, 1]) {
    Object.assign(s.firms[id], TIERS);
    s.hqs.push(createHq(s.nextHqId++, id, 2 + id * 58, 2, -1));
    placeAgent(s, { agentId: id, firmId: id, cellX: 2 + id * 58, cellY: 2 });
  }
  refillPool(s, RULES.contracts, RULES.detection);
  rebuildOffers(s, RULES.contracts, RULES.detection);
  return s;
}
// A job of this kind, taken by the Firms named, contested when there are two.
function taken(kind, firms = [0], s = city()) {
  const contested = firms.length > 1 ? 1 : 0;
  const job = s.contractPool.find((c) => c.kind === kind && !c.contested && c.acceptedBy < 0);
  Object.assign(job, contested ? { contested, contestedBy: firms.slice(), reservedBy: -1 } : { reservedBy: firms[0] });
  for (const o of s.offers) o.contractIds = o.contractIds.filter((id) => id !== job.id);
  let state = s;
  for (const agentId of firms) state = done(state, { type: CMD_ACCEPT_CONTRACT, agentId, contractId: job.id });
  return { state, id: job.id };
}
function done(state, command) {
  const next = apply(state, command);
  assert.ok(!next.events.some((e) => e.type === "rejected"), JSON.stringify(next.events));
  return next;
}
const jobIn = (s, id) => s.contractPool.find((c) => c.id === id);
const putAt = (s, agentId, siteId) => {
  const site = s.sites.find((x) => x.id === siteId), a = s.agents[agentId];
  Object.assign(a, { x: cellToWorld(site.cellX), y: cellToWorld(site.cellY), route: [], routeIdx: 0 });
};
const away = (s, agentId) => Object.assign(s.agents[agentId], { x: cellToWorld(2 + agentId * 58), y: cellToWorld(2), route: [], routeIdx: 0 });
function ticks(state, n, each = () => {}) {
  let s = state;
  const events = [];
  for (let i = 0; i < n; i++) { s = apply(s, { type: CMD_ADVANCE_TICK }); events.push(...s.events); each(s); }
  return { state: s, events, of: (type) => events.filter((e) => e.type === type) };
}
const giveUp = (s, agentId, contractId) => done(s, { type: CMD_ABANDON_CONTRACT, agentId, contractId });
const rowOf = (s, firmId, id) => buildView(s, firmId, RULES.detection).active.find((c) => c.id === id);

// ── An ordinary job ────────────────────────────────────────────────────────

test("Q115: a job given up is as new: nothing of his work is left for whoever takes it next", () => {
  const { state, id } = taken(KIND_SURVEILLANCE);
  Object.assign(jobIn(state, id), { stage: STAGE_WORK, stageTicks: 900, legsDone: 2, burnsTaken: 3, graceTicks: 7 });
  const job = jobIn(giveUp(state, 0, id), id);
  assert.deepEqual([job.stage, job.stageTicks, job.legsDone, job.burnsTaken, job.graceTicks, job.acceptedBy, job.reservedBy],
    [STAGE_OFFERED, 0, 0, 0, 0, -1, -1]);
});

test("Q115: goods of the job do not stay in his hand: they drop where he stands, and he is told", () => {
  for (const [kind, carryKind] of [[KIND_COURIER, 1], [KIND_ACQUISITION, 2], [KIND_EXTRACTION, CARRY_AREA_ASSET]]) {
    const { state, id } = taken(kind);
    const site = jobIn(state, id).siteId;
    putAt(state, 0, site);
    const inside = done(state, { type: CMD_ENTER_AREA, agentId: 0 });
    const area = inside.areas.find((a) => a.siteId === site);
    if (carryKind === CARRY_AREA_ASSET) area.assetTaken = 1;
    inside.agents[0].insideAreaId = -1;
    jobIn(inside, id).stage = STAGE_RETURN;
    Object.assign(inside.agents[0], { carryKind, carryRef: carryKind === CARRY_AREA_ASSET ? site : id });
    const after = giveUp(inside, 0, id), at = after.sites.find((x) => x.id === site);
    assert.deepEqual([after.agents[0].carryKind, after.agents[0].carryRef], [0, -1]);
    const fell = after.events.find((e) => e.type === "carryDropped");
    assert.deepEqual(fell, { type: "carryDropped", agentId: 0, kind: carryKind, cellX: at.cellX, cellY: at.cellY });
    assert.equal(after.areas.find((a) => a.siteId === site).assetTaken, 0, "whoever takes the job next finds an empty room");
  }
});

test("Q115: goods of another job stay in his hand", () => {
  const { state, id } = taken(KIND_COURIER);
  Object.assign(state.agents[0], { carryKind: 1, carryRef: id + 1000 });
  const after = giveUp(state, 0, id);
  assert.deepEqual([after.agents[0].carryKind, after.agents[0].carryRef], [1, id + 1000]);
  assert.ok(!after.events.some((e) => e.type === "carryDropped"));
});

// ── A recovery ─────────────────────────────────────────────────────────────

function owing() {
  const s = city(), pen = s.holdingSites[0];
  placeAgent(s, { agentId: 7, firmId: 0, cellX: pen.cellX, cellY: pen.cellY });
  Object.assign(s.agents[7], { state: 3, holdingSiteId: pen.id });
  pen.heldAgentIds.push(7);
  offerRecoveries(s, 0, RULES.contracts);
  const { id } = s.contractPool.find((c) => c.recoverAgentId === 7);
  return { id, state: done(s, { type: CMD_ACCEPT_CONTRACT, agentId: 0, contractId: id }) };
}

test("Q115: a recovery that is given up stays with the Firm that owes it, and he can take it again", () => {
  const { state, id } = owing();
  let after = giveUp(state, 0, id);
  after = ticks(after, 3).state;
  assert.equal(jobIn(after, id).reservedBy, 0);
  const boards = after.offers.filter((o) => o.contractIds.includes(id)).map((o) => o.firmId);
  assert.deepEqual(boards, [0]);
  assert.equal(after.offers.find((o) => o.firmId === 0).contractIds[0], id, "it is the first on his board");
  done(after, { type: CMD_ACCEPT_CONTRACT, agentId: 0, contractId: id });
});

test("Q115: once the man is free there is nothing left to owe: given up on the way home, the job is over", () => {
  const { state, id } = owing();
  Object.assign(state.agents[7], { state: 1, holdingSiteId: -1 });
  state.holdingSites[0].heldAgentIds = [];
  jobIn(state, id).stage = STAGE_RETURN;
  Object.assign(state.agents[0], { carryKind: 3, carryRef: id });
  const after = giveUp(state, 0, id);
  assert.equal(after.agents[0].carryKind, 0);
  assert.equal(jobIn(ticks(after, 1).state, id), undefined);
});

// ── A race ─────────────────────────────────────────────────────────────────

test("Q115: whoever gives up a contested job leaves the other one's as it was, also when he took it first", () => {
  for (const [quits, stays] of [[0, 1], [1, 0]]) {
    const { state, id } = taken(KIND_SURVEILLANCE, [0, 1]);
    Object.assign(jobOf(jobIn(state, id), stays), { stage: STAGE_WORK, stageTicks: 40, legsDone: 1 });
    const after = giveUp(state, quits, id);
    assert.deepEqual([isOn(jobIn(after, id), quits), isOn(jobIn(after, id), stays)], [false, true]);
    const row = rowOf(after, stays, id);
    assert.deepEqual([row.stage, row.stageTicks, row.legsDone, row.rivals], [STAGE_WORK, 40, 1, 0]);
    assert.equal(rowOf(after, quits, id), undefined);
    const later = ticks(after, 2).state;
    assert.ok(!later.offers.some((o) => o.contractIds.includes(id)), "it is offered while somebody works on it");
    assert.equal(jobIn(giveUp(later, stays, id), id).stage, STAGE_OFFERED, "and when both have gone it is as new");
  }
});

test("Q118: the second to take a contested job works on it, and does not set the first one back", () => {
  const { state, id } = taken(KIND_SABOTAGE, [0]);
  Object.assign(jobIn(state, id), { contested: 1, contestedBy: [0, 1], acceptedBy: -1, reservedBy: -1, stage: STAGE_OFFERED });
  state.agents[0].contractIds = [];
  let s = done(state, { type: CMD_ACCEPT_CONTRACT, agentId: 0, contractId: id });
  putAt(s, 0, jobIn(s, id).siteId);
  s = ticks(s, 30).state;
  assert.equal(jobOf(jobIn(s, id), 0).stage, STAGE_WORK);
  const { stageTicks } = jobOf(jobIn(s, id), 0);
  s = done(s, { type: CMD_ACCEPT_CONTRACT, agentId: 1, contractId: id });
  assert.deepEqual([jobOf(jobIn(s, id), 0).stage, jobOf(jobIn(s, id), 0).stageTicks], [STAGE_WORK, stageTicks]);
  assert.equal(rowOf(s, 1, id).stage, STAGE_TRAVEL);
  away(s, 0);
  putAt(s, 1, jobIn(s, id).siteId);
  s = ticks(s, 5).state;
  assert.equal(rowOf(s, 1, id).stage, STAGE_WORK, "the second one can never start");
});

// Both on a two-charge sabotage. Firm 1 took it second and is quicker.
test("Q118: each Firm has its own leg, its own site and its own clock; the first to finish is paid and the other is told", () => {
  const { state, id } = taken(KIND_SABOTAGE, [0, 1]);
  const { plantTicks, fuseTicks } = TYPES.sabotage, { siteId: a, siteIdB: b } = jobIn(state, id);
  away(state, 0); putAt(state, 1, a);
  let run = ticks(state, plantTicks + 5);
  assert.deepEqual([rowOf(run.state, 1, id).legsDone, rowOf(run.state, 1, id).siteId], [1, b]);
  assert.deepEqual([rowOf(run.state, 0, id).legsDone, rowOf(run.state, 0, id).siteId, rowOf(run.state, 0, id).stage], [0, a, STAGE_TRAVEL]);
  putAt(run.state, 1, b); putAt(run.state, 0, a);
  run = ticks(run.state, plantTicks + 5);
  assert.equal(rowOf(run.state, 1, id).stage, STAGE_RETURN);
  assert.deepEqual([rowOf(run.state, 0, id).legsDone, rowOf(run.state, 0, id).siteId], [1, b]);
  away(run.state, 1); away(run.state, 0);
  const reputation = run.state.firms[0].reputation, purse = hqOf(run.state, 1).cacheResources;
  run = ticks(run.state, fuseTicks + 5);
  assert.deepEqual(run.of("contractCompleted").map((e) => [e.contractId, e.firmId]), [[id, 1]]);
  assert.ok(hqOf(run.state, 1).cacheResources > purse);
  const [lost] = run.of("contractLost");
  assert.equal(lost.firmId, 0);
  assert.ok(relevantTo(lost, 0) && !relevantTo(lost, 1), "it reaches the one who lost, and him alone");
  assert.ok(!("toFirmId" in World.prototype.eventFor.call({}, lost, 0)), "a rival, never which one (8g)");
  assert.deepEqual(run.state.agents[0].contractIds, []);
  assert.equal(run.state.firms[0].reputation, reputation, "his time is what he lost");
  assert.equal(jobIn(run.state, id), undefined);
});

test("Q118: the loser's goods for it are gone from his hand like those of a job given up", () => {
  const { state, id } = taken(KIND_COURIER, [0, 1]);
  const { siteId, siteIdB } = jobIn(state, id);
  putAt(state, 0, siteId);
  let s = ticks(state, 1).state;
  away(s, 0); putAt(s, 1, siteId);
  s = ticks(s, 1).state;
  assert.deepEqual([s.agents[0].carryKind, s.agents[1].carryKind], [1, 1], "each has a package of his own");
  putAt(s, 1, siteIdB);
  const end = ticks(s, 1);
  assert.equal(end.of("contractCompleted")[0].firmId, 1);
  assert.deepEqual([end.state.agents[0].carryKind, end.state.agents[0].carryRef], [0, -1]);
  assert.ok(end.of("carryDropped").some((e) => e.agentId === 0));
});

test("Q118: both there on the same tick: one of them finishes, the one who took it first", () => {
  const { state, id } = taken(KIND_COURIER, [1, 0]);
  const { siteIdB } = jobIn(state, id);
  for (const n of [0, 1]) {
    jobOf(jobIn(state, id), n).stage = STAGE_RETURN;
    Object.assign(state.agents[n], { carryKind: 1, carryRef: id });
    putAt(state, n, siteIdB);
  }
  const run = ticks(state, 1);
  assert.deepEqual(run.of("contractCompleted").map((e) => e.firmId), [1]);
  assert.deepEqual(run.of("contractLost").map((e) => e.firmId), [0]);
});

test("Q118, D39: a burn is counted against the one who was burned, and the winner's own decide what he earns", () => {
  for (const burned of [0, 1]) {
    const { state, id } = taken(KIND_COURIER, [0, 1]);
    noteBurn(state, burned);
    assert.deepEqual([0, 1].map((n) => jobOf(jobIn(state, id), n).burnsTaken), burned ? [0, 1] : [1, 0]);
    jobOf(jobIn(state, id), 1).stage = STAGE_RETURN;
    putAt(state, 1, jobIn(state, id).siteIdB);
    const [earned] = ticks(state, 1).of("recognitionEarned");
    assert.deepEqual([earned.firmId, earned.burns], [1, burned]);
  }
});

test("Q118: one who fails is out of the race, and the other one's job goes on; when the last fails it is over", () => {
  const { state, id } = taken(KIND_DEFEND, [0, 1]);
  const { siteId } = jobIn(state, id);
  putAt(state, 1, siteId);
  let s = ticks(state, 5).state;
  assert.equal(rowOf(s, 1, id).stage, STAGE_WORK);
  away(s, 1);
  let run = ticks(s, 1);
  assert.deepEqual(run.of("contractFailed").map((e) => [e.firmId, e.reason]), [[1, "post_abandoned"]]);
  assert.deepEqual(run.state.agents[1].contractIds, []);
  const again = apply(run.state, { type: CMD_ACCEPT_CONTRACT, agentId: 1, contractId: id });
  assert.equal(again.events[0].reason, "not_offered_to_you", "out is out, for a client that asks anyway too");
  assert.ok(rowOf(run.state, 0, id), "the other one lost his job too");
  putAt(run.state, 0, siteId);
  s = ticks(run.state, 5).state;
  assert.equal(rowOf(s, 0, id).stage, STAGE_WORK);
  away(s, 0);
  run = ticks(s, 1);
  assert.deepEqual(run.of("contractFailed").map((e) => e.firmId), [0]);
  assert.equal(jobIn(run.state, id), undefined);
});

test("Q118: burns and the grace of a man in custody count for his own Firm only", () => {
  const { state, id } = taken(KIND_SABOTAGE, [0, 1]);
  const pen = state.holdingSites[0];
  Object.assign(state.agents[0], { state: 3, holdingSiteId: pen.id });
  pen.heldAgentIds.push(0);
  const run = ticks(state, RULES.contracts.captureGraceTicks + 2);
  assert.deepEqual(run.of("contractAtRisk").map((e) => e.firmId), [0]);
  assert.deepEqual(run.of("contractFailed").map((e) => [e.firmId, e.reason]), [[0, "agent_held"]]);
  assert.equal(rowOf(run.state, 1, id).graceTicks, 0);
});

test("Q118: working a contested job inside a secured site counts for the one who works", () => {
  const { state, id } = taken(KIND_SABOTAGE, [0, 1]), { siteId } = jobIn(state, id);
  jobOf(jobIn(state, id), 1).stage = STAGE_WORK;
  assert.deepEqual([0, 1].map((n) => workingAt(state, state.agents[n], siteId)), [false, true]);
});

test("Q118: whoever digs in at a contested post is the one that is attacked, also when he took it second", () => {
  const { state, id } = taken(KIND_DEFEND, [0, 1]);
  state.firms[0].isAi = 1;
  // Straight to the scheduler: in the tick it is asked before the job sends its event (Q122).
  state.events = [{ type: "defenceBegan", contractId: id, agentId: 1 }];
  stepRaids(state, RULES.security.raids, () => 100);
  assert.deepEqual(state.raids.map((r) => [r.targetFirmId, r.byFirmId]), [[1, 0]]);
});

test("Q118: an AI Firm sees its own progress and nothing of the rival's", () => {
  const { state, id } = taken(KIND_SABOTAGE, [0, 1]);
  Object.assign(jobOf(jobIn(state, id), 1), { stage: STAGE_RETURN, legsDone: 2 });
  const [first, second] = [0, 1].map((n) => aiLawfulView(state, n));
  assert.deepEqual([first.myContracts[0].stage, second.myContracts[0].stage], [STAGE_TRAVEL, STAGE_RETURN]);
  assert.deepEqual([first, second].map((v) => v.myAccepted.map((c) => c.id)), [[id], [id]]);
  const board = JSON.stringify(buildView(state, 0, RULES.detection));
  assert.ok(!board.includes("runs") && !board.includes("contestedBy"));
});

test("Q118: the race is state: copied, hashed by both twins", () => {
  const { state, id } = taken(KIND_SABOTAGE, [0, 1]);
  const fresh = hashState(state);
  for (const field of ["stage", "stageTicks", "graceTicks", "burnsTaken", "legsDone", "siteId", "siteIdB"]) {
    const other = copyState(state);
    jobOf(jobIn(other, id), 1)[field] += 1;
    assert.notEqual(hashState(other), fresh, field);
    assert.equal(hashStateLocal(other), hashState(other), field);
    assert.equal(hashState(state), fresh, `${field} is shared between two states`);
    jobOf(jobIn(mirrorState(state), id), 1)[field] += 1;
    assert.equal(hashState(state), fresh, `${field} is shared with the mirrored world`);
  }
});

// ── Going home with a job ──────────────────────────────────────────────────

test("Q115: whoever flies home in the middle of a job has given it up", () => {
  for (const firms of [[0], [0, 1]]) {
    const { state, id } = taken(KIND_SABOTAGE, firms);
    let s = done(state, { type: CMD_ACTIVATE_EVAC, firmId: 0 });
    hqOf(s, 0).evacTicks = 0;
    s = done(s, { type: CMD_EXTRACT, firmId: 0 });
    assert.ok(!isOn(jobIn(s, id), 0), "it is his for ever, and nobody else can have it");
    assert.equal(jobIn(s, id).acceptedBy, firms.length > 1 ? 1 : -1);
    assert.ok(s.events.some((e) => e.type === "contractAbandoned" && e.firmId === 0));
  }
});

test("8g: a contested job is free again for others when a Firm it was offered to goes home", () => {
  const s = city(), job = s.contractPool.find((c) => c.contested && c.stage === STAGE_OFFERED);
  job.contestedBy = [0, 5];                       // Firm 5 is not in the city
  rebuildOffers(s, RULES.contracts, RULES.detection);
  assert.deepEqual(job.contestedBy.filter((id) => id === 5), []);
});

test("Q115, Q118: AI Firms play by it: a world of them has no job that nobody can end", () => {
  let s = makeWorld({ seed: 1000 });
  spawnAiFirms(s, RULES, 3, {});
  refillPool(s, RULES.contracts, RULES.detection);
  rebuildOffers(s, RULES.contracts, RULES.detection);
  let seconds = 0;
  for (let i = 0; i < 30000; i++) {
    const ai = stepAiFirms(s, RULES, apply);
    assert.ok(!ai.events.some((e) => e.type === "rejected"));
    s = apply(ai.state, { type: CMD_ADVANCE_TICK });
    for (const c of s.contractPool) {
      if ((c.runs ?? []).length > 1) seconds++;
      const firms = c.contested ? c.runs.map((r) => r.firmId) : [c.acceptedBy].filter((id) => id >= 0);
      for (const id of firms) {
        assert.ok(s.agents.some((a) => a.firmId === id && a.contractIds.includes(c.id)), `tick ${s.tick}: job ${c.id} of Firm ${id}`);
      }
      assert.equal(c.acceptedBy, firms[0] ?? -1);
    }
  }
  assert.ok(seconds > 0, "no two of them ever took one job: the test proves nothing about a race");
});
