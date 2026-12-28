// test/weapons.test.js — WH-0 "honest weapons" (S04): line of fire and cadence.
//
// Replayed against the unfixed engine first: three sidearm commands in ONE tick
// downed an operative three cells away through a building (100 -> 55 -> 10 -> 0).

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply, copyState } from "../engine/reducer.js";
import { hashState } from "../engine/snapshot.js";
import { hashStateLocal } from "./fixture_hash.js";
import { mirrorState } from "../engine/mirror.js";
import { buildView } from "../engine/view.js";
import { hasLineOfSight } from "../engine/detection.js";
import { stepAiFirms, spawnAiFirms } from "../engine/ai_firms.js";
import { redropAgent } from "../engine/hq.js";
import { CMD_ADVANCE_TICK, CMD_USE_ITEM, CMD_DROP_IN } from "../engine/commands.js";
import { AGENT_ACTIVE, AGENT_DOWNED, AGENT_ABSENT, AGENT_HELD } from "../engine/state.js";
import { ITEM_SUPPRESSOR, ITEM_DISRUPTOR, ITEM_SIDEARM } from "../engine/combat.js";
import { findDropZones } from "../engine/citygen.js";
import { makeWorld, placeAgent, runTicks, centralDropZone, RULES } from "./helpers.js";

const BLOCK = 4, WATER = 10;
const walkable = (s, x, y) => ![undefined, BLOCK, WATER].includes(s.map.cells[y * s.size + x]);

// Two walkable cells in a row, `distance` apart, with building mass between
// them (`blocked`) or a clear street. Far from patrols, so nothing but the
// command under test touches either agent.
function firingLane(s, distance, blocked) {
  for (let y = 1; y < s.size - 1; y++) {
    for (let x = 1; x < s.size - 1 - distance; x++) {
      if (!walkable(s, x, y) || !walkable(s, x + distance, y)) continue;
      const between = [];
      for (let i = 1; i < distance; i++) between.push(s.map.cells[y * s.size + x + i]);
      if (blocked ? !between.every((t) => t === BLOCK)
        : between.some((t) => t === BLOCK || t === WATER)) continue;
      if (s.patrols.some((p) => Math.abs(p.x - x) + Math.abs(p.y - y) < 12)) continue;
      return { from: { x, y }, to: { x: x + distance, y } };
    }
  }
  throw new Error(`no ${blocked ? "blocked" : "clear"} lane of ${distance} cells`);
}

function duel({ distance = 2, blocked = false } = {}) {
  const s = makeWorld();
  const { from, to } = firingLane(s, distance, blocked);
  placeAgent(s, { agentId: 0, firmId: 0, cellX: from.x, cellY: from.y });
  placeAgent(s, { agentId: 1, firmId: 1, cellX: to.x, cellY: to.y });
  return { s, from, to };
}

// The item already in the hand: these tests are about the line and the cadence.
// Getting it there by command is test/hand.test.js.
function inHand(s, slot, agentId = 0) {
  const armed = copyState(s);
  armed.agents[agentId].drawn = slot === ITEM_SUPPRESSOR ? 0 : slot + 1;
  return armed;
}
const use = (s, slot, at, agentId = 0) => apply(inHand(s, slot, agentId),
  { type: CMD_USE_ITEM, agentId, slot, cellX: at.x, cellY: at.y });
const refusal = (s) => s.events.find((e) => e.type === "rejected")?.reason ?? null;

test("a building between shooter and target stops the shot, and it costs nothing", () => {
  const { s, from, to } = duel({ blocked: true });
  assert.equal(hasLineOfSight(s.map, from.x, from.y, to.x, to.y), false, "the lane is not blocked");
  const shot = use(s, ITEM_SIDEARM, to);
  assert.equal(refusal(shot), "no_line_of_fire");
  assert.equal(hashState(shot), hashState(inHand(s, ITEM_SIDEARM)), "a refused shot changed the world");
});

