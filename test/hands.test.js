// test/hands.test.js — helping a man up and taking a prisoner take time (S04; D75 Q77, D81 Q116).
// Everything goes through the commands a seat can send.

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { hashState } from "../engine/snapshot.js";
import { hashStateLocal } from "./fixture_hash.js";
import { buildView } from "../engine/view.js";
import { aiDecide, stepAiFirms } from "../engine/ai_firms.js";
import { createHq } from "../engine/hq.js";
import { AGENT_ACTIVE, AGENT_DOWNED, AGENT_HELD } from "../engine/state.js";
import {
  CMD_ADVANCE_TICK, CMD_CAPTURE, CMD_DRAW, CMD_ENTER_AREA, CMD_MOVE, CMD_RESCUE, CMD_USE_ITEM,
} from "../engine/commands.js";
import { ITEM_SIDEARM } from "../engine/combat.js";
import { makeWorld, placeAgent, runTicks, RULES } from "./helpers.js";

const { rescueTicks: RESCUE, captureTicks: CAPTURE } = RULES.combat.downed;

// Agent 1 of Firm 1 lies there, his colleague 2 on one side and a rival, 0, on the other;
// 3 of Firm 2 looks on from two cells further.
function lying() {
  const s = makeWorld(), n = s.size;
  s.patrols = []; s.cameras = []; s.civilians = [];
  s.rules = { ...RULES, contracts: { ...RULES.contracts, poolPerSlot: 0 } };
  for (let y = 8; y < n - 8; y++) for (let x = 8; x < n - 14; x++) {
    if (![...Array(12)].every((_, i) => s.reachable[y * n + x - 3 + i])) continue;
    placeAgent(s, { agentId: 0, firmId: 0, cellX: x, cellY: y });
    Object.assign(placeAgent(s, { agentId: 1, firmId: 1, cellX: x + 1, cellY: y }), { state: AGENT_DOWNED, condition: 0 });
    placeAgent(s, { agentId: 2, firmId: 1, cellX: x + 2, cellY: y });
    placeAgent(s, { agentId: 3, firmId: 2, cellX: x + 4, cellY: y });
    return { s, x, y };
  }
  throw new Error("no clear row");
}
const tick = (s, n = 1) => runTicks(s, apply, n);
const capture = (s, agentId = 0) => apply(s, { type: CMD_CAPTURE, agentId, targetAgentId: 1 });
const rescue = (s, agentId = 2) => apply(s, { type: CMD_RESCUE, agentId, targetAgentId: 1 });
const refusal = (s) => s.events.find((e) => e.type === "rejected")?.reason ?? null;
const stopped = (s) => s.events.find((e) => e.type === "handsStopped");
const stateOf = (s) => s.agents[1].state;

test("Q77: a rescue takes its 30 ticks and a capture its 25, to the tick", () => {
  assert.deepEqual([RESCUE, CAPTURE], [30, 25]);
  for (const [begin, ticks, after] of [[rescue, RESCUE, AGENT_ACTIVE], [capture, CAPTURE, AGENT_HELD]]) {
    const begun = begin(lying().s);
    assert.equal(refusal(begun), null);
    assert.equal(stateOf(begun), AGENT_DOWNED, "nothing has happened yet");
    assert.ok(begun.events.some((e) => e.type === "handsStarted" && e.targetAgentId === 1));
    assert.equal(stateOf(tick(begun, ticks - 1)), AGENT_DOWNED);
    const done = tick(begun, ticks);
    assert.equal(stateOf(done), after);
    assert.ok(done.agents.every((a) => a.handsOn < 0 && a.handsTicks === 0));
  }
});

test("Q77: he stands still for it: whatever way he was on is dropped, and a new one breaks it off", () => {
  const { s, x, y } = lying();
  const walking = apply(s, { type: CMD_MOVE, agentId: 0, cellX: x - 2, cellY: y });
  const at = walking.agents[0].x, begun = tick(capture(walking), 5);
  assert.equal(begun.agents[0].x, at);
  const left = tick(apply(begun, { type: CMD_MOVE, agentId: 0, cellX: x - 2, cellY: y }));
  assert.deepEqual(stopped(left), { type: "handsStopped", agentId: 0, targetAgentId: 1, act: "capture", reason: "step" });
  assert.equal(stateOf(tick(left, CAPTURE)), AGENT_DOWNED);
  // The cell he stands on is no step.
  const tapped = apply(begun, { type: CMD_MOVE, agentId: 0, cellX: x, cellY: y });
  assert.equal(stateOf(tick(tapped, CAPTURE - 5)), AGENT_HELD);
});

