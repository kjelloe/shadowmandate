// test/nobody_stands_still.test.js — era 15, FX-1 (S04, S05, S06; D92: Q163 to Q166, D91/Q160): every
// wait in the street ends. All of it through a real World and the orders a seat may send.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { World, relevantTo } from "../server/world.js";
import { LedgerStore } from "../server/ledger.js";
import { admitCommand } from "../server/admit.js";
import { homeward } from "../server/homeward.js";
import {
  CMD_ACTIVATE_EVAC, CMD_CAPTURE, CMD_ENTER_AREA, CMD_ENTER_BUILDING, CMD_EXIT_BUILDING, CMD_FALL_ASLEEP, CMD_MOVE,
  CMD_PAY_BAIL, CMD_RESCUE, CMD_RESUME, CMD_SURRENDER, CMD_TAKEDOWN,
} from "../engine/commands.js";
import {
  AGENT_ABSENT, AGENT_ACTIVE, AGENT_DOWNED, AGENT_HELD, FIRM_DEPLOYED, FIRM_UNDEPLOYED,
} from "../engine/state.js";
import { createHq } from "../engine/hq.js";
import { downAgent } from "../engine/combat.js";
import { areaFor, CARRY_AREA_ASSET } from "../engine/areas.js";
import { KIND_DEFEND, KIND_EXTRACTION, KIND_SABOTAGE, KIND_SURVEILLANCE, STAGE_TRAVEL, STAGE_WORK } from "../engine/contracts.js";
import { cellToWorld } from "../shared/fixedmath.js";
import { makeWorld, placeAgent, RULES, SEATS } from "./helpers.js";

const TWO_MINUTES = 1200, THREE_MINUTES = 1800;

function row(state, len = 14) {
  const n = state.size;
  for (let y = 8; y < n - 8; y++) for (let x = 13; x < n - 14; x++) {
    if ([...Array(len)].every((_, i) => state.reachable[y * n + x - 5 + i])) return { x, y };
  }
  throw new Error("no clear row");
}
const { x: X, y: Y } = row(makeWorld());

// A quiet city with people on Firms 5 and 9. Nobody works and nobody watches.
function city({ ai = 0 } = {}) {
  const ledger = new LedgerStore(join(mkdtempSync(join(tmpdir(), "sm-fx1-")), "ledger.json"), { startingBank: 200 });
  const world = new World({ id: "w", seed: 4711, size: 64, rules: RULES, ledger, ...SEATS(ai), now: () => 1_000_000 });
  world.start = () => {};
  Object.assign(world.state, { patrols: [], cameras: [], beams: [], civilians: [], contractPool: [], offers: [] });
  world.state.rules = { ...world.state.rules, contracts: { ...RULES.contracts, poolPerSlot: 0 } };
  const told = { 5: [], 9: [] };
  for (const firm of [5, 9]) world.seat(firm, (m) => { if (m.type === "view") told[firm].push(...m.events); return true; }, () => {}, `p${firm}`);
  const send = (firm, command) => {
    const { command: order, error } = admitCommand(command, firm, world);
    if (error) return error;
    return world.play(order).find((e) => e.type === "rejected")?.reason ?? "ok";
  };
  const put = (agentId, firmId, x, y, more = {}) => Object.assign(placeAgent(world.state, { agentId, firmId, cellX: x, cellY: y }), more);
  const base = (firmId, x, y) => {
    const hq = createHq(world.state.nextHqId++, firmId, x, y);
    world.state.hqs.push(hq);
    Object.assign(world.state.firms[firmId], { hqId: hq.id, state: FIRM_DEPLOYED });
    return hq;
  };
  const tick = (n) => { const events = []; for (let i = 0; i < n; i++) events.push(...world.tick()); return events; };
  const lay = (agentId) => downAgent(world.state, world.state.agents[agentId], RULES.detection);
  const man = (id) => world.state.agents[id];
  const view = (firm) => world.viewFor(firm);
  return { world, told, send, put, base, tick, lay, man, view, ledger };
}
const of = (events, type) => events.filter((e) => e.type === type);

// ── 1 and 2: whoever lies in the street ───────────────────────────────────

