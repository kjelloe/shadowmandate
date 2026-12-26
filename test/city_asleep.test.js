// test/city_asleep.test.js — the AI Firms go home when the city falls asleep, so that it
// ages by the calendar and its season ends on the day it should (S07, S10, D81/Q120).

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { World } from "../server/world.js";
import { LedgerStore } from "../server/ledger.js";
import { SaveFile } from "../server/save.js";
import { apply } from "../engine/reducer.js";
import { stepAiFirms } from "../engine/ai_firms.js";
import { CMD_ACCEPT_CONTRACT, CMD_ADVANCE_TICK, CMD_DORMANCY_TICK, CMD_DROP_IN, CMD_FALL_ASLEEP, CMD_MOVE } from "../engine/commands.js";
import { hqOf } from "../engine/hq.js";
import { hashState } from "../engine/snapshot.js";
import { inStandoff, stepStandoffs } from "../engine/standoff.js";
import { raiseAlarm } from "../engine/security.js";
import { scheduleRaid } from "../engine/raids.js";
import { areaFor, CARRY_AREA_ASSET } from "../engine/areas.js";
import { refillPool, rebuildOffers, STAGE_OFFERED, STAGE_RETURN } from "../engine/contracts.js";
import { TICKS_PER_DAY } from "../engine/season.js";
import { RULES, makeWorld } from "./helpers.js";

const DAY = 86400_000, { pauseMinTicks: MIN, pauseMaxTicks: MAX } = RULES.ai_firms.deployment;
const ABSENT = 0, ACTIVE = 1, DOWNED = 2, HELD = 3;

// ── The engine: what "going home" is ───────────────────────────────────────

// AI Firms 0 and 1 in the city, and Firm 5, a person's, at home.
function working() {
  let s = makeWorld();
  refillPool(s, RULES.contracts, RULES.detection);
  rebuildOffers(s, RULES.contracts, RULES.detection);
  for (const id of [0, 1]) {
    Object.assign(s.firms[id], { isAi: 1, aiPersonality: id, reputation: 7, recognition: 40, tierUnlocked: 2, completedThisTier: 1 });
    const at = s.buildings.filter((b) => b.kind === 0)
      .find((b) => s.hqs.every((h) => Math.abs(h.cellX - b.entranceX) + Math.abs(h.cellY - b.entranceY) > 16));
    s = apply(s, { type: CMD_DROP_IN, firmId: id, cellX: at.entranceX, cellY: at.entranceY });
    hqOf(s, id).cacheResources = 500;
  }
  s = apply(s, { type: CMD_ADVANCE_TICK });
  s = apply(s, { type: CMD_ACCEPT_CONTRACT, agentId: 0, contractId: s.offers.find((o) => o.firmId === 0).contractIds[0] });
  assert.equal(s.agents[0].contractIds.length, 1);
  return s;
}
const asleep = (s) => apply(s, { type: CMD_FALL_ASLEEP });
const poolJob = (s, id) => s.contractPool.find((c) => c.id === id);