test("Q77: begun again it starts from nothing; pressed twice it goes on", () => {
  const { s, x, y } = lying();
  const half = tick(rescue(s), RESCUE - 1);
  assert.equal(stateOf(tick(rescue(half))), AGENT_ACTIVE, "a second press set him back");
  const away = tick(apply(half, { type: CMD_MOVE, agentId: 2, cellX: x + 3, cellY: y }));
  const again = rescue(away);
  assert.equal(refusal(again), null);
  assert.equal(stateOf(tick(again, RESCUE - 1)), AGENT_DOWNED);
  assert.equal(stateOf(tick(again, RESCUE)), AGENT_ACTIVE);
});

test("Q77: a hit breaks it off, a miss does not", () => {
  const { s, x, y } = lying();
  s.agents[0].drawn = ITEM_SIDEARM + 1;
  const begun = tick(rescue(s), 10);
  const fire = (cellX, more = {}) => apply(begun, { type: CMD_USE_ITEM, agentId: 0, slot: ITEM_SIDEARM, cellX, cellY: y, ...more });
  const hit = fire(x + 2, { targetAgentId: 2 });
  assert.equal(stopped(hit)?.reason, "hit");
  assert.equal(stateOf(tick(hit, RESCUE)), AGENT_DOWNED);
  assert.equal(stateOf(tick(fire(x + 1), RESCUE - 10)), AGENT_ACTIVE);
});

test("one pair of hands: whoever reaches for a weapon, or fires the one he has, lets go of him", () => {
  const drawn = apply(tick(capture(lying().s), 5), { type: CMD_DRAW, agentId: 0, slot: ITEM_SIDEARM });
  assert.equal(stopped(drawn)?.reason, "let_go");
  assert.equal(stateOf(tick(drawn, CAPTURE)), AGENT_DOWNED);
  const { s, x, y } = lying();
  s.agents[0].drawn = ITEM_SIDEARM + 1;
  const fired = apply(tick(capture(s), 5), { type: CMD_USE_ITEM, agentId: 0, slot: ITEM_SIDEARM, cellX: x, cellY: y });
  assert.equal(refusal(fired), null);
  assert.equal(stopped(fired)?.reason, "let_go", "and whoever fires, at nobody even");
});

test("Q77: when he is gone it is over, and says so", () => {
  const { s } = lying(), begun = tick(rescue(s), 5);
  begun.agents[1].state = AGENT_HELD;
  assert.equal(stopped(tick(begun)).reason, "gone");
  const fallen = tick(rescue(s), 5);
  fallen.agents[2].state = AGENT_DOWNED;
  assert.equal(stopped(tick(fallen)).reason, "down");
});

test("one at a time for each side; friend and rival may race for him, and on the same tick the friend has him", () => {
  for (const order of [[0, 2], [2, 0]]) {
    let { s } = lying();
    if (order[0] === 2) {            // the same people in the other slots, so that no slot decides
      const swap = { ...s.agents[0], id: 2 }; s.agents[0] = { ...s.agents[2], id: 0 }; s.agents[2] = swap;
    }
    const [rival, friend] = order[0] === 0 ? [0, 2] : [2, 0];
    s = tick(rescue(s, friend), RESCUE - CAPTURE);
    s = capture(s, rival);
    assert.equal(refusal(s), null);
    const done = tick(s, CAPTURE);
    assert.equal(stateOf(done), AGENT_ACTIVE);
    assert.equal(stopped(done)?.reason, "gone");
  }
  const { s, x, y } = lying();
  placeAgent(s, { agentId: 3, firmId: 2, cellX: x + 1, cellY: y });
  const both = capture(capture(s, 0), 3);
  assert.equal(refusal(both), "hands_on_him");
  assert.equal(both.agents[3].handsOn, -1);
});

test("Q88, Q89: laying hands on a rival ends his own protection and is a fight, from the first tick", () => {
  const { s } = lying();
  s.firms[0].protectedUntil = 500;
  const begun = capture(s);
  assert.equal(begun.firms[0].protectedUntil, 0);
  assert.ok(begun.firms[0].fightUntil > 0 && begun.firms[1].fightUntil > 0);
  const { s: mine } = lying();
  mine.firms[1].protectedUntil = 500;
  assert.equal(rescue(mine).firms[1].protectedUntil, 500);
});

