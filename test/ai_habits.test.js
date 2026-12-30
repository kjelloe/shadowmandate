// test/ai_habits.test.js — how an AI Firm goes about things follows from nothing that a rival is
// sent, and has no beat of its own (D68; S07, S11; era 19). What is compared: cities that are the
// same in everything anybody in them can see, on servers with different secrets.

import { test } from "node:test";
import assert from "node:assert/strict";
import { World } from "../server/world.js";
import { drawDice } from "../server/seating.js";
import { apply } from "../engine/reducer.js";
import { aiLawfulView, personalityOf, scoreContract, stepAiFirms } from "../engine/ai_firms.js";

import { downAgent } from "../engine/combat.js";
import { CMD_ADVANCE_TICK, CMD_SEAT_FIRMS, validate } from "../engine/commands.js";
import { KIND_COURIER, KIND_EXTRACTION, STAGE_TRAVEL } from "../engine/contracts.js";
import { createHq } from "../engine/hq.js";
import { AGENT_DOWNED } from "../engine/state.js";
import { makeWorld, placeAgent, quietCell, reachableDestination, RULES, SEATS } from "./helpers.js";

const start = quietCell(makeWorld()), other = reachableDestination(makeWorld(), start, 12);
const SECRETS = [...Array(24).keys()].map((i) => `a server's secret, number ${i}`);
const distinct = (list) => new Set(list).size;

// AI Firm 0 with one man at its tent and one job, a quiet city, and `seatSecret`.
function city(seatSecret, { kind = KIND_COURIER, stage = STAGE_TRAVEL, tier = 0, at = start } = {}) {
  const world = new World({ id: "w", seed: 4711, size: 64, rules: RULES, ledger: null, now: () => 1_000_000, ...SEATS(1), seatSecret });
  world.start = () => {};
  const s = world.state;
  Object.assign(s, { patrols: [], cameras: [], beams: [], civilians: [], contractPool: [], offers: [] });
  s.rules = { ...RULES, contracts: { ...RULES.contracts, poolPerSlot: 0 } };
  Object.assign(s.sites[0], { cellX: other.x, cellY: other.y, securityTier: tier });
  Object.assign(placeAgent(s, { agentId: 0, firmId: 0, cellX: at.x, cellY: at.y }), { contractIds: [1] });
  const hq = createHq(s.nextHqId++, 0, start.x, start.y);
  hq.cacheResources = 500;
  s.hqs.push(hq);
  s.firms[0].hqId = hq.id;
  s.contractPool.push({ id: 1, kind, tier: 1, districtId: 0, siteId: 0, siteIdB: 1, reward: 100, expiresTick: 0, reservedBy: 0, acceptedBy: 0, stage, stageTicks: 0,
    graceTicks: 0, burnsTaken: 0, legsDone: 0, breachTicks: 0, timesTaken: 0, contested: 0, runs: [], contestedBy: [] });
  s.nextContractId = 2;
  return world;
}
function until(world, type, most) {
  for (let i = 1; i <= most; i++) if (world.tick().some((e) => e.type === type)) return world.state.tick;
  assert.fail(`no ${type} in ${most} ticks`);
}

test("D68: the server gives the city dice of its own, and nobody is sent them", () => {
  const dice = SECRETS.map((secret) => JSON.stringify(city(secret).state.rng));
  assert.equal(distinct(dice), SECRETS.length);
  for (const word of "abcd") assert.equal(distinct(dice.map((d) => JSON.parse(d)[word])), SECRETS.length, word);
  const draw = (more) => drawDice({ secret: SECRETS[0], worldId: "w", season: 1, start: 1, ...more }).join();
  assert.equal(distinct([draw({}), draw({ start: 2 }), draw({ season: 2 }), draw({ worldId: "x" })]), 4, "new for every city that is begun");
  assert.equal(JSON.stringify(city(SECRETS[0]).state.rng), dice[0], "the same secret, the same city");
  const world = new World({ id: "w", seed: 4711, size: 48, rules: RULES, ledger: null, ...SEATS(1) }), [command] = world.commandLog;
  assert.equal(command.type, CMD_SEAT_FIRMS);
  assert.ok(validate(command));
  assert.equal(new Set(command.dice).size, 4);
  for (const dice of [undefined, [1, 2, 3], [1, 2, 3, 0.5]]) assert.ok(!validate({ ...command, dice }));
  const got = [];
  world.seat(world.freeFirm().id, (m) => got.push(m));
  const sent = JSON.stringify([world.welcomeFor(5), got, world.briefingFor(5)]);
  for (const word of [...command.dice, ...Object.values(world.state.rng)]) assert.ok(!sent.includes(String(word)));
});

