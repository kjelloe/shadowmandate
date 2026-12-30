// test/street_guard.test.js — who may be attacked in the street, and when
// (S04, D75/Q63, D76/Q86, D31).

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { apply, copyState } from "../engine/reducer.js";
import { hashState } from "../engine/snapshot.js";
import { hashStateLocal } from "./fixture_hash.js";
import { mirrorState } from "../engine/mirror.js";
import { buildView } from "../engine/view.js";
import { raidableFirms } from "../engine/raids.js";
import { redropAgent } from "../engine/hq.js";
import { enterArea } from "../engine/areas.js";
import { findDropZones, generateCity } from "../engine/citygen.js";
import { createInitialState } from "../engine/state.js";
import { spawnAiFirms, stepAiFirms } from "../engine/ai_firms.js";
import {
  CMD_ADVANCE_TICK, CMD_USE_ITEM, CMD_DRAW, CMD_HOLSTER, CMD_DROP_IN, CMD_STANDOFF_CHOICE,
  CMD_CAPTURE, CMD_TAKEDOWN, CMD_DISCONNECT, CMD_RECONNECT,
} from "../engine/commands.js";
import {
  AGENT_ACTIVE, AGENT_DOWNED, AGENT_HELD, DET_BURNED, DET_NOTICED, FIRM_DEPLOYED,
} from "../engine/state.js";
import { ITEM_SUPPRESSOR, ITEM_DISRUPTOR, ITEM_SIDEARM } from "../engine/combat.js";
import { CHOICE_ENGAGE, CHOICE_NEGOTIATE, CHOICE_WITHDRAW } from "../engine/standoff.js";
import { World } from "../server/world.js";
import { LedgerStore } from "../server/ledger.js";
import { streetAttacksSetting } from "../server/ruleset.js";
import { admitCommand } from "../server/admit.js";
import { DECIDES_NOW, makeWorld, placeAgent, centralDropZone, runTicks, tickCollecting, RULES, SEATS } from "./helpers.js";

const PROTECT = RULES.hq.landingProtectionTicks;
const SIDEARM = RULES.combat.items.sidearm;
const FULL = RULES.agents.conditionMax;
const HEAT = RULES.detection.heat.sources;

// Firms 0 and 1 `distance` cells apart in a clear row, nobody else near.
function pair({ distance = 1, streetAttacks = "on", s = null } = {}) {
  s ??= createInitialState({ seed: 4711, size: 64, rules: RULES,
    city: generateCity(4711, 64, RULES.citygen), streetAttacks });
  s.patrols = [];
  s.cameras = [];
  const n = s.size;
  for (let i = 5 * n; i < n * (n - 5); i++) {
    const x = i % n, y = (i / n) | 0;
    if (x < 5 || x > n - 9) continue;
    if (![0, 1, 2, 3].every((d) => s.reachable[i + d])) continue;
    if (s.hqs.some((h) => Math.abs(h.cellX - x) + Math.abs(h.cellY - y) < 12)) continue;
    placeAgent(s, { agentId: 0, firmId: 0, cellX: x, cellY: y });
    placeAgent(s, { agentId: 1, firmId: 1, cellX: x + distance, cellY: y });
    return { s, from: { x, y }, to: { x: x + distance, y } };
  }
  throw new Error("no clear row");
}

const use = (s, slot, at, agentId = 0) => {
  const armed = copyState(s);
  armed.agents[agentId].drawn = slot === ITEM_SUPPRESSOR ? 0 : slot + 1;
  return apply(armed, { type: CMD_USE_ITEM, agentId, slot, cellX: at.x, cellY: at.y });
};
const refusal = (s) => s.events.find((e) => e.type === "rejected")?.reason ?? null;
const protect = (s, firmId, ticks = PROTECT) => { s.firms[firmId].protectedUntil = s.tick + ticks; };
const districtHeat = (s, at) => s.districts[s.districtOwner[at.y * s.size + at.x]].heat;

// ── The setting ────────────────────────────────────────────────────────────

test("street attacks off: no item works on another Firm's agent, and it costs nothing", () => {
  const { s, to } = pair({ streetAttacks: "off" });
  for (const slot of [ITEM_SIDEARM, ITEM_SUPPRESSOR]) {
    const tried = use(s, slot, to);
    assert.equal(refusal(tried), "street_attacks_off");
    assert.equal(tried.agents[1].condition, FULL);
    assert.equal(tried.agents[1].state, AGENT_ACTIVE);
    assert.equal(tried.agents[0].itemReadyTick, 0);
    assert.equal(tried.agents[0].detection, 0);
  }
  // The rule is about OTHER Firms; a shot at your own side is as it was.
  s.agents[1].firmId = 0;
  assert.equal(refusal(use(s, ITEM_SIDEARM, to)), null);
  const on = pair();
  assert.equal(refusal(use(on.s, ITEM_SIDEARM, on.to)), null);
  assert.equal(use(on.s, ITEM_SUPPRESSOR, on.to).agents[1].state, AGENT_DOWNED);
});