const CASES = {
  "in the middle of a job": () => {},
  "with goods in his hand": (s, a, job) => { job.stage = STAGE_RETURN; Object.assign(a, { carryKind: 1, carryRef: job.id }); },
  "in a compound, with what was in it": (s, a, job) => {
    Object.assign(job, { kind: 2, stage: 2 });
    const area = areaFor(s, job.siteId, RULES.areas);
    area.assetTaken = 1; area.alarmStage = 2;
    Object.assign(a, { insideAreaId: area.id, carryKind: CARRY_AREA_ASSET, carryRef: job.siteId });
  },
  "in a standoff": (s, a) => {
    Object.assign(s.agents[1], { x: a.x, y: a.y, detection: 1 });
    a.detection = 1;
    stepStandoffs(s, RULES.standoff, RULES.detection, RULES.agents);
    assert.ok(inStandoff(s, a.id));
  },
  "in a building, waiting for the dark": (s, a) => Object.assign(a, { insideBuildingId: 3, waitUntilDark: 1 }),
  "with the beacon up": (s) => { hqOf(s, 0).evacActive = 1; hqOf(s, 0).evacTicks = 5; s.firms[0].state = 2; },
  "burned, armed, on a bike and in a beam": (s, a) => {
    s.vehicles.push({ id: 0, kind: 0, firmId: 0, x: a.x, y: a.y, riderAgentId: a.id, facing: 0, moveProgress: 0 });
    Object.assign(a, { detection: 2, drawn: 3, vehicleId: 0 });
    s.beams[0].inside = [a.id];
  },
};
for (const [what, set] of Object.entries(CASES)) {
  test(`Q120: an AI Firm goes home when the city falls asleep: ${what}`, () => {
    const s = working(), id = s.agents[0].contractIds[0];
    set(s, s.agents[0], poolJob(s, id));
    const was = s.firms[0], home = asleep(s), firm = home.firms[0];
    assert.deepEqual([firm.state, firm.hqId, home.hqs.length, home.agents.filter((a) => a.state !== ABSENT).length], [0, -1, 0, 0]);
    assert.deepEqual([firm.reputation, firm.recognition, firm.tierUnlocked, firm.completedThisTier, firm.cacheResources],
      [was.reputation, was.recognition, was.tierUnlocked, was.completedThisTier, 0], "it is neither paid nor punished for it");
    const job = poolJob(home, id);
    assert.deepEqual([job.stage, job.acceptedBy, job.reservedBy], [STAGE_OFFERED, -1, -1]);
    assert.ok(home.areas.every((a) => a.assetTaken === 0));
    assert.deepEqual([home.standoffs, home.offers], [[], []]);
    assert.ok(home.vehicles.every((v) => v.riderAgentId === -1) && home.beams.every((b) => !(b.inside ?? []).length));
    const wait = firm.aiNextDeployTick - home.tick;
    assert.ok(wait >= MIN && wait <= MAX, `back in ${wait}`);
  });
}

test("Q120: all of them go home, also one who was got out of custody and stands beside the other", () => {
  const s = working();
  Object.assign(s.agents[6], { state: ACTIVE, firmId: 0, x: s.agents[0].x, y: s.agents[0].y });
  assert.ok(asleep(s).agents.every((a) => a.state === ABSENT));
});

test("Q120: one who lies in the street ends where he would have: in custody, and his Firm owes him a rescue", () => {
  const s = working(), id = s.agents[0].contractIds[0];
  Object.assign(s.agents[0], { state: DOWNED, condition: 0 });
  const home = asleep(s), a = home.agents[0];
  assert.equal(a.state, HELD);
  assert.ok(home.holdingSites.find((h) => h.id === a.holdingSiteId).heldAgentIds.includes(0));
  assert.deepEqual(a.contractIds, []);
  assert.equal(poolJob(home, id).acceptedBy, -1);
  assert.equal(home.firms[0].state, 0);
  const b = home.buildings.find((x) => x.kind === 0);
  const back = apply(home, { type: CMD_DROP_IN, firmId: 0, cellX: b.entranceX, cellY: b.entranceY });
  assert.ok(back.events.some((e) => e.type === "recoveryOffered" && e.agentId === 0));
});

test("Q120: whoever is in custody stays there, a person's man with his job too, and nobody is raided at home", () => {
  const s = working(), pen = s.holdingSites[0], job = s.contractPool.find((c) => !c.contested && c.acceptedBy < 0);
  Object.assign(s.agents[1], { state: HELD, holdingSiteId: pen.id });
  Object.assign(s.agents[9], { state: HELD, holdingSiteId: pen.id, firmId: 5, contractIds: [job.id] });
  Object.assign(job, { acceptedBy: 5, reservedBy: 5, stage: 2, graceTicks: 40 });
  pen.heldAgentIds.push(1, 9);
  scheduleRaid(s, 5, 0, RULES.security.raids);
  scheduleRaid(s, 1, 0, RULES.security.raids);
  const home = asleep(s);
  assert.deepEqual([1, 9].map((id) => home.agents[id].state), [HELD, HELD]);
  assert.deepEqual(home.holdingSites[0].heldAgentIds, [1, 9]);
  assert.deepEqual(home.agents[9].contractIds, [job.id]);
  assert.equal(poolJob(home, job.id).acceptedBy, 5);
  assert.deepEqual(home.raids, []);
});

