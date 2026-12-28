// test/engage.test.js — ENGAGE draws and the shots decide (S08, S04; D76 Q85, D77 Q90), and a
// shot at a partner ends the pact (D80 Q107).

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { apply } from "../engine/reducer.js";
import { hashState } from "../engine/snapshot.js";
import { hashStateLocal } from "./fixture_hash.js";
import { buildView } from "../engine/view.js";
import { stepAiFirms } from "../engine/ai_firms.js";
import { createHq } from "../engine/hq.js";
import { AGENT_ACTIVE, AGENT_DOWNED, DET_NOTICED, DET_UNSEEN } from "../engine/state.js";
import { CMD_ADVANCE_TICK, CMD_ENTER_AREA, CMD_HOLSTER, CMD_RESUME, CMD_STANDOFF_CHOICE, CMD_TAKEDOWN, CMD_USE_ITEM } from "../engine/commands.js";
import { ITEM_SIDEARM, ITEM_SUPPRESSOR } from "../engine/combat.js";
import { CHOICE_ENGAGE, CHOICE_NEGOTIATE, CHOICE_WITHDRAW } from "../engine/standoff.js";
import { World } from "../server/world.js";
import { LedgerStore } from "../server/ledger.js";
import { makeWorld, placeAgent, runTicks, RULES, SEATS } from "./helpers.js";

const FULL = RULES.agents.conditionMax, { damage } = RULES.combat.items.sidearm;
const { pactBreakReputation: PRICE } = RULES.standoff;

// Two rivals side by side in a clear row, each aware of the other, and nobody else about.
function facing(detection = DET_NOTICED) {
  const s = makeWorld(), n = s.size;
  s.patrols = []; s.cameras = []; s.civilians = [];
  s.rules = { ...RULES, contracts: { ...RULES.contracts, poolPerSlot: 0 } };
  for (let y = 8; y < n - 8; y++) for (let x = 8; x < n - 14; x++) {
    if (![...Array(14)].every((_, i) => s.reachable[y * n + x - 5 + i])) continue;
    placeAgent(s, { agentId: 0, firmId: 0, cellX: x, cellY: y }).detection = detection;
    placeAgent(s, { agentId: 1, firmId: 1, cellX: x + 1, cellY: y }).detection = detection;
    return s;
  }
  throw new Error("no clear row");
}
const tick = (s, n = 1) => runTicks(s, apply, n);
const opened = (more = () => {}) => { const s = facing(); more(s); const t = tick(s); assert.ok(t.standoffs.length); return t; };
const answer = (s, agentId, choice) => apply(s, { type: CMD_STANDOFF_CHOICE, agentId, standoffId: s.standoffs[0].id, choice });
const fire = (s, agentId = 0) => apply(s, { type: CMD_USE_ITEM, agentId, slot: ITEM_SIDEARM, targetAgentId: 1 - agentId });
const refusal = (s) => s.events.find((e) => e.type === "rejected")?.reason ?? null;
const has = (s, type) => s.events.find((e) => e.type === type);
const heat = (s) => s.districts.reduce((sum, d) => sum + d.heat, 0);

test("Q85: ENGAGE by button is the weapon in the hand, at once; nobody is hurt by an answer", () => {
  const s = answer(opened(), 0, CHOICE_ENGAGE);
  assert.equal(s.agents[0].drawn, ITEM_SIDEARM + 1);
  assert.ok(has(s, "weaponDrawn") && has(s, "standoffChoice"));
  assert.ok(s.agents[0].itemReadyTick >= s.tick + RULES.combat.hand.drawTicks);
  const both = tick(answer(s, 1, CHOICE_ENGAGE));
  assert.deepEqual(both.agents.slice(0, 2).map((a) => [a.drawn, a.condition]), [[ITEM_SIDEARM + 1, FULL], [ITEM_SIDEARM + 1, FULL]]);
  assert.equal(both.standoffs.length, 0);
  assert.ok(has(both, "standoffCombat"));
  assert.equal(heat(both), 0, "a weapon in the hand is not loud; a shot is");
});

