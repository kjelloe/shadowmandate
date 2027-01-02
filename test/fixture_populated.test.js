// test/fixture_populated.test.js — the paired-hash rule, on a world that has
// something in it.
//
// WHY THIS EXISTS. `fixture.test.js` builds its world with
// `createInitialState({seed, size})` — no ruleset, no city. That world has no
// sites, no buildings, no districts and an empty contract pool, and because
// hashing is deliberately hash-inert for empty collections (an empty list
// writes no bytes, so fixtures do not churn as the game grows), NONE of the
// contract/site/building code in `engine/snapshot.js` or its deliberate twin in
// `test/fixture_hash.js` was ever executed by the paired-hash test.
//
// So the project's strongest guarantee had a hole exactly where it mattered:
// add a field to one hasher's contract writer and forget the other, and every
// test stayed green. This file runs the same comparison against a fully
// populated world, so the twins are compared where they actually differ.
//
// It pins no hashes on purpose. Pinned eras are for catching intended-vs-
// unintended behaviour drift; the risks here — the twins splitting, and the
// world not replaying identically — are both provable from the run itself, so
// this file costs nothing to keep green when balance numbers change.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createInitialState } from "../engine/state.js";
import { apply } from "../engine/reducer.js";
import { CMD_ADVANCE_TICK } from "../engine/commands.js";
import { hashState } from "../engine/snapshot.js";
import { hashStateLocal } from "./fixture_hash.js";
import { generateCity } from "../engine/citygen.js";
import { refillPool, rebuildOffers } from "../engine/contracts.js";
import { spawnAiFirms, stepAiFirms } from "../engine/ai_firms.js";
import { raiseAlarm, ALARM_LOCKDOWN } from "../engine/security.js";
import { grantCredential } from "../engine/access.js";
import { enterArea } from "../engine/areas.js";
import { dropIn } from "../engine/hq.js";
import { newRun } from "../engine/jobs.js";
import { findDropZones } from "../engine/citygen.js";
import { RULES } from "./helpers.js";

const SEED = 20260805;
const SIZE = 64;

function populatedWorld() {
  const city = generateCity(SEED, SIZE, RULES.citygen);
  const s = createInitialState({ seed: SEED, size: SIZE, rules: RULES, city });
  spawnAiFirms(s, RULES, 3, { swap: false });
  refillPool(s, RULES.contracts, RULES.detection);
  rebuildOffers(s, RULES.contracts, RULES.detection);
  // A live alarm (M8/S16). Alarms are hash-inert while empty by design, which
  // means the twins' alarm writers are only ever compared on a world that has
  // one — the same hole this file was written to close for contracts, which
  // reappeared the moment a new collection was added. Populate every
  // hash-inert collection here, or the guarantee quietly rots again.
  raiseAlarm(s, s.sites[0], RULES.security.alarm, ALARM_LOCKDOWN, "fixture");
  grantCredential(s, 0, 2, "fixture");
  // An HQ. Discovered missing in playtest 4's slice B: hqs had been a
  // populated-fixture blind spot since M3 — a field added to one twin's hq
  // writer alone left the ENTIRE suite green, because no compared world ever
  // contained one.
  // Somebody standing in a beam (D74). `beam.inside` is written by
  // `applySecurity` at runtime, but the point here is that the twins' writers
  // see a NON-EMPTY array, so it is set directly — the same way the alarm above
  // is raised directly rather than by staging a burn.
  if (s.beams.length > 0) s.beams[0].inside = [0];
  const zone = findDropZones(s, RULES.citygen)[0];
  const err = dropIn(s, 0, zone.cellX, zone.cellY, RULES.hq, RULES.agents);
  if (err) throw new Error(`fixture drop-in failed: ${err}`);
  // A mission area with an occupant (S17). Areas are hash-inert while empty
  // like every lazy collection, so without one the twins' area writers —
  // guards, terminals, alarm fields, and the agent's area coordinates — are
  // never compared at all.
  const insider = s.agents.find((a) => a.firmId === 0 && a.state !== 0);
  insider.x = s.sites[0].cellX * 256 + 128;
  insider.y = s.sites[0].cellY * 256 + 128;
  // S04: a cadence still running, so the twins' writers see a non-default value.
  insider.itemReadyTick = 999;
  // WH-1: the hand. Three different values, so a twin that swapped two of them
  // would still be caught.
  insider.drawn = 3; insider.standUntil = 997; insider.retreatUntil = 998;
  insider.handsOn = 5; insider.handsTicks = 6; insider.caughtId = 7;
  s.firms[0].leadId = 8;
  s.firms[0].upgrades = ["jammer", "sneak"];
  s.firms[0].graceTicks = 77;
  // FX-1: what an AI Firm keeps away from, and how long a post is contested and a man was taken.
  s.firms[0].staysAway = [{ siteId: 3, contractId: -1, untilTick: 9000 }, { siteId: -1, contractId: 4, untilTick: 9100 }];
  Object.assign(s.contractPool[0], { breachTicks: 12, timesTaken: 1 });
  Object.assign(s.contractPool[1], { contested: 1, acceptedBy: 1, stage: 1, runs: [{ ...newRun(s.contractPool[1], 1), breachTicks: 13, timesTaken: 2 }] });
  s.firms[0].fightUntil = 88;
  s.firms[0].shieldUntil = 99;
  // Q106: a name before anybody plays the Firm.
  s.firms[9].nameId = 11;
  const areaErr = enterArea(s, insider, RULES.areas);
  if (areaErr) throw new Error(`fixture enterArea failed: ${areaErr}`);
  // IN-8: guests, whatever kind of place it is. Different values, so that no two fields can change places unseen.
  Object.assign(s.areas[0], { guestsDue: 21, guestsUntil: 22, nextGuestAt: 27, guests: [{ id: 23, x: 4, y: 5, facing: 2, cool: 24, toX: 6, toY: 7, restUntil: 25, runs: 1, stunnedUntil: 26 }] });
  return s;
}

