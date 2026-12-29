// test/server.test.js — M7: hosted worlds, identity, and the view privacy
// contract (S10, S11, D10, D18, D20, D31, D32).
//
// The privacy assertions are the important ones. "Views cross the wire, state
// does not" is only true if something checks — and a leak is invisible until
// somebody exploits it.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { World } from "../server/world.js";

const ROOT = new URL("..", import.meta.url).pathname;
import { LedgerStore } from "../server/ledger.js";
import {
  issueIdentity, claimWithCode, looksLikeCode, normaliseCode,
  generateRecoveryCode, hashCode, CODE_WORDS,
} from "../server/identity.js";
import { buildView, FORBIDDEN_IN_VIEW } from "../engine/view.js";
import { CMD_BUY_ITEM, CMD_DISCONNECT, CMD_DROP_IN, CMD_EXTRACT } from "../engine/commands.js";
import { AGENT_ACTIVE, AGENT_HELD } from "../engine/state.js";
import { findDropZones } from "../engine/citygen.js";
import { hqLandingFor } from "../engine/hq.js";
import { RULES, SEATS, centralDropZone } from "./helpers.js";

function tempStore() {
  const dir = mkdtempSync(join(tmpdir(), "sm-id-"));
  return { store: new LedgerStore(join(dir, "ledger.json")), dir };
}

function hostedWorld({ seed = 4711, ai = 2 } = {}) {
  let clock = 1_000_000;
  const world = new World({
    id: "test-world", seed, size: 64, rules: RULES, ledger: null,
    ...SEATS(ai, { ai: [15, 14].slice(0, ai) }), now: () => clock,
  });
  return { world, advance: (ms) => { clock += ms; } };
}

// ── Identity (D10, D32) ───────────────────────────────────────────────────

test("Q111: a new recovery code is six words and survives sloppy typing", () => {
  const code = generateRecoveryCode();
  assert.equal(CODE_WORDS, 6);
  assert.equal(code.split("-").length, 6);
  assert.ok(looksLikeCode(code));
  // People type codes with capitals, spaces and a trailing stop.
  assert.ok(looksLikeCode(code.toUpperCase().replace(/-/g, " ") + "."),
    "a sloppily typed but correct code was rejected");
  assert.equal(normaliseCode("  Amber_Anchor  atlas-BEACON. "), "amber-anchor-atlas-beacon");
});

