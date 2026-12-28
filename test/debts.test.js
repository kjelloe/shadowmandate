// test/debts.test.js — what is owed for a man in custody: the job stands beside the five others
// (S06; D90 Q159), an AI Firm can buy him out (S04, S07; D17, D30), and the one who is played
// is the one who is at work (S05, S12). With them the charge that wants its man (D90 Q158).

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { hashState } from "../engine/snapshot.js";
import { hashStateLocal } from "./fixture_hash.js";
import { buildView } from "../engine/view.js";
import { stepAiFirms } from "../engine/ai_firms.js";
import { createHq, hqOf, leadAgent, offerRecoveries } from "../engine/hq.js";
import {
  KIND_ACQUISITION, KIND_COURIER, KIND_DEFEND, KIND_EXTRACTION, KIND_SABOTAGE, KIND_SURVEILLANCE,
  STAGE_RETURN, STAGE_TRAVEL, STAGE_WORK, rebuildOffers, refillPool,
} from "../engine/contracts.js";
import * as contracts from "../engine/contracts.js";
import { AGENT_ACTIVE, AGENT_DOWNED, AGENT_HELD, AGENT_INSIDE } from "../engine/state.js";
import { CMD_ACTIVATE_EVAC, CMD_ADVANCE_TICK, CMD_MOVE, CMD_PAY_BAIL } from "../engine/commands.js";
import { cellToWorld } from "../shared/fixedmath.js";
import { makeWorld, placeAgent, runTicks, RULES } from "./helpers.js";

const FIVE = RULES.contracts.offersShown;

// Firm 0 at its HQ with one operative, 0, in a city without watchers; work only when asked for.
function city({ work = false } = {}) {
  const s = makeWorld();
  s.patrols = []; s.cameras = []; s.beams = []; s.civilians = [];
  if (work) refillPool(s, RULES.contracts, RULES.detection);
  else s.rules = { ...RULES, contracts: { ...RULES.contracts, poolPerSlot: 0 } };
  for (const site of s.sites) site.securityTier = 0;
  s.firms[0].tierUnlocked = 4;
  const home = s.buildings.find((b) => b.kind === 0);
  s.hqs.push(createHq(s.nextHqId++, 0, home.entranceX, home.entranceY, home.id));
  placeAgent(s, { agentId: 0, firmId: 0, cellX: home.entranceX, cellY: home.entranceY });
  return s;
}
function inCustody(s, ...men) {
  men.forEach((id, i) => {
    const pen = s.holdingSites[i % s.holdingSites.length];
    placeAgent(s, { agentId: id, firmId: 0, cellX: pen.cellX, cellY: pen.cellY });
    Object.assign(s.agents[id], { state: AGENT_HELD, holdingSiteId: pen.id });
    pen.heldAgentIds.push(id);
  });
}
function job(s, kind, more = {}, agentId = 0) {
  const [a, b] = s.sites, id = s.nextContractId++;
  s.contractPool.push({
    id, kind, tier: 1, districtId: a.districtId, siteId: a.id, siteIdB: b.id, reward: 100, expiresTick: 0, reservedBy: 0,
    contested: 0, runs: [], contestedBy: [], acceptedBy: 0, stage: STAGE_TRAVEL, stageTicks: 0, graceTicks: 0, burnsTaken: 0, legsDone: 0, ...more,
  });
  s.agents[agentId].contractIds.push(id);
  return s.contractPool.at(-1);
}
const put = (s, x, y, agentId = 0) => Object.assign(s.agents[agentId], { x: cellToWorld(x), y: cellToWorld(y), route: [], routeIdx: 0 });
const tick = (s, n = 1) => runTicks(s, apply, n);

// ── Q159 ───────────────────────────────────────────────────────────────────

const boardOf = (s) => s.offers.find((o) => o.firmId === 0).contractIds.map((id) => s.contractPool.find((c) => c.id === id));
const owed = (c) => c.recoverAgentId >= 0;

test("Q159: whatever a Firm owes, there are five ordinary jobs on its board, a person's and an AI's alike", () => {
  for (const isAi of [0, 1]) {
    for (const men of [[], [10], [10, 11, 12, 13, 14, 15]]) {
      const s = city({ work: true });
      s.firms[0].isAi = isAi;
      inCustody(s, ...men);
      rebuildOffers(s, RULES.contracts, RULES.detection);
      offerRecoveries(s, 0, RULES.contracts);
      const first = tick(s);
      // Two of the five are gone, to a rival or by the clock, and two others come.
      const gone = boardOf(first).filter((c) => !owed(c)).slice(0, 2).map((c) => c.id);
      first.contractPool = first.contractPool.filter((c) => !gone.includes(c.id));
      const board = boardOf(tick(first));
      assert.equal(board.filter((c) => !owed(c)).length, FIVE);
      assert.equal(board.filter(owed).length, men.length);
      assert.ok(board.slice(0, men.length).every(owed), "what is owed is seen first (D51)");
    }
  }
});

