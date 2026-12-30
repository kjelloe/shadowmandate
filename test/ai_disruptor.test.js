// test/ai_disruptor.test.js — an AI Firm puts a patrol out as a person does: by the order, the
// charges and the reach a person has, and when it has a reason to (S07; D95/Q182).

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { stepAiFirms } from "../engine/ai_firms.js";
import { ITEM_DISRUPTOR } from "../engine/combat.js";
import { KIND_ACQUISITION, KIND_COURIER, KIND_SABOTAGE, STAGE_TRAVEL, STAGE_WORK } from "../engine/contracts.js";
import { createHq } from "../engine/hq.js";
import { DET_BURNED, DET_NOTICED, DET_UNSEEN } from "../engine/state.js";
import { CMD_ADVANCE_TICK } from "../engine/commands.js";
import { sfc32Next } from "../shared/prng.js";
import { makeWorld, placeAgent, RULES } from "./helpers.js";

const STREET = 1, BLOCK = 4, X = 30, Y = 30, NEVER = 1_000_000;
const { charges: FULL, refillTicks, range } = RULES.combat.items.disruptor;
const HELD = ITEM_DISRUPTOR + 1;

// As if every throw fell his way.
const often = { ...RULES, ai_firms: { ...RULES.ai_firms, disruptor: { oneIn: 1 } } };
const patrol = (id, x, y, more = {}) => ({ id, districtId: 0, x, y, offX: 0, offY: 0, facing: 0, route: [], routeIdx: 0, targetX: -1, targetY: -1, alertTicks: 0, stunnedUntil: 0, ...more });
// One AI Firm on an open plain with a job, and the patrols the test puts there. `dice`: how far the stream has run.
function plain({ patrols = [], kind = KIND_COURIER, stage = STAGE_TRAVEL, detection = DET_NOTICED, dice = 0, at = [X + 20, Y], walls = [], rules = RULES } = {}) {
  const s = makeWorld();
  s.rules = { ...rules, contracts: { ...rules.contracts, poolPerSlot: 0 } };
  const cells = s.map.cells.map(() => STREET);
  for (const [x, y] of walls) cells[y * s.size + x] = BLOCK;
  Object.assign(s, { map: { ...s.map, cells }, patrols, cameras: [], beams: [], civilians: [], raids: [], offers: [], contractPool: [] });
  s.sites.forEach((site, i) => Object.assign(site, { cellX: 4 + (i % 8) * 7, cellY: 58, securityTier: 0 }));
  Object.assign(s.sites[0], { cellX: at[0], cellY: at[1] });
  Object.assign(s.firms[0], { isAi: 1, aiPersonality: 0 });
  Object.assign(placeAgent(s, { agentId: 0, firmId: 0, cellX: X, cellY: Y, stance: 0 }), { detection, contractIds: [1] });
  const hq = createHq(s.nextHqId++, 0, 5, 5);
  s.hqs.push(hq);
  s.firms[0].hqId = hq.id;
  s.contractPool.push({ id: 1, kind, tier: 1, districtId: 0, siteId: 0, siteIdB: 1, reward: 100, expiresTick: 0, reservedBy: 0, acceptedBy: 0, stage, stageTicks: 0,
    graceTicks: 0, burnsTaken: 0, legsDone: 0, breachTicks: 0, timesTaken: 0, contested: 0, runs: [], contestedBy: [] });
  for (let i = 0; i < dice; i++) s.rng = sfc32Next(s.rng).nextState;
  return s;
}
// Plays, and everybody stays where the test put him.
function play(s, ticks, { hold = true } = {}) {
  const events = [], where = s.patrols.map(({ x, y, facing }) => ({ x, y, facing, offX: 0, offY: 0, route: [], targetX: -1, targetY: -1 })), detection = s.agents[0].detection, { x, y } = s.agents[0];
  for (let i = 0; i < ticks; i++) {
    const ai = stepAiFirms(s, s.rules, apply);
    s = apply(ai.state, { type: CMD_ADVANCE_TICK });
    for (const e of [...ai.events, ...s.events]) events.push({ ...e, at: s.tick });
    if (hold) { s.patrols.forEach((p, k) => Object.assign(p, where[k])); Object.assign(s.agents[0], { x, y, detection, detectTimer: 0, state: 1, route: [], routeIdx: 0 }); }
  }
  assert.deepEqual(events.filter((e) => e.type === "rejected"), [], "an AI Firm sends nothing that is refused");
  return { s, events, of: (type) => events.filter((e) => e.type === type) };
}
const shots = (run) => run.of("shotFired").filter((e) => e.slot === ITEM_DISRUPTOR).length;
const over = (n, make, ticks = 60) => [...Array(n).keys()].map((dice) => shots(play(make(dice), ticks)));