test("Q163: after two minutes the Authority takes him, on the tick the page has counted down to", () => {
  const { put, lay, tick, man, view } = city();
  put(0, 5, X, Y); lay(0);
  assert.deepEqual(view(5).agents[0].lying, { left: TWO_MINUTES, of: TWO_MINUTES, held: 0, canSurrender: 1 });
  tick(TWO_MINUTES - 1);
  assert.equal(man(0).state, AGENT_DOWNED);
  assert.equal(view(5).agents[0].lying.left, 1);
  const events = tick(1);
  assert.equal(man(0).state, AGENT_HELD);
  assert.deepEqual(of(events, "agentCaptured").map((e) => [e.agentId, e.byFirmId, e.why]), [[0, -1, "found"]]);
  assert.equal(view(5).agents[0].lying, null);
});

test("Q163: hands on him, friend or captor, stop the count, and it goes on where it was", () => {
  for (const [firm, act] of [[5, CMD_RESCUE], [9, CMD_CAPTURE]]) {
    const { put, lay, tick, man, view, send } = city();
    put(0, 5, X, Y); put(1, firm, X + 1, Y); lay(0);
    tick(1000);
    assert.equal(send(firm, { type: act, agentId: 1, targetAgentId: 0 }), "ok");
    tick(20);
    assert.deepEqual(view(5).agents.find((a) => a.id === 0).lying, { left: 200, of: TWO_MINUTES, held: 1, canSurrender: 1 });
    send(firm, { type: CMD_MOVE, agentId: 1, cellX: X + 5, cellY: Y });
    tick(199);
    assert.equal(man(0).state, AGENT_DOWNED);
    tick(1);
    assert.equal(man(0).state, AGENT_HELD);
  }
});

test("Q163: hands laid on him on the last tick are finished", () => {
  for (const [firm, act, ends] of [[5, CMD_RESCUE, AGENT_ACTIVE], [9, CMD_CAPTURE, AGENT_HELD]]) {
    const { put, lay, tick, man, send } = city();
    put(0, 5, X, Y); put(1, firm, X + 1, Y); lay(0);
    tick(TWO_MINUTES - 1);
    assert.equal(send(firm, { type: act, agentId: 1, targetAgentId: 0 }), "ok");
    const events = tick(30);
    assert.equal(man(0).state, ends);
    assert.equal(of(events, "agentCaptured").some((e) => e.byFirmId === -1), false);
  }
});

test("Q163: a patrol beside him takes him at once, also with hands on him", () => {
  const { world, put, lay, tick, man } = city();
  put(0, 5, X, Y); put(1, 5, X + 1, Y); lay(0);
  world.state.patrols = [{ ...makeWorld().patrols[0], x: X, y: Y - 1, route: [{ x: X, y: Y - 1 }], routeIdx: 0, stunnedUntil: 0 }];
  const events = tick(1);
  assert.equal(man(0).state, AGENT_HELD);
  assert.equal(of(events, "agentCaptured")[0].why, "patrol");
});

test("Q163: each man has his own two minutes, and the second one stays who is played", () => {
  const { put, lay, tick, man, view } = city();
  put(0, 5, X, Y); put(1, 5, X + 4, Y); lay(0);
  tick(300); lay(1);
  tick(900);
  assert.deepEqual([man(0).state, man(1).state], [AGENT_HELD, AGENT_DOWNED]);
  assert.equal(view(5).agents.find((a) => a.id === 1).lying.left, 300);
});

test("Q163: he gives himself up, in custody the same tick; nobody else may do it for him, and nobody on his feet", () => {
  const { put, lay, man, send } = city();
  put(0, 5, X, Y); put(1, 9, X + 4, Y);
  assert.equal(send(5, { type: CMD_SURRENDER, agentId: 0 }), "not_downed");
  lay(0);
  assert.equal(send(9, { type: CMD_SURRENDER, agentId: 0 }), "not_your_agent");
  assert.equal(send(5, { type: CMD_SURRENDER, agentId: 0 }), "ok");
  assert.equal(man(0).state, AGENT_HELD);
  assert.equal(send(5, { type: CMD_SURRENDER, agentId: 0 }), "not_downed");
});