test("off leaves the rest alone: patrols, an empty street, and the standoff", () => {
  const { s, from, to } = pair({ streetAttacks: "off" });
  s.patrols = [{ id: 0, districtId: 0, x: to.x, y: to.y, route: [], routeIdx: 0,
    alertTicks: 0, targetX: -1, targetY: -1, stunnedUntil: 0 }];
  protect(s, 1);
  const stunned = use(s, ITEM_DISRUPTOR, to);
  assert.equal(refusal(stunned), null);
  assert.ok(stunned.patrols[0].stunnedUntil > s.tick);
  s.patrols = [];
  assert.equal(refusal(use(s, ITEM_SIDEARM, { x: from.x, y: from.y })), null, "a shot at nobody");

  for (const id of [0, 1]) s.agents[id].detection = DET_NOTICED;
  let w = apply(s, { type: CMD_ADVANCE_TICK });
  assert.equal(w.standoffs.length, 1);
  const standoffId = w.standoffs[0].id;
  for (const agentId of [0, 1]) {
    w = apply(w, { type: CMD_STANDOFF_CHOICE, agentId, standoffId, choice: CHOICE_ENGAGE });
  }
  w = apply(w, { type: CMD_ADVANCE_TICK });
  assert.ok(w.events.some((e) => e.type === "standoffCombat"), "the standoff was switched off too");
  assert.ok(w.agents.slice(0, 2).every((a) => a.condition === FULL && a.drawn > 0), "weapons out, and no shot allowed");
});

test("the setting is world state: copied, in both hashes, carried by the mirror", () => {
  const on = pair().s, off = pair({ streetAttacks: "off" }).s;
  assert.deepEqual([on.streetAttacks, off.streetAttacks], [1, 0]);
  assert.equal(copyState(on).streetAttacks, 1);
  assert.equal(mirrorState(on).streetAttacks, 1);
  assert.notEqual(hashState(on), hashState(off));
  assert.notEqual(hashStateLocal(on), hashStateLocal(off));
  assert.equal(makeWorld().streetAttacks, 1, "the default is not the ruled one");
});

test("a server override wins over the data, and a misspelt one is refused", () => {
  assert.equal(RULES.season.streetAttacks, "on");
  assert.equal(streetAttacksSetting(RULES), "on");
  assert.equal(streetAttacksSetting(RULES, ""), "on");
  assert.equal(streetAttacksSetting(RULES, "off"), "off");
  assert.throws(() => streetAttacksSetting(RULES, "flase"), /STREET_ATTACKS/);
});

// ── Landing protection ─────────────────────────────────────────────────────

function landed() {
  const s = makeWorld();
  const zone = centralDropZone(s, findDropZones(s, RULES.citygen));
  return apply(s, { type: CMD_DROP_IN, firmId: 1, cellX: zone.cellX, cellY: zone.cellY });
}

test("a drop-in and a redrop each protect the Firm for exactly the time in the data", () => {
  assert.equal(PROTECT, 600);
  const w = landed();
  assert.equal(w.firms[1].protectedUntil, w.tick + PROTECT);
  assert.equal(w.firms[0].protectedUntil, 0);
  const later = copyState(w);
  later.tick += 5000;
  later.agents.find((a) => a.firmId === 1).state = AGENT_HELD;
  assert.equal(redropAgent(later, 1, RULES.hq, RULES.combat, RULES.agents), null);
  assert.equal(later.firms[1].protectedUntil, later.tick + PROTECT);

  const { s, to } = pair();
  protect(s, 1);
  s.tick += PROTECT - 1;
  assert.equal(refusal(use(s, ITEM_SIDEARM, to)), "target_protected");
  s.tick += 1;
  assert.equal(refusal(use(s, ITEM_SIDEARM, to)), null);
});

test("while protected neither item lands, and trying costs nothing", () => {
  const { s, to } = pair();
  protect(s, 1);
  for (const slot of [ITEM_SIDEARM, ITEM_SUPPRESSOR]) {
    const tried = use(s, slot, to);
    assert.equal(refusal(tried), "target_protected");
    assert.equal(tried.agents[1].condition, FULL);
    assert.equal(tried.agents[1].state, AGENT_ACTIVE);
    assert.equal(tried.agents[0].itemReadyTick, 0);
    assert.ok(!tried.events.some((e) => e.type === "protectionEnded"), "a refused try is not an attack");
  }
});

