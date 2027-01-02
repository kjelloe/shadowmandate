// test/goods.test.js — a job is done with its goods in hand and one load does one job
// (S06, D83/Q133). Whoever has lost them begins again at the first step.

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import {
  CMD_ABANDON_CONTRACT, CMD_ACCEPT_CONTRACT, CMD_ADVANCE_TICK, CMD_ENTER_AREA, CMD_MOVE, CMD_PAY_BAIL, CMD_RESCUE, CMD_SITE_ACTION,
} from "../engine/commands.js";
import {
  KIND_ACQUISITION, KIND_COURIER, KIND_EXTRACTION, KIND_SURVEILLANCE, STAGE_OFFERED, STAGE_RETURN, STAGE_TRAVEL, STAGE_WORK, refillPool, rebuildOffers,
} from "../engine/contracts.js";
import { CARRY_AREA_ASSET, areaFor, areaGridFor } from "../engine/areas.js";
import { captureAgent, downAgent } from "../engine/combat.js";
import { createHq, hqOf, offerRecoveries } from "../engine/hq.js";
import { AGENT_HELD } from "../engine/state.js";
import { stepAiFirms } from "../engine/ai_firms.js";
import { buildView } from "../engine/view.js";
import { missionBanner, activeRows, objectiveCell } from "../client/js/models.js";
import { cellToWorld } from "../shared/fixedmath.js";
import { DECIDES_NOW, RULES, makeWorld, placeAgent } from "./helpers.js";

const HOME = { cellX: 2, cellY: 2 }, TYPES = RULES.contracts.types;

// Firm 0 with one operative in a city without watchers, and no work but what a test makes.
function city() {
  const s = makeWorld();
  s.patrols = []; s.cameras = []; s.beams = []; s.civilians = [];
  s.rules = { ...RULES, contracts: { ...RULES.contracts, poolPerSlot: 0 } };
  for (const site of s.sites) site.securityTier = 0;
  s.firms[0].tierUnlocked = 4;
  s.hqs.push(createHq(s.nextHqId++, 0, HOME.cellX, HOME.cellY, -1));
  placeAgent(s, { agentId: 0, firmId: 0, ...HOME });
  return s;
}
// A job of this kind that he is on.
function on(s, kind, more = {}) {
  const [a, b] = s.sites, id = s.nextContractId++;
  s.contractPool.push({
    id, kind, tier: 1, districtId: a.districtId, siteId: a.id, siteIdB: b.id, reward: 100, expiresTick: 0,
    reservedBy: 0, contested: 0, runs: [], contestedBy: [], acceptedBy: 0, stage: STAGE_TRAVEL, stageTicks: 0,
    graceTicks: 0, burnsTaken: 0, legsDone: 0, ...more,
  });
  s.agents[0].contractIds.push(id);
  return id;
}
const jobIn = (s, id) => s.contractPool.find((c) => c.id === id);
const put = (s, at, agentId = 0) => Object.assign(s.agents[agentId], { x: cellToWorld(at.cellX), y: cellToWorld(at.cellY), route: [], routeIdx: 0 });
function ticks(state, n = 1) {
  let s = state;
  const events = [];
  for (let i = 0; i < n; i++) { s = apply(s, { type: CMD_ADVANCE_TICK }); events.push(...s.events); }
  return { s, of: (type) => events.filter((e) => e.type === type) };
}
function done(s, command) {
  const next = apply(s, command);
  assert.ok(!next.events.some((e) => e.type === "rejected"), JSON.stringify(next.events));
  return next;
}
const hand = (s, agentId = 0) => [s.agents[agentId].carryKind, s.agents[agentId].carryRef];
const siteOf = (s, id) => s.sites.find((x) => x.id === id);
// He is taken by the Authority where he stands.
function caught(s) {
  downAgent(s, s.agents[0], RULES.detection);
  assert.equal(captureAgent(s, s.agents[0], -1, RULES.detection, RULES.agents), null);
}
const LOADED = {
  courier: (s) => { const id = on(s, KIND_COURIER, { stage: STAGE_RETURN }); Object.assign(s.agents[0], { carryKind: 1, carryRef: id }); return id; },
  acquisition: (s) => { const id = on(s, KIND_ACQUISITION, { stage: STAGE_RETURN }); Object.assign(s.agents[0], { carryKind: 2, carryRef: id }); return id; },
  extraction: (s) => {
    const id = on(s, KIND_EXTRACTION, { stage: STAGE_RETURN, siteIdB: -1 }), { siteId } = jobIn(s, id);
    areaFor(s, siteId, RULES.areas).assetTaken = 1;
    Object.assign(s.agents[0], { carryKind: CARRY_AREA_ASSET, carryRef: siteId });
    return id;
  },
};
const goal = (s, id) => (jobIn(s, id).kind === KIND_EXTRACTION ? HOME : siteOf(s, jobIn(s, id).siteIdB));

