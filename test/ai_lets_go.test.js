// test/ai_lets_go.test.js — era 15, FX-1 (S07): what an AI Firm does so as not to stand in one place
// or walk one road for ever. Each rule with its second time, and each wait with its end.

import { test } from "node:test";
import assert from "node:assert/strict";
import { World } from "../server/world.js";
import { aiDecide } from "../engine/ai_firms.js";
import { CMD_ABANDON_CONTRACT, CMD_EXIT_AREA, CMD_MOVE, CMD_SURRENDER } from "../engine/commands.js";
import { AGENT_ABSENT, AGENT_ACTIVE, AGENT_DOWNED, AGENT_HELD, DET_BURNED } from "../engine/state.js";
import { grantCredential } from "../engine/access.js";
import { createHq } from "../engine/hq.js";
import { captureAgent, downAgent } from "../engine/combat.js";
import { areaFor, CARRY_AREA_ASSET } from "../engine/areas.js";
import { KIND_COURIER, KIND_DEFEND, KIND_EXTRACTION, KIND_SABOTAGE, KIND_SURVEILLANCE, STAGE_OFFERED, STAGE_RETURN, STAGE_TRAVEL, STAGE_WORK } from "../engine/contracts.js";
import { agentCell, districtAt } from "../engine/detection.js";
import { RULES, SEATS, makeWorld, placeAgent, quietCell, reachableDestination } from "./helpers.js";

const { patience: PATIENCE, surrender: SURRENDER } = RULES.ai_firms;
const start = quietCell(makeWorld()), other = reachableDestination(makeWorld(), start, 12);

// AI Firm 0 with one man at its HQ, a full tent, and one job in the whole city.
function city(more = {}) {
  const world = new World({ id: "w", seed: 4711, size: 64, rules: RULES, ledger: null, now: () => 1_000_000, ...SEATS(1) });
  world.start = () => {};
  const s = world.state;
  Object.assign(s, { patrols: [], cameras: [], beams: [], civilians: [], contractPool: [], offers: [] });
  s.rules = { ...RULES, contracts: { ...RULES.contracts, poolPerSlot: 0 } };
  s.sites[0] = { ...s.sites[0], cellX: other.x, cellY: other.y, securityTier: 0 };
  s.sites[1] = { ...s.sites[1], cellX: start.x, cellY: start.y, securityTier: 0 };
  placeAgent(s, { agentId: 0, firmId: 0, cellX: start.x, cellY: start.y });
  const hq = createHq(s.nextHqId++, 0, start.x, start.y);
  hq.cacheResources = 500;
  s.hqs.push(hq);
  Object.assign(s.firms[0], { hqId: hq.id, tierUnlocked: 3 });
  s.contractPool.push({ id: s.nextContractId++, kind: KIND_COURIER, tier: 1, districtId: 0, siteId: 0, siteIdB: 1, reward: 100, expiresTick: 0,
    reservedBy: -1, acceptedBy: -1, stage: STAGE_OFFERED, stageTicks: 0, graceTicks: 0, burnsTaken: 0, legsDone: 0, breachTicks: 0, timesTaken: 0,
    contested: 0, runs: [], contestedBy: [], ...more });
  const job = () => world.state.contractPool[0];
  const until = (done, max = 400) => { const events = []; for (let i = 0; i < max && !done(events); i++) events.push(...world.tick()); assert.ok(done(events), "it never came to that"); return events; };
  const take = () => { downAgent(world.state, world.state.agents[0], RULES.detection); captureAgent(world.state, world.state.agents[0], -1, RULES.detection, RULES.agents, "patrol"); };
  return { world, job, until, take, man: () => world.state.agents[0] };
}
const has = (type, more = {}) => (events) => events.some((e) => e.type === type && Object.entries(more).every(([k, v]) => e[k] === v));
// One job in the city, and nobody goes home for want of another: for tests of how long he leaves it alone.
const staysInTown = (world) => { world.rules = { ...world.rules, ai_firms: { ...world.rules.ai_firms, patience: { ...PATIENCE, boardOneIn: 1e9 } } }; };
const decide = (world) => aiDecide(world.state, 0, world.state.rules).command;