// Each row: something Firm 0 does while it is itself protected.
const armedAct = (slot) => (s) => apply(s, { type: CMD_DRAW, agentId: 0, slot });
const HOSTILE = {
  "drawing a weapon": armedAct(ITEM_SIDEARM),
  "a shot": (s, to) => use(s, ITEM_SIDEARM, to),
  "the suppressor": (s, to) => use(s, ITEM_SUPPRESSOR, to),
  "a suppressor that fails": (s, to) => {
    s.agents[0].detection = DET_BURNED;
    return use(s, ITEM_SUPPRESSOR, to);
  },
  "ENGAGE in a standoff": (s) => {
    for (const id of [0, 1]) s.agents[id].detection = DET_NOTICED;
    const open = apply(s, { type: CMD_ADVANCE_TICK });
    return apply(open, { type: CMD_STANDOFF_CHOICE, agentId: 0,
      standoffId: open.standoffs[0].id, choice: CHOICE_ENGAGE });
  },
  "taking a downed rival": (s) => {
    s.agents[1].state = AGENT_DOWNED;
    return apply(s, { type: CMD_CAPTURE, agentId: 0, targetAgentId: 1 });
  },
  "walking into a rival's HQ perimeter": (s, to) => {
    s.hqs.push({ id: 9, firmId: 1, cellX: to.x, cellY: to.y, buildingId: -1, condition: 100,
      cacheResources: 0, evacActive: 0, evacTicks: 0, evacPaused: 0, alarmTicks: 0, lootTicks: 0, looterId: -1, lootedBy: -1 });
    return apply(s, { type: CMD_ADVANCE_TICK });
  },
  "emptying a rival's cache, the alarm already ringing": (s, to) => {
    s.hqs.push({ id: 9, firmId: 1, cellX: to.x - 1, cellY: to.y, buildingId: -1, condition: 100,
      cacheResources: 40, evacActive: 0, evacTicks: 0, evacPaused: 0, alarmTicks: 5,
      lootTicks: RULES.hq.lootTicks, looterId: 0, lootedBy: -1 });
    return apply(s, { type: CMD_ADVANCE_TICK });
  },
  "a takedown on a rival in a compound": (s) => {
    const site = s.sites[0];
    for (const id of [0, 1]) {
      placeAgent(s, { agentId: id, firmId: id, cellX: site.cellX, cellY: site.cellY });
      assert.equal(enterArea(s, s.agents[id], RULES.areas), null);
    }
    s.areas[0].guards = [];
    return apply(s, { type: CMD_TAKEDOWN, agentId: 0 });
  },
};

for (const [name, act] of Object.entries(HOSTILE)) {
  test(`a hostile act ends your own protection: ${name}`, () => {
    const { s, to } = pair();
    protect(s, 0); protect(s, 1);
    s.firms[0].graceTicks = 50;
    s.firms[0].shieldUntil = s.tick + 70;
    if (["a shot", "taking a downed rival"].includes(name) || name.includes("suppressor")) s.firms[1].protectedUntil = 0;
    const theirs = s.firms[1].protectedUntil;
    const w = act(s, to);
    assert.equal(refusal(w), null);
    assert.equal(w.firms[0].protectedUntil, 0);
    assert.equal(w.firms[0].graceTicks, 0, "the disconnect grace is no shield for an attacker either");
    assert.equal(w.firms[0].shieldUntil, 0, "nor the one after a restart");
    assert.deepEqual(w.events.filter((e) => e.type === "protectionEnded"),
      [{ type: "protectionEnded", firmId: 0 }]);
    assert.equal(w.firms[1].protectedUntil, theirs, "the victim lost his");
  });
}

test("what is not hostile keeps it: walking, holstering, WITHDRAW, going indoors", () => {
  const { s } = pair();
  protect(s, 0);
  for (const id of [0, 1]) s.agents[id].detection = DET_NOTICED;
  let w = apply(s, { type: CMD_ADVANCE_TICK });
  w = apply(w, { type: CMD_STANDOFF_CHOICE, agentId: 0, standoffId: w.standoffs[0].id, choice: CHOICE_WITHDRAW });
  w = apply(w, { type: CMD_HOLSTER, agentId: 0 });
  assert.equal(w.firms[0].protectedUntil, PROTECT);
  const site = w.sites[0];
  placeAgent(w, { agentId: 0, firmId: 0, cellX: site.cellX, cellY: site.cellY });
  assert.equal(enterArea(w, w.agents[0], RULES.areas), null);
  assert.equal(apply(w, { type: CMD_ADVANCE_TICK }).firms[0].protectedUntil, PROTECT);
});