test("Q133: with the goods in hand the job is done where it ends, and they leave the hand", () => {
  for (const [kind, load] of Object.entries(LOADED)) {
    const s = city(), id = load(s);
    put(s, goal(s, id));
    const after = ticks(s);
    assert.equal(after.of("contractCompleted").length, 1, kind);
    assert.deepEqual(hand(after.s), [0, -1], kind);
  }
});

test("Q133: without them it is not: whoever went down on the way begins again at the first step, and is told", () => {
  for (const [kind, load] of Object.entries(LOADED)) {
    const s = city(), id = load(s);
    const there = goal(s, id);          // where he would be paid, had he anything to bring
    put(s, there);
    downAgent(s, s.agents[0], RULES.detection);
    placeAgent(s, { agentId: 1, firmId: 0, ...there });
    const up = ticks(done(s, { type: CMD_RESCUE, agentId: 1, targetAgentId: 0 }), RULES.combat.downed.rescueTicks - 1).s;
    const after = ticks(up);
    assert.equal(after.of("contractCompleted").length, 0, `${kind}: paid for nothing`);
    assert.deepEqual([jobIn(after.s, id).stage, jobIn(after.s, id).stageTicks], [STAGE_TRAVEL, 0], kind);
    assert.deepEqual(after.of("goodsLost"), [{ type: "goodsLost", contractId: id, firmId: 0, agentId: 0 }], kind);
    assert.equal(ticks(after.s, 5).of("goodsLost").length, 0, "once");
  }
});

test("Q133, D40: bail puts him at the HQ and gives the job back, not the goods", () => {
  const s = city(), id = LOADED.extraction(s);
  put(s, { cellX: 30, cellY: 30 });
  caught(s);
  const out = ticks(done(ticks(s, 20).s, { type: CMD_PAY_BAIL, firmId: 0, agentId: 0, bank: 500 }), 3);
  assert.equal(out.of("contractRecovered").length, 1);
  assert.equal(out.of("contractCompleted").length, 0);
  assert.equal(hqOf(out.s, 0).cacheResources, 0);
  assert.equal(jobIn(out.s, id).stage, STAGE_TRAVEL);
  assert.equal(out.s.areas[0].assetTaken, 0, "the first step needs goods to be there");
});

test("Q133: from the first step the job can be done again to its end", () => {
  const s = city(), id = LOADED.courier(s);
  Object.assign(s.agents[0], { carryKind: 0, carryRef: -1 });
  const again = ticks(s).s;
  put(again, siteOf(again, jobIn(again, id).siteId));
  const picked = ticks(again).s;
  assert.deepEqual(hand(picked), [1, id]);
  put(picked, goal(picked, id));
  assert.equal(ticks(picked).of("contractCompleted").length, 1);
});

test("Q133: one load does one job: the second one at the same compound needs its own, which is there then", () => {
  const s = city(), first = on(s, KIND_EXTRACTION, { stage: STAGE_WORK, siteIdB: -1 }), second = on(s, KIND_EXTRACTION, { stage: STAGE_WORK, siteIdB: -1 });
  const { siteId } = jobIn(s, first);
  areaFor(s, siteId, RULES.areas).assetTaken = 1;
  Object.assign(s.agents[0], { carryKind: CARRY_AREA_ASSET, carryRef: siteId });
  put(s, siteOf(s, siteId));
  const out = ticks(s).s;
  assert.deepEqual([jobIn(out, first).stage, jobIn(out, second).stage], [STAGE_RETURN, STAGE_WORK]);
  put(out, HOME);
  const home = ticks(out, 3);
  assert.deepEqual(home.of("contractCompleted").map((e) => e.contractId), [first]);
  assert.equal(jobIn(home.s, second).stage, STAGE_WORK);
  assert.equal(home.s.areas[0].assetTaken, 0, "he would find an empty room");
});

