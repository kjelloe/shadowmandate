// test/defend.test.js — the Defend contract (S16, M8 slice 8j, D49a).
//
// The sixth type and the one INBOUND job. Every other contract is "go
// somewhere, do something, come home"; this one is "be somewhere while
// something comes to you". The texture inverts, and these tests are mostly
// about that inversion holding:
//
//   - being SEEN is not failure (the only contract with no stealth clause);
//   - leaving IS failure, immediately;
//   - a rival arriving PAUSES the hold rather than losing it.

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { CMD_ABANDON_CONTRACT, CMD_ADVANCE_TICK } from "../engine/commands.js";
import {
  KIND_DEFEND, KIND_NAMES, KIND_COUNT, STAGE_WORK, STAGE_TRAVEL,
  STAGE_DONE, STAGE_FAILED, stepContracts, stageTargetTicks,
  refillPool,
} from "../engine/contracts.js";
import { stepAiFirms, workTicksFor } from "../engine/ai_firms.js";
import { createHq } from "../engine/hq.js";
import { TARGET_HQ, TARGET_SITE, scheduleRaid } from "../engine/raids.js";
import { seedSfc32 } from "../shared/prng.js";
import { makeWorld, placeAgent, reachableDestination, RULES } from "./helpers.js";

const SPEC = RULES.contracts.types.defend;

// An agent standing on a site with an accepted Defend contract.
function onPost({ seen = false } = {}) {
  const s = makeWorld();
  const site = s.sites[0];
  const agent = placeAgent(s, { cellX: site.cellX, cellY: site.cellY });
  agent.detection = seen ? 2 : 0;
  const contract = {
    id: 900, kind: KIND_DEFEND, tier: SPEC.tier, districtId: site.districtId,
    siteId: site.id, siteIdB: -1, reward: SPEC.reward, expiresTick: 0,
    reservedBy: 0, acceptedBy: 0, stage: STAGE_WORK, stageTicks: 0,
    graceTicks: 0, burnsTaken: 0, legsDone: 0,
    contested: 0, runs: [], contestedBy: [],
  };
  s.contractPool.push(contract);
  agent.contractIds.push(contract.id);
  return { s, site, agent, contract };
}

const run = (s, n) => { for (let i = 0; i < n; i++) stepContracts(s, RULES.contracts, RULES.detection); };

// ── It exists ──────────────────────────────────────────────────────────────

test("Defend is a real sixth type, wired end to end", () => {
  assert.equal(KIND_COUNT, 6);
  assert.equal(KIND_NAMES[KIND_DEFEND], "defend");
  assert.ok(RULES.contracts.types.defend, "no tuning for the defend type");
  assert.ok(SPEC.holdTicks > 0, "a defence with no hold is not a contract");
});

// ── The inversion ──────────────────────────────────────────────────────────

test("BEING SEEN IS NOT FAILURE — the point of the whole type", () => {
  // Every other contract either resets or fails when you are spotted. Here you
  // are supposed to be there, and this is the only contract with no stealth
  // clause at all.
  const { s, contract } = onPost({ seen: true });
  run(s, 50);
  assert.equal(contract.stage, STAGE_WORK, "a burned defender lost the contract");
  assert.ok(contract.stageTicks > 0, "the hold did not advance while the agent was seen");
});

test("leaving the post fails it immediately", () => {
  // Everything else forgives a wander by resetting a timer. Here the thing you
  // were guarding is behind you the moment you step away.
  const { s, agent, contract } = onPost();
  run(s, 10);
  assert.equal(contract.stage, STAGE_WORK);
  agent.x += 256 * 8; agent.y += 256 * 8;
  run(s, 1);
  assert.equal(contract.stage, STAGE_FAILED, "an abandoned post did not fail");
  assert.ok(s.events.some((e) => e.type === "contractFailed" || e.reason === "post_abandoned"));
});

test("holding to the end completes it", () => {
  const { s, contract } = onPost();
  run(s, SPEC.holdTicks + 2);
  assert.equal(contract.stage, STAGE_DONE, "a full hold did not complete");
});

// ── Contested ──────────────────────────────────────────────────────────────

test("a rival on the site PAUSES the hold rather than losing it", () => {
  // A reset would mean any rival wandering past costs the whole hold, which
  // makes the contract a coin-flip rather than a job.
  const { s, site, contract } = onPost();
  run(s, 20);
  const held = contract.stageTicks;
  assert.ok(held > 0);

  placeAgent(s, { agentId: 4, firmId: 1, cellX: site.cellX + 1, cellY: site.cellY });
  run(s, 30);
  assert.equal(contract.stageTicks, held, "the hold advanced while a rival stood on the site");
  assert.equal(contract.stage, STAGE_WORK, "a rival arriving lost the contract outright");
  assert.ok(s.events.some((e) => e.type === "defenceBreached"), "the breach was silent");
});