test("Q163: he gives himself up with hands on him, and they are free", () => {
  const { put, lay, man, send, tick } = city();
  put(0, 5, X, Y); put(1, 9, X + 1, Y); lay(0);
  send(9, { type: CMD_CAPTURE, agentId: 1, targetAgentId: 0 });
  tick(3);
  send(5, { type: CMD_SURRENDER, agentId: 0 });
  const events = tick(1);
  assert.deepEqual(of(events, "handsStopped").map((e) => e.reason), ["gone"]);
  assert.equal(man(1).handsOn, -1);
});

test("Q163, S17: a man put down in a compound is laid at its door, and his count begins there", () => {
  const { world, put, tick, view, man } = city();
  const site = world.state.sites[0], area = areaFor(world.state, site.id, RULES.areas);
  area.guards = [];
  put(0, 5, site.cellX, site.cellY, { insideAreaId: area.id, areaCol: 5, areaRow: 5, downTicks: 700 });
  put(1, 9, site.cellX, site.cellY, { insideAreaId: area.id, areaCol: 6, areaRow: 5 });
  world.run({ type: CMD_TAKEDOWN, agentId: 1, targetAgentId: 0 });
  assert.equal(man(0).insideAreaId, -1);
  assert.equal(view(5).agents[0].lying.left, TWO_MINUTES);
  tick(TWO_MINUTES);
  assert.equal(man(0).state, AGENT_HELD);
});

test("Q163, S10: nobody lies there without a Firm in the city, and a sleeping city holds nobody back", () => {
  const { world, put, lay, man, base } = city({ ai: 1 });
  put(0, 0, X, Y); base(0, X, Y); lay(0);
  const events = world.run({ type: CMD_FALL_ASLEEP });
  assert.equal(man(0).state, AGENT_HELD);
  assert.equal(of(events, "agentCaptured")[0].why, "left");
});

test("D86, Q163: a Firm whose man lies there can be let go", () => {
  const { world, put, lay, tick, base } = city();
  put(0, 5, X, Y); base(5, X, Y); lay(0);
  assert.equal(homeward(world.state, 5), null);
  tick(TWO_MINUTES);
  assert.deepEqual(homeward(world.state, 5), { type: CMD_ACTIVATE_EVAC, firmId: 5 });
});

// ── 3: a post in deadlock ─────────────────────────────────────────────────

function job(state, more) {
  const contract = { id: state.nextContractId++, kind: KIND_DEFEND, tier: 1, districtId: 0, siteId: 0, siteIdB: -1, reward: 100, expiresTick: 0,
    reservedBy: -1, acceptedBy: -1, stage: STAGE_WORK, stageTicks: 0, graceTicks: 0, burnsTaken: 0, legsDone: 0, breachTicks: 0, timesTaken: 0,
    contested: 0, runs: [], contestedBy: [], ...more };
  state.contractPool.push(contract);
  return contract;
}
// Firm 5 holds a post, and somebody of Firm 9 stands three cells off.
function post(kindOfRival = {}) {
  const c = city(), { world, put } = c;
  world.state.sites[0] = { ...world.state.sites[0], cellX: X, cellY: Y, status: 0 };
  const defends = job(world.state, { acceptedBy: 5, reservedBy: 5 });
  put(0, 5, X, Y).contractIds.push(defends.id);
  put(1, 9, X + 3, Y, kindOfRival);
  const step = (dx) => { Object.assign(world.state.agents[1], { x: cellToWorld(X + dx), targetX: cellToWorld(X + dx) }); };
  return { ...c, defends: () => world.state.contractPool.find((x) => x.id === defends.id), id: defends.id, step };
}