test("a clear lane at the same distance still hits — the wall is what stopped it", () => {
  const { s, to } = duel();
  const shot = use(s, ITEM_SIDEARM, to);
  assert.equal(refusal(shot), null);
  assert.equal(shot.agents[1].condition, RULES.agents.conditionMax - RULES.combat.items.sidearm.damage);
});

test("water stops a shot because it stops sight: one rule for both (Q75)", () => {
  const { s, from, to } = duel();
  s.map = { ...s.map, cells: s.map.cells.slice() };
  s.map.cells[from.y * s.size + from.x + 1] = WATER;
  assert.equal(refusal(use(s, ITEM_SIDEARM, to)), "no_line_of_fire");
});

test("the disruptor cannot be aimed INTO a wall to reach the guard behind it", () => {
  const { s, from, to } = duel({ distance: 2, blocked: true });
  s.agents[1].state = AGENT_ABSENT;
  s.patrols[0].x = to.x; s.patrols[0].y = to.y;
  for (const aim of [{ x: from.x + 1, y: from.y }, to]) {
    const shot = use(s, ITEM_DISRUPTOR, aim);
    assert.equal(refusal(shot), "no_line_of_fire");
    assert.ok(!(shot.patrols[0].stunnedUntil > shot.tick), "a guard behind a wall was stunned");
  }
  const { s: open, to: guard } = duel({ distance: 2 });
  open.agents[1].state = AGENT_ABSENT;
  open.patrols[0].x = guard.x; open.patrols[0].y = guard.y;
  assert.ok(use(open, ITEM_DISRUPTOR, guard).patrols[0].stunnedUntil > open.tick,
    "the disruptor no longer works in the open either");
});

test("nobody shoots into or out of a compound: indoors is off the street", () => {
  for (const [indoors, expected] of [[0, "agent_inside_area"], [1, null]]) {
    const { s, to } = duel();
    s.agents[indoors].insideAreaId = 0;
    const shot = use(s, ITEM_SIDEARM, to);
    assert.equal(refusal(shot), expected);
    assert.equal(shot.agents[1].condition, RULES.agents.conditionMax, "hit through a compound wall");
  }
});

test("three commands in one tick are one shot", () => {
  let { s, to } = duel();
  const refusals = [];
  for (let i = 0; i < 3; i++) { s = use(s, ITEM_SIDEARM, to); refusals.push(refusal(s)); }
  assert.deepEqual(refusals, [null, "item_not_ready", "item_not_ready"]);
  assert.equal(s.agents[1].state, AGENT_ACTIVE);
  assert.equal(s.agents[1].condition, RULES.agents.conditionMax - RULES.combat.items.sidearm.damage);
});

test("every item keeps its user busy for exactly its own ticks, whatever comes next", () => {
  const cases = [
    [ITEM_SUPPRESSOR, RULES.combat.items.suppressor.ticks, 1],
    [ITEM_DISRUPTOR, RULES.combat.items.disruptor.ticks, 2],
    [ITEM_SIDEARM, RULES.combat.items.sidearm.ticks, 2],
  ];
  for (const [slot, ticks, distance] of cases) {
    assert.ok(ticks > 0, `slot ${slot} has no cadence to test`);
    const { s, to } = duel({ distance });
    const used = use(s, slot, to);
    assert.equal(refusal(used), null, `slot ${slot} did not work at all`);
    // A fresh bystander is the target, so only the cadence can refuse.
    const early = runTicks(used, apply, ticks - 1);
    const ready = runTicks(early, apply, 1);
    for (const next of [ITEM_DISRUPTOR, ITEM_SIDEARM]) {
      assert.equal(refusal(use(early, next, to)), "item_not_ready", `slot ${slot} then ${next}, a tick early`);
      assert.equal(refusal(use(ready, next, to)), null, `slot ${slot} then ${next}, on time`);
    }
  }
});

test("a refused command does not start the clock", () => {
  const { s, to } = duel();
  const tooFar = use(s, ITEM_SUPPRESSOR, to);
  assert.equal(refusal(tooFar), "out_of_range");
  assert.equal(refusal(use(tooFar, ITEM_SIDEARM, to)), null);
});