test("the populated world actually populates — otherwise this file proves nothing", () => {
  const s = populatedWorld();
  // The lesson from M2: a test that passes because both sides are empty is a
  // test that proves nothing. Assert the fixture has teeth before using it.
  assert.ok(s.contractPool.length > 0, "no contracts — the hash comparison below would be vacuous");
  assert.ok(s.sites.length > 0, "no sites");
  assert.ok(s.buildings.length > 0, "no buildings");
  assert.ok(s.districts.length > 0, "no districts");
  assert.ok(s.agents.length > 0, "no agents");
  assert.ok(s.cameras.length > 0, "no cameras — the twins' camera writers go uncompared");
  assert.ok(s.beams.length > 0, "no beams — the twins' beam writers go uncompared");
  assert.ok(s.junctions.length > 0, "no junctions — the twins' junction writers go uncompared");
  assert.ok(s.credentials.length > 0, "no credentials — the twins' credential writers go uncompared");
  assert.ok(s.alarms.length > 0,
    "no alarms — the twins' alarm writers would never be compared, which is "
    + "exactly the hole this file exists to close");
  assert.ok(s.hqs.length > 0,
    "no HQs — the twins' hq writers go uncompared (this was a real blind spot from M3 to playtest 4)");
  assert.ok(s.civilians.length > 0,
    "no civilians — the twins' crowd writers go uncompared");
  assert.ok(s.areas.length > 0 && s.areas[0].guards.length > 0
    && s.areas[0].terminals.length > 0,
    "no populated mission area — the twins' area writers go uncompared");
  assert.ok(s.areas[0].guests.length > 0 && s.areas[0].guestsDue > 0, "no guest — the twins' guest writers go uncompared");
  assert.ok(s.agents.some((a) => a.itemReadyTick > 0),
    "no agent is between item uses — the cadence field goes uncompared at its default");
  assert.ok(s.agents.some((a) => a.drawn > 0 && a.standUntil > 0 && a.retreatUntil > 0),
    "nobody has a weapon in the hand — the WH-1 fields go uncompared at their defaults");
  assert.ok(s.agents.some((a) => a.handsOn > 0 && a.handsTicks > 0 && a.caughtId > 0) && s.firms.some((f) => f.leadId > 0 && f.upgrades.length > 1),
    "nobody has his hands on anybody, or no Firm has an upgrade — the era-14 fields go uncompared at their defaults");
  assert.ok(s.streetAttacks > 0 && s.firms.some((f) => f.protectedUntil > 0 && f.shieldUntil > 0 && f.graceTicks > 0 && f.fightUntil > 0),
    "no Firm is shielded or fighting — protectedUntil, shieldUntil, graceTicks and fightUntil go uncompared at their defaults");
  assert.ok(s.firms.some((f) => f.nameId >= 0 && f.state === 0 && !f.isAi),
    "no named Firm that nobody plays — its writer goes uncompared");
  const marked = (r) => r.breachTicks > 0 && r.timesTaken > 0;
  assert.ok(s.firms.some((f) => f.staysAway.length > 1) && s.contractPool.some(marked) && s.contractPool.some((c) => c.runs.some(marked)),
    "no Firm keeps away from anything, or no post is contested — the era-15 fields go uncompared at their defaults");
  assert.ok(s.agents.some((a) => a.insideAreaId >= 0),
    "no agent inside an area — the area coordinate fields go uncompared at their defaults");
  // D74, and the FOURTH time this exact hole has opened: a beam's occupant list
  // is hash-inert while empty, so both twins' `inside` writers ran only over
  // empty arrays. Deleting the writer from snapshot.js left the whole suite
  // green — verified, not assumed, before adding this.
  assert.ok(s.beams.some((b) => (b.inside ?? []).length > 0),
    "no beam has an occupant — the twins' beam-occupant writers go uncompared, "
    + "which is precisely the hole this file exists to close");
});

test("the paired hash functions agree on a world containing contracts and city", () => {
  let s = populatedWorld();
  assert.equal(hashState(s), hashStateLocal(s),
    "snapshot.js and fixture_hash.js disagree on a POPULATED state — the twins have split");
  for (let i = 0; i < 40; i++) {
    const ai = stepAiFirms(s, RULES, apply);
    s = ai.state;
    s = apply(s, { type: CMD_ADVANCE_TICK });
    assert.equal(hashState(s), hashStateLocal(s), `paired hash split at tick ${i}`);
  }
});

test("a populated world replays byte-identically", () => {
  const run = () => {
    let s = populatedWorld();
    const hashes = [];
    for (let i = 0; i < 40; i++) {
      const ai = stepAiFirms(s, RULES, apply);
      s = ai.state;
      s = apply(s, { type: CMD_ADVANCE_TICK });
      hashes.push(hashState(s));
    }
    return hashes;
  };
  assert.deepEqual(run(), run(),
    "the populated world is not deterministic — contract generation or AI is reading something outside the seeded stream");
});

test("contract rewards reach the hash, so the economy is covered at all", () => {
  // Direct proof that the hole is closed: perturb a reward and the hash must
  // move. If it does not, the contract writer is not reached and this whole
  // file is decoration.
  const a = populatedWorld();
  const before = hashState(a);
  a.contractPool[0].reward = (a.contractPool[0].reward + 1) | 0;
  assert.notEqual(hashState(a), before, "a contract reward change did not move the hash");
  assert.equal(hashState(a), hashStateLocal(a), "twins disagree after the perturbation");
});