test("Q164: three unbroken minutes and the post is over, without pay and without a mark; both are told", () => {
  const { tick, view, defends, told, base, world, man } = post();
  const hq = base(5, X - 4, Y);
  const before = { ...world.state.firms[5] };
  tick(1);
  assert.deepEqual(view(5).active[0].deadlock, { left: THREE_MINUTES - 1, of: THREE_MINUTES });
  assert.equal(view(5).active[0].stageTicks, 0, "the hold stands still");
  tick(THREE_MINUTES - 2);
  assert.ok(defends());
  const events = tick(1);
  assert.equal(defends(), undefined);
  assert.deepEqual(man(0).contractIds, []);
  assert.deepEqual(of(events, "contractFailed").map((e) => [e.firmId, e.reason]), [[5, "deadlock"]]);
  const now = world.state.firms[5];
  assert.deepEqual([now.reputation, now.recognition, now.completedThisTier], [before.reputation, before.recognition, before.completedThisTier]);
  assert.equal(world.state.hqs.find((h) => h.id === hq.id).cacheResources, 0);
  assert.deepEqual(of(told[9], "postContested").map((e) => [e.firmId, e.siteId, e.ticks]), [[9, 0, THREE_MINUTES]]);
  assert.deepEqual(of(told[9], "postDeadlocked").map((e) => [e.firmId, e.siteId]), [[9, 0]]);
  assert.equal(of(told[5], "defenceBreached")[0].ticks, THREE_MINUTES);
  assert.equal(told[9].some((e) => e.contractId !== undefined), false, "never which job");
});

test("Q164: stepping out for a moment starts the count again, and costs the defender nothing of his hold", () => {
  const { tick, step, view, defends } = post();
  tick(THREE_MINUTES - 5);
  step(4); tick(10);
  assert.equal(view(5).active[0].deadlock, null);
  assert.equal(defends().stageTicks, 10, "the hold goes on while nobody is there");
  step(3); tick(THREE_MINUTES - 5);
  assert.ok(defends(), "it is not summed up");
  assert.equal(defends().stageTicks, 10, "and what he has is kept");
});

test("Q164: a post whose man lies there is not contested, and its three minutes begin again when he is up", () => {
  const { tick, view, defends, man, lay } = post();
  tick(1000); lay(0); tick(1);
  assert.equal(view(5).active[0].deadlock, null);
  Object.assign(man(0), { state: AGENT_ACTIVE, condition: 100 });
  tick(1);
  assert.equal(view(5).active[0].deadlock.left, THREE_MINUTES - 1);
  assert.ok(defends());
});

test("Q164: two who hold posts against each other are out on the same tick, whoever came first", () => {
  for (const contested of [0, 1]) {
    const { world, tick, id, defends } = post();
    const s = world.state;
    const run = (firmId) => ({ firmId, stage: STAGE_WORK, stageTicks: 0, graceTicks: 0, burnsTaken: 0, legsDone: 0, siteId: 0, siteIdB: -1, breachTicks: 0, timesTaken: 0 });
    if (contested) {
      Object.assign(s.contractPool.find((c) => c.id === id), { contested: 1, contestedBy: [5, 9], runs: [run(5), run(9)] });
      s.agents[1].contractIds.push(id);
      Object.assign(s.agents[1], { x: cellToWorld(X + 1), targetX: cellToWorld(X + 1) });
    } else {
      s.sites[1] = { ...s.sites[1], cellX: X + 3, cellY: Y, status: 0 };
      s.agents[1].contractIds.push(job(s, { siteId: 1, acceptedBy: 9, reservedBy: 9, stage: STAGE_TRAVEL }).id);
    }
    const events = tick(THREE_MINUTES + 5);
    assert.deepEqual(of(events, "contractFailed").map((e) => [e.firmId, e.reason]).sort(), [[5, "deadlock"], [9, "deadlock"]], `contested ${contested}`);
    assert.equal(of(events, "postDeadlocked").length, 0, "each has his own two events");
    assert.equal(world.state.contractPool.length, 0);
    assert.equal(defends(), undefined);
  }
});

// ── 4: whose door it is ───────────────────────────────────────────────────

function twoSites(kind, { nearer = 0 } = {}) {
  const c = city(), { world, put } = c, s = world.state;
  s.sites[0] = { ...s.sites[0], cellX: X, cellY: Y, securityTier: 0 };
  s.sites[1] = { ...s.sites[1], cellX: X + 1, cellY: Y, securityTier: 0 };
  put(0, 5, X + nearer, Y);
  if (kind !== null) s.agents[0].contractIds.push(job(s, { kind, siteId: 1, acceptedBy: 5, reservedBy: 5, stage: STAGE_WORK }).id);
  return c;
}