test("taken twice on one job it gives that job up with the second bail, and not with the first", () => {
  const { until, take, job, world, man } = city();
  until(has("contractAccepted"));
  for (const time of [1, 2]) {
    take();
    const events = until(has("bailPaid"));
    assert.equal(events.filter((e) => e.type === "bailPaid").length, 1);
    assert.equal(job().timesTaken, time);
    const after = [];
    for (let i = 0; i < 40; i++) after.push(...world.tick());
    assert.equal(has("contractAbandoned")(after), time === 2);
  }
  assert.equal(man().state, AGENT_ACTIVE);
  assert.deepEqual([job().stage, job().timesTaken, job().acceptedBy], [STAGE_OFFERED, 0, -1], "it lies on a board for anybody");
});

test("it does not take that job again at once, and takes it again when the time is up", () => {
  const { until, take, world } = city();
  staysInTown(world);
  until(has("contractAccepted"));
  for (let i = 0; i < 2; i++) { take(); until(has("bailPaid")); }
  until(has("contractAbandoned"));
  const at = world.state.tick;
  const again = until(has("contractAccepted"), PATIENCE.jobTicks + 50);
  assert.ok(again.length > 0 && world.state.tick - at >= PATIENCE.jobTicks, `after ${world.state.tick - at}`);
});

test("Q164: after a deadlock it takes no job at that site for a while, and then it does", () => {
  const { until, job, world } = city({ kind: KIND_DEFEND, siteId: 0, siteIdB: -1, stage: STAGE_WORK, acceptedBy: 0, reservedBy: 0 });
  staysInTown(world);
  Object.assign(placeAgent(world.state, { agentId: 0, firmId: 0, cellX: other.x, cellY: other.y }), { contractIds: [job().id] });
  placeAgent(world.state, { agentId: 1, firmId: 7, cellX: other.x, cellY: other.y });
  world.state.agents[1].detection = 0;
  until(has("contractFailed", { reason: "deadlock" }), RULES.contracts.types.defend.deadlockTicks + 5);
  world.state.agents[1].state = AGENT_ABSENT;
  world.state.contractPool.push({ ...city().job(), id: world.state.nextContractId++ });
  const at = world.state.tick;
  until(has("contractAccepted"), PATIENCE.siteTicks + 50);
  assert.ok(world.state.tick - at >= PATIENCE.siteTicks - 20, `after ${world.state.tick - at}`);
});

test("a person's Firm keeps away from nothing: he takes what he likes", () => {
  const { world, job } = city({ stage: STAGE_TRAVEL, acceptedBy: 4, reservedBy: 4, timesTaken: 5 });
  placeAgent(world.state, { agentId: 3, firmId: 4, cellX: start.x, cellY: start.y }).contractIds.push(job().id);
  world.run({ type: CMD_ABANDON_CONTRACT, agentId: 3, contractId: job().id });
  assert.ok(has("contractAbandoned")(world.state.events));
  assert.deepEqual(world.state.firms[4].staysAway, []);
});

test("its burns count on the way back too: in a locked-down district it lets the goods go", () => {
  for (const [burnsTaken, heat, letsGo] of [[4, 5, true], [3, 5, false], [4, 0, false]]) {
    const { world, job, man } = city({ stage: STAGE_RETURN, acceptedBy: 0, reservedBy: 0, burnsTaken });
    Object.assign(man(), { contractIds: [job().id], carryKind: 1, carryRef: job().id, detection: DET_BURNED });
    placeAgent(world.state, { agentId: 0, firmId: 0, cellX: other.x, cellY: other.y });
    man().detection = DET_BURNED;
    world.state.districts[districtAt(world.state, other.x, other.y)].heat = heat;
    assert.equal(decide(world)?.type === CMD_ABANDON_CONTRACT, letsGo, `${burnsTaken} burns at heat ${heat}`);
  }
});

test("what it gave up burned it does not take again at once either", () => {
  const { world, job, man } = city({ stage: STAGE_TRAVEL, acceptedBy: 0, reservedBy: 0, burnsTaken: 4 });
  Object.assign(man(), { contractIds: [job().id], detection: DET_BURNED });
  world.state.districts[districtAt(world.state, start.x, start.y)].heat = 5;
  const events = [];
  for (let i = 0; i < 1500; i++) {
    events.push(...world.tick());
    if (!has("contractAbandoned")(events)) continue;
    for (const d of world.state.districts) d.heat = 0;
    man().detection = 0;
  }
  assert.ok(has("contractAbandoned")(events));
  assert.ok(!has("contractAccepted")(events));
});