test("Q133: giving up the other job at that compound leaves him the load of the first", () => {
  const s = city(), first = LOADED.extraction(s), { siteId } = jobIn(s, first), second = on(s, KIND_EXTRACTION, { stage: STAGE_WORK, siteIdB: -1 });
  const after = done(s, { type: CMD_ABANDON_CONTRACT, agentId: 0, contractId: second });
  assert.deepEqual(hand(after), [CARRY_AREA_ASSET, siteId]);
  assert.deepEqual(hand(done(s, { type: CMD_ABANDON_CONTRACT, agentId: 0, contractId: first })), [0, -1]);
});

// ── Hands full ─────────────────────────────────────────────────────────────

// Each way to come by goods, one tick before he has them.
const ABOUT_TO = {
  "a parcel": (s) => { const id = on(s, KIND_COURIER, { siteId: s.sites[2].id }); put(s, s.sites[2]); return id; },
  "a vault": (s) => {
    const id = on(s, KIND_ACQUISITION, { siteId: s.sites[2].id, stage: STAGE_WORK, stageTicks: TYPES.acquisition.crackTicks });
    put(s, s.sites[2]); return id;
  },
  "a man": (s) => {
    const { id } = owing(s), pen = s.holdingSites[0];
    Object.assign(jobIn(s, id), { stage: STAGE_WORK, stageTicks: TYPES.extraction.secureTicks });
    put(s, pen); return id;
  },
};
// Operative 7 in custody, and operative 0 on his way to him.
function owing(s) {
  const pen = s.holdingSites[0];
  placeAgent(s, { agentId: 7, firmId: 0, cellX: pen.cellX, cellY: pen.cellY });
  Object.assign(s.agents[7], { state: AGENT_HELD, holdingSiteId: pen.id });
  pen.heldAgentIds.push(7);
  offerRecoveries(s, 0, RULES.contracts);
  const job = s.contractPool.find((c) => c.recoverAgentId === 7);
  Object.assign(job, { acceptedBy: 0, stage: STAGE_TRAVEL });
  s.offers = [];
  s.agents[0].contractIds.push(job.id);
  return job;
}

test("Q133: with a load in his hands he takes no second one; the first is not lost by walking past", () => {
  for (const [what, prepare] of Object.entries(ABOUT_TO)) {
    const free = city(), control = prepare(free);
    assert.equal(jobIn(ticks(free).s, control).stage, STAGE_RETURN, `the test needs him to get ${what} with free hands`);
    const s = city(), first = LOADED.courier(s), other = prepare(s), after = ticks(s, 5).s;
    assert.deepEqual(hand(after), [1, first], what);
    assert.ok(jobIn(after, other).stage < STAGE_RETURN, what);
  }
});

test("Q133: in a compound neither, and the goods stay where they are", () => {
  for (const loaded of [false, true]) {
    const s = city();
    if (loaded) LOADED.courier(s);
    const id = on(s, KIND_EXTRACTION, { siteId: s.sites[2].id, stage: STAGE_WORK, siteIdB: -1 }), { siteId } = jobIn(s, id);
    put(s, siteOf(s, siteId));
    const inside = done(s, { type: CMD_ENTER_AREA, agentId: 0 }), area = inside.areas.find((a) => a.siteId === siteId);
    for (const g of area.guards) g.downedUntil = 1_000_000;
    const { objective } = areaGridFor(inside, siteId, RULES.areas);
    Object.assign(inside.agents[0], { areaCol: objective.x, areaRow: objective.y + 1 });
    const { s: after } = ticks(done(inside, { type: CMD_MOVE, agentId: 0, cellX: objective.x, cellY: objective.y }), 10);
    assert.equal(after.agents[0].carryKind, loaded ? 1 : CARRY_AREA_ASSET);
    assert.equal(after.areas.find((a) => a.siteId === siteId).assetTaken, loaded ? 0 : 1);
  }
});