test("he goes in at the door of his own job, and the page shows that one", () => {
  for (const kind of [KIND_SURVEILLANCE, KIND_EXTRACTION]) {
    const { send, world, view, man } = twoSites(kind);
    assert.equal(view(5).compoundHere, 1);
    assert.equal(send(5, { type: CMD_ENTER_AREA, agentId: 0 }), "ok");
    assert.equal(world.state.areas[man(0).insideAreaId].siteId, 1);
  }
});

test("without a job inside it is the nearest door, then the lowest id", () => {
  for (const [kind, nearer, expected] of [[null, 0, 0], [null, 1, 1], [KIND_SABOTAGE, 0, 0]]) {
    const { send, world, view, man } = twoSites(kind, { nearer });
    assert.equal(view(5).compoundHere, expected);
    send(5, { type: CMD_ENTER_AREA, agentId: 0 });
    assert.equal(world.state.areas[man(0).insideAreaId].siteId, expected);
  }
  const { world, view, man } = twoSites(null);
  Object.assign(world.state.agents[0], { x: cellToWorld(X), y: cellToWorld(Y + 3) });
  assert.equal(view(5).compoundHere, -1);
  assert.equal(man(0).insideAreaId, -1);
});

test("whoever is in the compound next door is not at his own site", () => {
  const { world, tick, man, id } = (() => { const c = twoSites(KIND_SABOTAGE); return { ...c, id: c.world.state.contractPool[0].id }; })();
  const next = areaFor(world.state, 0, RULES.areas);
  next.guards = [];
  Object.assign(man(0), { insideAreaId: next.id, areaCol: 5, areaRow: 5 });
  tick(20);
  assert.equal(world.state.contractPool.find((c) => c.id === id).stageTicks, 0);
});

// ── 6: protection ─────────────────────────────────────────────────────────

test("Q165: nobody takes a man of a protected Firm prisoner, landed or after a restart, and the Authority may", () => {
  for (const shield of ["protectedUntil", "shieldUntil"]) {
    const { put, lay, send, world, tick, man } = city();
    put(0, 5, X, Y); put(1, 9, X + 1, Y); lay(0);
    world.state.firms[5][shield] = world.state.tick + 600;
    assert.equal(send(9, { type: CMD_CAPTURE, agentId: 1, targetAgentId: 0 }), "target_protected");
    tick(600);
    assert.equal(send(9, { type: CMD_CAPTURE, agentId: 1, targetAgentId: 0 }), "ok");
    world.state.firms[5][shield] = world.state.tick + 5000;
    assert.deepEqual(of(tick(1), "handsStopped").map((e) => e.reason), ["protected"]);
    tick(TWO_MINUTES);
    assert.equal(man(0).state, AGENT_HELD);
  }
});

test("Q165: a restart in the middle of it breaks it off", () => {
  const { put, lay, send, world, tick, man } = city();
  put(0, 5, X, Y); put(1, 9, X + 1, Y); lay(0);
  send(9, { type: CMD_CAPTURE, agentId: 1, targetAgentId: 0 });
  tick(5);
  world.run({ type: CMD_RESUME });
  tick(60);
  assert.equal(man(0).state, AGENT_DOWNED);
});

// ── 7: the beacon ─────────────────────────────────────────────────────────

test("Q166: the beacon pauses while he is in a building or a compound, says why, and goes on outside", () => {
  const { world, put, base, send, tick, view, man } = city();
  const house = world.state.buildings.find((b) => b.kind === 0);
  put(0, 5, house.entranceX, house.entranceY);
  base(5, house.entranceX, house.entranceY);
  assert.equal(send(5, { type: CMD_ACTIVATE_EVAC, firmId: 5 }), "ok");
  tick(10);
  assert.equal(view(5).hq.evacPausedWhy, "");
  const left = view(5).hq.evacTicks;
  assert.equal(send(5, { type: CMD_ENTER_BUILDING, agentId: 0 }), "ok");
  const events = tick(500);
  assert.deepEqual(of(events, "evacPaused").map((e) => e.reason), ["indoors"]);
  assert.deepEqual([view(5).hq.evacTicks, view(5).hq.evacPaused, view(5).hq.evacPausedWhy], [left, 1, "indoors"]);
  assert.deepEqual(homeward(world.state, 5), { type: CMD_EXIT_BUILDING, agentId: 0 }, "whoever is taken home is not left in there");
  send(5, { type: CMD_EXIT_BUILDING, agentId: 0 });
  Object.assign(man(0), { x: cellToWorld(house.entranceX), y: cellToWorld(house.entranceY) });
  tick(1);
  assert.equal(view(5).hq.evacTicks, left - 1);
  const area = areaFor(world.state, 0, RULES.areas);
  man(0).insideAreaId = area.id;
  tick(1);
  assert.equal(view(5).hq.evacPausedWhy, "indoors");
  man(0).insideAreaId = -1;
  man(0).x += 256 * 30;
  assert.equal(view(5).hq.evacPausedWhy, "away");
  assert.equal(homeward(world.state, 5).type, CMD_MOVE);
});