test("a malformed or unknown code is refused, and distinguishably so", () => {
  const { store, dir } = tempStore();
  try {
    assert.equal(claimWithCode(store, "not a real code").error, "malformed_code");
    assert.equal(claimWithCode(store, "amber-anchor-atlas-beacon").error, "unknown_code");
    for (const n of [3, 5, 7]) assert.ok(!looksLikeCode(Array(n).fill("amber").join("-")), `${n} words`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("Q111: a code of four words, from before, goes on working", () => {
  const { store, dir } = tempStore();
  try {
    store.registerToken("an old browser", hashCode("walnut-ferry-quartz-ember"), 6);
    const { token, error } = claimWithCode(store, "Walnut ferry quartz ember.");
    assert.equal(error, undefined);
    assert.deepEqual(store.whoIs(token, "sample"), store.whoIs("an old browser", "sample"));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("D10: a token identifies a Firm, and a recovery code restores it", () => {
  const { store, dir } = tempStore();
  try {
    const id = issueIdentity(store, 3);
    assert.equal(store.whoIs(id.token, "sample").firmId, 3);
    assert.equal(store.whoIs("not-a-token", "sample"), null);

    // A new browser claims the same Firm with the code.
    const claimed = claimWithCode(store, id.recoveryCode);
    assert.equal(claimed.firmId, 3);
    assert.notEqual(claimed.token, id.token, "claiming should mint a fresh token");
    // ...and the original device keeps working: reinstalling a browser should
    // not log you out of the phone you still have open.
    assert.equal(store.whoIs(id.token, "sample").firmId, 3);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the recovery code is never stored in the clear", () => {
  const { store, dir } = tempStore();
  try {
    const id = issueIdentity(store, 0);
    const serialised = JSON.stringify(store.data);
    assert.ok(!serialised.includes(id.recoveryCode),
      "the ledger file contains a usable recovery code in plain text");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── View privacy (the contract that makes cheating structural nonsense) ────

test("the health endpoint answers on BOTH names the box uses", async () => {
  // The games index probes `"health": "/healthz"` and the down-alert monitor
  // calls whatever that says. This server answered only `/health`, so the first
  // time it went live the probe would have 404'd and fired a DOWN alert for a
  // perfectly healthy game — the same sibling-copy drift that put "A World
  // Begun" against port 8123 in a runbook. Both names, asserted.
  const src = readFileSync(join(ROOT, "server", "index.js"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.ok(/pathname === "\/health"/.test(src), "/health is gone");
  assert.ok(/pathname === "\/healthz"/.test(src),
    "/healthz is gone — the shared-box monitor probes that name");
});

test("a view carries no field that would leak the world", () => {
  const { world } = hostedWorld();
  const view = world.viewFor(0);
  for (const forbidden of FORBIDDEN_IN_VIEW) {
    assert.ok(!(forbidden in view), `the view exposes '${forbidden}'`);
  }
  const serialised = JSON.stringify(view);
  assert.ok(!serialised.includes('"rng"'), "PRNG state reached the wire");
});

test("City Info: the Firm roster is lawful, and locations stay EARNED", () => {
  // Owner-ruled 2026-08-28: "earned or bought only". A Firm operating in a city
  // is not a secret — the informant has always SOLD rival HQ locations, so
  // "somebody is here" was never the fogged part. What must stay fogged is
  // everything D18 fogs, plus any HQ this Firm has neither seen nor bought.
  //
  // Asserted at the VIEW, not in the client, because the client cannot un-leak
  // a field it was given.
  const { world } = hostedWorld();
  const st = world.state;
  // Deploy a rival somewhere this Firm cannot possibly see.
  const rival = st.firms.find((f) => f.id !== 0);
  rival.state = 1;
  rival.nameId = 3;
  rival.tierUnlocked = 4;
  st.hqs.push({ id: st.hqs.length, firmId: rival.id, buildingId: -1,
    cellX: st.size - 2, cellY: st.size - 2, condition: 100, cacheResources: 999,
    evacActive: 0, evacTicks: 0, evacPaused: 0, alarmTicks: 0 });

  const view = world.viewFor(0);
  const row = (view.firms ?? []).find((f) => f.id === rival.id);
  assert.ok(row, "a deployed rival is missing from the roster — the panel would be empty");
  assert.equal(row.nameId, 3, "the roster lost the Firm's identity");
  assert.equal(row.tier, 4, "tier is public standing and should be reported");

  // UNSEEN AND UNBOUGHT: the location must not be in the payload at all.
  assert.equal(row.hqKnown, 0, "an unseen rival HQ was reported as known");
  assert.equal(row.hqCellX, -1, "an unseen rival HQ leaked its position");
  assert.equal(row.hqCellY, -1, "an unseen rival HQ leaked its position");

  // BOUGHT: the informant's product must actually reveal it, or the thing the
  // player pays for does nothing (this project's signature failure).
  st.firms[0].knownRivalHqs.push(st.hqs[st.hqs.length - 1].id);
  const bought = world.viewFor(0).firms.find((f) => f.id === rival.id);
  assert.equal(bought.hqKnown, 1, "bought intel did not reveal the rival HQ");
  assert.equal(bought.hqCellX, st.size - 2);

  // NEVER the cache, and never whether they are AI (D68). All that is sent, not
  // only the roster, is compared in who_is_who.test.js.
  const serialised = JSON.stringify(view.firms);
  rival.isAi = 1 - rival.isAi;
  assert.deepEqual(world.viewFor(0).firms, [bought], "the roster is another when the rival is a person");
  assert.ok(!serialised.includes("999"), "the roster leaked a rival's cache");
  // ...and never this Firm itself, which would render as a rival of yourself.
  assert.ok(!view.firms.some((f) => f.id === 0), "the roster listed the viewer");
});

test("D18: a Firm sees its own five offers and nothing of the pool", () => {
  const { world } = hostedWorld();
  const view = world.viewFor(0);
  assert.ok(view.board.contracts.length <= RULES.contracts.offersShown);
  const poolSize = world.state.contractPool.length;
  assert.ok(poolSize > view.board.contracts.length + 2,
    "precondition: the pool is much larger than one board");
  // Every contract in the view must be one offered to THIS Firm.
  const offers = world.state.offers.find((o) => o.firmId === 0);
  for (const c of view.board.contracts) {
    assert.ok(offers.contractIds.includes(c.id),
      `contract ${c.id} appeared in Firm 0's view without being offered to it`);
  }
});

test("D20: exact heat is absent from the view until it is bought", () => {
  const { world } = hostedWorld();
  world.state.districts[0].heat = 4;
  let view = world.viewFor(0);
  assert.equal(view.districts[0].heat, -1, "exact heat leaked without intel");
  assert.ok(view.districts[0].heatBand >= 0, "the fuzzy band should always show");

  // Buy the intel, and the exact number appears.
  world.state.firms[0].heatIntel = [{ districtId: 0, expiresTick: world.state.tick + 1000 }];
  view = world.viewFor(0);
  assert.equal(view.districts[0].heat, 4, "bought intel did not reveal exact heat");
});

test("fog: a rival on the far side of the map is not in your view", () => {
  const { world } = hostedWorld();
  const zone = centralDropZone(world.state, findDropZones(world.state, RULES.citygen));
  world.submit({ type: CMD_DROP_IN, firmId: 0, cellX: zone.cellX, cellY: zone.cellY });
  world.drain();

  // Put a rival agent as far away as the map allows.
  const rival = world.state.agents.find((a) => a.state === 0);
  rival.state = 1; rival.firmId = 1;
  rival.x = (world.state.size - 2) * 256 + 128;
  rival.y = (world.state.size - 2) * 256 + 128;

  const view = world.viewFor(0);
  assert.equal(view.rivals.length, 0, "a rival across the map was visible");

  // Standing on top of your agent, they are.
  const mine = world.state.agents.find((a) => a.firmId === 0 && a.state === 1);
  rival.x = mine.x; rival.y = mine.y;
  assert.equal(world.viewFor(0).rivals.length, 1, "an adjacent rival was invisible");
});

test("an agent inside a building is not reported to rivals at all", () => {
  const { world } = hostedWorld();
  const a = world.state.agents[0];
  const b = world.state.agents[1];
  a.state = 1; a.firmId = 0; a.x = 20 * 256; a.y = 20 * 256;
  b.state = 1; b.firmId = 1; b.x = 20 * 256; b.y = 20 * 256;
  assert.equal(world.viewFor(0).rivals.length, 1, "precondition: visible on the street");
  b.insideBuildingId = 0;
  b.state = 4;  // AGENT_INSIDE
  assert.equal(world.viewFor(0).rivals.length, 0, "a rival indoors was still reported");
});

// ── Hosted world lifecycle ────────────────────────────────────────────────

test("a world ticks, seats a player, and unseats them", () => {
  const { world } = hostedWorld();
  const sent = [], send = (msg) => sent.push(msg);
  world.seat(0, send);
  world.tick();
  assert.ok(sent.length > 0, "a seated player received nothing");
  assert.equal(sent[0].type, "view");
  assert.ok(sent[0].view, "the broadcast carried no view");
  world.unseat(0, send);
  assert.equal(world.seats.size, 0);
  world.stop();
});

test("D31: unseating sets the reconnect grace rather than pausing the world", () => {
  const { world } = hostedWorld();
  const send = () => {};
  world.seat(0, send);
  const tickBefore = world.state.tick;
  world.unseat(0, send);
  world.drain();
  assert.equal(world.state.firms[0].graceTicks, RULES.season.reconnectGraceTicks);
  world.start(); world.tick(); world.stop();
  assert.ok(world.state.tick > tickBefore, "the world paused when a player left");
});

// One Firm, two connections: a second tab, or a dead socket noticed late.
function twoTabs() {
  const { world } = hostedWorld({ ai: 0 });
  world.start = () => {};
  const got = { older: [], newer: [] };
  const older = (m) => got.older.push(m), newer = (m) => got.newer.push(m);
  const closed = [];
  world.seat(0, older, () => closed.push(`older, told ${got.older.length}`));
  world.seat(0, newer, () => closed.push(`newer, told ${got.newer.length}`));
  return { world, got, older, newer, closed };
}
const left = (world) => world.commandLog.filter((c) => c.type === CMD_DISCONNECT).length;

test("the newer connection has the seat, and the older one is told once, by name", () => {
  const { world, got } = twoTabs();
  world.tick(); world.tick();
  assert.deepEqual(got.older, [{ type: "error", reason: "seat_taken" }]);
  assert.deepEqual(got.newer.map((m) => m.type), ["view", "view"]);
});

test("the older connection is closed, after it has been told, and only that one", () => {
  const { world, older, newer, closed } = twoTabs();
  assert.deepEqual(closed, ["older, told 1"]);
  world.seat(0, newer, () => closed.push("the live one"));
  assert.equal(closed.length, 1, "a second hello on one connection closed it");
  world.unseat(0, older);
  world.unseat(0, newer);
  assert.equal(closed.length, 1, "a connection that left by itself was closed again");
});

test("closing the older connection takes nothing from the live one", () => {
  const { world, got, older, newer } = twoTabs();
  world.unseat(0, older);
  world.tick();
  assert.equal(got.newer.length, 1, "the live connection stopped getting views");
  assert.equal(world.state.firms[0].graceTicks, 0, "a grace began while the player is there");
  assert.equal(left(world), 0);
  assert.equal(world.sleepingSince, null);

  world.unseat(0, newer);
  world.tick();
  assert.equal(left(world), 1, "the live one closing is a disconnect");
  const grace = world.state.firms[0].graceTicks;
  assert.ok(grace > 0);
});

test("the older connection closing LAST does not start a grace of its own", () => {
  const { world, older, newer } = twoTabs();
  world.state.firms[0].state = 1;      // deployed, so the world stays awake
  world.state.firms[0].fightUntil = 3;
  world.unseat(0, newer);
  for (let i = 0; i < 5; i++) world.tick();
  assert.equal(world.state.firms[0].graceTicks, 0, "he left in a fight");
  world.unseat(0, older);
  world.tick();
  assert.equal(left(world), 1);
  assert.equal(world.state.firms[0].graceTicks, 0, "a spare tab bought the grace the fight had cost");
});

test("the older connection can take the seat back", () => {
  const { world, got, older, newer } = twoTabs();
  world.seat(0, older);
  world.unseat(0, newer);
  world.tick();
  assert.deepEqual(got.newer, [{ type: "error", reason: "seat_taken" }]);
  assert.equal(got.older.at(-1).type, "view");
});

test("a seat whose connection fails while sending has left like any other", () => {
  const { world } = hostedWorld({ ai: 0 });
  world.start = () => {};
  const broken = () => { throw new Error("gone"); };
  world.seat(0, broken);
  world.tick();
  world.unseat(0, broken);             // its close arrives afterwards
  world.drain();
  assert.equal(left(world), 1);
  assert.equal(world.state.firms[0].graceTicks, RULES.season.reconnectGraceTicks);
});

test("a connection that says hello for another Firm leaves the first one's seat, like any disconnect", () => {
  for (const fighting of [false, true]) {
    const { world } = hostedWorld({ ai: 0 });
    world.start = () => {};
    const got = [], send = (m) => got.push(m);
    world.seat(0, send);
    world.state.firms[0].state = 1;
    if (fighting) world.state.firms[0].fightUntil = 50;
    world.seat(1, send);
    assert.deepEqual([world.holdsSeat(0, send), world.holdsSeat(1, send)], [false, true]);
    world.tick();
    assert.deepEqual(world.commandLog.filter((c) => c.type === CMD_DISCONNECT), [{ type: CMD_DISCONNECT, firmId: 0 }]);
    assert.equal(world.state.firms[0].graceTicks > 0, !fighting, "the rule for leaving in a fight (Q89)");
    assert.deepEqual(got.map((m) => [m.type, m.view?.firm.id]), [["view", 1]], "one connection, one view");
    world.unseat(1, send);
    world.state.firms[0].state = 0;
    assert.ok(world.isEmpty, "a seat was left behind");
  }
});

test("the population band never counts a connection twice while it changes Firm", () => {
  const { world, advance } = hostedWorld({ ai: 0 });
  world.start = () => {};
  const { updateSeconds } = RULES.season.population;
  const people = [...Array(8)].map(() => () => {});
  for (let i = 0; i < 7; i++) world.seat(i, people[i]);
  advance(updateSeconds * 1000);
  assert.equal(world.populationBand(), "few", "seven of sixteen");
  world.seat(9, people[0]);
  advance(updateSeconds * 1000);
  assert.equal(world.populationBand(), "few");
});

test("a world sleeps when the last player leaves, and wakes with one dormancy command", () => {
  const { world, advance } = hostedWorld({ ai: 0 });
  world.state.districts[0].heat = 4;

  // A newly created world is ALREADY asleep — nobody has ever been in it —
  // so sleepIfEmpty reports the TRANSITION, not the state. Seat a player to
  // wake it, then leave, which is the lifecycle that actually happens.
  assert.ok(world.sleepingSince !== null, "a fresh world should start asleep");
  const send = () => {};
  world.seat(0, send);
  assert.equal(world.sleepingSince, null, "seating did not wake the world");
  world.unseat(0, send);
  assert.ok(world.sleepingSince !== null, "the world stayed awake with nobody in it");

  advance(3 * 60 * 60 * 1000);   // three hours
  const elapsed = world.wake();
  assert.ok(elapsed > 0, "waking reported no elapsed time");
  const dormancy = world.commandLog.filter((c) => c.type === 60);
  assert.equal(dormancy.length, 1, "waking should issue exactly one dormancy command");
  assert.ok(world.state.districts[0].heat < 4, "the world did not cool while asleep");
  world.stop();
});

test("the briefing carries the ledger and the world's news", () => {
  const { store, dir } = tempStore();
  try {
    const { world } = hostedWorld();
    world.ledger = store;
    store.applyDebrief("test-world", {
      firmId: 0, banked: 400, reputationDelta: 4, recognition: 90,
      tierUnlocked: 2, contractsCompleted: 3,
    }, 500);
    const briefing = world.briefingFor(0);
    assert.equal(briefing.ledger.bank, 400);
    assert.equal(briefing.ledger.tierUnlocked, 2);
    assert.ok(Array.isArray(briefing.news) && briefing.news.length > 0);
    assert.ok(briefing.contracts > 0, "the briefing should say how much work is going");
    world.stop();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("PLAYTEST 1: a rejected command reaches the player who caused it", () => {
  // Rejections carry no firmId, so the router dropped them: the player pressed
  // a button, nothing happened, and nothing said why. Silence is the worst
  // possible feedback because it is indistinguishable from a frozen game.
  const { world } = hostedWorld();
  const seen = [];
  world.seat(0, (m) => seen.push(...(m.events ?? [])));
  world.submit({ type: 10, firmId: 0, cellX: -1, cellY: -1 });   // unlandable
  world.tick();
  const rejected = seen.find((e) => e.type === "rejected");
  assert.ok(rejected, "the player was never told their command failed");
  assert.equal(rejected.reason, "unlandable");
  world.stop();
});

test("the drop-zone endpoint offers real, landable zones and an auto pick", () => {
  const { world } = hostedWorld();
  const zones = world.dropZones();
  assert.ok(zones.length > 20, `only ${zones.length} drop zones offered`);
  const auto = world.autoDropZone(0);
  assert.ok(auto, "no auto-selected zone");
  // D37: the auto pick must clear the map edge — a corner is safe and awful.
  const margin = RULES.hq.dropZoneEdgeMargin;
  const edge = Math.min(auto.cellX, auto.cellY,
    world.state.size - 1 - auto.cellX, world.state.size - 1 - auto.cellY);
  assert.ok(edge >= margin, `auto zone sits ${edge} from the edge, want >= ${margin}`);
  world.stop();
});

test("extraction delivers a debrief to the extracting seat", () => {
  // The payoff beat. It is delivered directly rather than through the normal
  // broadcast because by the time it exists the Firm has no agent and no HQ,
  // so nothing else would carry it.
  const dir = mkdtempSync(join(tmpdir(), "sm-debrief-"));
  try {
    const { world } = hostedWorld();
    world.ledger = new LedgerStore(join(dir, "ledger.json"));
    const got = [];
    world.seat(0, (m) => got.push(m));

    const zone = centralDropZone(world.state, findDropZones(world.state, RULES.citygen));
    world.submit({ type: CMD_DROP_IN, firmId: 0, cellX: zone.cellX, cellY: zone.cellY });
    world.tick();
    world.state.hqs[0].cacheResources = 480;

    // Run the beacon out, then extract.
    world.submit({ type: 11, firmId: 0 });
    for (let i = 0; i <= RULES.hq.evacHoldTicks + 2; i++) world.tick();
    world.submit({ type: 13, firmId: 0 });
    world.tick();

    const debrief = got.find((m) => m.type === "debrief");
    assert.ok(debrief, "extraction sent no debrief — the loop has no ending");
    assert.equal(debrief.debrief.banked, 480, "the debrief did not report the banked cache");
    assert.equal(debrief.debrief.emergency, 0);
    assert.ok(debrief.ledger, "the debrief carried no ledger");
    assert.equal(debrief.ledger.bank, 480, "the ledger was not credited");
    world.stop();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the view tells the client when it is standing on a door, and inside one", () => {
  // The client cannot offer "go inside" without knowing there is an inside.
  const { world } = hostedWorld();
  const zone = centralDropZone(world.state, findDropZones(world.state, RULES.citygen));
  world.submit({ type: CMD_DROP_IN, firmId: 0, cellX: zone.cellX, cellY: zone.cellY });
  world.tick();
  const agent = world.state.agents.find((a) => a.firmId === 0 && a.state === 1);
  const building = world.state.buildings.find((b) => b.kind === 0);

  // Playtest 4: the drop lands ON the HQ safehouse door, and the client
  // should know immediately that home has an inside.
  const hq = world.state.hqs.find((h) => h.firmId === 0);
  const atHome = world.viewFor(0).atDoor;
  assert.ok(atHome && atHome.id === hq.buildingId,
    "the drop lands on the HQ's own door and the view must say so");

  // Step off the door and the report clears.
  let off = null;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
    const x = hq.cellX + dx, y = hq.cellY + dy;
    if (!world.state.buildings.some((b) => b.entranceX === x && b.entranceY === y)) {
      off = { x, y }; break;
    }
  }
  assert.ok(off, "no doorless cell beside the HQ");
  agent.x = off.x * 256 + 128;
  agent.y = off.y * 256 + 128;
  assert.equal(world.viewFor(0).atDoor, null, "off the door but still reported on one");

  // Stand on the safe house door (walking there is a real 100 seconds at the
  // D41 pace, which is a pacing fact, not something to assert in a unit test).
  agent.x = building.entranceX * 256 + 128;
  agent.y = building.entranceY * 256 + 128;
  const atDoor = world.viewFor(0).atDoor;
  assert.ok(atDoor, "standing on a door was not reported");
  assert.equal(atDoor.kind, 0);

  world.submit({ type: 34, agentId: agent.id });   // enterBuilding
  world.drain();
  const inside = world.viewFor(0).inside;
  assert.ok(inside, "being inside was not reported");
  assert.equal(inside.id, building.id);
  assert.equal(world.viewFor(0).atDoor, null, "you are not at the door once inside");
  world.stop();
});

test("events are routed to the Firm they concern, not broadcast to everyone", () => {
  const { world } = hostedWorld();
  const a = [], b = [];
  world.seat(0, (m) => a.push(m));
  world.seat(1, (m) => b.push(m));
  const zone = centralDropZone(world.state, findDropZones(world.state, RULES.citygen));
  world.submit({ type: CMD_DROP_IN, firmId: 0, cellX: zone.cellX, cellY: zone.cellY });
  world.tick();
  const aSaw = a.flatMap((m) => m.events).some((e) => e.type === "firmDeployed");
  const bSaw = b.flatMap((m) => m.events).some((e) => e.type === "firmDeployed");
  assert.ok(aSaw, "the deploying Firm was not told it deployed");
  assert.ok(!bSaw, "a rival was told about someone else's deployment");
  world.stop();
});

// ── The dropship must actually land (playtest 3, finding 5) ────────────────
//
// The engine emits `evacReady` at ETA 0 and then waits for CMD_EXTRACT. The AI
// issues its own; NO CLIENT CODE EVER SENT ONE, so a human player's beacon hung
// at "DROPSHIP ETA: 0 SECONDS" forever. The older debrief test above never saw
// it because it submits type 13 itself — an instrument playing the part of a
// client that did not exist. These two drive the loop with the only input a
// player actually has: the evac button.

test("the dropship lands by itself: ETA 0 extracts a seated Firm with no client command", () => {
  const { world } = hostedWorld();
  const got = [];
  world.seat(2, (m) => got.push(m));   // the AI Firms are 14 and 15 in hostedWorld
  const zone = centralDropZone(world.state, findDropZones(world.state, RULES.citygen));
  world.submit({ type: CMD_DROP_IN, firmId: 2, cellX: zone.cellX, cellY: zone.cellY });
  world.tick();
  world.state.hqs.find((h) => h.firmId === 2).cacheResources = 120;

  world.submit({ type: 11, firmId: 2 });   // activateEvac — the ONLY input sent
  for (let i = 0; i <= RULES.hq.evacHoldTicks + 6
       && !got.some((m) => m.type === "debrief"); i++) world.tick();

  const debrief = got.find((m) => m.type === "debrief");
  assert.ok(debrief, "ETA hit 0 and nothing happened — the dropship never landed");
  assert.equal(debrief.debrief.banked, 120, "the fold did not bank the cache");
  const extracts = world.commandLog.filter((c) => c.type === CMD_EXTRACT);
  assert.equal(extracts.length, 1,
    "evacReady re-fires every tick at 0 — the server must enqueue exactly one extract");
  assert.ok(extracts.every((c) => c.firmId === 2),
    "the server must never extract for an AI Firm — they issue their own");
  world.stop();
});

test("D51: folding with the only operative in custody COMPLETES, and the debt survives", () => {
  // The exact playtest sequence: burned, captured, evac — the countdown must
  // end in a debrief, not a hung banner, and the prisoner stays on the books.
  const { world } = hostedWorld();
  const got = [];
  world.seat(2, (m) => got.push(m));   // the AI Firms are 14 and 15 in hostedWorld
  const zone = centralDropZone(world.state, findDropZones(world.state, RULES.citygen));
  world.submit({ type: CMD_DROP_IN, firmId: 2, cellX: zone.cellX, cellY: zone.cellY });
  world.tick();
  const agent = world.state.agents.find((a) => a.firmId === 2 && a.state === AGENT_ACTIVE);
  agent.state = AGENT_HELD;

  world.submit({ type: 11, firmId: 2 });   // activateEvac, abandoning branch
  for (let i = 0; i <= RULES.hq.evacHoldTicks + 6
       && !got.some((m) => m.type === "debrief"); i++) world.tick();

  const debrief = got.find((m) => m.type === "debrief");
  assert.ok(debrief, "folding with everyone in custody hung at ETA 0");
  assert.equal(
    world.state.agents.filter((a) => a.firmId === 2 && a.state === AGENT_HELD).length, 1,
    "the abandoned operative must remain HELD under this Firm — that debt is the recovery contract");
  world.stop();
});

test("purchases and bail actually debit the ledger, and the view shows the bank (playtest 5)", () => {
  const dir = mkdtempSync(join(tmpdir(), "sm-bankdebit-"));
  try {
    const store = new LedgerStore(join(dir, "ledger.json"),
      { startingBank: RULES.hq.startingBank });
    let clock = 1_000_000;
    const world = new World({
      id: "test-world", seed: 4711, size: 64, rules: RULES, ledger: store,
      ...SEATS(0), now: () => clock,
    });
    const start = RULES.hq.startingBank;
    assert.equal(world.viewFor(0).bank, start,
      "the view must carry the bank — an invisible balance reads as a broken game");

    const zone = centralDropZone(world.state, findDropZones(world.state, RULES.citygen));
    world.submit({ type: CMD_DROP_IN, firmId: 0, cellX: zone.cellX, cellY: zone.cellY });
    world.tick();
    // The drop lands on the HQ safehouse door: walk in and buy the cheapest
    // informant option. The bank rides on the command the way index.js
    // injects it at the socket layer.
    const agent = world.state.agents.find((a) => a.firmId === 0 && a.state === 1);
    world.submit({ type: 34, agentId: agent.id });                       // enter
    world.tick();
    // Heat intel always succeeds; askRival would be refused with no rival
    // deployed, and a refused buy must NOT debit.
    const option = RULES.payloads.dialogues[0].options.find((o) => o.effect?.type === "heatIntel");
    const idx = RULES.payloads.dialogues[0].options.indexOf(option);
    world.submit({ type: 36, agentId: agent.id, optionIdx: idx, bank: start });
    world.tick();
    assert.equal(store.get("test-world", 0).bank, start - option.cost,
      "the purchase was free — the reducer checks the bank but the server never debited it");
    assert.equal(world.viewFor(0).bank, start - option.cost,
      "the view's bank must follow the debit");

    // A REFUSED buy must not debit: askRival fails with no rival deployed.
    const rivalIdx = RULES.payloads.dialogues[0].options.findIndex(
      (o) => o.effect?.type === "revealRivalHq");
    world.submit({ type: 36, agentId: agent.id, optionIdx: rivalIdx, bank: start - option.cost });
    world.tick();
    assert.equal(store.get("test-world", 0).bank, start - option.cost,
      "a refused purchase took the money anyway");
    world.stop();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("zone picks predict the REAL landing with the engine's own rule (playtest 10)", () => {
  const { world } = hostedWorld();
  const { picks } = world.dropZoneReply(0);
  assert.ok(picks.length >= 2, "a multi-district world should offer several picks");
  const zones = findDropZones({ ...world.state, hqs: [], patrols: [] }, RULES.citygen);
  for (const p of picks) {
    assert.ok(zones.some((z) => z.cellX === p.cellX && z.cellY === p.cellY
      && z.districtId === p.districtId),
      `pick for district ${p.districtId} is not a real drop zone`);
    // The shown landing must be a safehouse DOOR — the same cell dropIn will
    // choose, since both run hqLandingFor against the same state.
    const door = world.state.buildings.find((b) => b.kind === 0
      && b.entranceX === p.landingX && b.entranceY === p.landingY);
    assert.ok(door, `pick for district ${p.districtId} predicts a landing off any safehouse door`);
    // And it IS the promise, when nobody is in the way (before_he_lands.test.js).
    const empty = { ...world.state, hqs: [], patrols: [] };
    const predicted = hqLandingFor(empty, p.cellX, p.cellY, RULES.hq);
    assert.equal(predicted.cellX, p.landingX);
    assert.equal(predicted.cellY, p.landingY);
  }
});

// ── Event delivery (the wire's own fog) — found in the 2026-08-27 sweep ────

test("agent-only events reach their OWNER, and only their owner", async () => {
  const { relevantTo } = await import("../server/world.js");
  const ownerOf = (id) => (id === 7 ? 2 : -1);
  // The four types that were mapped, tested client-side, and silently
  // DROPPED because they carry no firmId: the resolver is what delivers them.
  for (const type of ["waitedForDark", "assetExtracted", "agentUnseen"]) {
    assert.equal(relevantTo({ type, agentId: 7 }, 2, ownerOf), true,
      `${type} must reach the agent's own firm`);
    assert.equal(relevantTo({ type, agentId: 7 }, 0, ownerOf), false,
      `${type} must NOT leak to a rival`);
  }
  // Without a resolver (defensive default) the old behaviour stands.
  assert.equal(relevantTo({ type: "waitedForDark", agentId: 7 }, 2), false);
  // firmId still outranks everything, and world-scale still broadcasts.
  assert.equal(relevantTo({ type: "areaAlarm", firmId: 1 }, 1, ownerOf), true);
  assert.equal(relevantTo({ type: "heatChanged" }, 0, ownerOf), true);
});

test("the ledger settle skips AI purchases — cache money is not seat money", () => {
  // AI-1 funds AI purchases from the HQ cache inside the engine. The server's
  // settle loop must NOT also bill the ledger seat for that firm id — if a
  // human ever held the same seat, it would be THEIR bank being drained.
  const spent = [];
  const fakeLedger = { keptIn: () => ({}), seatingOf: () => null, carriedOf: () => null, recordSeating() {}, firmRecord: () => ({ bank: 200, upgrades: [] }), takeOverUpgrades() {}, spendBank: (w, f, a) => { spent.push([f, a]); return true; } };
  const world = new World({
    id: "settle-test", seed: 4711, size: 64, rules: RULES, ledger: fakeLedger,
    ...SEATS(0), now: () => 1_000_000,
  });
  world.state.firms[0].isAi = 1;
  world.state.firms[1].isAi = 0;
  const events = [
    { type: "dialogueChosen", firmId: 0, optionKey: "x", cost: 120 },   // AI: skip
    { type: "dialogueChosen", firmId: 1, optionKey: "x", cost: 30 },    // human: settle
  ];
  // What the engine does with either order; only who pays is the server's.
  world.run = ({ firmId }) => events.filter((e) => e.firmId === firmId);
  for (const firmId of [0, 1]) world.play({ type: CMD_BUY_ITEM, firmId, agentId: 0, itemIdx: 0 });
  assert.deepEqual(spent, [[1, 30]],
    "exactly the human purchase settles; the AI's cache purchase must not touch the ledger");
  world.stop();
});

// D69. Two debriefs exist: `engine/hq.js` builds one as its return value, and
// `server/world.js` rebuilds another from state when it sees `firmExtracted` —
// and it is the SERVER'S that reaches the ledger in production. Adding
// `completedThisTier` to the engine's alone would have left progression
// leaking with a green suite and a passing round-trip test, which is the
// "a guard only protects what it reads" defect exactly.
//
// DERIVED, not a hand-kept list: whatever `applyDebrief` consumes is what the
// server must supply, so the next field added is covered without editing this.
test("D69: the server's debrief supplies every field the ledger reads from one", () => {
  const strip = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const ledgerSrc = strip(readFileSync(join(ROOT, "server/ledger.js"), "utf8"));
  const worldSrc = strip(readFileSync(join(ROOT, "server/world.js"), "utf8"));

  const consumed = new Set();
  for (const m of ledgerSrc.matchAll(/\bdebrief\.([A-Za-z_$][\w$]*)/g)) consumed.add(m[1]);
  assert.ok(consumed.has("tierUnlocked") && consumed.has("completedThisTier"),
    `the scan found no debrief fields at all — the instrument is broken, not the code (${[...consumed]})`);

  const call = worldSrc.slice(worldSrc.indexOf("sendDebrief(e.firmId"));
  assert.ok(call.length > 0, "could not locate the server's debrief construction");
  const supplied = new Set();
  for (const m of call.slice(0, call.indexOf("});")).matchAll(/([A-Za-z_$][\w$]*)\s*:/g)) supplied.add(m[1]);

  for (const field of consumed) {
    assert.ok(supplied.has(field),
      `the ledger persists debrief.${field}, but the server never puts it in the debrief — `
      + `it will silently read 0 on every extraction`);
  }
});

// D70. The view must carry BOTH halves of tier progress. `completedThisTier`
// alone is unreadable — "3" means nothing without the gate it is counting
// toward — and the denominator is the contract machine's rule, so the client
// must be told it rather than recompute it from `unlockCompletions`.
test("D70: the view carries tier progress AND the gate it counts toward", () => {
  const { world } = hostedWorld();
  const cfg = world.rules.contracts;

  world.state.firms[0].tierUnlocked = 2;
  world.state.firms[0].completedThisTier = 3;
  let firm = world.viewFor(0).firm;
  assert.equal(firm.completedThisTier, 3, "progress toward the next tier is not in the view");
  assert.equal(firm.tierCompletionsNeeded, cfg.unlockCompletions[1],
    "the gate must come from the ruleset, at the CURRENT tier's index");

  // At the top tier there is nothing to progress toward, and a denominator
  // would invite the client to render a fraction that cannot ever complete.
  world.state.firms[0].tierUnlocked = cfg.phases.length;
  firm = world.viewFor(0).firm;
  assert.equal(firm.tierCompletionsNeeded, 0,
    "the top tier must report no gate, not the last one again");

  // The index is off-by-one prone: tier N reads unlockCompletions[N-1].
  world.state.firms[0].tierUnlocked = 1;
  assert.equal(world.viewFor(0).firm.tierCompletionsNeeded, cfg.unlockCompletions[0],
    "tier 1 must read the FIRST unlock count");
});
