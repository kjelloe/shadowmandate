// test/rescue_loop.test.js — an AI Firm that has lost a man does not lose another one over
// it, and another (S07, D83/Q132, RL-1). The numbers are in S14.

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { CMD_ABANDON_CONTRACT, CMD_ADVANCE_TICK, CMD_MOVE } from "../engine/commands.js";
import {
  KIND_ACQUISITION, KIND_COURIER, KIND_DEFEND, KIND_EXTRACTION, STAGE_OFFERED, STAGE_RETURN, STAGE_TRAVEL, STAGE_WORK,
} from "../engine/contracts.js";
import { aiDecide, aiLawfulView, stepAiFirms } from "../engine/ai_firms.js";
import { createHq, offerRecoveries } from "../engine/hq.js";
import { AGENT_HELD, DET_BURNED, DET_NOTICED, DET_UNSEEN } from "../engine/state.js";
import { agentCell, districtAt, perceivedBy } from "../engine/detection.js";
import { cellToWorld } from "../shared/fixedmath.js";
import { RULES, makeWorld, placeAgent } from "./helpers.js";

const { radius } = RULES.security.alarm;

// AI Firm 0 with one operative in a city without watchers and without work.
function city() {
  const s = makeWorld();
  s.patrols = []; s.cameras = []; s.beams = []; s.civilians = [];
  s.rules = { ...RULES, contracts: { ...RULES.contracts, poolPerSlot: 0 } };
  for (const site of s.sites) site.securityTier = 0;
  Object.assign(s.firms[0], { isAi: 1, aiPersonality: 0, tierUnlocked: 4 });
  const home = s.buildings.find((b) => b.kind === 0);
  s.hqs.push(createHq(s.nextHqId++, 0, home.entranceX, home.entranceY, home.id));
  placeAgent(s, { agentId: 1, firmId: 0, cellX: home.entranceX, cellY: home.entranceY });
  return s;
}
const put = (s, agentId, x, y) => Object.assign(s.agents[agentId], { x: cellToWorld(x), y: cellToWorld(y), route: [], routeIdx: 0 });
function job(s, more = {}) {
  const [a, b] = s.sites, id = s.nextContractId++;
  s.contractPool.push({
    id, kind: KIND_COURIER, tier: 1, districtId: a.districtId, siteId: a.id, siteIdB: b.id, reward: 100, expiresTick: 0, reservedBy: 0,
    contested: 0, runs: [], contestedBy: [], acceptedBy: 0, stage: STAGE_TRAVEL, stageTicks: 0, graceTicks: 0, burnsTaken: 0, legsDone: 0, ...more,
  });
  if (more.acceptedBy !== -1) s.agents[1].contractIds.push(id);
  return id;
}
// Operative `man` in custody, and the debt on the board.
function owing(s, man) {
  const pen = s.holdingSites[0];
  placeAgent(s, { agentId: man, firmId: 0, cellX: pen.cellX, cellY: pen.cellY });
  Object.assign(s.agents[man], { state: AGENT_HELD, holdingSiteId: pen.id });
  pen.heldAgentIds.push(man);
  offerRecoveries(s, 0, RULES.contracts);
  return { pen, debt: s.contractPool.find((c) => c.recoverAgentId === man) };
}
function play(state, n, each = () => {}) {
  let s = state;
  for (let i = 0; i < n; i++) {
    const ai = stepAiFirms(s, s.rules, apply);
    assert.deepEqual(ai.events.filter((e) => e.type === "rejected"), []);
    s = apply(ai.state, { type: CMD_ADVANCE_TICK });
    each(s, ai.events);
  }
  return s;
}
const heard = (s, { x, y }) => s.sites.some((q) => Math.max(Math.abs(q.cellX - x), Math.abs(q.cellY - y)) <= radius);

// ── What a rescue is worth ─────────────────────────────────────────────────

test("Q132: a rescue is a job like any other: it is weighed by pay, way and work, and no more", () => {
  const s = city(), { debt } = owing(s, 0), near = s.sites.find((x) => x.id === s.sites[0].id);
  const pen = s.holdingSites[0];
  Object.assign(near, { cellX: pen.cellX, cellY: pen.cellY });
  // The same work at the same place for one more: nobody who counts double takes it.
  const other = job(s, { kind: KIND_EXTRACTION, siteId: near.id, siteIdB: -1, reward: debt.reward + 20, acceptedBy: -1, stage: STAGE_OFFERED });
  s.offers = [{ firmId: 0, contractIds: [debt.id, other], teaserId: -1 }];
  assert.equal(aiDecide(s, 0, s.rules).command.contractId, other);
  s.contractPool.find((c) => c.id === other).reward = debt.reward - 20;
  assert.equal(aiDecide(s, 0, s.rules).command.contractId, debt.id, "and it is still taken when it is the best there is");
});