// ── 8: partners ───────────────────────────────────────────────────────────

test("Q160: a partner taken prisoner ends the pact and costs standing", () => {
  const { world, put, lay, send, tick } = city();
  put(0, 5, X, Y); put(1, 9, X + 1, Y); lay(0);
  world.state.pacts.push({ firmA: 5, firmB: 9, expiresTick: 1e6 });
  send(9, { type: CMD_CAPTURE, agentId: 1, targetAgentId: 0 });
  tick(5);
  assert.equal(world.state.pacts.length, 1, "it is not done yet");
  const events = tick(25);
  assert.deepEqual(world.state.pacts, []);
  assert.equal(world.state.firms[9].reputation, -RULES.standoff.pactBreakReputation);
  assert.equal(of(events, "pactBroken")[0].byFirmId, 9);
});

test("Q160: a partner's tent emptied ends the pact; the Authority breaks none", () => {
  const { world, put, base, tick, lay } = city();
  base(5, X, Y).cacheResources = 70; base(9, X + 8, Y);
  put(0, 5, X + 6, Y + 1); put(1, 9, X, Y);
  world.state.pacts.push({ firmA: 5, firmB: 9, expiresTick: 1e6 });
  lay(0); tick(RULES.hq.lootTicks - 1);
  assert.equal(world.state.pacts.length, 1);
  tick(1);
  assert.deepEqual(world.state.pacts, []);
  const other = city();
  other.put(0, 5, X, Y); other.lay(0);
  other.world.state.pacts.push({ firmA: 5, firmB: 9, expiresTick: 1e6 });
  other.tick(TWO_MINUTES);
  assert.equal(other.world.state.pacts.length, 1);
});

// ── 9: going down ─────────────────────────────────────────────────────────

test("every way of going down is one way: what he carried falls, what he had drawn is gone", () => {
  const ways = {
    takedown(c, area) { c.world.run({ type: CMD_TAKEDOWN, agentId: 1, targetAgentId: 0 }); return area; },
    shot(c) { Object.assign(c.man(0), { insideAreaId: -1 }); c.lay(0); },
  };
  for (const [name, fell] of Object.entries(ways)) for (const carryKind of [1, CARRY_AREA_ASSET]) {
    const c = city(), { world, put, man } = c, site = world.state.sites[0], area = areaFor(world.state, site.id, RULES.areas);
    Object.assign(area, { guards: [], assetTaken: 1 });
    const inside = { insideAreaId: area.id, areaRow: 5 };
    put(0, 5, site.cellX, site.cellY, { ...inside, areaCol: 5, drawn: 3, carryKind, carryRef: carryKind === 1 ? 77 : site.id, handsOn: -1, retreatUntil: 1e6 });
    put(1, 9, site.cellX, site.cellY, { ...inside, areaCol: 6 });
    fell(c, area);
    const { state, drawn, carryRef, retreatUntil, downTicks } = man(0);
    assert.deepEqual([state, drawn, man(0).carryKind, carryRef, retreatUntil, downTicks], [AGENT_DOWNED, 0, 0, -1, 0, 0], name);
    assert.equal(of(world.state.events, "agentDowned").length, 1, name);
    assert.equal(of(world.state.events, "carryDropped").length, 1, name);
    assert.equal(world.state.areas[area.id].assetTaken, carryKind === 1 ? 1 : 0, `${name}: a compound's goods are in their place again`);
  }
});

// ── 10: bail with the Firm at home ────────────────────────────────────────

