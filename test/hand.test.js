// test/hand.test.js — WH-1 "in the hand" (S04/S08, D75 Q72, Q76, Q79).
//
// Everything here goes through the commands a seat can send.

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply, copyState } from "../engine/reducer.js";
import { hashState } from "../engine/snapshot.js";
import { hashStateLocal } from "./fixture_hash.js";
import { mirrorState } from "../engine/mirror.js";
import { buildView } from "../engine/view.js";
import { stepAiFirms, spawnAiFirms } from "../engine/ai_firms.js";
import { redropAgent } from "../engine/hq.js";
import { findDropZones } from "../engine/citygen.js";
import {
  CMD_ADVANCE_TICK, CMD_USE_ITEM, CMD_DRAW, CMD_HOLSTER, CMD_MOVE, CMD_SET_STANCE,
  CMD_ENTER_BUILDING, CMD_STANDOFF_CHOICE, CMD_DROP_IN, validate,
} from "../engine/commands.js";
import {
  AGENT_ACTIVE, AGENT_DOWNED, AGENT_HELD, AGENT_INSIDE, DET_NOTICED, DET_UNSEEN, DET_BURNED,
  STANCE_SNEAK, STANCE_MOVE, STANCE_HURRY,
} from "../engine/state.js";
import { ITEM_SUPPRESSOR, ITEM_DISRUPTOR, ITEM_SIDEARM, itemCatalog } from "../engine/combat.js";
import { CHOICE_ENGAGE, CHOICE_WITHDRAW, CHOICE_NONE } from "../engine/standoff.js";
import { DECIDES_NOW, makeWorld, placeAgent, quietCell, centralDropZone, runTicks, tickCollecting, RULES } from "./helpers.js";

const { drawTicks, holsterTicks } = RULES.combat.hand;
const SIDEARM = RULES.combat.items.sidearm;

// Two rivals `distance` cells apart in a clear row, away from every patrol.
function pair(distance = 1, detection = DET_UNSEEN) {
  const s = makeWorld();
  const n = s.size;
  for (let y = 5; y < n - 5; y++) {
    for (let x = 5; x < n - 9; x++) {
      if (s.patrols.some((p) => Math.abs(p.x - x) + Math.abs(p.y - y) < 14)) continue;
      let clear = true;
      for (let i = -3; i <= 7; i++) if (!s.reachable[y * n + x + i]) clear = false;
      if (!clear) continue;
      placeAgent(s, { agentId: 0, firmId: 0, cellX: x, cellY: y }).detection = detection;
      placeAgent(s, { agentId: 1, firmId: 1, cellX: x + distance, cellY: y }).detection = detection;
      return { s, from: { x, y }, to: { x: x + distance, y } };
    }
  }
  throw new Error("no clear row");
}

const draw = (s, slot = ITEM_SIDEARM, agentId = 0) => apply(s, { type: CMD_DRAW, agentId, slot });
const holster = (s, agentId = 0) => apply(s, { type: CMD_HOLSTER, agentId });
const use = (s, slot, at, agentId = 0) =>
  apply(s, { type: CMD_USE_ITEM, agentId, slot, cellX: at.x, cellY: at.y });
const tick = (s, n = 1) => runTicks(s, apply, n);
const refusal = (s) => s.events.find((e) => e.type === "rejected")?.reason ?? null;
const event = (s, type) => s.events.find((e) => e.type === type);

test("holstered, a ranged item is refused; drawn, it works after the draw time", () => {
  const { s, to } = pair(2);
  for (const slot of [ITEM_SIDEARM, ITEM_DISRUPTOR]) {
    assert.equal(refusal(use(s, slot, to)), "weapon_holstered");
    const drawn = draw(s, slot);
    assert.equal(drawn.agents[0].drawn, slot + 1, "the hand must be visible at once");
    assert.deepEqual(event(drawn, "weaponDrawn"), { type: "weaponDrawn", agentId: 0, slot });
    assert.equal(refusal(use(tick(drawn, drawTicks - 1), slot, to)), "item_not_ready");
    assert.equal(refusal(use(tick(drawn, drawTicks), slot, to)), null);
  }
});