test("the cadence belongs to one agent, and a replacement does not inherit it", () => {
  const { s, from, to } = duel();
  const fired = use(s, ITEM_SIDEARM, to);
  assert.equal(refusal(use(fired, ITEM_SIDEARM, from, 1)), null, "the victim was made busy too");

  let w = makeWorld();
  const zone = centralDropZone(w, findDropZones(w, RULES.citygen));
  w.agents[0].itemReadyTick = 500;
  w = apply(w, { type: CMD_DROP_IN, firmId: 0, cellX: zone.cellX, cellY: zone.cellY });
  assert.equal(w.agents[0].state, AGENT_ACTIVE);
  assert.equal(w.agents[0].itemReadyTick, 0);
  w.agents[0].state = AGENT_HELD;
  w.agents[1].itemReadyTick = 500;
  assert.equal(redropAgent(w, 0, RULES.hq, RULES.combat, RULES.agents), null);
  assert.equal(w.agents[1].state, AGENT_ACTIVE);
  assert.equal(w.agents[1].itemReadyTick, 0);
});

test("the four places: copied, hashed by both twins, carried by the mirror", () => {
  const { s, to } = duel();
  const fired = use(s, ITEM_SIDEARM, to);
  const until = s.tick + RULES.combat.items.sidearm.ticks;
  assert.equal(fired.agents[0].itemReadyTick, until);
  assert.equal(s.agents[0].itemReadyTick, 0, "apply wrote through to its input");
  assert.equal(mirrorState(fired).agents[0].itemReadyTick, until);

  const other = copyState(fired);
  other.agents[0].itemReadyTick += 1;
  assert.equal(fired.agents[0].itemReadyTick, until, "copyState aliased the agent");
  assert.notEqual(hashState(other), hashState(fired), "the cadence is not in the state hash");
  assert.notEqual(hashStateLocal(other), hashStateLocal(fired), "nor in its twin");
  assert.equal(hashState(fired), hashStateLocal(fired));
});

test("your own remaining ticks are in the view; a rival's never are", () => {
  const { s, to } = duel();
  const fired = runTicks(use(s, ITEM_SIDEARM, to), apply, 3);
  const mine = buildView(fired, 0, RULES.detection);
  assert.equal(mine.agents[0].itemReadyIn, RULES.combat.items.sidearm.ticks - 3);
  const theirs = buildView(fired, 1, RULES.detection);
  assert.ok(theirs.rivals.some((r) => r.id === 0), "the rival is not in view, so this proves nothing");
  assert.ok(!JSON.stringify(theirs.rivals).includes("itemReady"));
  assert.equal(buildView(runTicks(fired, apply, 50), 0, RULES.detection).agents[0].itemReadyIn, 0);
});

// The badge errand is the AI's only use of an item, and it is off by default,
// so the ordinary rejection probe never exercises it. Switched on here.
function mugger({ blocked }) {
  const rules = structuredClone(RULES);
  rules.security.access.aiSeeksCredentials = 1;
  const s = makeWorld();
  s.rules = rules;
  spawnAiFirms(s, rules, 1, { swap: false });
  const firm = s.firms.find((f) => f.isAi);
  const zone = centralDropZone(s, findDropZones(s, rules.citygen));
  let w = apply(s, { type: CMD_DROP_IN, firmId: firm.id, cellX: zone.cellX, cellY: zone.cellY });
  const { from, to } = firingLane(w, 2, blocked);
  const agent = w.agents.find((a) => a.firmId === firm.id && a.state === AGENT_ACTIVE);
  placeAgent(w, { agentId: agent.id, firmId: firm.id, cellX: from.x, cellY: from.y });
  const site = w.sites.find((x) => (x.securityTier | 0) > 0);
  w.contractPool.push({ id: 900, kind: 2, tier: 1, districtId: site.districtId, siteId: site.id,
    siteIdB: -1, reward: 10, expiresTick: 99999, reservedBy: firm.id, acceptedBy: -1, stage: 0, stageTicks: 0 });
  w.offers = [{ firmId: firm.id, teaserId: -1, contractIds: [900] }];
  for (const p of w.patrols) { p.x = to.x; p.y = to.y; }
  return { w, rules, agentId: agent.id };
}