test("Q165: the one who fights does not go for a man whose Firm is shielded, and does when it is over", () => {
  const walks = (shield) => {
    const { world } = city(), s = world.state, at = reachableDestination(s, start, 2);
    s.contractPool = [];
    s.firms[0].aiPersonality = RULES.ai_firms.personalities.findIndex((p) => p.standoffPolicy === "engage");
    Object.assign(placeAgent(s, { agentId: 1, firmId: 7, cellX: at.x, cellY: at.y }), { state: AGENT_DOWNED, condition: 0 });
    s.firms[7][shield] = s.tick + 100;
    const goes = () => aiDecide(s, 0, s.rules).telemetry.some((t) => /^capture_/.test(t.reason));
    const before = goes();
    s.tick += 100;
    return [before, goes()];
  };
  for (const shield of ["protectedUntil", "shieldUntil"]) assert.deepEqual(walks(shield), [false, true], shield);
});

test("in the wrong compound it turns round and comes out", () => {
  const { world, job, man } = city({ kind: KIND_SURVEILLANCE, siteId: 0, siteIdB: -1, stage: STAGE_WORK, acceptedBy: 0, reservedBy: 0 });
  const wrong = areaFor(world.state, 1, RULES.areas);
  wrong.guards = [];
  Object.assign(man(), { contractIds: [job().id], insideAreaId: wrong.id, areaCol: 12, areaRow: 9 });
  assert.equal(decide(world)?.type, CMD_MOVE);
  for (let i = 0; i < 400 && man().insideAreaId >= 0; i++) world.tick();
  assert.equal(man().insideAreaId, -1, `${CMD_EXIT_AREA} never came`);
});

test("with the goods of an earlier job in his hands he does the next one: those go back, he brings home the right ones", () => {
  const { until, job, man, world } = city({ kind: KIND_EXTRACTION, siteId: 0, siteIdB: -1, stage: STAGE_TRAVEL, acceptedBy: 0, reservedBy: 0 });
  const [here, earlier] = [world.state.sites[0].id, world.state.sites[2].id];
  Object.assign(man(), { contractIds: [job().id], carryKind: CARRY_AREA_ASSET, carryRef: earlier });
  const events = until(has("contractCompleted"), 9000);
  assert.ok(events.filter((e) => e.type === "areaEntered").length <= 3, "in and out, with full hands");
  assert.equal(events.filter((e) => e.type === "carryDropped").length, 1);
  assert.equal(events.find((e) => e.type === "areaAssetTaken").siteId, here);
  assert.equal(man().carryKind, 0);
});

test("with the goods of THIS job in his hands he comes out and goes home with them", () => {
  const { until, job, man, world } = city({ kind: KIND_EXTRACTION, siteId: 0, siteIdB: -1, stage: STAGE_WORK, acceptedBy: 0, reservedBy: 0 });
  placeAgent(world.state, { agentId: 0, firmId: 0, cellX: other.x, cellY: other.y });
  Object.assign(man(), { contractIds: [job().id] });
  const events = until(has("contractCompleted"), 9000);
  assert.deepEqual(["areaEntered", "areaAssetTaken", "areaExited"].map((t) => events.filter((e) => e.type === t).length), [1, 1, 1]);
});

test("Q163, D68: an AI operative gives himself up as people do, at no fixed moment, and sometimes not", () => {
  const waited = [];
  for (let since = 0; since < 60; since++) {
    const { world, man } = city();
    world.state.rng.a = since;                              // dice of its own for every one of them
    downAgent(world.state, man(), RULES.detection);
    let ticks = 0, events = [];
    while (man().state === AGENT_DOWNED) { events = world.tick(); ticks++; }
    assert.equal(man().state, AGENT_HELD);
    waited.push([ticks, events.find((e) => e.type === "agentCaptured").why]);
  }
  const own = waited.filter(([, why]) => why === "surrendered").map(([ticks]) => ticks);
  assert.ok(own.length > 30 && own.length < 60, `${own.length} of 60 gave themselves up`);
  assert.ok(own.every((t) => t >= SURRENDER.minTicks), "never before a rival or a friend had a chance");
  assert.ok(new Set(own.map((t) => Math.trunc(t / 100))).size >= 6, "spread over the whole time");
  assert.ok(waited.filter(([, why]) => why === "found").every(([t]) => t === RULES.detection.arrest.downedTicks));
});