test("the four places: protectedUntil and shieldUntil are copied, hashed by both twins, mirrored", () => {
  const { s } = pair();
  s.firms[0].reputation = 1;
  const other = copyState(s);
  for (const field of ["protectedUntil", "shieldUntil"]) {
    const before = hashState(other);
    other.firms[0][field] = 7;
    assert.equal(s.firms[0][field], 0);
    assert.notEqual(hashState(other), before);
    assert.equal(hashState(other), hashStateLocal(other));
    assert.equal(mirrorState(other).firms[0][field], 7);
  }
});

// ── D31 ────────────────────────────────────────────────────────────────────

test("D31: nobody is shot while his connection is down, and the grace runs out", () => {
  const { s, to } = pair();
  s.firms[1].graceTicks = 5;
  assert.equal(refusal(use(s, ITEM_SIDEARM, to)), "target_protected");
  const late = runTicks(s, apply, 4);
  assert.equal(late.firms[1].graceTicks, 1);
  assert.equal(refusal(use(late, ITEM_SIDEARM, to)), "target_protected");
  const over = runTicks(late, apply, 1);
  assert.equal(over.firms[1].graceTicks, 0);
  assert.equal(refusal(use(over, ITEM_SIDEARM, to)), null);
  assert.equal(runTicks(over, apply, 2).firms[1].graceTicks, 0);
});

test("D31: raids open again too, once 120 seconds are over", () => {
  const w = landed();
  w.firms[1].graceTicks = 2;
  const raidable = (s) => raidableFirms(s).some((f) => f.id === 1);
  assert.equal(raidable(runTicks(w, apply, 1)), false);
  assert.equal(raidable(runTicks(w, apply, 2)), true);
});

// ── Q89: pulling the plug does not end a fight ─────────────────────────────

const WINDOW = RULES.season.fightWindowTicks;
const GRACE = RULES.season.reconnectGraceTicks;
const disconnect = (s, firmId) => apply(s, { type: CMD_DISCONNECT, firmId });
const fighting = (s) => s.firms.filter((f) => f.fightUntil > s.tick).map((f) => f.id);
const openStandoff = (s) => {
  for (const id of [0, 1]) s.agents[id].detection = DET_NOTICED;
  return apply(s, { type: CMD_ADVANCE_TICK });
};
const choose = (s, agentId, choice) =>
  apply(s, { type: CMD_STANDOFF_CHOICE, agentId, standoffId: s.standoffs[0].id, choice });
const rivalHq = (at) => ({ id: 9, firmId: 1, cellX: at.x, cellY: at.y, buildingId: -1, condition: 100,
  cacheResources: 0, evacActive: 0, evacTicks: 0, evacPaused: 0, alarmTicks: 0, lootTicks: 0, looterId: -1, lootedBy: -1 });

test("a disconnect gives the whole grace to a Firm at peace, and coming back ends it", () => {
  const { s } = pair();
  const gone = disconnect(s, 1);
  assert.equal(GRACE, 1200);
  assert.equal(gone.firms[1].graceTicks, GRACE);
  assert.equal(gone.firms[0].graceTicks, 0);
  assert.deepEqual(gone.events, [], "somebody could be told about it");
  assert.equal(apply(gone, { type: CMD_RECONNECT, firmId: 1 }).firms[1].graceTicks, 0);
  assert.equal(refusal(disconnect(s, 99)), "no_such_firm");
});

test("the window: 100 ticks from the last act, and nothing starts by itself afterwards", () => {
  assert.equal(WINDOW, 100);
  const { s, to } = pair();
  const shot = use(s, ITEM_SIDEARM, to);
  for (const firmId of [0, 1]) {
    const last = disconnect(runTicks(shot, apply, WINDOW - 1), firmId);
    assert.equal(last.firms[firmId].graceTicks, 0);
    assert.equal(runTicks(last, apply, WINDOW).firms[firmId].graceTicks, 0);
    assert.equal(disconnect(runTicks(shot, apply, WINDOW), firmId).firms[firmId].graceTicks, GRACE);
  }
});