// ── Who is played ──────────────────────────────────────────────────────────

test("Q132: with two in the street the AI plays the one who has the job, so the rescuer brings it home", () => {
  const s = city(), { pen, debt } = owing(s, 0);
  Object.assign(debt, { acceptedBy: 0, stage: STAGE_WORK, stageTicks: RULES.contracts.types.extraction.secureTicks });
  s.offers = [];
  s.agents[1].contractIds = [debt.id];
  put(s, 1, pen.cellX, pen.cellY);
  let done = 0;
  const end = play(s, 4000, (at) => { done += at.events.filter((e) => e.type === "contractCompleted").length; });
  assert.equal(done, 1, "he stands at the holding site with the job in his hand");
  assert.ok(end.agents[1].contractIds.length === 0);
});

test("Q132: with no job, or with him down, it is the first of them as before", () => {
  const s = city();
  placeAgent(s, { agentId: 4, firmId: 0, cellX: 10, cellY: 10 });
  assert.equal(aiLawfulView(s, 0).agent.id, 1);
  s.agents[1].contractIds = [];
  s.agents[4].contractIds = [job(s)];
  s.agents[1].contractIds = [];
  assert.equal(aiLawfulView(s, 0).agent.id, 4);
  s.agents[4].state = 2;
  assert.equal(aiLawfulView(s, 0).agent.id, 1);
});

// ── Burned ─────────────────────────────────────────────────────────────────

// Burned a cell away from the site of his job.
function burnedAtTheSite(more = {}) {
  const s = city(), id = job(s, { kind: KIND_ACQUISITION, stage: STAGE_WORK, ...more }), site = s.sites[0];
  put(s, 1, site.cellX, site.cellY);
  Object.assign(s.agents[1], { detection: DET_BURNED, stance: 0 });
  return { s, id, site };
}
const onTheMove = (a) => a.routeIdx < a.route.length;

test("D74, Q132: burned at a site he walks out of its alarm's reach, waits there till he has cooled, and goes back to work", () => {
  const { s, site } = burnedAtTheSite(), seen = [];
  s.agents[1].detectTimer = -600;               // longer than the way out takes him
  play(s, 2500, (at) => seen.push({ cell: agentCell(at.agents[1]), burned: at.agents[1].detection === DET_BURNED, stands: !onTheMove(at.agents[1]) }));
  const waits = seen.filter((x) => x.burned && x.stands && !heard(s, x.cell));
  assert.ok(waits.length > 50, `he waited ${waits.length} ticks`);
  assert.equal(new Set(waits.map(({ cell }) => `${cell.x},${cell.y}`)).size, 1, "in one place");
  const cooled = seen.findIndex((x) => !x.burned);
  assert.ok(cooled > 0);
  assert.ok(seen.slice(cooled).some(({ cell }) => Math.abs(cell.x - site.cellX) + Math.abs(cell.y - site.cellY) <= 1), "he never went back");
});

test("Q132: burned on the way there he stops short of it", () => {
  const s = city();
  job(s);
  let at = play(s, 40);
  assert.ok(onTheMove(at.agents[1]), "the test needs him on his way");
  at.agents[1].detection = DET_BURNED;
  at.agents[1].detectTimer = -5000;
  at = play(at, 3000);
  assert.equal(at.agents[1].detection, DET_BURNED);
  assert.ok(!heard(at, agentCell(at.agents[1])) && !onTheMove(at.agents[1]));
});

test("Q132: he does not wait where a guard is looking at him", () => {
  const { s } = burnedAtTheSite();
  s.agents[1].detectTimer = -5000;
  let at = play(s, 1500);
  const first = agentCell(at.agents[1]);
  assert.ok(!onTheMove(at.agents[1]), "the test needs him to wait");
  // A guard who stands there and does not go away.
  at.patrols = [{ id: 0, districtId: 0, x: first.x, y: first.y, route: [{ x: first.x, y: first.y }], routeIdx: 0, targetX: -1, targetY: -1, alertTicks: 0, stunnedUntil: 0, offX: 0, offY: 0, facing: 0 }];
  const heat = () => at.districts[districtAt(at, first.x, first.y)].heat;
  assert.ok(perceivedBy(at, RULES.detection, RULES.agents, at.agents[1], heat()));
  at.districts.forEach((d) => { d.heat = 0; });
  let orders = 0;
  at = play(at, 1500, (now, events) => { now.agents[1].detectTimer = -5000; orders += events.filter((e) => e.reason === "stepping_away").length; });
  assert.equal(orders, 1, "he goes to a place nobody looks at, not from one bad place to the next");
  const second = agentCell(at.agents[1]);
  assert.notDeepEqual(second, first);
  assert.ok(!onTheMove(at.agents[1]) && !heard(at, second));
  assert.equal(perceivedBy(at, RULES.detection, RULES.agents, at.agents[1], heat()), null);
});