test("Q163: with somebody else of the Firm on his feet nobody gives himself up", () => {
  const { world, man } = city();
  placeAgent(world.state, { agentId: 1, firmId: 0, cellX: other.x, cellY: other.y });
  downAgent(world.state, man(), RULES.detection);
  for (let i = 0; i < 1199 && man().state === AGENT_DOWNED; i++) {
    const command = decide(world);
    assert.notEqual(command?.type, CMD_SURRENDER);
    world.tick();
  }
});

test("with an empty tent and a board that asks for passes he cannot pay he flies home after a while, and not at once", () => {
  const after = [];
  for (let dice = 0; dice < 12; dice++) {
    const { world, until } = city({ kind: KIND_EXTRACTION, siteId: 0, siteIdB: -1, reservedBy: 0 });
    placeAgent(world.state, { agentId: 0, firmId: 0, cellX: other.x, cellY: other.y });
    world.state.sites[0].securityTier = 1;
    world.state.hqs[0].cacheResources = 0;
    world.state.offers = [{ firmId: 0, contractIds: [world.state.contractPool[0].id], teaserId: -1 }];
    world.state.rng.a = dice;
    const from = world.state.tick, events = until(has("evacStarted"), 9000);
    assert.ok(!has("contractAccepted")(events) && !has("rejected")(events));
    after.push(world.state.tick - from);
  }
  assert.ok(new Set(after).size >= 10 && Math.max(...after) > 900, after.join());
});

test("with money for the pass, or with other work on the board, he stays", () => {
  for (const [tier, cache] of [[1, 500], [0, 0]]) {
    const { world, until } = city({ kind: KIND_EXTRACTION, siteId: 0, siteIdB: -1, reservedBy: 0 });
    world.state.sites[0].securityTier = tier;
    world.state.hqs[0].cacheResources = cache;
    world.state.offers = [{ firmId: 0, contractIds: [world.state.contractPool[0].id], teaserId: -1 }];
    assert.ok(!has("evacStarted")(until(has("contractAccepted"), 200)));
  }
});

test("with everything on his board set aside for a while he flies home too, pass or no pass, and does not stand and wait for it", () => {
  for (const tier of [0, 1]) {
    const { world, until } = city({ kind: KIND_EXTRACTION, siteId: 0, siteIdB: -1, reservedBy: 0 }), [job] = world.state.contractPool;
    world.state.sites[0].securityTier = tier;
    if (tier) grantCredential(world.state, 0, tier, "test");
    world.state.hqs[0].cacheResources = 0;
    world.state.firms[0].staysAway = [{ siteId: -1, contractId: job.id, untilTick: 1_000_000 }];
    world.state.offers = [{ firmId: 0, contractIds: [job.id], teaserId: -1 }];
    const events = until(has("evacStarted"), 9000);
    assert.ok(!has("contractAccepted")(events) && !has("rejected")(events));
  }
});

test("burned at the door of a site he has to watch, in sight of its camera, he goes away to cool and comes back", () => {
  const { world, job, man } = city({ kind: KIND_SURVEILLANCE, siteId: 0, siteIdB: -1, stage: STAGE_WORK, acceptedBy: 0, reservedBy: 0, burnsTaken: 2 }), s = world.state;
  Object.assign(placeAgent(s, { agentId: 0, firmId: 0, cellX: other.x, cellY: other.y }), { contractIds: [job().id], detection: DET_BURNED });
  s.cameras = [{ id: 0, siteId: 0, cellX: other.x, cellY: other.y, baseFacing: 0, span: 1, dwellTicks: 100, phase: 0, arc: 1, range: 8, disabledUntil: 0 }];
  let cooled = false, back = false, away = 0;
  for (let i = 0; i < 9000 && !back; i++) {
    world.tick();
    const cell = agentCell(man());
    if (Math.abs(cell.x - other.x) + Math.abs(cell.y - other.y) > 1) away++;
    cooled ||= man().detection !== DET_BURNED;
    back = cooled && man().insideAreaId >= 0 || job()?.stage === STAGE_OFFERED;
  }
  assert.ok(away > 0, "he stands there for ever");
  assert.ok(cooled && back, `cooled ${cooled}, went in or let the job go ${back}`);
});

