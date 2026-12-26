// test/restock.test.js — a compound's goods come back with the next job for them, and an
// AI operative who finds nothing gives the job up (S06, S07, S17, D82).

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { CMD_ACCEPT_CONTRACT, CMD_ADVANCE_TICK, CMD_ENTER_AREA, CMD_MOVE } from "../engine/commands.js";
import { KIND_EXTRACTION, KIND_SURVEILLANCE, STAGE_OFFERED, STAGE_RETURN, STAGE_WORK, refillPool } from "../engine/contracts.js";
import { CARRY_AREA_ASSET, areaFor, areaGridFor } from "../engine/areas.js";
import { stepAiFirms } from "../engine/ai_firms.js";
import { createHq } from "../engine/hq.js";
import { cellToWorld } from "../shared/fixedmath.js";
import { RULES, makeWorld, placeAgent } from "./helpers.js";

// Firms 0, 1 and 2 in a city without watchers, and one site whose goods are gone.
function emptied() {
  const s = makeWorld();
  s.patrols = []; s.cameras = []; s.beams = []; s.civilians = [];
  for (const site of s.sites) site.securityTier = 0;
  for (const id of [0, 1, 2]) {
    s.hqs.push(createHq(s.nextHqId++, id, 2 + id * 29, 2, -1));
    placeAgent(s, { agentId: id, firmId: id, cellX: 2 + id * 29, cellY: 2 });
  }
  refillPool(s, RULES.contracts, RULES.detection);
  const { siteId } = s.contractPool.find((c) => c.kind === KIND_EXTRACTION);
  // One job for it in the pool, and the others are elsewhere.
  s.contractPool = s.contractPool.filter((c) => c.kind !== KIND_EXTRACTION);
  areaFor(s, siteId, RULES.areas).assetTaken = 1;
  return { s, siteId };
}
function offer(s, siteId, more = {}) {
  const job = { ...s.contractPool[0], id: s.nextContractId++, kind: KIND_EXTRACTION, tier: 1, siteId, siteIdB: -1, contested: 0, runs: [],
    contestedBy: [], reservedBy: -1, acceptedBy: -1, stage: STAGE_OFFERED, stageTicks: 0, expiresTick: 0, ...more };
  s.contractPool.push(job);
  return job.id;
}
// No other job in the pool, and none is made: the target of the pool is met without.
const onlyThis = (s, id) => { s.contractPool = s.contractPool.filter((c) => c.id === id); };
const quiet = (s) => { s.rules = { ...RULES, contracts: { ...RULES.contracts, poolPerSlot: 0 } }; return s; };
const tick = (s, n = 1) => { for (let i = 0; i < n; i++) s = apply(s, { type: CMD_ADVANCE_TICK }); return s; };
const taken = (s) => s.areas[0].assetTaken;
function done(s, command) {
  const next = apply(s, command);
  assert.ok(!next.events.some((e) => e.type === "rejected"), JSON.stringify(next.events));
  return next;
}
// In the compound, one step from the goods.
function atTheGoods(s, agentId, siteId) {
  const site = s.sites.find((x) => x.id === siteId), a = s.agents[agentId];
  Object.assign(a, { x: cellToWorld(site.cellX), y: cellToWorld(site.cellY), route: [], routeIdx: 0 });
  const inside = done(s, { type: CMD_ENTER_AREA, agentId });
  for (const g of inside.areas[0].guards) g.downedUntil = 1_000_000;
  const { objective } = areaGridFor(inside, siteId, RULES.areas);
  Object.assign(inside.agents[agentId], { areaCol: objective.x, areaRow: objective.y + 1 });
  return { inside, objective };
}

test("D82: the goods are there again when a job for them is offered, and not before", () => {
  const { s, siteId } = emptied();
  quiet(s);
  assert.equal(taken(tick(s, 50)), 1, "nobody wants them, and they came back");
  onlyThis(s, offer(s, siteId));
  const offered = tick(s);
  assert.equal(offered.offers.filter((o) => o.contractIds.length).length, 1, "the test needs it on a board");
  assert.equal(taken(offered), 0, "the job is on a board and cannot be done");
});

test("D82: whoever takes the next job at a site does it like the first one", () => {
  const { s, siteId } = emptied();
  const id = offer(quiet(s), siteId);
  onlyThis(s, id);
  const offered = tick(s);
  const { firmId } = offered.offers.find((o) => o.contractIds.includes(id));
  const { inside, objective } = atTheGoods(done(offered, { type: CMD_ACCEPT_CONTRACT, agentId: firmId, contractId: id }), firmId, siteId);
  const after = tick(done(inside, { type: CMD_MOVE, agentId: firmId, cellX: objective.x, cellY: objective.y }), 10);
  assert.deepEqual([after.agents[firmId].carryKind, after.agents[firmId].carryRef, taken(after)], [CARRY_AREA_ASSET, siteId, 1]);
});