test("Q85: then the shots decide, by the rules of any shot, and with the line, the time and the price of one", () => {
  let s = tick(answer(answer(opened(), 0, CHOICE_ENGAGE), 1, CHOICE_ENGAGE), RULES.combat.hand.drawTicks);
  s = fire(s);
  assert.equal(refusal(s), null);
  assert.equal(s.agents[1].condition, FULL - damage);
  assert.ok(heat(s) > 0);
  let shots = 1;
  while (s.agents[1].state === AGENT_ACTIVE) { s = fire(tick(s, RULES.combat.items.sidearm.ticks)); shots += 1; }
  assert.equal(shots, 4);
  assert.equal(s.agents[1].state, AGENT_DOWNED);
});

test("Q72: a shot before the other has answered ends the talking", () => {
  const s = fire(tick(answer(opened(), 0, CHOICE_ENGAGE), RULES.combat.hand.drawTicks));
  assert.equal(refusal(s), null);
  assert.equal(s.standoffs.length, 0);
  assert.equal(has(s, "standoffEnded").reason, "shot");
});

test("S08: against an ENGAGE, WITHDRAW walks away unhurt; NEGOTIATE does too, and is told that it was betrayed", () => {
  for (const [choice, type] of [[CHOICE_WITHDRAW, "standoffWithdrawn"], [CHOICE_NEGOTIATE, "standoffBetrayed"]]) {
    const s = tick(answer(answer(opened(), 0, CHOICE_ENGAGE), 1, choice));
    assert.ok(has(s, type), type);
    assert.equal(s.agents[1].condition, FULL);
    assert.equal(s.agents[1].drawn, 0);
    assert.ok(s.agents[1].route.length > 0, "the first step is his");
    assert.equal(s.agents[0].drawn, ITEM_SIDEARM + 1);
    assert.equal(s.agents[0].caughtId, choice === CHOICE_NEGOTIATE ? 1 : -1);
  }
});

test("hands that are busy cannot ENGAGE: the answer is still open", () => {
  const s = opened();
  s.agents[0].itemReadyTick = s.tick + 5;
  const no = answer(s, 0, CHOICE_ENGAGE);
  assert.equal(refusal(no), "item_not_ready");
  assert.equal(hashState(no), hashState(s));
  assert.equal(refusal(answer(tick(s, 5), 0, CHOICE_ENGAGE)), null);
});

test("Q90: landing protection and the shield after a restart cover the standoff: nothing in it can hurt him", () => {
  for (const shield of [(s) => { s.firms[1].protectedUntil = 900; }, (s) => { for (const f of [0, 1]) s.firms[f].state = 1; Object.assign(s, apply(s, { type: CMD_RESUME }), { events: [] }); }]) {
    for (const choice of [CHOICE_NEGOTIATE, CHOICE_WITHDRAW, null]) {
      let s = answer(opened(shield), 0, CHOICE_ENGAGE);
      if (choice !== null) s = answer(s, 1, choice);
      for (let i = 0; i < 12; i++) s = fire(tick(s, 10));
      assert.equal(s.agents[1].condition, FULL, `${choice}`);
    }
  }
  const mine = opened((s) => { s.firms[0].protectedUntil = 900; });
  assert.equal(answer(mine, 0, CHOICE_ENGAGE).firms[0].protectedUntil, 0, "his own ends with it (Q88)");
});

test("the rival's weapon is in the view of the one he faces", () => {
  const s = answer(opened(), 0, CHOICE_ENGAGE), { standoff, rivals } = buildView(s, 1, RULES.detection);
  assert.equal(standoff.rivalAgentId, 0);
  assert.equal(rivals.find((r) => r.id === 0).drawn, ITEM_SIDEARM + 1);
});