test("the ranges in the data are the ranges in the game", () => {
  for (const [slot, spec] of [[ITEM_SIDEARM, SIDEARM], [ITEM_DISRUPTOR, RULES.combat.items.disruptor]]) {
    assert.equal(spec.range, 2);
    const near = pair(spec.range), far = pair(spec.range + 1);
    assert.equal(refusal(use(tick(draw(near.s, slot), drawTicks), slot, near.to)), null);
    assert.equal(refusal(use(tick(draw(far.s, slot), drawTicks), slot, far.to)), "out_of_range");
  }
});

test("four shots down, 2.6 seconds with the draw", () => {
  const { s, to } = pair(2);
  let w = draw(s);
  let ticks = 0;
  while (w.agents[1].state === AGENT_ACTIVE && ticks < 200) {
    const shot = use(w, ITEM_SIDEARM, to);
    w = shot;
    if (w.agents[1].state !== AGENT_ACTIVE) break;
    w = tick(w); ticks += 1;
  }
  assert.equal(w.agents[1].state, AGENT_DOWNED);
  assert.equal(ticks, 26);
});

test("the suppressor is worked from an empty hand, and cannot be drawn", () => {
  const { s, to } = pair(1);
  assert.equal(refusal(draw(s, ITEM_SUPPRESSOR)), "not_drawable");
  assert.equal(refusal(draw(s, 7)), "unknown_item");
  assert.equal(refusal(use(draw(s), ITEM_SUPPRESSOR, to)), "other_item_drawn");
  assert.equal(use(s, ITEM_SUPPRESSOR, to).agents[1].state, AGENT_DOWNED);
});

test("one item in the hand at a time; a swap costs the holster and the draw", () => {
  const { s, to } = pair(2);
  const armed = tick(draw(s), drawTicks);
  assert.equal(refusal(use(armed, ITEM_DISRUPTOR, to)), "other_item_drawn");
  const swapped = draw(armed, ITEM_DISRUPTOR);
  assert.equal(swapped.agents[0].drawn, ITEM_DISRUPTOR + 1);
  assert.equal(refusal(use(tick(swapped, drawTicks + holsterTicks - 1), ITEM_DISRUPTOR, to)), "item_not_ready");
  assert.equal(refusal(use(tick(swapped, drawTicks + holsterTicks), ITEM_DISRUPTOR, to)), null);
});

test("holstering is never refused for being busy, and never shortens it", () => {
  const { s, to } = pair(2);
  const fired = use(tick(draw(s), drawTicks), ITEM_SIDEARM, to);
  const busyUntil = fired.agents[0].itemReadyTick;
  const away = holster(fired);
  assert.equal(refusal(away), null);
  assert.equal(away.agents[0].drawn, 0);
  assert.equal(away.agents[0].itemReadyTick, busyUntil);
  assert.equal(refusal(draw(away)), "item_not_ready");
  const calm = holster(tick(draw(s), drawTicks));
  assert.equal(refusal(draw(calm)), "item_not_ready", "the holster time does not count");
  assert.equal(refusal(draw(tick(calm, holsterTicks))), null);
});

test("repeating yourself is not an order: no event, no time", () => {
  const { s } = pair(2);
  s.firms[0].leadId = 0;               // he is the one who is played already
  assert.equal(hashState(holster(s)), hashState(s));
  const armed = draw(s);
  const again = draw(armed);
  assert.equal(hashState(again), hashState(armed));
  assert.deepEqual(again.events, []);
});

test("he stops to fire, exactly as long as the data says, and then walks on", () => {
  const { s, from, to } = pair(2);
  let w = apply(tick(draw(s), drawTicks), { type: CMD_MOVE, agentId: 0, cellX: from.x - 3, cellY: from.y });
  w = tick(w);
  const goal = w.agents[0].route.length;
  w = use(w, ITEM_SIDEARM, to);
  assert.equal(refusal(w), null);
  const x = w.agents[0].x;
  const path = [];
  for (let i = 0; i <= SIDEARM.standTicks; i++) { w = tick(w); path.push(w.agents[0].x !== x); }
  assert.deepEqual(path, [false, false, false, true]);
  assert.equal(w.agents[0].route.length, goal, "the route was thrown away");
});