test("Q159: owed before the first job is offered, it takes no place either, and the page is told which it is", () => {
  const s = city({ work: true });
  inCustody(s, 10, 11);
  offerRecoveries(s, 0, RULES.contracts);
  const t = tick(s);
  assert.equal(boardOf(t).length, FIVE + 2);
  assert.deepEqual(buildView(t, 0, RULES.detection).board.contracts.map((c) => c.recovery), [1, 1, 0, 0, 0, 0, 0]);
});

// ── Q158 ───────────────────────────────────────────────────────────────────

const { plantTicks } = RULES.contracts.types.sabotage;
function planting(contested = 0) {
  const s = city(), c = job(s, KIND_SABOTAGE), site = s.sites[0];
  if (contested) Object.assign(c, { contested, contestedBy: [0], runs: [{ firmId: 0, stage: STAGE_TRAVEL, stageTicks: 0, graceTicks: 0, burnsTaken: 0, legsDone: 0, siteId: c.siteId, siteIdB: c.siteIdB }] });
  put(s, site.cellX, site.cellY);
  return { s: tick(s), site, progress: (t) => (contested ? t.contractPool[0].runs[0] : t.contractPool[0]) };
}

test("Q158: a charge is planted by somebody who is there: gone, the count begins again; back, he plants it", () => {
  for (const contested of [0, 1]) {
    const { s, site, progress } = planting(contested);
    assert.equal(progress(s).stage, STAGE_WORK);
    const half = tick(s, plantTicks - 5);
    assert.equal(progress(half).legsDone, 0);
    const home = hqOf(s, 0);
    put(half, home.cellX, home.cellY);
    const away = tick(half, plantTicks * 2);
    assert.deepEqual([progress(away).legsDone, progress(away).stage, progress(away).stageTicks], [0, STAGE_WORK, 0]);
    put(away, site.cellX, site.cellY);
    assert.equal(progress(tick(away, plantTicks - 1)).legsDone, 0);
    assert.equal(progress(tick(away, plantTicks)).legsDone, 1);
    assert.equal(progress(tick(planting(contested).s, plantTicks)).legsDone, 1, "whoever stays needs no longer than before");
  }
});

// ── Bail for an AI Firm ────────────────────────────────────────────────────

function play(state, n) {
  let s = state;
  const events = [];
  for (let i = 0; i < n; i++) {
    const ai = stepAiFirms(s, s.rules, apply);
    s = apply(ai.state, { type: CMD_ADVANCE_TICK });
    events.push(...ai.events, ...s.events);
  }
  assert.deepEqual(events.filter((e) => e.type === "rejected"), []);
  return { s, events, saw: (type) => events.some((e) => e.type === type) };
}
const lostHim = (cache) => {
  const s = city();
  Object.assign(s.firms[0], { isAi: 1, aiPersonality: 0, aiOffset: 0, tierUnlocked: 1 });
  s.agents[0].state = 0;
  inCustody(s, 3);
  s.hqs[0].cacheResources = cache;
  return s;
};

test("D17, D30: an AI Firm with nobody left buys its man out of its cache, and works on", () => {
  const s = lostHim(400), c = job(s, KIND_COURIER, {}, 3);
  const { s: end, saw } = play(s, 20);
  assert.ok(saw("bailPaid"));
  assert.equal(end.agents[3].state, AGENT_ACTIVE);
  assert.equal(hqOf(end, 0).cacheResources, 400 - 60, "15% at tier 1, and it is gone from the cache");
  assert.ok(end.agents[3].contractIds.includes(c.id), "inside D40's window the job is his again");
  assert.ok(!saw("evacStarted"));
});

test("he is not bought out into the arms of a patrol, nor into a district where he would be taken again", () => {
  const patrol = lostHim(400), { cellX, cellY } = patrol.hqs[0];
  const at = (x) => ({ id: 0, districtId: 0, x, y: cellY, route: [], routeIdx: 0, targetX: -1, targetY: -1, alertTicks: 0, stunnedUntil: 0 });
  patrol.patrols = [at(cellX + 3)];
  const hot = lostHim(400);
  hot.districts.forEach((d) => { d.heat = RULES.detection.arrest.burnedAtHeat; });
  for (const s of [patrol, hot]) assert.ok(!play(s, 20).saw("bailPaid"));
  const clear = lostHim(400);
  clear.patrols = [at(cellX + RULES.hq.dropZoneMinClearRadius)];
  clear.districts.forEach((d) => { d.heat = RULES.detection.arrest.burnedAtHeat - 1; });
  assert.ok(play(clear, 20).saw("bailPaid"));
});

test("D51: with nothing in the cache it folds, as before", () => {
  const { saw } = play(lostHim(0), 20);
  assert.ok(!saw("bailPaid") && saw("evacStarted"));
});

// ── Who is played ──────────────────────────────────────────────────────────