test("D82: goods that somebody has out for a job are not there a second time, also while others may still join the race", () => {
  for (const more of [{}, { contested: 1, contestedBy: [0, 1] }]) {
    const { s, siteId } = emptied();
    const id = offer(quiet(s), siteId, { reservedBy: 0, ...more });
    onlyThis(s, id);
    s.offers = [{ firmId: 0, contractIds: [id] }, ...(more.contested ? [{ firmId: 1, contractIds: [id] }] : [])];
    let after = done(s, { type: CMD_ACCEPT_CONTRACT, agentId: 0, contractId: id });
    Object.assign(after.agents[0], { carryKind: CARRY_AREA_ASSET, carryRef: siteId });
    after = tick(after, 20);
    if (more.contested) assert.ok(after.offers.find((o) => o.firmId === 1).contractIds.includes(id), "the test needs it on his board");
    assert.equal(taken(after), 1);
  }
});

test("D82: another kind of job there brings nothing back, nor one for another site, nor one that nobody is offered", () => {
  for (const [what, more, boards] of [
    ["another kind", () => ({ kind: KIND_SURVEILLANCE }), 1],
    ["another site", (s, siteId) => ({ siteId: s.sites.find((x) => x.id !== siteId).id }), 1],
    ["on no board", () => ({ tier: 4 }), 0],
  ]) {
    const { s, siteId } = emptied();
    onlyThis(s, offer(quiet(s), siteId, more(s, siteId)));
    const after = tick(s, 5);
    assert.equal(after.offers.filter((o) => o.contractIds.length).length, boards, `the test needs it so: ${what}`);
    assert.equal(taken(after), 1, what);
  }
});

test("D82: watching a site he stands with empty hands too, and that is the job", () => {
  const { s, siteId } = emptied();
  const id = offer(quiet(s), siteId, { kind: KIND_SURVEILLANCE, reservedBy: 1, acceptedBy: 1, stage: STAGE_WORK });
  onlyThis(s, id);
  s.agents[1].contractIds = [id];
  s.firms[1].isAi = 1;
  let { inside: state } = atTheGoods(s, 1, siteId);
  for (let i = 0; i < 300; i++) state = tick(stepAiFirms(state, state.rules, apply).state);
  assert.deepEqual([state.contractPool[0].acceptedBy, state.contractPool[0].stageTicks > 200], [1, true]);
});

test("D82: an AI operative who finds nothing gives the job up, walks out, and the job is as new", () => {
  const { s, siteId } = emptied();
  const id = offer(quiet(s), siteId, { reservedBy: 1, acceptedBy: 1, stage: STAGE_WORK, stageTicks: 40 });
  onlyThis(s, id);
  s.agents[1].contractIds = [id];
  s.firms[1].isAi = 1;
  let { inside: state, objective } = atTheGoods(s, 1, siteId);
  const events = [];
  let stood = 0;
  for (let i = 0; i < 400 && state.agents[1].insideAreaId >= 0; i++) {
    const ai = stepAiFirms(state, state.rules, apply);
    events.push(...ai.events);
    state = tick(ai.state);
    if (state.agents[1].areaCol === objective.x && state.agents[1].areaRow === objective.y) stood++;
  }
  assert.deepEqual(events.filter((e) => e.type === "rejected"), []);
  assert.ok(stood > 0, "the test needs him to look");
  assert.ok(events.some((e) => e.type === "contractAbandoned" && e.contractId === id), `he stands there still, ${stood} ticks`);
  assert.equal(state.agents[1].insideAreaId, -1);
  const job = state.contractPool.find((c) => c.id === id);
  assert.deepEqual([job.stage, job.acceptedBy, taken(state)], [STAGE_OFFERED, -1, 0]);
});

test("D82: one who has the goods in his hand gives nothing up", () => {
  const { s, siteId } = emptied();
  const id = offer(quiet(s), siteId, { reservedBy: 1, acceptedBy: 1, stage: STAGE_WORK });
  onlyThis(s, id);
  s.agents[1].contractIds = [id];
  s.firms[1].isAi = 1;
  let { inside: state, objective } = atTheGoods(s, 1, siteId);
  Object.assign(state.agents[1], { areaRow: objective.y, carryKind: CARRY_AREA_ASSET, carryRef: siteId });
  for (let i = 0; i < 400 && state.contractPool[0].stage === STAGE_WORK; i++) state = tick(stepAiFirms(state, state.rules, apply).state);
  assert.deepEqual([state.contractPool[0].stage, state.contractPool[0].acceptedBy], [STAGE_RETURN, 1]);
});