test("Q120: it is refused while a person's Firm is in the city, and an AI Firm at home keeps its pause", () => {
  const s = working();
  s.firms[1].isAi = 0;
  const no = asleep(s);
  assert.equal(no.events[0].reason, "world_not_empty");
  assert.equal(hashState(no), hashState(s));
  s.firms[1].isAi = 1;
  Object.assign(s.firms[2], { isAi: 1, aiNextDeployTick: s.tick + 77 });
  assert.equal(asleep(s).firms[2].aiNextDeployTick, s.tick + 77);
});

test("D16: the city that wakes has calmed down as one that was awake would have, and AI Firms land when they would have", () => {
  const s = asleep(working()), CALM = RULES.security.alarm.calmTicks, site = s.sites[0];
  raiseAlarm(s, site, RULES.security.alarm, 3, "test");
  areaFor(s, site.id, RULES.areas).alarmStage = 2;
  Object.assign(s.patrols[0], { alertTicks: 90, targetX: 4, targetY: 4 });
  const wait = s.firms[0].aiNextDeployTick - s.tick;
  const after = (ticks) => apply(s, { type: CMD_DORMANCY_TICK, elapsedMs: ticks * 100 });
  assert.equal(after(CALM + 10).alarms[0].stage, 2, "one step in the time one step takes");
  const late = after(3 * TICKS_PER_DAY);
  assert.equal(late.tick, s.tick + 3 * TICKS_PER_DAY);
  assert.deepEqual([late.alarms, late.areas[0].alarmStage, late.patrols[0].alertTicks, late.patrols[0].targetX], [[], 0, 0, -1]);
  assert.equal(late.firms[0].aiNextDeployTick - late.tick, wait, "or all of them would land at the first tick, and people do not");
});

// ── The server ─────────────────────────────────────────────────────────────