test("after a rescue the one who came for him is played, on the page as by an AI, until he is done and after", () => {
  const s = city(), pen = s.holdingSites[0];
  s.agents[0].state = 0;
  placeAgent(s, { agentId: 5, firmId: 0, cellX: pen.cellX, cellY: pen.cellY });
  inCustody(s, 0);
  offerRecoveries(s, 0, RULES.contracts);
  const debt = s.contractPool[0];
  Object.assign(debt, { acceptedBy: 0, stage: STAGE_WORK, stageTicks: RULES.contracts.types.extraction.secureTicks });
  s.agents[5].contractIds = [debt.id];
  let t = tick(s);
  assert.equal(t.agents[0].state, AGENT_ACTIVE, "the test needs him free");
  assert.equal(leadAgent(t, 0).id, 5);
  assert.equal(buildView(t, 0, RULES.detection).leadId, 5);
  const { cellX, cellY } = hqOf(t, 0);
  t = apply(t, { type: CMD_MOVE, agentId: 5, cellX, cellY });
  put(t, cellX, cellY, 5);
  t = tick(t);
  assert.deepEqual(t.agents[5].contractIds, [], "the job is done");
  assert.equal(leadAgent(t, 0).id, 5, "and it is not the other, who stands at the holding site");
  assert.ok(!apply(t, { type: CMD_ACTIVATE_EVAC, firmId: 0 }).events.some((e) => e.type === "rejected"), "the beacon asks for the one who is played");
});

test("whoever has a job is played before whoever has none; one who lies there is played when there is nobody else", () => {
  const s = city();
  placeAgent(s, { agentId: 5, firmId: 0, cellX: 10, cellY: 10 });
  assert.equal(leadAgent(s, 0).id, 0);
  job(s, KIND_COURIER, {}, 5);
  assert.equal(leadAgent(s, 0).id, 5);
  s.firms[0].leadId = 0;
  assert.equal(leadAgent(s, 0).id, 5);
  s.agents[5].state = AGENT_DOWNED;
  assert.equal(leadAgent(s, 0).id, 0);
  s.agents[0].state = AGENT_INSIDE;
  assert.equal(leadAgent(s, 0).id, 0);
  s.agents[0].state = AGENT_HELD;
  assert.equal(leadAgent(s, 0).id, 5);
  s.agents[5].firmId = 3;
  assert.equal(leadAgent(s, 0), null);
});

test("who is played is state: hashed by both, set by an order that was carried out, by a landing, and not by a refusal or by bail", () => {
  const s = city();
  placeAgent(s, { agentId: 5, firmId: 0, cellX: s.hqs[0].cellX, cellY: s.hqs[0].cellY });
  const moved = apply(s, { type: 21, agentId: 5, stance: 0 });
  assert.equal(moved.firms[0].leadId, 5);
  assert.equal(hashState(moved), hashStateLocal(moved));
  const other = apply(moved, { type: 99 });
  other.firms[0].leadId = 0;
  assert.notEqual(hashState(other), hashState(moved));
  assert.equal(apply(s, { type: CMD_MOVE, agentId: 5, cellX: -5, cellY: -5 }).firms[0].leadId, -1);
  inCustody(moved, 7);
  assert.equal(apply(moved, { type: CMD_PAY_BAIL, firmId: 0, agentId: 7, bank: 900 }).firms[0].leadId, 5);
});

// ── Where a job wants him ──────────────────────────────────────────────────

test("the page is told where every job wants him, at every step, by the one that decides it", () => {
  const s = city(), [a, b] = s.sites.map((x) => ({ x: x.cellX, y: x.cellY })), home = { x: s.hqs[0].cellX, y: s.hqs[0].cellY };
  inCustody(s, 4);
  const cell = s.holdingSites[0], pen = { x: cell.cellX, y: cell.cellY };
  const recovery = { recoverAgentId: 4, holdingSiteId: cell.id, siteId: -1, siteIdB: -1 };
  for (const [kind, more, there, back] of [
    [KIND_COURIER, {}, a, b], [KIND_ACQUISITION, {}, a, b], [KIND_EXTRACTION, {}, a, home], [KIND_SABOTAGE, {}, a, home],
    [KIND_SURVEILLANCE, {}, a, home], [KIND_DEFEND, {}, a, home], [KIND_EXTRACTION, recovery, pen, home],
  ]) {
    for (const [stage, want] of [[STAGE_TRAVEL, there], [STAGE_WORK, there], [STAGE_RETURN, back]]) {
      s.contractPool = []; s.agents[0].contractIds = [];
      const c = job(s, kind, { ...more, stage });
      assert.deepEqual(contracts.goalCellOf(s, c, 0), want, `${kind} ${stage}`);
      const [row] = buildView(s, 0, RULES.detection).active;
      assert.deepEqual([row.goalX, row.goalY], [want.x, want.y]);
    }
  }
  s.hqs = [];
  assert.deepEqual([-1, -1], (({ goalX, goalY }) => [goalX, goalY])(buildView(s, 0, RULES.detection).active[0]));
});