test("Q132: in a locked-down district nobody cools, so he leaves it, and does not go back and forth", () => {
  for (const goods of [false, true]) {
    const { s, id } = burnedAtTheSite(goods ? { kind: KIND_COURIER, stage: STAGE_RETURN } : {}), at = agentCell(s.agents[1]);
    if (goods) Object.assign(s.agents[1], { carryKind: 1, carryRef: id });
    const hot = districtAt(s, at.x, at.y);
    // It stays locked down, as with three Firms at work in it.
    const pin = (x) => Object.assign(x.districts[hot], { heat: 5, heatTimer: 0 });
    pin(s);
    let turns = 0, end = -1;
    play(s, 6000, (x, events) => {
      pin(x);
      turns += events.filter((e) => /aborting|stepping/.test(e.reason)).length;
      if (end < 0 && x.agents[1].detection !== DET_BURNED) end = x.tick;
    });
    assert.ok(end > 0, `goods ${goods}: burned for ever`);
    assert.ok(turns <= 3, `goods ${goods}: ${turns} times another way`);
  }
});

test("Q132: with the whole city locked down he hides all the same, and stays there", () => {
  const { s } = burnedAtTheSite();
  const pin = (x) => x.districts.forEach((d) => Object.assign(d, { heat: 5, heatTimer: 0 }));
  pin(s);
  let orders = 0;
  const end = play(s, 1500, (x, events) => { pin(x); orders += events.filter((e) => e.reason === "stepping_away").length; });
  assert.equal(end.agents[1].detection, DET_BURNED);
  assert.ok(!heard(end, agentCell(end.agents[1])) && !onTheMove(end.agents[1]));
  assert.equal(orders, 1);
});

test("Q132: burned again on the same job he goes through with it, or a camera on the way in would keep him going round for ever", () => {
  const { hides } = RULES.ai_firms.burned, reasons = (burnsTaken, heat = 0) => {
    const { s } = burnedAtTheSite({ burnsTaken });
    s.districts.forEach((d) => { d.heat = heat; });
    const { command, telemetry } = aiDecide(s, 0, s.rules);
    return [command?.type ?? null, ...telemetry.map((e) => e.reason)];
  };
  assert.deepEqual(reasons(hides), [CMD_MOVE, "stepping_away"]);
  assert.ok(!reasons(hides + 1).includes("stepping_away"));
  assert.ok(reasons(hides + 1, 5).includes("stepping_away"), "in a locked-down district he would stay burned");
});

test("Q132: when that does not help either and the district is locked down, the job goes back", () => {
  const { givesUp } = RULES.ai_firms.burned;
  const { s, id } = burnedAtTheSite({ burnsTaken: givesUp });
  s.districts.forEach((d) => { d.heat = 5; });
  assert.notEqual(aiDecide(s, 0, s.rules).command.type, CMD_ABANDON_CONTRACT);
  s.contractPool.find((c) => c.id === id).burnsTaken = givesUp + 1;
  assert.equal(aiDecide(s, 0, s.rules).command.type, CMD_ABANDON_CONTRACT);
});

test("Q132: with the goods in his hand he goes on, and whoever holds a post stays", () => {
  const orders = (more, carry = {}, heat = 0) => {
    const { s } = burnedAtTheSite(more);
    Object.assign(s.agents[1], carry);
    s.districts.forEach((d) => { d.heat = heat; });
    return aiDecide(s, 0, s.rules);
  };
  const reasons = (d) => d.telemetry.map((e) => e.reason);
  const loaded = orders({ kind: KIND_COURIER, stage: STAGE_RETURN }), post = orders({ kind: KIND_DEFEND });
  assert.equal(loaded.command.type, CMD_MOVE);
  const hot = orders({ kind: KIND_COURIER, stage: STAGE_RETURN }, {}, 5);
  assert.deepEqual(hot.command, loaded.command, "and in a hot district he does not turn for home");
  for (const d of [loaded, post]) assert.ok(!reasons(d).includes("stepping_away") && !reasons(d).includes("cooling_off"));
  assert.notEqual(post.command?.type, CMD_MOVE);
  assert.ok(reasons(orders({})).includes("stepping_away"), "the test needs him to step away otherwise");
});

test("Q132: only noticed, or not seen at all, he works on", () => {
  for (const detection of [DET_UNSEEN, DET_NOTICED]) {
    const { s } = burnedAtTheSite();
    s.agents[1].detection = detection;
    assert.notEqual(aiDecide(s, 0, s.rules).command?.type, CMD_MOVE);
  }
});