test("burned again on the way to a site he has to watch he goes through with it, as with any job", () => {
  const { world, job, man } = city({ kind: KIND_SURVEILLANCE, siteId: 0, siteIdB: -1, stage: STAGE_WORK, acceptedBy: 0, reservedBy: 0, burnsTaken: 2 });
  Object.assign(man(), { contractIds: [job().id], detection: DET_BURNED });
  const order = decide(world);
  assert.deepEqual([order?.type, order?.cellX, order?.cellY], [CMD_MOVE, other.x, other.y]);
});

test("with nothing at all on his board he flies home after a while too, and with a job in hand he does not", () => {
  const { world, until } = city({ kind: KIND_EXTRACTION, siteId: 0, siteIdB: -1 });
  world.state.contractPool = [];
  const events = until(has("evacStarted"), 9000);
  assert.ok(!has("rejected")(events));
  const busy = city({ kind: KIND_DEFEND, siteId: 0, siteIdB: -1, stage: STAGE_WORK, acceptedBy: 0, reservedBy: 0 });
  Object.assign(placeAgent(busy.world.state, { agentId: 0, firmId: 0, cellX: other.x, cellY: other.y }), { contractIds: [busy.job().id] });
  const more = [];
  for (let i = 0; i < 1500; i++) more.push(...busy.world.tick());
  assert.ok(!has("evacStarted")(more));
  // One of which he does not know where to go on with it.
  const lost = city({ kind: KIND_COURIER, siteId: -1, siteIdB: -1, stage: STAGE_TRAVEL, acceptedBy: 0, reservedBy: 0 });
  lost.man().contractIds = [lost.job().id];
  for (let i = 0; i < 1500; i++) assert.ok(![11, CMD_MOVE].includes(aiDecide({ ...lost.world.state, tick: 1000 + i }, 0, lost.world.state.rules).command?.type));
});

test("a gap that does not come: after waitTicks at a site with a charge to plant he lets the job go, at no fixed moment, and takes it up again later", () => {
  const { world, job, man } = city({ kind: KIND_SABOTAGE, siteId: 0, siteIdB: -1, stage: STAGE_WORK, acceptedBy: 0, reservedBy: 0 }), s = world.state;
  Object.assign(placeAgent(s, { agentId: 0, firmId: 0, cellX: other.x, cellY: other.y }), { contractIds: [job().id] });
  const near = { id: 0, x: other.x + RULES.contracts.patrolWindow.radius, y: other.y, disruptedUntil: 0 };
  // How many of 2000 moments, each with the same wait behind him, are the one at which he goes.
  const goes = (waited, patrols) => [...Array(2000).keys()].filter((i) => {
    job().stageTicks = waited;
    return aiDecide({ ...s, tick: 1000 + i, patrols }, 0, s.rules).command?.type === CMD_ABANDON_CONTRACT;
  }).length;
  assert.equal(goes(PATIENCE.waitTicks, [near]), 0, "too soon");
  const n = goes(PATIENCE.waitTicks + 1, [near]);
  assert.ok(n > 2000 / PATIENCE.waitOneIn / 2 && n < 2000 / PATIENCE.waitOneIn * 2, `${n} of 2000`);
  assert.equal(goes(PATIENCE.waitTicks * 2, []), 0, "the way is clear and he plants");
  for (const other of [{ kind: KIND_COURIER }, { stage: STAGE_TRAVEL }]) {
    const was = { ...job() };
    Object.assign(job(), other);
    assert.equal(goes(PATIENCE.waitTicks * 2, [near]), 0, "nothing of his waits for a gap");
    Object.assign(job(), was);
  }
  for (const [waited, away] of [[PATIENCE.waitTicks + 1, 1], [100, 0]]) {
    const again = city({ kind: KIND_SABOTAGE, siteId: 0, siteIdB: -1, stage: STAGE_WORK, acceptedBy: 0, reservedBy: 0, stageTicks: waited });
    again.man().contractIds = [again.job().id];
    again.world.run({ type: CMD_ABANDON_CONTRACT, agentId: 0, contractId: again.job().id });
    assert.equal(again.world.state.firms[0].staysAway.length, away);
  }
});