test("drawing sets MOVE; HURRY and buildings are closed to a drawn weapon", () => {
  const { s } = pair(2);
  s.agents[0].stance = STANCE_HURRY;
  const armed = draw(s);
  assert.equal(armed.agents[0].stance, STANCE_MOVE);
  assert.equal(event(armed, "stanceChanged").stance, STANCE_MOVE);
  const stance = (w, v) => apply(w, { type: CMD_SET_STANCE, agentId: 0, stance: v });
  assert.equal(refusal(stance(armed, STANCE_HURRY)), "weapon_drawn");
  assert.equal(stance(armed, STANCE_SNEAK).agents[0].stance, STANCE_SNEAK);
  assert.equal(refusal(stance(holster(armed), STANCE_HURRY)), null);

  const door = makeWorld();
  const b = door.buildings[0];
  placeAgent(door, { agentId: 0, firmId: 0, cellX: b.entranceX, cellY: b.entranceY });
  const enter = (w) => apply(w, { type: CMD_ENTER_BUILDING, agentId: 0 });
  assert.equal(refusal(enter(draw(door))), "weapon_drawn");
  assert.equal(enter(holster(draw(door))).agents[0].state, AGENT_INSIDE);
});

test("nobody draws who is down, indoors, or in a compound", () => {
  const { s } = pair(2);
  s.agents[0].insideAreaId = 0;
  assert.equal(refusal(draw(s)), "agent_inside_area");
  s.agents[0].insideAreaId = -1;
  s.agents[0].state = AGENT_DOWNED;
  assert.equal(refusal(draw(s)), "agent_not_active");
  assert.equal(refusal(holster(s)), "agent_not_active");
  assert.equal(validate({ type: CMD_DRAW, agentId: 0 }), false);
  assert.equal(validate({ type: CMD_HOLSTER }), false);
});

test("going down empties the hand, and a new arrival has empty hands", () => {
  const { s, to } = pair(1);
  s.agents[1].drawn = ITEM_SIDEARM + 1; s.agents[1].standUntil = 900; s.agents[1].retreatUntil = 900;
  const hand = (a) => [a.drawn, a.standUntil, a.retreatUntil];
  assert.deepEqual(hand(use(s, ITEM_SUPPRESSOR, to).agents[1]), [0, 0, 0]);

  let w = makeWorld();
  const dirty = (a) => { a.drawn = 3; a.standUntil = 900; a.retreatUntil = 900; };
  const zone = centralDropZone(w, findDropZones(w, RULES.citygen));
  dirty(w.agents[0]); dirty(w.agents[1]);
  w = apply(w, { type: CMD_DROP_IN, firmId: 0, cellX: zone.cellX, cellY: zone.cellY });
  assert.deepEqual(hand(w.agents[0]), [0, 0, 0]);
  w.agents[0].state = AGENT_HELD;
  assert.equal(redropAgent(w, 0, RULES.hq, RULES.combat, RULES.agents), null);
  assert.deepEqual(hand(w.agents[1]), [0, 0, 0]);
});

// ── The standoff (Q72) ─────────────────────────────────────────────────────

test("a standoff opens only while BOTH are holstered", () => {
  const { s } = pair(1, DET_NOTICED);
  assert.equal(tick(s).standoffs.length, 1, "the control does not open");
  for (const id of [0, 1]) assert.equal(tick(draw(s, ITEM_SIDEARM, id)).standoffs.length, 0);
});

test("drawing during a standoff IS engage, whatever was chosen before", () => {
  const open = tick(pair(1, DET_NOTICED).s);
  const id = open.standoffs[0].id;
  for (const slot of [ITEM_SIDEARM, ITEM_DISRUPTOR]) {
    const drawn = draw(open, slot);
    assert.equal(drawn.standoffs[0].choiceA, CHOICE_ENGAGE);
    assert.equal(drawn.standoffs[0].choiceB, CHOICE_NONE);
    assert.equal(event(drawn, "standoffChoice").byHand, 1);
  }
  const said = apply(open, { type: CMD_STANDOFF_CHOICE, agentId: 0, standoffId: id, choice: CHOICE_WITHDRAW });
  const lied = draw(said);
  assert.equal(lied.standoffs[0].choiceA, CHOICE_ENGAGE);
  assert.equal(holster(lied).standoffs[0].choiceA, CHOICE_ENGAGE, "putting it away does not take it back");
});