test("the hold resumes when the rival leaves", () => {
  const { s, site, contract } = onPost();
  const rival = placeAgent(s, { agentId: 4, firmId: 1, cellX: site.cellX, cellY: site.cellY });
  run(s, 20);
  const paused = contract.stageTicks;
  rival.x += 256 * 20; rival.y += 256 * 20;
  run(s, 20);
  assert.ok(contract.stageTicks > paused, "the hold never restarted after the rival left");
});

test("a rival far away is not a breach", () => {
  const { s, site, contract } = onPost();
  placeAgent(s, { agentId: 4, firmId: 1,
    cellX: site.cellX + SPEC.breachRadius + 4, cellY: site.cellY });
  run(s, 25);
  assert.ok(contract.stageTicks >= 20, "a distant rival paused the hold");
});

test("your OWN Firm standing there is never a breach", () => {
  const { s, site, contract } = onPost();
  placeAgent(s, { agentId: 5, firmId: 0, cellX: site.cellX, cellY: site.cellY });
  run(s, 25);
  assert.ok(contract.stageTicks >= 20, "a team-mate counted as an intruder");
});

// ── The scorer must see it ─────────────────────────────────────────────────

test("the AI scorer prices Defend's long hold", () => {
  // 1800 stationary ticks is the entire cost of this contract. A scorer blind
  // to it prices the job as free — exactly the blindness that made surveillance
  // look cheap before the effort pass.
  assert.equal(workTicksFor(SPEC), SPEC.holdTicks * (SPEC.passes ?? 1));
  assert.ok(workTicksFor(SPEC) >= 1000, "defend reads as cheap work to the AI");
});

test("the HUD can draw a progress bar for it", () => {
  const { contract } = onPost();
  assert.equal(stageTargetTicks(contract, RULES.contracts), SPEC.holdTicks,
    "the view cannot tell the client how long the defence is — the bar would be blank");
});

test("the pool actually rolls Defend contracts", () => {
  // A type the generator never produces is dead content, whatever the
  // constants say — and KIND_COUNT is the one place that decides it.
  let pool = 0, defend = 0;
  for (const seed of [4711, 90210, 1548, 1000]) {
    const s = makeWorld({ seed });
    refillPool(s, RULES.contracts, RULES.detection);
    pool += s.contractPool.length;
    defend += s.contractPool.filter((c) => c.kind === KIND_DEFEND).length;
  }
  assert.ok(defend > 0, "the pool never generates a Defend contract");
  assert.ok(defend / pool > 0.08, `only ${((defend / pool) * 100).toFixed(1)}% defend — barely exists`);
});

// ── Somebody comes (D49a, D82, era 12) ─────────────────────────────────────
// By way of the world tick. Handed the event directly the scheduler always worked; in the
// tick it was asked before the job sent it.

const RAIDS = RULES.security.raids, ATTACKERS = [3, 7, 11];

// Firm 5 is one tick from digging in at a site; three AI Firms are at their tents.
function diggingIn(kind = KIND_DEFEND) {
  const { s, site, agent, contract } = onPost();
  s.patrols = []; s.cameras = []; s.beams = []; s.civilians = [];
  s.firms[0].state = 0;
  s.tick = 7;                                      // no heartbeat of the raids on HQs
  Object.assign(agent, { firmId: 5 });
  s.firms[5].state = 1;
  Object.assign(contract, { kind, acceptedBy: 5, reservedBy: 5, stage: STAGE_TRAVEL });
  ATTACKERS.forEach((firmId, i) => {
    const at = reachableDestination(s, { x: site.cellX, y: site.cellY }, 14 + 2 * i);
    placeAgent(s, { agentId: 20 + i, firmId, cellX: at.x, cellY: at.y });
    s.firms[firmId].isAi = 1;
    s.hqs.push(createHq(s.nextHqId++, firmId, at.x, at.y));
  });
  return { s, site, id: contract.id };
}
const tick = (s) => apply(s, { type: CMD_ADVANCE_TICK });
const assaults = (s) => s.raids.map((r) => [r.targetFirmId, r.targetKind, r.targetSiteId]);