test("the AI obeys the same line and the same cadence, without a single refusal", () => {
  const open = mugger({ blocked: false });
  const drew = stepAiFirms(open.w, open.rules, apply);
  assert.ok(drew.events.some((e) => e.type === "weaponDrawn"), "the AI used an item it never drew");
  const ready = copyState(drew.state);
  ready.tick += open.rules.ai_firms.decisionCadence;
  const shot = stepAiFirms(ready, open.rules, apply);
  assert.ok(shot.events.some((e) => e.type === "sensorDisrupted"), "the AI never took the clear shot");

  const walled = mugger({ blocked: true });
  const held = stepAiFirms(walled.w, walled.rules, apply);
  assert.ok(!held.events.some((e) => e.type === "rejected" || e.type === "sensorDisrupted"));
  assert.ok(held.state.agents[walled.agentId].route.length > 0, "blocked, the AI must close in instead");

  const busy = mugger({ blocked: false });
  busy.w.agents[busy.agentId].drawn = ITEM_DISRUPTOR + 1;
  busy.w.agents[busy.agentId].itemReadyTick = busy.w.tick + 5;
  const waited = stepAiFirms(busy.w, busy.rules, apply);
  assert.ok(!waited.events.some((e) => e.type === "rejected" || e.type === "sensorDisrupted"));

  // Errand over: the disruptor goes away before any other order, or the next
  // building would refuse him.
  const idle = mugger({ blocked: false });
  idle.w.agents[idle.agentId].drawn = ITEM_DISRUPTOR + 1;
  idle.w.offers = [];
  const away = stepAiFirms(idle.w, idle.rules, apply);
  assert.equal(away.state.agents[idle.agentId].drawn, 0);
});

// ── Q146: his own noise counts ─────────────────────────────────────────────

// Both of them on a job, and what each has against him after the orders.
function burnsAfter(s, orders) {
  const jobs = [0, 1].map((firmId) => {
    const id = 7000 + firmId;
    s.contractPool.push({ id, kind: 0, tier: 1, districtId: 0, siteId: 0, siteIdB: 1, reward: 1, expiresTick: 0, reservedBy: firmId, acceptedBy: firmId,
      contested: 0, runs: [], contestedBy: [], stage: 1, stageTicks: 0, graceTicks: 0, burnsTaken: 0, legsDone: 0 });
    s.agents[firmId].contractIds = [id];
    return id;
  });
  const after = orders(s);
  return jobs.map((id) => after.contractPool.find((c) => c.id === id).burnsTaken);
}

test("Q146, D39: a loud shot on a job counts as a burn, once, and only against whoever fired", () => {
  const { s, to } = duel();
  assert.deepEqual(burnsAfter(s, (at) => use(at, ITEM_SIDEARM, to)), [1, 0]);
  const again = duel();
  assert.deepEqual(burnsAfter(again.s, (at) => runTicks(use(at, ITEM_SIDEARM, again.to), apply, 3)), [1, 0], "the tick after it counts it again");
});

test("Q146: so does a takedown that was seen coming; burned already, he has nothing more to lose", () => {
  const seen = duel({ distance: 1 });
  seen.s.standoffs.push({ id: 1, agentA: 0, agentB: 1, ticksLeft: 50, choiceA: 0, choiceB: 0 });
  assert.deepEqual(burnsAfter(seen.s, (at) => use(at, ITEM_SUPPRESSOR, seen.to)), [1, 0]);
  const burned = duel();
  burned.s.agents[0].detection = 2;
  assert.deepEqual(burnsAfter(burned.s, (at) => use(at, ITEM_SIDEARM, burned.to)), [0, 0]);
});