test("whom he has caught is in both hashes, and is forgotten with the weapon", () => {
  const s = tick(answer(answer(opened(), 0, CHOICE_ENGAGE), 1, CHOICE_NEGOTIATE));
  assert.equal(hashState(s), hashStateLocal(s));
  const other = structuredClone({ ...s, rules: null }); other.rules = s.rules;
  other.agents[0].caughtId = 5;
  assert.notEqual(hashState(other), hashState(s));
  assert.equal(apply(s, { type: CMD_HOLSTER, agentId: 0 }).agents[0].caughtId, -1);
  assert.equal(fire(tick(s, 2)).agents[0].caughtId, -1);
});

// ── What an AI Firm does ───────────────────────────────────────────────────

const TEMPER = (policy) => RULES.ai_firms.personalities.findIndex((p) => p.standoffPolicy === policy);
function played(s, tempers) {
  tempers.forEach((policy, firmId) => {
    if (!policy) return;
    Object.assign(s.firms[firmId], { isAi: 1, aiPersonality: TEMPER(policy), aiOffset: 3 + firmId });
    s.hqs.push(createHq(s.nextHqId++, firmId, 2 + 20 * firmId, 2));
  });
  return s;
}
function play(state, n, each = (s) => s) {
  let s = state;
  const events = [];
  for (let i = 0; i < n; i++) {
    const ai = stepAiFirms(s, s.rules, apply);
    s = apply(ai.state, { type: CMD_ADVANCE_TICK });
    events.push(...ai.events, ...s.events);
    s = each(s);
  }
  assert.deepEqual(events.filter((e) => e.type === "rejected"), []);
  const count = (type) => events.filter((e) => e.type === type).length;
  return { s, events, count };
}

test("two that fight, fight it out: one goes down and is taken", () => {
  const { s, count } = play(played(facing(), ["engage", "engage"]), 200);
  assert.ok(count("standoffCombat") === 1 && count("shotFired") >= 4);
  assert.ok(s.agents.slice(0, 2).some((a) => a.condition < FULL));
});

test("an AI that fights leaves alone who withdraws, has one shot at who held out his hand, and does not shoot before the other has answered", () => {
  for (const [choice, shots] of [[CHOICE_WITHDRAW, 0], [CHOICE_NEGOTIATE, 1], [null, 0]]) {
    let given = false;
    const { s, count } = play(played(facing(), [null, "engage"]), 160, (at) => {
      if (given || choice === null || !at.standoffs.length || at.agents[1].drawn === 0) return at;
      given = true;
      return answer(at, 0, choice);
    });
    assert.equal(count("shotFired"), shots, `${choice}`);
    assert.equal(s.agents[0].condition, FULL - shots * damage);
    assert.equal(s.agents[1].drawn, 0, "and puts it away");
  }
});

test("an AI that talks does not talk to a weapon, and one that is hurt or cannot hit does not draw", () => {
  const armed = answer(played(opened(), [null, "negotiate"]), 0, CHOICE_ENGAGE);
  assert.ok(play(armed, 15).count("standoffWithdrawn") === 1);
  for (const more of [(s) => { s.agents[1].condition = 20; }, (s) => { s.firms[0].protectedUntil = 900; }, (s) => { s.streetAttacks = 0; }]) {
    const s = played(facing(), [null, "engage"]);
    more(s);
    assert.equal(play(s, 30).count("weaponDrawn"), 0);
  }
});

// ── A shot at a partner ────────────────────────────────────────────────────

function partners() {
  const s = facing(DET_UNSEEN);
  s.pacts.push({ firmA: 1, firmB: 0, expiresTick: 5000 });
  s.agents[0].drawn = ITEM_SIDEARM + 1;
  return s;
}