test("D82: whoever digs in to hold a site is attacked there, and warned", () => {
  const { s, site } = diggingIn(), after = tick(s);
  assert.deepEqual(assaults(after), [[5, TARGET_SITE, site.id]]);
  assert.deepEqual(after.events.filter((e) => e.type === "raidIncoming").map((e) => [e.firmId, e.dispatchTick]), [[5, after.tick + RAIDS.warningTicks]]);
  assert.equal(tick(after).raids.length, 1, "one attack for one defence");
});

test("D82: any AI Firm in the city may be the one that comes", () => {
  const { s } = diggingIn(), sent = {};
  for (let seed = 1; seed <= 120; seed++) {
    s.rng = seedSfc32(seed);
    const { byFirmId } = tick(s).raids[0];
    sent[byFirmId] = (sent[byFirmId] ?? 0) + 1;
  }
  for (const id of ATTACKERS) assert.ok(sent[id] > 20 && sent[id] < 65, JSON.stringify(sent));
});

test("D82: a Firm that is shielded (D31, a restart) is not attacked at its post either, and other jobs draw nobody", () => {
  for (const shield of [{ graceTicks: 50 }, { shieldUntil: 500 }]) {
    const { s } = diggingIn();
    Object.assign(s.firms[5], shield);
    assert.deepEqual(assaults(tick(s)), []);
  }
  const { s } = diggingIn();
  s.rules = { ...RULES, security: { ...RULES.security, raids: { ...RAIDS, enabled: 0 } } };
  assert.deepEqual(assaults(tick(s)), [], "raids are switched off in the data");
  for (let kind = 0; kind < KIND_COUNT; kind++) {
    if (kind !== KIND_DEFEND) assert.deepEqual(assaults(tick(diggingIn(kind).s)), [], KIND_NAMES[kind]);
  }
});

test("D82: a Firm that is being raided at home is not attacked at its post as well", () => {
  const { s } = diggingIn();
  scheduleRaid(s, 5, 3, RAIDS);
  assert.deepEqual(tick(s).raids.map((r) => [r.targetFirmId, r.byFirmId, r.targetKind]), [[5, 3, TARGET_HQ]]);
});

test("D82: an assault goes on for as long as he holds that post, and no longer", () => {
  const holding = { stage: STAGE_WORK, stageTicks: 5 };
  for (const [what, change, left] of [
    ["he holds it", () => holding, 1],
    ["he is still on his way", () => ({ stage: STAGE_TRAVEL }), 0],
    ["he works on another kind of job there", () => ({ ...holding, kind: 1 }), 0],
    ["he holds another post", (s) => ({ ...holding, siteId: s.sites[1].id }), 0],
  ]) {
    const { s, site, id } = diggingIn(), job = s.contractPool.find((c) => c.id === id);
    scheduleRaid(s, 5, 3, RAIDS, { targetKind: TARGET_SITE, targetSiteId: site.id });
    Object.assign(job, change(s));
    const at = job.stage === STAGE_TRAVEL ? { cellX: 2, cellY: 2 } : s.sites.find((x) => x.id === job.siteId);
    placeAgent(s, { agentId: 0, firmId: 5, cellX: at.cellX, cellY: at.cellY });
    assert.equal(tick(s).raids.length, left, what);
  }
});

test("D82: the attacker arrives and the hold stands still; when the defence is over he goes his way", () => {
  let { s, id } = diggingIn();
  s.contractPool = s.contractPool.filter((c) => c.id === id);
  s.rules = { ...RULES, contracts: { ...RULES.contracts, poolPerSlot: 0 } };    // no other work
  const events = [], job = () => s.contractPool.find((c) => c.id === id);
  const play = (until, most) => {
    for (let i = 0; i < most && !until(); i++) {
      const ai = stepAiFirms(s, s.rules, apply);
      s = tick(ai.state);
      s.standoffs = [];                            // who wins the talk is S08's business
      events.push(...ai.events, ...s.events);
    }
  };
  play(() => events.some((e) => e.type === "defenceBreached"), RAIDS.warningTicks + 1500);
  assert.ok(events.some((e) => e.type === "raidDispatched"));
  assert.ok(events.some((e) => e.type === "defenceBreached"), "nobody came");
  const held = job().stageTicks;
  play(() => false, 60);
  assert.equal(job().stageTicks, held);

  s = apply(s, { type: CMD_ABANDON_CONTRACT, agentId: 0, contractId: id });
  s = tick(s);
  assert.deepEqual(s.raids, [], "he goes on attacking a post that nobody holds");
  assert.deepEqual(s.events.filter((e) => e.type === "raidEnded").map((e) => [e.firmId, e.targetKind]), [[5, TARGET_SITE]]);
});