test("whoever only watches the place leaves the goods there, and his pass goes on; with an extraction job too, or with no job at all, he takes them", () => {
  const steps = (jobs) => {
    const s = city(), site = s.sites[2], ids = jobs.map((kind) => on(s, kind, { siteId: site.id, stage: STAGE_WORK, siteIdB: -1 }));
    put(s, site);
    const inside = done(s, { type: CMD_ENTER_AREA, agentId: 0 }), { objective } = areaGridFor(inside, site.id, RULES.areas);
    inside.areas[0].guards = [];
    Object.assign(inside.agents[0], { areaCol: objective.x, areaRow: objective.y + 1 });
    const after = ticks(done(inside, { type: CMD_MOVE, agentId: 0, cellX: objective.x, cellY: objective.y }), 60);
    assert.deepEqual([after.s.agents[0].areaCol, after.s.agents[0].areaRow], [objective.x, objective.y]);
    return { hand: hand(after.s), taken: after.s.areas[0].assetTaken, told: after.of("areaAssetTaken").length, clock: jobIn(after.s, ids[0])?.stageTicks };
  };
  const has = [CARRY_AREA_ASSET, city().sites[2].id];
  const watches = steps([KIND_SURVEILLANCE]);
  assert.deepEqual([watches.hand, watches.taken, watches.told], [[0, -1], 0, 0]);
  assert.ok(watches.clock >= 55, `his pass is at ${watches.clock}`);
  for (const jobs of [[KIND_SURVEILLANCE, KIND_EXTRACTION], [KIND_EXTRACTION], []]) {
    const { hand: his, taken, told } = steps(jobs);
    assert.deepEqual([his, taken, told], [has, 1, 1], JSON.stringify(jobs));
  }
});

test("a job to watch another place keeps nobody from the goods of this one", () => {
  const s = city(), site = s.sites[2];
  on(s, KIND_SURVEILLANCE, { siteId: s.sites[0].id });
  put(s, site);
  const inside = done(s, { type: CMD_ENTER_AREA, agentId: 0 }), { objective } = areaGridFor(inside, site.id, RULES.areas);
  inside.areas[0].guards = [];
  Object.assign(inside.agents[0], { areaCol: objective.x, areaRow: objective.y + 1 });
  assert.deepEqual(hand(ticks(done(inside, { type: CMD_MOVE, agentId: 0, cellX: objective.x, cellY: objective.y }), 10).s), [CARRY_AREA_ASSET, site.id]);
});

test("Q133: a load that no job of his asks for is put down for one that does", () => {
  const s = city(), id = on(s, KIND_COURIER, { siteId: s.sites[2].id });
  areaFor(s, s.sites[0].id, RULES.areas).assetTaken = 1;
  Object.assign(s.agents[0], { carryKind: CARRY_AREA_ASSET, carryRef: s.sites[0].id });
  put(s, s.sites[2]);
  const after = ticks(s);
  assert.deepEqual(hand(after.s), [1, id]);
  assert.equal(after.of("carryDropped").length, 1);
  assert.equal(after.s.areas[0].assetTaken, 0);
});

test("Q133: the button at the site says why it does nothing", () => {
  const s = city();
  LOADED.courier(s);
  on(s, KIND_COURIER, { siteId: s.sites[2].id });
  put(s, s.sites[2]);
  const after = apply(s, { type: CMD_SITE_ACTION, agentId: 0, siteId: s.sites[2].id });
  assert.deepEqual(after.events.map((e) => e.reason), ["hands_full"]);
});

test("Q133: the page points to the job whose goods he has, and says of the other that his hands are full", () => {
  const s = city(), waiting = on(s, KIND_COURIER, { siteId: s.sites[2].id }), first = LOADED.extraction(s);
  s.agents[0].contractIds.reverse();
  const view = buildView(s, 0, RULES.detection);
  assert.equal(view.active[0].id, waiting, "the test needs the other one first in the list");
  assert.equal(missionBanner(view).stageKey, "stage.return");
  assert.deepEqual(objectiveCell(view), { cellX: HOME.cellX, cellY: HOME.cellY });
  assert.deepEqual(activeRows(view).map((r) => [r.id, r.stageKey]), [[waiting, "stage.handsFull"], [first, "stage.return"]]);
});