test("D68: when he gives himself up does not follow from the city and the hour", () => {
  const after = SECRETS.map((secret) => {
    const world = city(secret);
    downAgent(world.state, world.state.agents[0], RULES.detection);
    let ticks = 0;
    for (; world.state.agents[0].state === AGENT_DOWNED; ticks++) world.tick();
    return ticks;
  });
  assert.ok(distinct(after) >= 12, after.join());
  assert.ok(after.every((t) => t >= RULES.ai_firms.surrender.minTicks));
});

test("D68: how long he is in a shop for a pass differs like any other visit, and he has it when he comes out", () => {
  const stays = SECRETS.map((secret) => {
    const world = city(secret, { kind: KIND_EXTRACTION, tier: 1 });
    const entered = until(world, "enteredBuilding", 6000);
    until(world, "credentialGained", 1200);
    return until(world, "exitedBuilding", 600) - entered;
  });
  assert.ok(distinct(stays) >= 12, stays.join());
  assert.ok(Math.max(...stays) - Math.min(...stays) >= 40, stays.join());
});

test("D68: his orders come on no beat, and as many as before", () => {
  const cadence = RULES.ai_firms.decisionCadence, at = [], s0 = makeWorld();
  Object.assign(s0.firms[0], { isAi: 1, aiPersonality: 0 });
  // Asked every tick for something he may always do: whether he is asked is what counts.
  let s = s0;
  const lying = placeAgent(s, { agentId: 0, firmId: 0, cellX: start.x, cellY: start.y });
  downAgent(s, lying, RULES.detection);
  for (let i = 0; i < 6000; i++) {
    const { events } = stepAiFirms(s, RULES, (state) => ({ ...state, events: [] }));
    if (events.length) at.push(s.tick);
    s = { ...s, tick: s.tick + 1 };
  }
  const phases = Array(cadence).fill(0), gaps = at.slice(1).map((t, i) => t - at[i]);
  for (const t of at) phases[t % cadence]++;
  // Chi-square, 9 degrees of freedom: 27.9 once in a thousand.
  const each = at.length / cadence;
  assert.ok(phases.reduce((sum, n) => sum + (n - each) ** 2 / each, 0) < 27.9, phases.join());
  assert.ok(distinct(gaps) >= 15, "a beat that wanders is one too");
  const mean = 6000 / at.length;
  assert.ok(mean > cadence * 0.85 && mean < cadence * 1.15, `one in ${mean}`);
});

test("D20: he weighs the heat of a district by the band a person is shown", () => {
  const { state: s } = city(SECRETS[0]);
  const score = (heat) => {
    s.districts[0].heat = heat;
    return scoreContract(s, aiLawfulView(s, 0), { ...s.contractPool[0], reward: 1000 }, personalityOf(RULES, 0), RULES, s.agents[0]);
  };
  const [tense, lockdown] = RULES.detection.heat.fuzzBands, by = Array.from({ length: RULES.detection.heat.max + 1 }, (_, heat) => score(heat));
  const bands = [by.slice(0, tense), by.slice(tense, lockdown), by.slice(lockdown)];
  for (const band of bands) assert.equal(distinct(band), 1, by.join());
  assert.ok(bands[0][0] > bands[1][0] && bands[1][0] > bands[2][0], by.join());
});