test("S04: bailed out while his Firm is at home he waits, free, and is the one who lands next", () => {
  const { world, put, lay, send, ledger, view, man } = city();
  put(0, 5, X, Y); lay(0);
  send(5, { type: CMD_SURRENDER, agentId: 0 });
  Object.assign(world.state.firms[5], { state: FIRM_UNDEPLOYED, hqId: -1 });
  const bank = ledger.firmRecord("w", 5).bank;
  assert.equal(send(5, { type: CMD_PAY_BAIL, firmId: 5, agentId: 0 }), "ok");
  assert.equal(of(world.state.events, "agentReleased")[0].home, 1);
  assert.ok(ledger.firmRecord("w", 5).bank < bank);
  assert.equal(man(0).state, AGENT_ABSENT);
  assert.deepEqual(view(5).agents, [], "nobody stands at the holding site without an HQ");
  assert.equal(world.state.holdingSites.some((h) => h.heldAgentIds.includes(0)), false);
  world.submit({ type: 10, firmId: 5, cellX: X, cellY: Y });
  world.tick();
  assert.equal(world.state.agents.filter((a) => a.firmId === 5 && a.state !== AGENT_ABSENT).length, 1, "and one man lands");
});

// ── 11: at a tent ─────────────────────────────────────────────────────────

test("D77, Q88: whoever goes to a tent loses his protection, also when somebody stood there before him", () => {
  const { world, put, base, tick } = city();
  base(5, X, Y);
  put(1, 9, X + 2, Y); put(2, 7, X + 3, Y);
  tick(1);
  for (const id of [9, 7]) assert.equal(world.state.firms[id].protectedUntil, 0);
  world.state.firms[7].protectedUntil = world.state.tick + 600;
  put(3, 3, X + 6, Y); world.state.firms[3].protectedUntil = world.state.tick + 600;
  const events = tick(1);
  assert.deepEqual(of(events, "protectionEnded").map((e) => e.firmId), [7]);
  assert.ok(world.state.firms[3].protectedUntil > 0, "outside the perimeter nobody has done anything");
});

// ── What a seat is told ───────────────────────────────────────────────────

test("whoever empties a tent is told what he got, his victim what is gone and not by whom, and nobody else anything", () => {
  const { base, put, tick, told } = city();
  base(5, X, Y).cacheResources = 70; base(9, X + 8, Y);
  put(1, 9, X, Y);
  tick(RULES.hq.lootTicks);
  for (const [firm, by] of [[5, undefined], [9, 9]]) assert.deepEqual(of(told[firm], "cacheLooted").map((e) => [e.firmId, e.byFirmId, e.amount]), [[5, by, 70]]);
  assert.ok(!("byFirmId" in of(told[5], "cacheLooted")[0]), "D96: not by whom");
  assert.equal(relevantTo({ type: "cacheLooted", firmId: 5, byFirmId: 9, amount: 70 }, 3), false);
});

test("Q191: the alarm at his tent says that somebody is there and not who, an AI Firm or a person; the man himself he sees", () => {
  for (const ai of [0, 1]) {
    const { base, put, tick, told, world } = city({ ai }), who = ai ? 0 : 9;
    assert.equal(world.state.firms[who].isAi, ai);
    const tent = base(5, X, Y);
    base(who, X + 8, Y);
    put(1, who, X + 1, Y);
    tick(1);
    assert.deepEqual(of(told[5], "perimeterAlarm"), [{ type: "perimeterAlarm", firmId: 5, hqId: tent.id }]);
    assert.deepEqual(of(told[9], "perimeterAlarm"), []);
    assert.ok(world.viewFor(5).rivals.some((r) => r.id === 1 && r.firmId === who), "whoever stands in sight is named, as anywhere");
  }
});

test("police drawn to a post are told to whoever holds it, and to nobody else", () => {
  const { world, tick, told, step } = post();
  step(8);
  tick(RULES.contracts.types.defend.patrolDrawTicks - 1);
  world.state.patrols = [{ ...makeWorld().patrols[0], x: X + 8, y: Y, route: [{ x: X + 8, y: Y }], routeIdx: 0 }];
  tick(1);
  assert.deepEqual(of(told[5], "defenceNoticed").map((e) => e.firmId), [5]);
  assert.equal(of(told[9], "defenceNoticed").length, 0);
});