const FIGHTS = {
  "a shot that hits": (s, to) => use(s, ITEM_SIDEARM, to),
  "the suppressor": (s, to) => use(s, ITEM_SUPPRESSOR, to),
  "a suppressor that fails": (s, to) => {
    s.agents[0].detection = DET_BURNED;
    return use(s, ITEM_SUPPRESSOR, to);
  },
  "ENGAGE, before the other has answered": (s) => choose(openStandoff(s), 0, CHOICE_ENGAGE),
  "drawing in a standoff": (s) => armedAct(ITEM_SIDEARM)(openStandoff(s)),
  "taking a downed rival": HOSTILE["taking a downed rival"],
  "a takedown on a rival in a compound": HOSTILE["a takedown on a rival in a compound"],
  "standing in a rival's HQ perimeter": (s, to) => {
    s.hqs.push(rivalHq(to));
    return runTicks(s, apply, 2 * WINDOW);
  },
};
for (const [name, act] of Object.entries(FIGHTS)) {
  test(`both sides are in a fight: ${name}`, () => {
    const { s, to } = pair();
    const w = act(s, to);
    assert.equal(refusal(w), null);
    assert.deepEqual(fighting(w), [0, 1]);
    assert.deepEqual([0, 1].map((id) => w.firms[id].fightUntil), [w.tick + WINDOW, w.tick + WINDOW]);
  });
}

test("both sides are in a fight when a standoff ends in blows or in flight from ENGAGE", () => {
  for (const answer of [CHOICE_ENGAGE, CHOICE_NEGOTIATE, CHOICE_WITHDRAW]) {
    const open = choose(openStandoff(pair().s), 0, CHOICE_ENGAGE);
    const late = runTicks(open, apply, 50);
    const w = apply(choose(late, 1, answer), { type: CMD_ADVANCE_TICK });
    assert.equal(w.standoffs.length, 0);
    assert.deepEqual([0, 1].map((id) => w.firms[id].fightUntil), [w.tick + WINDOW, w.tick + WINDOW]);
  }
});

test("emptying a cache with the alarm already ringing is a fight", () => {
  const { s, to } = pair();
  assert.deepEqual(fighting(HOSTILE["emptying a rival's cache, the alarm already ringing"](s, to)), [0, 1]);
});

test("a shot at nobody is the shooter's fight only", () => {
  const { s, from } = pair();
  assert.deepEqual(fighting(use(s, ITEM_SIDEARM, from)), [0]);
});

test("no fight: refused acts, drawing, the police, a disruptor, a standoff nobody engages in", () => {
  const { s, to } = pair();
  protect(s, 1);
  assert.deepEqual(fighting(use(s, ITEM_SIDEARM, to)), [], "a refused shot would deny him the grace for free");
  assert.deepEqual(fighting(armedAct(ITEM_SIDEARM)(s)), []);
  assert.deepEqual(fighting(use(s, ITEM_DISRUPTOR, to)), []);

  const talk = openStandoff(pair().s);
  assert.equal(talk.standoffs.length, 1);
  assert.deepEqual(fighting(talk), []);
  const left = apply(choose(choose(talk, 0, CHOICE_WITHDRAW), 1, CHOICE_NEGOTIATE), { type: CMD_ADVANCE_TICK });
  assert.equal(left.standoffs.length, 0);
  assert.deepEqual(fighting(left), []);

  const arrest = pair();
  arrest.s.agents[1].state = AGENT_DOWNED;
  arrest.s.patrols = [{ id: 0, districtId: 0, x: arrest.to.x, y: arrest.to.y, route: [], routeIdx: 0,
    alertTicks: 0, targetX: -1, targetY: -1, stunnedUntil: 0 }];
  const taken = apply(arrest.s, { type: CMD_ADVANCE_TICK });
  assert.equal(taken.agents[1].state, AGENT_HELD);
  assert.deepEqual(fighting(taken), []);
});

test("a rival out of the perimeter again: the fight ends ten seconds later", () => {
  const { s, to } = pair();
  s.hqs.push(rivalHq(to));
  const w = runTicks(s, apply, 5);
  w.hqs = [];
  assert.deepEqual(fighting(runTicks(w, apply, WINDOW - 1)), [0, 1]);
  assert.deepEqual(fighting(runTicks(w, apply, WINDOW)), []);
});

test("the four places: fightUntil is copied, hashed by both twins, mirrored", () => {
  const { s } = pair();
  s.firms[0].reputation = 1;
  const other = copyState(s);
  other.firms[0].fightUntil = 7;
  assert.equal(s.firms[0].fightUntil, 0);
  assert.notEqual(hashState(other), hashState(s));
  assert.equal(hashState(other), hashStateLocal(other));
  assert.equal(mirrorState(other).firms[0].fightUntil, 7);
});

// ── Heat for every loud act ────────────────────────────────────────────────