test("a shot ends the standoff: no matrix, no retreat, and no new one", () => {
  const { s, to } = pair(1, DET_NOTICED);
  const open = tick(s);
  const shot = use(tick(draw(open), drawTicks), ITEM_SIDEARM, to);
  assert.equal(shot.standoffs.length, 0);
  assert.equal(event(shot, "standoffEnded").reason, "shot");
  assert.equal(shot.agents[1].condition, RULES.agents.conditionMax - SIDEARM.damage);
  assert.equal(shot.agents[1].route.length, 0);
  assert.equal(tick(shot).standoffs.length, 0);
});

test("a shot from outside at one of them ends it too; the disruptor does not", () => {
  const { s, from, to } = pair(1, DET_NOTICED);
  placeAgent(s, { agentId: 2, firmId: 2, cellX: to.x + 2, cellY: to.y });
  const open = tick(s);
  assert.equal(open.standoffs.length, 1);
  assert.equal(use(tick(draw(open, ITEM_SIDEARM, 2), drawTicks), ITEM_SIDEARM, to, 2).standoffs.length, 0);
  assert.equal(use(tick(draw(open, ITEM_DISRUPTOR), drawTicks), ITEM_DISRUPTOR, from).standoffs.length, 1);
});

test("the suppressor is no way round the ten seconds: he is looking at you (Q82)", () => {
  const { s, to } = pair(1, DET_NOTICED);
  assert.equal(use(s, ITEM_SUPPRESSOR, to).agents[1].state, AGENT_DOWNED, "without a standoff it works");
  const tried = use(tick(s), ITEM_SUPPRESSOR, to);
  assert.equal(tried.agents[1].state, AGENT_ACTIVE);
  assert.equal(tried.agents[0].detection, DET_BURNED);
  assert.ok(event(tried, "subdueFailed"));
  assert.equal(tried.standoffs[0].choiceA, CHOICE_ENGAGE);
});

// ── State, view ────────────────────────────────────────────────────────────

test("the four places: copied, in both hashes, carried by the mirror", () => {
  const base = draw(pair(2).s);
  for (const field of ["drawn", "standUntil", "retreatUntil"]) {
    const other = copyState(base);
    other.agents[0][field] += 1;
    assert.notEqual(other.agents[0][field], base.agents[0][field], "copyState aliased the agent");
    assert.notEqual(hashState(other), hashState(base), `${field} is not hashed`);
    assert.notEqual(hashStateLocal(other), hashStateLocal(base), `${field} is not in the twin`);
    assert.equal(hashState(other), hashStateLocal(other));
    assert.equal(mirrorState(other).agents[0][field], other.agents[0][field]);
  }
});

test("a drawn weapon is seen by whoever sees the man, and by nobody else", () => {
  const { s } = pair(2);
  const armed = draw(s);
  assert.equal(buildView(armed, 0, RULES.detection).agents[0].drawn, ITEM_SIDEARM + 1);
  const near = buildView(armed, 1, RULES.detection).rivals.find((r) => r.id === 0);
  assert.equal(near.drawn, ITEM_SIDEARM + 1);
  assert.deepEqual(Object.keys(near).sort(),
    ["atHands", "detection", "drawn", "facing", "firmId", "id", "protected", "state", "x", "y"], "a new field about a rival");
  assert.equal(buildView(s, 1, RULES.detection).rivals[0].drawn, 0);

  const away = quietCellFarFrom(armed, armed.agents[0]);
  placeAgent(armed, { agentId: 1, firmId: 1, cellX: away.x, cellY: away.y });
  assert.equal(buildView(armed, 1, RULES.detection).rivals.length, 0);
});

function quietCellFarFrom(s, agent) {
  for (let i = 0; i < s.reachable.length; i++) {
    const x = i % s.size, y = (i / s.size) | 0;
    if (s.reachable[i] && Math.abs(x - agent.x / 256) + Math.abs(y - agent.y / 256) > 20) return { x, y };
  }
  throw new Error("no far cell");
}