test("Q133: an AI goes on with the job whose goods it has", () => {
  const s = city();
  const waiting = on(s, KIND_COURIER, { siteId: s.sites[2].id }), first = LOADED.courier(s);
  Object.assign(s.firms[0], { isAi: 1, aiPersonality: 0 });
  s.agents[0].stance = 1;
  put(s, s.sites[3]);
  const { state } = stepAiFirms(s, { ...s.rules, ai_firms: DECIDES_NOW.ai_firms }, apply), end = state.agents[0].route.at(-1), to = siteOf(s, jobIn(s, first).siteIdB);
  assert.ok(jobIn(s, waiting));
  assert.deepEqual(end, { x: to.cellX, y: to.cellY });
});

// ── A man is the goods of a recovery ───────────────────────────────────────

test("Q133: a recovery is done when the man is out and his rescuer is home, also one who was helped up on the way", () => {
  const s = city(), { id } = owing(s);
  Object.assign(jobIn(s, id), { stage: STAGE_WORK, stageTicks: TYPES.extraction.secureTicks });
  put(s, s.holdingSites[0]);
  const freed = ticks(s).s;
  assert.deepEqual([freed.agents[7].state, jobIn(freed, id).stage], [1, STAGE_RETURN]);
  Object.assign(freed.agents[0], { carryKind: 0, carryRef: -1 });
  put(freed, HOME);
  assert.equal(ticks(freed).of("contractCompleted").length, 1);
});

test("Q133: caught again before they are home he is owed again, where he is now", () => {
  const s = city(), { id } = owing(s), other = s.holdingSites[1];
  jobIn(s, id).stage = STAGE_RETURN;
  s.holdingSites[0].heldAgentIds = [];
  other.heldAgentIds.push(7);
  s.agents[7].holdingSiteId = other.id;
  Object.assign(s.agents[0], { carryKind: 3, carryRef: id });
  put(s, HOME);
  const after = ticks(s);
  assert.equal(after.of("contractCompleted").length, 0);
  assert.deepEqual([jobIn(after.s, id).stage, jobIn(after.s, id).holdingSiteId], [STAGE_TRAVEL, other.id]);
  assert.equal(after.of("goodsLost").length, 1);
  assert.deepEqual(hand(after.s), [0, -1]);
});

test("Q133: nobody is paid for freeing a man who is out already: the job is over, taken or only offered", () => {
  for (const isTaken of [true, false]) {
    const s = city(), job = owing(s);
    if (!isTaken) { Object.assign(job, { acceptedBy: -1, stage: STAGE_OFFERED }); s.agents[0].contractIds = []; rebuildOffers(s, s.rules.contracts, RULES.detection); }
    const bailed = ticks(done(s, { type: CMD_PAY_BAIL, firmId: 0, agentId: 7, bank: 500 }));
    assert.equal(jobIn(bailed.s, job.id), undefined);
    assert.deepEqual(bailed.s.agents[0].contractIds, []);
    assert.deepEqual(bailed.of("recoveryOver"), isTaken ? [{ type: "recoveryOver", contractId: job.id, firmId: 0 }] : []);
    assert.ok(!bailed.s.offers.some((o) => o.contractIds.includes(job.id)));
  }
});

test("Q133: a recovery is still taken and carried out as before", () => {
  const s = city(), job = owing(s);
  Object.assign(job, { acceptedBy: -1, stage: STAGE_OFFERED });
  s.agents[0].contractIds = [];
  s.offers = [{ firmId: 0, contractIds: [job.id], teaserId: -1 }];
  refillPool(s, s.rules.contracts, RULES.detection);
  let at = done(s, { type: CMD_ACCEPT_CONTRACT, agentId: 0, contractId: job.id });
  put(at, s.holdingSites[0]);
  at = ticks(at, TYPES.extraction.secureTicks + 5);
  assert.equal(at.of("agentRecovered").length, 1);
  put(at.s, HOME);
  assert.equal(ticks(at.s).of("contractCompleted").length, 1);
});