test("every shot burns the shooter and heats his district, hit or miss", () => {
  for (const hits of [true, false]) {
    const { s, from, to } = pair();
    const shot = use(s, ITEM_SIDEARM, hits ? to : { x: from.x, y: from.y });
    assert.equal(shot.events.find((e) => e.type === "shotFired").hit, hits ? 1 : 0);
    assert.equal(shot.agents[0].detection, DET_BURNED);
    assert.equal(shot.agents[1].detection, 0, "the victim gave nothing away");
    assert.equal(districtHeat(shot, from), HEAT.burn + HEAT.standoffCombat);
    const again = use(runTicks(shot, apply, SIDEARM.ticks), ITEM_SIDEARM, to);
    assert.equal(districtHeat(again, from), HEAT.burn + 2 * HEAT.standoffCombat);
  }
});

test("a suppressor that fails is loud every time, and one that works is silent", () => {
  const { s, from, to } = pair();
  assert.equal(districtHeat(use(s, ITEM_SUPPRESSOR, to), from), 0);
  s.agents[0].detection = DET_BURNED;
  const failed = use(s, ITEM_SUPPRESSOR, to);
  assert.ok(failed.events.some((e) => e.type === "subdueFailed"));
  assert.equal(districtHeat(failed, from), HEAT.burn);
});

test("a loud act starts the burn cooldown again", () => {
  for (const slot of [ITEM_SIDEARM, ITEM_SUPPRESSOR]) {
    const { s, to } = pair();
    s.agents[0].detection = DET_BURNED;
    s.agents[0].detectTimer = RULES.detection.burnCooldownTicks - 1;
    assert.equal(tickCollecting(s, apply, 1).saw("agentCooled"), true, "the control does not cool");
    const w = tickCollecting(use(s, slot, to), apply, 1);
    assert.equal(w.state.agents[0].detection, DET_BURNED);
  }
});

// ── The view ───────────────────────────────────────────────────────────────

test("you see your own seconds; about a rival only that he is protected, and only in sight", () => {
  const { s } = pair();
  protect(s, 0, 100); protect(s, 1, 200);
  const mine = buildView(s, 0, RULES.detection);
  assert.equal(mine.agents[0].protectedTicks, 100);
  assert.equal(mine.rivals[0].protected, 1);
  assert.ok(!("protectedTicks" in mine.rivals[0]));
  const later = copyState(s);
  later.tick += 150;
  assert.equal(buildView(later, 0, RULES.detection).agents[0].protectedTicks, 0);
  assert.equal(buildView(later, 1, RULES.detection).rivals[0].protected, 0);

  const far = s.reachable.findIndex((ok, i) => ok
    && Math.abs((i % s.size) * 256 - s.agents[0].x) + Math.abs(((i / s.size) | 0) * 256 - s.agents[0].y) > 25 * 256);
  placeAgent(s, { agentId: 1, firmId: 1, cellX: far % s.size, cellY: (far / s.size) | 0 });
  const blind = JSON.stringify(buildView(s, 0, RULES.detection));
  assert.ok(!blind.includes("\"protected\""), "a rival out of sight was reported");
  for (const hidden of ["protectedUntil", "graceTicks", "fightUntil"]) assert.ok(!blind.includes(hidden));
});

test("the aim line gives the engine's own reason", () => {
  for (const [streetAttacks, protectedFor, reason] of [
    ["off", 0, "street_attacks_off"], ["on", 50, "target_protected"], ["on", 0, null]]) {
    const { s, to } = pair({ streetAttacks });
    s.agents[0].drawn = ITEM_SIDEARM + 1;
    protect(s, 1, protectedFor);
    assert.equal(buildView(s, 0, RULES.detection).agents[0].aim[0].blocked, reason);
    assert.equal(refusal(use(s, ITEM_SIDEARM, to)), reason);
  }
});

// ── The AI ─────────────────────────────────────────────────────────────────

test("the AI keeps to the setting and to the protection, without a single refusal", () => {
  const run = (streetAttacks, protectedFor) => {
    const { s } = pair({ distance: 2, streetAttacks });
    spawnAiFirms(s, RULES, 1, {});
    s.firms[0].aiPersonality = RULES.ai_firms.personalities.findIndex((p) => p.standoffPolicy === "engage");
    s.agents[1].drawn = ITEM_SIDEARM + 1;
    protect(s, 1, protectedFor);
    const types = [];
    let w = s;
    for (let i = 0; i < 40; i++) {
      const ai = stepAiFirms(w, DECIDES_NOW, apply);
      w = apply(ai.state, { type: CMD_ADVANCE_TICK });
      types.push(...ai.events.map((e) => e.type));
    }
    return types;
  };
  assert.ok(run("on", 0).includes("shotFired"), "the control does not shoot, so this proves nothing");
  for (const types of [run("off", 0), run("on", 999)]) {
    assert.ok(!types.includes("shotFired") && !types.includes("weaponDrawn") && !types.includes("rejected"),
      types.join());
  }
});