test("the aim list is the engine's own answer, and empty while holstered", () => {
  for (const distance of [2, 3]) {
    const { s, to } = pair(distance);
    assert.deepEqual(buildView(s, 0, RULES.detection).agents[0].aim, []);
    const armed = tick(draw(s), drawTicks);
    const [aim] = buildView(armed, 0, RULES.detection).agents[0].aim;
    assert.deepEqual(aim, { kind: "agent", id: 1, cellX: to.x, cellY: to.y,
      blocked: distance > SIDEARM.range ? "out_of_range" : null });
    assert.equal(refusal(use(armed, ITEM_SIDEARM, to)), aim.blocked);
  }
});

test("the item catalogue for the client is derived from the data", () => {
  assert.deepEqual(itemCatalog(RULES.combat).map((i) => [i.slot, i.key, i.range, i.ticks, i.needsDrawn]),
    [[0, "suppressor", 1, 15, 0], [1, "disruptor", 2, 20, 1], [2, "sidearm", 2, 8, 1]]);
});

// ── The AI ─────────────────────────────────────────────────────────────────

// AI Firm 0 with the given temperament, face to face with a seat's agent who
// has a weapon out (or not).
function confronted(policy, { drawn = true, condition = 100 } = {}) {
  const { s } = pair(2);
  spawnAiFirms(s, RULES, 1, {});
  s.firms[0].aiPersonality = RULES.ai_firms.personalities.findIndex((p) => p.standoffPolicy === policy);
  s.agents[0].condition = condition;
  if (drawn) s.agents[1].drawn = ITEM_SIDEARM + 1;
  const events = [];
  let w = s;
  for (let i = 0; i < 60; i++) {
    const ai = stepAiFirms(w, DECIDES_NOW, apply);
    events.push(...ai.events);
    w = apply(ai.state, { type: CMD_ADVANCE_TICK });
    events.push(...w.events);
  }
  return { w, events, saw: (t) => events.some((e) => e.type === t) };
}

test("the AI answers a drawn weapon with the player's own commands, by temperament", () => {
  const fights = confronted("engage");
  assert.ok(fights.saw("weaponDrawn") && fights.saw("shotFired"), "the aggressive Firm did not answer");
  assert.equal(fights.w.agents[1].state, AGENT_DOWNED);
  assert.equal(fights.w.agents[0].drawn, 0, "it never put the weapon away");
  for (const other of [confronted("withdraw"), confronted("negotiate"),
    confronted("engage", { drawn: false }), confronted("engage", { condition: 20 })]) {
    assert.ok(!other.saw("weaponDrawn"), "it drew first, or out of character");
  }
  assert.ok(!fights.saw("rejected"), JSON.stringify(fights.events.filter((e) => e.type === "rejected")));
});

// Standoffs are rare between AI Firms (2 in 24 world-days), so the rejection
// probe hardly ever sees one walked away from. Staged here instead.
test("two AI Firms walk out of a standoff and go back to work, without a refusal", () => {
  const { s } = pair(1, DET_NOTICED);
  spawnAiFirms(s, RULES, 2, {});
  const cautious = RULES.ai_firms.personalities.findIndex((p) => p.standoffPolicy === "withdraw");
  s.firms[0].aiPersonality = cautious; s.firms[1].aiPersonality = cautious;
  const start = s.agents.slice(0, 2).map((a) => a.x);
  const events = [];
  let w = s;
  for (let i = 0; i < 400; i++) {
    const ai = stepAiFirms(w, RULES, apply);
    w = apply(ai.state, { type: CMD_ADVANCE_TICK });
    events.push(...ai.events, ...w.events);
    if (i === 40) {
      assert.ok(w.agents[0].x < start[0] && w.agents[1].x > start[1], "they did not part");
      assert.ok(start[0] - w.agents[0].x < 2 * 256, "that was a jump");
    }
  }
  assert.equal(events.filter((e) => e.type === "standoffStarted").length, 1);
  assert.equal(events.filter((e) => e.type === "agentArrived").length >= 2, true);
  assert.deepEqual(events.filter((e) => e.type === "rejected"), []);
});

test("same seed, same commands, same fight", () => {
  const run = () => {
    const { s, to } = pair(2);
    let w = draw(s);
    const hashes = [];
    for (let i = 0; i < 40; i++) {
      w = apply(use(w, ITEM_SIDEARM, to), { type: CMD_ADVANCE_TICK });
      hashes.push(hashState(w));
    }
    return hashes;
  };
  assert.deepEqual(run(), run());
});