test("Q77: those concerned see how far it is; somebody who looks on sees that it is done, and no more", () => {
  const begun = tick(capture(lying().s), 10), view = (f) => buildView(begun, f, RULES.detection);
  assert.deepEqual(view(0).agents[0].hands, { act: "capture", targetAgentId: 1, ticks: 10, of: CAPTURE });
  assert.deepEqual(view(1).agents.find((a) => a.id === 1).inHands, [{ act: "capture", ticks: 10, of: CAPTURE }]);
  assert.equal(view(1).agents.find((a) => a.id === 2).hands, null);
  const seen = view(2).rivals.find((r) => r.id === 0);
  assert.equal(seen.atHands, 1);
  assert.equal(view(2).rivals.find((r) => r.id === 2).atHands, 0);
  assert.ok(!JSON.stringify(view(2).rivals).includes("ticks"));
  assert.ok(!("inHands" in view(2).rivals.find((r) => r.id === 1)));
});

test("it is refused from two cells, and works inside a compound", () => {
  const { s, x } = lying();
  s.agents[0].x = (x - 1) * 256 + 128;
  assert.equal(refusal(capture(s)), "not_adjacent");
  const { s: w } = lying(), site = w.sites[0];
  for (const id of [0, 1]) Object.assign(w.agents[id], { x: site.cellX * 256 + 128, y: site.cellY * 256 + 128 });
  w.agents[1].state = AGENT_ACTIVE;
  let inside = [0, 1].reduce((at, agentId) => apply(at, { type: CMD_ENTER_AREA, agentId }), w);
  inside.agents[1].state = AGENT_DOWNED;
  for (const g of inside.areas[0].guards) g.downedUntil = 9999;
  inside = tick(capture(inside), 5);
  assert.equal(inside.agents[0].handsTicks, 5);
  assert.equal(stateOf(tick(inside, CAPTURE - 5)), AGENT_HELD);
});

test("the hands are in both hashes", () => {
  const { s } = lying(), before = hashState(s);
  const [on, ticks] = [{ handsOn: 1 }, { handsTicks: 3 }].map((more) => {
    const t = lying().s;
    Object.assign(t.agents[0], more);
    assert.equal(hashState(t), hashStateLocal(t));
    return hashState(t);
  });
  assert.equal(new Set([before, on, ticks]).size, 3);
});

// ── The AI, by the same commands ───────────────────────────────────────────

const TEMPER = (policy) => RULES.ai_firms.personalities.findIndex((p) => p.standoffPolicy === policy);
function aiPlays(s, firmId, policy) {
  Object.assign(s.firms[firmId], { isAi: 1, aiPersonality: TEMPER(policy), aiOffset: 0 });
  s.hqs.push(createHq(s.nextHqId++, firmId, 2, 2));
}
function play(state, n) {
  let s = state;
  const events = [];
  for (let i = 0; i < n; i++) {
    const ai = stepAiFirms(s, s.rules, apply);
    s = apply(ai.state, { type: CMD_ADVANCE_TICK });
    events.push(...ai.events, ...s.events);
  }
  assert.deepEqual(events.filter((e) => e.type === "rejected"), []);
  return { s, events };
}

test("an AI Firm helps its own man up, and stands still for it", () => {
  const { s, x } = lying();
  aiPlays(s, 1, "withdraw");
  s.agents[0].state = 0;
  s.agents[2].x = (x + 5) * 256 + 128;
  const { s: end, events } = play(s, 250);
  const busy = rescue(lying().s);
  aiPlays(busy, 1, "withdraw");
  assert.equal(aiDecide(busy, 1, busy.rules).command, null, "once is enough");
  assert.ok(events.some((e) => e.type === "agentRescued"));
  assert.ok(!events.some((e) => e.type === "handsStopped"));
  assert.equal(stateOf(end), AGENT_ACTIVE);
});

test("the temperament that fights takes a rival who lies before it prisoner; the others walk on; a partner is left alone", () => {
  for (const [policy, pact, takes] of [["engage", false, true], ["withdraw", false, false], ["negotiate", false, false], ["engage", true, false]]) {
    const { s } = lying();
    s.agents[2].state = 0;
    aiPlays(s, 0, policy);
    if (pact) s.pacts.push({ firmA: 1, firmB: 0, expiresTick: 9999 });
    const { events } = play(s, 60);
    assert.equal(events.some((e) => e.type === "agentCaptured" && e.byFirmId === 0), takes, `${policy} ${pact}`);
  }
});

test("an AI Firm does not reach for a man somebody else has his hands on", () => {
  const { s, x, y } = lying();
  s.agents[2].state = 0;
  placeAgent(s, { agentId: 3, firmId: 2, cellX: x + 1, cellY: y });
  aiPlays(s, 0, "engage");
  const busy = capture(s, 3);
  assert.notEqual(aiDecide(busy, 0, s.rules).command?.type, CMD_CAPTURE);
});