// ── Two seats, admission, and the pump ─────────────────────────────────────

function twoSeats(streetAttacks) {
  const dir = mkdtempSync(join(tmpdir(), "sm-street-"));
  const ledger = new LedgerStore(join(dir, "ledger.json"), { startingBank: 200 });
  const world = new World({ id: "street", seed: 4711, size: 64, rules: RULES, ledger,
    ...SEATS(0), now: () => 1_000_000, streetAttacks });
  world.start = () => {};
  const got = { 0: [], 1: [] };
  const link = [0, 1].map((f) => (m) => got[f].push(...(m.events ?? [])));
  for (const f of [0, 1]) world.seat(f, link[f]);
  const send = (firmId, raw) => {
    const { command, error } = admitCommand(raw, firmId, world, ledger);
    assert.equal(error, undefined, "admission stays generic: the ENGINE refuses");
    world.submit(command);
  };
  // Both land for real, then stand two cells apart as if they had walked.
  for (const firmId of [0, 1]) {
    const zone = world.dropZones().find((z) => world.state.hqs.every((h) =>
      Math.abs(h.cellX - z.cellX) + Math.abs(h.cellY - z.cellY) > 20));
    send(firmId, { type: CMD_DROP_IN, firmId, cellX: zone.cellX, cellY: zone.cellY });
    world.tick();
  }
  assert.ok(world.state.firms.slice(0, 2).every((f) => f.state === FIRM_DEPLOYED));
  const { to } = pair({ distance: 2, s: world.state });
  // Draws, then keeps the trigger down for `ticks`.
  const shootFor = (ticks) => {
    if (world.state.agents[0].drawn === 0) send(0, { type: CMD_DRAW, agentId: 0, slot: ITEM_SIDEARM });
    const from = got[0].length;
    for (let i = 0; i < ticks; i++) {
      send(0, { type: CMD_USE_ITEM, agentId: 0, slot: ITEM_SIDEARM, cellX: to.x, cellY: to.y });
      world.tick();
    }
    const mine = got[0].slice(from);
    return { shots: mine.filter((e) => e.type === "shotFired").length,
      reasons: new Set(mine.filter((e) => e.type === "rejected").map((e) => e.reason)) };
  };
  const leave = (firmId) => world.unseat(firmId, link[firmId]);
  const back = (firmId) => world.seat(firmId, link[firmId]);
  return { world, got, send, to, leave, back, shootFor, victim: () => world.state.agents[1],
    done: () => rmSync(dir, { recursive: true, force: true }) };
}

test("two seats, attacks off: no shot ever lands", () => {
  const { world, shootFor, victim, done } = twoSeats("off");
  world.state.tick += PROTECT;
  const { shots, reasons } = shootFor(60);
  assert.equal(shots, 0);
  assert.ok(reasons.has("street_attacks_off"));
  assert.equal(victim().condition, FULL);
  done();
});

test("two seats, attacks on: none lands during the landing protection, one does after", () => {
  const { world, got, shootFor, victim, done } = twoSeats("on");
  const until = world.state.firms[1].protectedUntil;
  const { shots, reasons } = shootFor(until - world.state.tick - 1);
  assert.equal(shots, 0);
  assert.equal(victim().condition, FULL);
  assert.ok(reasons.has("target_protected"), "the attacker was not told why");
  assert.ok(!got[1].some((e) => e.type === "rejected"), "somebody else's refusal arrived here");
  shootFor(3);
  assert.equal(victim().condition, FULL - SIDEARM.damage);
  done();
});

test("two seats: a protected Firm that draws has given its protection up", () => {
  const { world, got, shootFor, done } = twoSeats("on");
  assert.ok(world.viewFor(0).agents[0].protectedTicks > 0);
  shootFor(1);
  assert.equal(world.viewFor(0).agents[0].protectedTicks, 0);
  assert.equal(world.viewFor(1).rivals[0].protected, 0);
  assert.ok(got[0].some((e) => e.type === "protectionEnded"));
  assert.ok(!got[1].some((e) => e.type === "protectionEnded"));
  assert.ok(world.viewFor(1).agents[0].protectedTicks > 0, "the other side lost its own");
  done();
});