test("Q182: seen by a patrol within reach he draws and puts it out, by the order a person sends, and puts the thing away", () => {
  for (const detection of [DET_NOTICED, DET_BURNED]) {
    const run = play(plain({ patrols: [patrol(7, X + 2, Y)], detection }), 900);
    assert.ok(run.of("weaponDrawn").length >= 1 && run.of("weaponDrawn").every((e) => e.slot === ITEM_DISRUPTOR));
    assert.ok(run.of("sensorDisrupted").length >= 1 && run.of("sensorDisrupted").every((e) => e.patrolId === 7));
    assert.ok(run.of("shotFired")[0].at > run.of("weaponDrawn")[0].at);
    assert.equal(run.of("weaponHolstered").length, run.of("weaponDrawn").length);
    assert.equal(run.s.agents[0].drawn, 0);
  }
});

test("Q182: nobody has seen him and nobody is in the way: he leaves them alone", () => {
  assert.deepEqual(over(10, (dice) => plain({ patrols: [patrol(0, X + 2, Y), patrol(1, X, Y - 1)], detection: DET_UNSEEN, dice, rules: often })), Array(10).fill(0));
});

test("Q182: he does not go for one out of reach, nor shoot at one behind a wall, and draws for neither", () => {
  for (const more of [{ patrols: [patrol(0, X + range + 1, Y)] }, { patrols: [patrol(0, X + 2, Y)], walls: [[X + 1, Y]] }]) {
    for (let dice = 0; dice < 6; dice++) {
      const run = play(plain({ ...more, dice, rules: often }), 60);
      assert.equal(run.of("weaponDrawn").length, 0);
      assert.ok(!run.s.agents[0].route.length || run.s.agents[0].route.at(-1).x !== more.patrols[0].x);
    }
  }
});

test("Q182: at the site where he has a charge to plant he puts out the one who keeps him from it, seen or not", () => {
  const at = [X, Y], base = { kind: KIND_SABOTAGE, stage: STAGE_WORK, detection: DET_UNSEEN, at };
  assert.ok(over(6, (dice) => plain({ ...base, patrols: [patrol(0, X + 2, Y)], dice }), 900).every((n) => n >= 1));
  // The same patrol, and he stands at a site for something that no patrol hinders, or is on his way.
  assert.deepEqual(over(6, (dice) => plain({ ...base, kind: KIND_ACQUISITION, patrols: [patrol(0, X + 2, Y)], dice, rules: often }), 250), Array(6).fill(0));
  assert.deepEqual(over(6, (dice) => plain({ ...base, kind: KIND_COURIER, stage: STAGE_TRAVEL, at: [X + 20, Y], patrols: [patrol(0, X + 2, Y)], dice }), 900), Array(6).fill(0));
});

test("Q182: one that lies there already is left alone", () => {
  const run = play(plain({ patrols: [patrol(0, X + 2, Y)], rules: often }), RULES.combat.items.disruptor.stunTicks - 20);
  assert.equal(shots(run), 1);
});

test("Q182: not every time: now and then he lets it be", () => {
  // The three seconds from being noticed to being burned.
  const within = over(60, (dice) => plain({ patrols: [patrol(0, X + 2, Y)], dice }), RULES.detection.burnTicks).filter((n) => n > 0).length;
  assert.ok(within >= 8 && within <= 40, `${within} of 60`);
});

test("Q182: with nothing left in it he goes on as if he had none, and does not wait for a refill", () => {
  const s = plain({ patrols: [patrol(0, X + 2, Y)], rules: often });
  s.agents[0].disruptorFullTick = s.tick + refillTicks;
  assert.equal(play(structuredClone(s), 300).of("weaponDrawn").length, 0);
  // Three, whoever comes, and no fourth.
  const t = plain({ patrols: [patrol(0, X + 2, Y), patrol(1, X - 2, Y), patrol(2, X, Y + 2), patrol(3, X, Y - 2)], rules: often });
  assert.equal(shots(play(t, refillTicks / FULL - 40)), FULL);
  // In his hand and empty: it goes away.
  s.agents[0].drawn = HELD;
  assert.equal(play(s, 30).of("weaponHolstered").length, 1);
});

test("Q182: he walks on to his job while he does it and after it", () => {
  const { s, of } = play(plain({ patrols: [patrol(0, X + 2, Y)], rules: often }), 900, { hold: false });
  assert.ok(of("shotFired").length >= 1);
  assert.ok(s.agents[0].x >> 8 > X + 2, "he stayed beside it");
});