function disk(t, more = {}) {
  const dir = mkdtempSync(join(tmpdir(), "sm-asleep-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const clock = { now: 1_800_000_000_000 };
  const open = (extra = {}) => {
    const world = new World({ id: "w", seed: 4711, size: 48, rules: RULES, ledger: new LedgerStore(join(dir, "ledger.json"), { startingBank: 200 }),
      aiCount: 3, now: () => clock.now, seatSecret: "the same at every start", saves: new SaveFile(join(dir, "world.json"), () => {}), ...more, ...extra });
    world.start = () => {};
    return world;
  };
  return { clock, open };
}
function hello(world, token = null) {
  const got = [], send = (m) => { got.push(m); };
  return { ...world.join(token, send), got, send };
}
const run = (world, clock, ticks) => { for (let i = 0; i < ticks; i++) { clock.now += 100; world.tick(); } };
const inCity = (world) => world.state.firms.filter((f) => f.state !== 0);

// Somebody watched for a quarter of an hour and went; he never landed.
function watchedAndGone(t, more) {
  const d = disk(t, more), world = d.open(), he = hello(world);
  let i = 0;
  while (inCity(world).length < 2 && i++ < 9000) run(world, d.clock, 1);
  assert.ok(inCity(world).length >= 2, "the test needs AI Firms in the city");
  const tick = world.state.tick;
  world.unseat(he.firmId, he.send);
  assert.notEqual(world.sleepingSince, null);
  return { ...d, world, he, tick };
}

test("Q120: three days asleep are three days of the season", (t) => {
  const { world, clock, tick } = watchedAndGone(t);
  for (const d of world.state.districts) d.heat = 5;
  assert.deepEqual(inCity(world), []);
  clock.now += 3 * DAY;
  assert.deepEqual([world.standing().day, world.standing().daysRemaining, world.pulse().tick], [3, 25, tick + 3 * TICKS_PER_DAY],
    "whoever reads about the city before he joins is told the day it is");
  const first = hello(world);
  assert.equal(world.state.tick, tick + 3 * TICKS_PER_DAY);
  assert.equal(world.standing().day, 3);
  assert.ok(world.state.districts.every((d) => d.heat === 0));
  assert.ok(world.state.contractPool.every((c) => c.expiresTick <= 0 || c.expiresTick > world.state.tick));
  const { view, briefing } = world.welcomeFor(first.firmId);
  assert.deepEqual([view.firms, view.rivals, briefing.activeFirms], [[], [], 0]);
});

test("Q120: whoever wakes the city sees the AI Firms come one by one, one to ten minutes later", (t) => {
  const { world, clock } = watchedAndGone(t);
  clock.now += 3 * DAY;
  hello(world);
  const woke = world.state.tick, landed = new Map();
  for (let i = 0; i < MAX + 20; i++) {
    run(world, clock, 1);
    for (const f of inCity(world)) if (!landed.has(f.id)) landed.set(f.id, world.state.tick - woke);
  }
  const waits = [...landed.values()];
  assert.equal(waits.length, 3);
  assert.equal(new Set(waits).size, 3);
  assert.ok(waits.filter((w) => w >= MIN).length >= 2, waits.join());
});

test("Q120: a season that ends while the city sleeps is over for whoever looks, before he joins", (t) => {
  const { world, clock, he } = watchedAndGone(t);
  clock.now += 40 * DAY;
  world.endSeasonAsleep();
  assert.deepEqual([world.standing().season, world.standing().day, world.standing().sleeping], [2, 0, true]);
  clock.now += 2 * DAY;
  assert.equal(world.standing().day, 2, "and the next one runs");
  hello(world, he.issued.token);
  assert.deepEqual([world.standing().season, world.standing().day], [2, 2]);
});

test("Q120: a restart in its sleep takes nothing from the days, and none of them twice", (t) => {
  const { clock, open, tick } = watchedAndGone(t);
  clock.now += 5 * DAY;
  let world = open();
  assert.deepEqual(inCity(world), []);
  assert.equal(world.standing().day, 5);
  clock.now += 5 * DAY;
  world = open();
  hello(world);
  assert.equal(world.state.tick, tick + 10 * TICKS_PER_DAY);
  const { world: other, clock: later, open: again } = watchedAndGone(t);
  assert.ok(other);
  later.now += 30 * DAY;
  const next = again();
  hello(next);
  assert.deepEqual([next.standing().season, next.standing().day], [2, 0]);
});

test("Q120: the server went away with AI Firms at work and nobody in the city: they went home then", (t) => {
  const d = disk(t), world = d.open();
  hello(world);
  while (inCity(world).length < 2) run(world, d.clock, 1);
  world.save();
  const { tick } = world.state;
  d.clock.now += 2 * DAY;
  const after = d.open();
  assert.notEqual(after.sleepingSince, null);
  assert.deepEqual(inCity(after), []);
  hello(after);
  assert.equal(after.state.tick, tick + 2 * TICKS_PER_DAY);
});

test("Q120: falling asleep and waking are in the log, so a replay goes the same way", (t) => {
  const { world, clock } = watchedAndGone(t, { saves: null });
  clock.now += DAY;
  hello(world);
  run(world, clock, 50);
  assert.equal(world.commandLog.filter((c) => c.type === CMD_FALL_ASLEEP).length, 1);
  let replay = world.base;
  for (const command of world.commandLog) {
    if (command.type === CMD_ADVANCE_TICK) replay = stepAiFirms(replay, RULES, apply).state;
    replay = apply(replay, command);
  }
  assert.equal(hashState(replay), world.stateHash());
});

test("Q120: what he ordered before he went is played before the city sleeps", (t) => {
  const { clock, open } = disk(t), world = open(), he = hello(world);
  run(world, clock, 5);
  const zone = world.dropZones()[0];
  world.submit({ type: CMD_DROP_IN, firmId: he.firmId, cellX: zone.cellX, cellY: zone.cellY });
  world.unseat(he.firmId, he.send);
  assert.equal(world.sleepingSince, null);
  run(world, clock, 1);
  assert.equal(world.state.firms[he.firmId].state, 1, "he landed, so the city stays awake for him");
  assert.equal(world.sleepingSince, null);

  const other = disk(t), city = other.open(), she = hello(city);
  run(city, other.clock, 5);
  city.submit({ type: CMD_MOVE, agentId: 0, cellX: 5, cellY: 5 });
  city.unseat(she.firmId, she.send);
  run(city, other.clock, 1);
  assert.notEqual(city.sleepingSince, null, "nothing came of it, so it sleeps now");
});