test("D31 through the server: leaving starts the grace, coming back ends it", () => {
  const { world, leave, back, shootFor, victim, done } = twoSeats("on");
  world.state.tick += PROTECT;
  leave(1);
  assert.equal(shootFor(30).shots, 0);
  back(1);
  shootFor(1);
  assert.equal(victim().condition, FULL - SIDEARM.damage);
  done();
});

// Q89, with the sleeps written out: the landing protection has to run off first.
function duel() {
  const seats = twoSeats("on");
  const { world } = seats;
  const ticks = (n) => { for (let i = 0; i < n; i++) world.tick(); };
  ticks(PROTECT);
  const start = copyState(world.state), logFrom = world.commandLog.length;
  assert.equal(seats.shootFor(RULES.combat.hand.drawTicks + 1).shots, 1);
  assert.equal(seats.victim().condition, FULL - SIDEARM.damage);
  const replayed = () => world.commandLog.slice(logFrom).reduce(apply, start);
  return { ...seats, ticks, replayed };
}

test("two seats: whoever pulls the plug in a fight can still be shot", () => {
  const { world, leave, shootFor, victim, ticks, replayed, done } = duel();
  ticks(WINDOW - 2);
  leave(1);
  assert.equal(shootFor(1).shots, 1);
  assert.equal(victim().condition, FULL - 2 * SIDEARM.damage);
  assert.equal(world.viewFor(0).rivals[0].protected, 0);
  assert.equal(hashState(replayed()), world.stateHash());
  done();
});

test("two seats: after ten quiet seconds he is protected, for 120 seconds and no longer", () => {
  const { world, got, leave, shootFor, victim, ticks, replayed, done } = duel();
  ticks(WINDOW);
  const seen = got[0].length;
  leave(1);
  const { shots, reasons } = shootFor(GRACE - 1);
  assert.equal(shots, 0);
  assert.deepEqual([...reasons], ["target_protected"]);
  assert.equal(world.viewFor(0).rivals[0].protected, 0, "only a landing is marked (Q113)");
  assert.ok(got[0].slice(seen).every((e) => e.type === "rejected" || e.type === "heatChanged"
    || e.agentId === 0), "the other seat was told that he left");
  assert.equal(shootFor(2).shots, 1);
  assert.equal(victim().condition, FULL - 2 * SIDEARM.damage);
  assert.equal(hashState(replayed()), world.stateHash(), "the command log does not reproduce the disconnect");
  done();
});

test("a shot that was sent before he left counts, though the pump had not run it yet", () => {
  const { world, send, leave, done, to } = duel();
  world.state = runTicks(world.state, apply, WINDOW);
  send(0, { type: CMD_USE_ITEM, agentId: 0, slot: ITEM_SIDEARM, cellX: to.x, cellY: to.y });
  leave(1);
  world.tick();
  assert.equal(world.state.firms[1].graceTicks, 0);
  done();
});

test("back before the pump noticed: no grace is left behind, and the welcome says so", () => {
  const { world, leave, back, ticks, done } = duel();
  ticks(WINDOW);
  leave(1);
  back(1);
  world.tick();
  assert.equal(world.state.firms[1].graceTicks, 0);
  leave(1);
  world.tick();
  assert.ok(world.state.firms[1].graceTicks > 0);
  back(1);
  assert.equal(world.viewFor(1).agents[0].protectedTicks, 0, "the welcome view shows a grace that is over");
  done();
});

test("a spare tab opened and closed in a fight changes nothing, and the log still replays", () => {
  const { world, shootFor, victim, ticks, replayed, done } = duel();
  const spare = () => {}, views = [];
  world.seat(1, spare);
  world.seat(1, (m) => views.push(m));
  ticks(WINDOW);
  world.unseat(1, spare);
  ticks(1);
  assert.equal(views.length, WINDOW + 1);
  assert.equal(shootFor(1).shots, 1, "closing the spare tab protected him");
  assert.equal(victim().condition, FULL - 2 * SIDEARM.damage);
  assert.equal(hashState(replayed()), world.stateHash());
  done();
});

test("the setting is disclosed before joining, told on joining, and survives a season", () => {
  for (const [setting, value] of [["off", 0], ["on", 1]]) {
    const { world, done } = twoSeats(setting);
    assert.equal(world.standing().streetAttacks, value);
    assert.equal(world.briefingFor(0).standing.streetAttacks, value);
    assert.deepEqual(world.streetRules(), { streetAttacks: value, landingProtectionTicks: PROTECT });
    world.rotateSeason();
    assert.equal(world.state.streetAttacks, value);
    done();
  }
});