test("Q107: a shot at a partner goes, ends the pact at once and costs 8 standing", () => {
  assert.equal(PRICE, 8);
  const s = fire(partners());
  assert.equal(refusal(s), null);
  assert.equal(s.agents[1].condition, FULL - damage);
  assert.deepEqual(s.pacts, []);
  assert.deepEqual([s.firms[0].reputation, s.firms[1].reputation], [-PRICE, 0]);
  assert.deepEqual(has(s, "pactBroken"), { type: "pactBroken", firmA: 0, firmB: 1, byFirmId: 0, reputationCost: PRICE });
  const again = fire(tick(s, 10));
  assert.ok(!has(again, "pactBroken") && again.firms[0].reputation === -PRICE, "once");
});

test("Q107: the suppressor and a takedown at a partner are no different; one that is refused breaks nothing", () => {
  const s = partners();
  s.agents[0].drawn = 0;
  const quiet = apply(s, { type: CMD_USE_ITEM, agentId: 0, slot: ITEM_SUPPRESSOR, targetAgentId: 1 });
  assert.equal(quiet.agents[1].state, AGENT_DOWNED);
  assert.ok(has(quiet, "pactBroken"));
  const inside = partners(), site = inside.sites[0];
  for (const id of [0, 1]) Object.assign(inside.agents[id], { x: site.cellX * 256 + 128, y: site.cellY * 256 + 128, drawn: 0 });
  const dumped = apply([0, 1].reduce((at, agentId) => apply(at, { type: CMD_ENTER_AREA, agentId }), inside), { type: CMD_TAKEDOWN, agentId: 0, targetAgentId: 1 });
  assert.ok(has(dumped, "agentDumped") && has(dumped, "pactBroken"));
  const safe = partners();
  safe.firms[1].protectedUntil = 900;
  const no = fire(safe);
  assert.equal(refusal(no), "target_protected");
  assert.equal(no.pacts.length, 1);
  const third = placeAgent(safe, { agentId: 2, firmId: 2, cellX: 1 + (safe.agents[0].x >> 8), cellY: safe.agents[0].y >> 8 });
  assert.equal(apply(safe, { type: CMD_USE_ITEM, agentId: 0, slot: ITEM_SIDEARM, targetAgentId: third.id }).pacts.length, 1, "a shot at somebody beside him");
});

test("Q107: an AI that fights answers its partner's shot, and not his drawn weapon", () => {
  const s = played(partners(), [null, "engage"]);
  assert.equal(play(s, 40).count("weaponDrawn"), 0);
  assert.ok(play(fire(s), 40).events.some((e) => e.type === "shotFired" && e.agentId === 1 && e.targetAgentId === 0));
});

test("Q107: both sides are told and nobody else, and a person's standing is written down", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sm-pact-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ledger = new LedgerStore(join(dir, "ledger.json"), { startingBank: 200 });
  const world = new World({ id: "w", seed: 4711, size: 64, rules: RULES, ledger, ...SEATS(0), now: () => 1_000_000 });
  world.start = () => {};
  const people = [0, 1, 2].map(() => { const got = []; return { got, ...world.join(null, (m) => got.push(...(m.events ?? []))) }; });
  const from = facing(DET_UNSEEN).agents, [a, b, c] = people.map((p) => p.firmId);
  world.state.patrols = [];
  [a, b].forEach((firmId, i) => placeAgent(world.state, { agentId: i, firmId, cellX: from[i].x >> 8, cellY: from[i].y >> 8 }));
  placeAgent(world.state, { agentId: 2, firmId: c, cellX: 3 + (from[1].x >> 8), cellY: from[1].y >> 8 });
  world.state.agents[0].drawn = ITEM_SIDEARM + 1;
  world.state.pacts.push({ firmA: a, firmB: b, expiresTick: 5000 });
  const before = world.ledgerOf(a).reputation;
  world.submit({ type: CMD_USE_ITEM, agentId: 0, slot: ITEM_SIDEARM, targetAgentId: 1 });
  world.tick();
  assert.deepEqual(people.map(({ got }) => got.filter((e) => e.type === "pactBroken").length), [1, 1, 0]);
  assert.equal(world.ledgerOf(a).reputation, before - PRICE);
  assert.equal(world.ledgerOf(b).reputation, before);
});
