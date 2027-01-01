// test/world_save.test.js — the world survives a restart (S10, D80/Q108): what is saved,
// what a damaged file does, what is kept when the city cannot go on, and that nobody is
// given away by it (D68).

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { World, seedOfSeason, nextSeasonSeed } from "../server/world.js";
import { LedgerStore } from "../server/ledger.js";
import { SaveFile } from "../server/save.js";
import { apply } from "../engine/reducer.js";
import { stepAiFirms } from "../engine/ai_firms.js";
import { hashState } from "../engine/snapshot.js";
import { hashStateLocal } from "./fixture_hash.js";
import { hqOf, leadAgent } from "../engine/hq.js";
import { noteFight, protectionTicksLeft } from "../engine/protection.js";
import { raidableFirms } from "../engine/raids.js";
import { TICKS_PER_DAY } from "../engine/season.js";
import {
  CMD_ACTIVATE_EVAC, CMD_ADVANCE_TICK, CMD_DIALOGUE_CHOICE, CMD_DROP_IN, CMD_ENTER_BUILDING, CMD_EXIT_BUILDING, CMD_MOVE, CMD_RECONNECT, CMD_RESUME, CMD_SEAT_FIRMS,
} from "../engine/commands.js";
import { RULES, tempFolder } from "./helpers.js";

const MINUTE = 60_000;
const GRACE = RULES.season.reconnectGraceTicks;

// One server's disk. `open` is a start of the server on it.
function disk(t, more = {}) {
  const dir = tempFolder("save");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const clock = { now: 1_800_000_000_000 }, said = [];
  const path = join(dir, "world.json");
  const open = (extra = {}) => {
    const { rules = RULES } = extra;
    const ledger = new LedgerStore(join(dir, "ledger.json"), { startingBank: 200 });
    const world = new World({ id: "w", seed: 4711, size: 48, rules, ledger, aiCount: 3, now: () => clock.now,
      seatSecret: "the same at every start", saves: new SaveFile(path, (line) => said.push(line)), saveSeconds: 60, ...more, ...extra });
    world.start = () => {};
    return world;
  };
  return { path, clock, said, open };
}
const run = (world, clock, ticks) => { for (let i = 0; i < ticks; i++) { clock.now += 100; world.tick(); } };
function hello(world, token = null) {
  const got = [], send = (m) => { got.push(m); };
  return { ...world.join(token, send), got, send };
}
function land(world, firmId) {
  const zone = world.dropZones().find((z) => world.state.hqs.every((h) =>
    Math.abs(h.cellX - z.cellX) + Math.abs(h.cellY - z.cellY) > 16));
  world.submit({ type: CMD_DROP_IN, firmId, cellX: zone.cellX, cellY: zone.cellY, ledger: world.ledgerOf(firmId) });
  world.tick();
  assert.ok(hqOf(world.state, firmId), "the test needs him in the city");
}
// Somebody at work among AI Firms, half an hour in.
function played(t, more) {
  const d = disk(t, more), world = d.open(), he = hello(world);
  land(world, he.firmId);
  run(world, d.clock, 9000);
  const { id } = leadAgent(world.state, he.firmId);
  world.submit({ type: CMD_MOVE, agentId: id, cellX: 20, cellY: 20 });
  run(world, d.clock, 40);
  // They pause between two sorties, now and then all at once.
  const oneIsIn = () => world.state.firms.some((f) => f.isAi && f.state !== 0);
  for (let waits = 0; !oneIsIn() && waits < 60; waits++) run(world, d.clock, 100);
  assert.ok(oneIsIn(), "the test needs an AI Firm in the city");
  return { ...d, world, he };
}
const plain = ({ rules, events, ...state }) => state;
// With the dice and the pauses of the one that was saved: those are new at every start (S10).
const asSaved = (state, saved) => ({ ...state, rng: saved.rng,
  firms: state.firms.map((f, i) => (f.isAi && f.state === 0 ? { ...f, aiNextDeployTick: saved.firms[i].aiNextDeployTick } : f)) });

// ── What was saved is what goes on ─────────────────────────────────────────

test("Q108: the city goes on as it was saved: but for the dice the same hash, and not a field different", (t) => {
  const { open, world, clock } = played(t);
  assert.ok(world.save());
  const saved = world.state;
  clock.now += 5000;
  const after = open();
  const same = asSaved(after.base, saved);
  assert.equal(hashState(same), hashState(saved));
  assert.equal(hashStateLocal(same), hashState(saved));
  assert.equal(after.loadedHash, hashState(saved));
  // The hash leaves things out on purpose. A restart may not.
  assert.deepStrictEqual(plain(same), plain(saved));
  assert.equal(after.base.rules, RULES);
  assert.equal(after.sleepingSince, null, "somebody is in the field, so it runs");
});

test("Q108: what was saved goes on to the same future; a server that starts from it goes on to one of its own", (t) => {
  const { open, world } = played(t);
  world.save();
  const after = open(), another = open();
  const onward = (from) => {
    let s = from;
    for (let i = 0; i < 3000; i++) s = apply(stepAiFirms(s, RULES, apply).state, { type: CMD_ADVANCE_TICK });
    return s;
  };
  const [one, other] = [onward(world.state), onward(asSaved(after.base, world.state))];
  assert.notEqual(hashState(one), hashState(world.state));
  assert.equal(hashState(other), hashState(one));
  assert.deepStrictEqual(plain(other), plain(one));
  assert.equal(new Set([one, onward(after.base), onward(another.base)].map((s) => JSON.stringify(s.agents))).size, 3);
  assert.equal(new Set([world.state, after.base, another.base].map((s) => JSON.stringify(s.rng))).size, 3);
});

test("Q108: who comes back finds his agent, his cache and his orders where they were", (t) => {
  const { open, world, he } = played(t);
  hqOf(world.state, he.firmId).cacheResources = 77;
  const before = { ...leadAgent(world.state, he.firmId) };
  world.save();
  const again = open(), back = hello(again, he.issued.token);
  assert.equal(back.firmId, he.firmId);
  const { view } = again.welcomeFor(back.firmId);
  assert.deepEqual([view.agents[0].id, view.agents[0].x, view.agents[0].y, view.agents[0].state],
    [before.id, before.x, before.y, before.state]);
  assert.equal(view.hq.cacheResources, 77);
  assert.deepEqual(leadAgent(again.state, he.firmId).route, before.route);
});

test("Q108: jobs done before the restart are in the debrief after it", (t) => {
  const { open, world, he } = played(t);
  world.completedFor = new Map([[he.firmId, 2]]);
  world.completedKindFor = new Map([[he.firmId, [0, 2]]]);
  world.save();
  const again = open(), back = hello(again, he.issued.token);
  again.settle([{ type: "firmExtracted", firmId: he.firmId, banked: 0, emergency: 0 }]);
  const { ledger } = back.got.find((m) => m.type === "debrief");
  assert.deepEqual([ledger.contractsCompleted, ledger.completedByKind[1]], [2, 2]);
});

test("a debrief that did not get out of a closing connection waits for him, once", (t) => {
  const { open } = disk(t), world = open(), he = hello(world);
  world.seats.get(he.firmId).send = () => false;
  world.sendDebrief(he.firmId, { firmId: he.firmId, banked: 50 });
  assert.equal(world.takeDebrief(he.firmId).ledger.bank, 250);
  assert.equal(world.takeDebrief(he.firmId), null);
});

// ── When, and what of the log ──────────────────────────────────────────────

test("Q108: every minute, and at once when the ledger was written for a player", (t) => {
  const { open, clock, path } = disk(t), world = open(), he = hello(world);
  const at = () => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8").split("\n")[1]).state.tick : null);
  run(world, clock, 1);
  const first = at();
  run(world, clock, 400);
  assert.equal(at(), first, "it is written at every tick");
  run(world, clock, 200);
  assert.ok(at() >= 600);
  land(world, he.firmId);
  assert.equal(at(), world.state.tick, "his landing: the ledger keeps the Firm for him");
  run(world, clock, 5);
  const { id: agentId } = leadAgent(world.state, he.firmId);
  world.submit({ type: CMD_ENTER_BUILDING, agentId });
  world.submit({ type: CMD_DIALOGUE_CHOICE, agentId, optionIdx: 1 });
  world.tick();
  assert.equal(world.viewFor(he.firmId).bank, 170, "the test needs a purchase");
  assert.equal(at(), world.state.tick, "his money is gone, so what he bought is saved too");
  world.submit({ type: CMD_EXIT_BUILDING, agentId });
  world.submit({ type: CMD_ACTIVATE_EVAC, firmId: he.firmId });
  run(world, clock, RULES.hq.evacHoldTicks + 5);
  assert.equal(world.state.firms[he.firmId].state, 0);
  const home = he.got.findLast((m) => m.type === "view" && m.events.some((e) => e.type === "firmExtracted")).view.tick;
  assert.ok(at() >= home && at() < home + 5, "his cache is in the bank, so it must not be in the city too");
  world.unseat(he.firmId, he.send);
  assert.notEqual(world.sleepingSince, null);
  assert.equal(at(), world.state.tick, "falling asleep");
});

test("Q108: the log is no longer than the time since the last save, and leads from there to here", (t) => {
  const { world, clock } = played(t);
  assert.ok(world.commandLog.length <= 700, `${world.commandLog.length} records`);
  run(world, clock, 300);
  let replay = world.base;
  for (const command of world.commandLog) {
    if (command.type === CMD_ADVANCE_TICK) replay = stepAiFirms(replay, RULES, apply).state;
    replay = apply(replay, command);
  }
  assert.ok(world.commandLog.length > 100);
  assert.equal(hashState(replay), world.stateHash());
});

test("Q108: a disk that cannot be written to stops neither the world nor the bound on the log", (t) => {
  const { clock, open } = disk(t), said = [];
  const world = open({ saves: new SaveFile("/dev/null/no/such/place.json", (line) => said.push(line)) });
  hello(world);
  run(world, clock, 2000);
  assert.equal(world.state.tick, 2000);
  assert.ok(world.commandLog.length <= 700);
  assert.equal(said.filter((line) => /not saved/.test(line)).length, 1, "it is said, and not every minute");
  assert.equal(world.save(), false);
});

// ── Damage ─────────────────────────────────────────────────────────────────

test("Q108: a damaged save is never loaded half-way: the one before it, else a fresh city, and it is said which", (t) => {
  const { world, clock, path, open, said } = played(t);
  world.save();
  const older = world.stateHash();
  run(world, clock, 50);
  world.save();
  const newer = world.stateHash(), good = readFileSync(path);
  const flipped = Buffer.from(good); flipped[good.length >> 1] ^= 1;
  const previous = readFileSync(`${path}.prev`);
  for (const [what, bytes] of Object.entries({ truncated: good.subarray(0, good.length >> 1), "a bit flipped": flipped,
    empty: Buffer.alloc(0), "not ours": Buffer.from("{}"), "the first line only": good.subarray(0, 65) })) {
    writeFileSync(path, bytes); writeFileSync(`${path}.prev`, previous);
    said.length = 0;
    const after = open();
    assert.equal(after.loadedHash, older, what);
    assert.match(said.join("\n"), /damaged/);
    assert.match(said.join("\n"), /the one before it/);
    assert.deepEqual(readFileSync(`${path}.refused`), bytes, "it is put aside, to be looked at");
    after.save();
    assert.equal(open().loadedHash, hashState(after.base), "and the next save is a good one");
  }
  writeFileSync(path, good); writeFileSync(`${path}.prev`, "nonsense");
  assert.equal(open().loadedHash, newer);
  writeFileSync(path, "nonsense"); writeFileSync(`${path}.prev`, "nonsense");
  said.length = 0;
  const fresh = open();
  assert.equal(fresh.state.hqs.length, 0);
  assert.match(said.join("\n"), /begins again/);
});

test("Q108: the newest save missing, as after a crash between two renames: the one before it", (t) => {
  const { world, path, open } = played(t);
  world.save();
  const hash = world.stateHash();
  world.save();
  rmSync(path);
  assert.equal(open().loadedHash, hash);
});

test("Q108: a save that is whole but says something else than its own hash is not loaded", (t) => {
  const { world, path, open, said } = played(t);
  const { write } = SaveFile.prototype;
  world.saves.write = function forged(save) { write.call(this, { ...save, hash: "0000000000000000" }); };
  world.save(); world.save();
  assert.equal(open().state.hqs.length, 0);
  assert.match(said.join("\n"), /damaged/);
  assert.ok(existsSync(`${path}.refused`));
});

// ── When the city cannot go on ─────────────────────────────────────────────

const nextEra = { rules: { ...RULES, version: "sm-era-next" } };

test("Q108: another era ends the sorties, and not the season: its day, city, Firms and tiers stay", (t) => {
  const { world, clock, open, he, said } = played(t);
  const { ledger } = world, day = 9;
  world.state = { ...world.state, tick: day * TICKS_PER_DAY };
  ledger.applyDebrief("w", { firmId: he.firmId, banked: 300, reputationDelta: 4, tierUnlocked: 3, completedThisTier: 2 }, 5, world.personOf(he.firmId));
  world.save();
  const ai = world.state.firms.filter((f) => f.isAi);
  clock.now += 3600_000;
  const after = open(nextEra);
  assert.match(said.join("\n"), /sm-era-next/);
  assert.equal(after.standing().day, day);
  assert.equal(after.state.tick, day * TICKS_PER_DAY + 36000, "the hour the server was away counts, as sleep does");
  assert.deepEqual([after.state.hqs.length, after.state.agents.filter((a) => a.state).length], [0, 0]);
  assert.deepEqual(after.state.map.cells, world.state.map.cells);
  assert.deepEqual(after.state.firms.map((f) => [f.nameId, f.isAi]), world.state.firms.map((f) => [f.nameId, f.isAi]));
  for (const { id, tierUnlocked, reputation, completedThisTier } of ai) {
    const now = after.state.firms[id];
    assert.deepEqual([now.tierUnlocked, now.reputation, now.completedThisTier], [tierUnlocked, reputation, completedThisTier]);
    assert.ok(now.aiNextDeployTick >= after.state.tick, "it would land at the first tick");
    assert.ok(now.aiNextDeployTick <= after.state.tick + RULES.ai_firms.deployment.minGapTicks);
  }
  assert.equal(after.state.firms[he.firmId].tierUnlocked, 3);
  assert.ok(after.state.contractPool.every((c) => c.expiresTick <= 0 || c.expiresTick > after.state.tick), "a job that has run out");
  const back = hello(after, he.issued.token);
  assert.equal(back.firmId, he.firmId);
  assert.equal(after.ledgerOf(he.firmId).bank, 500);
  const landed = new Set();
  for (let i = 0; i < RULES.ai_firms.deployment.minGapTicks + 10; i++) {
    run(after, clock, 1);
    for (const f of after.state.firms) if (f.isAi && f.state) landed.add(f.id);
  }
  assert.equal(landed.size, 3, "the AI Firms come back to work");
});

test("Q108: whoever was in the city is told that his sortie ended, until he lands again; nobody else is", (t) => {
  const { world, clock, open, he } = played(t);
  const home = hello(world);
  world.save();
  open(nextEra);                                   // and restarted once more before he looks
  const after = open(nextEra);
  const [back, other] = [hello(after, he.issued.token), hello(after, home.issued.token)];
  assert.equal(after.briefingFor(back.firmId).sortieLost, true);
  assert.equal(after.briefingFor(back.firmId).sortieLost, true, "also when the page is loaded again");
  assert.ok(!after.briefingFor(other.firmId).sortieLost);
  land(after, back.firmId);
  assert.ok(!after.briefingFor(back.firmId).sortieLost);
  assert.ok(open().briefingFor(back.firmId).sortieLost, "and again when that sortie is ended too");
});

test("Q108: both saves lost: the day of the season is in the ledger", (t) => {
  const { world, clock, path, open } = played(t);
  world.state = { ...world.state, tick: 20 * TICKS_PER_DAY };
  world.save();
  rmSync(path); rmSync(`${path}.prev`, { force: true });
  clock.now += 2 * 86400_000;
  assert.equal(open().standing().day, 22);
});

test("Q108: a season that ran out while the server was away is over when it is back", (t) => {
  const { world, clock, open } = played(t);
  world.state = { ...world.state, tick: 27 * TICKS_PER_DAY };
  world.save();
  clock.now += 2 * 86400_000;
  const after = open(nextEra);
  assert.deepEqual([after.standing().season, after.standing().day], [2, 0]);
  assert.equal(after.seed, nextSeasonSeed(4711, 2));
});

test("Q108: a server that starts in a later season without a save builds that season's city", (t) => {
  assert.equal(seedOfSeason(4711, 1), 4711);
  assert.equal(seedOfSeason(4711, 3), nextSeasonSeed(nextSeasonSeed(4711, 2), 3));
  const { open, path } = disk(t), world = open();
  world.rotateSeason();
  assert.ok(existsSync(path), "a new season is saved at once");
  const cells = world.state.map.cells;
  assert.deepEqual(open().state.map.cells, cells);
  rmSync(path);
  rmSync(`${path}.prev`, { force: true });
  const fresh = open();
  assert.equal(fresh.standing().season, 2);
  assert.deepEqual(fresh.state.map.cells, cells);
});

test("Q108: a save of another city, season, world or ledger is put aside, not played", (t) => {
  const cases = {
    seed: (d) => d.open({ seed: 90210 }), size: (d) => d.open({ size: 64 }), world: (d) => d.open({ id: "x" }),
    season: (d) => { d.world.ledger.setSeason("w", 2); return d.open(); },
    "the season's number alone": (d) => { const { ledger } = d.world; ledger.data.worlds.w.season = 2; ledger.save(); return d.open(); },
    ledger: (d) => { rmSync(d.world.ledger.path); return d.open(); },
  };
  for (const [what, start] of Object.entries(cases)) {
    const d = played(t);
    d.world.save(); d.world.save();
    const after = start(d);
    assert.equal(after.state.hqs.length, 0, what);
    assert.ok(existsSync(`${d.path}.refused`), what);
    assert.ok(!existsSync(`${d.path}.prev`), `${what}: an older one of the same must not be found later`);
    assert.match(d.said.join("\n"), /begins again/, what);
  }
});

test("Q108: STREET_ATTACKS as the server is started with it, also in a city that goes on", (t) => {
  const { world, open } = played(t, { streetAttacks: "on" });
  world.save();
  assert.equal(open({ streetAttacks: "off" }).state.streetAttacks, 0);
});

test("Q108: an empty city sleeps on through a restart, and ages by all of it when somebody comes", (t) => {
  const { open, clock } = disk(t), world = open(), he = hello(world);
  run(world, clock, 5);
  const { tick } = world.state;
  world.unseat(he.firmId, he.send);
  clock.now += 10 * MINUTE;
  const after = open();
  assert.notEqual(after.sleepingSince, null);
  clock.now += 10 * MINUTE;
  hello(after);
  assert.equal(after.state.tick, tick + 12000);
});

test("Q108: somebody was connected and had not landed: nobody is there now, so the city sleeps from the save on", (t) => {
  const { open, clock } = disk(t), world = open();
  hello(world);
  run(world, clock, 5);
  world.save();
  clock.now += 10 * MINUTE;
  const after = open();
  assert.notEqual(after.sleepingSince, null);
  hello(after);
  assert.equal(after.state.tick, 6005);
});

// ── Nobody was there: the server went away, not the players ────────────────

test("Q108: after a restart everybody in the city is shielded as D31 shields one who drops out, a fight or not", (t) => {
  const { open, world, he, clock } = played(t);
  noteFight(world.state, [he.firmId]);
  world.save();
  const after = open();
  assert.deepEqual(after.commandLog, [{ type: CMD_RESUME }], "it is a command, so a replay knows it");
  const inCity = after.state.firms.filter((f) => f.state !== 0);
  assert.ok(inCity.some((f) => f.isAi) && inCity.some((f) => !f.isAi));
  for (const f of inCity) assert.equal(protectionTicksLeft(after.state, f.id), GRACE, `Firm ${f.id}`);
  for (const f of after.state.firms.filter((x) => x.state === 0)) assert.equal(protectionTicksLeft(after.state, f.id), 0);
  assert.deepEqual(raidableFirms(after.state), [], "D31: nobody plans a raid on one of them meanwhile");
  const back = hello(after, he.issued.token);
  assert.ok(after.commandLog.some((c) => c.type === CMD_RECONNECT));
  assert.equal(protectionTicksLeft(after.state, back.firmId), GRACE, "whose shield ends when he is back is a person");
  run(after, clock, GRACE + 1);
  assert.equal(protectionTicksLeft(after.state, back.firmId), 0);
});

test("D68: a restart, in the same era or another, tells nobody who is a person", (t) => {
  for (const era of [{}, nextEra]) {
    const { clock, open } = disk(t);
    const w = open(), [a, b] = [hello(w), hello(w)];
    land(w, a.firmId); land(w, b.firmId);
    // Everybody has done well: two people, and the AI Firms that work for nobody.
    for (const f of w.state.firms.filter((x) => x.isAi || x.state)) Object.assign(f, { tierUnlocked: 3, reputation: 40, completedThisTier: 1 });
    for (const p of [a, b]) {
      w.ledger.applyDebrief("w", { firmId: p.firmId, tierUnlocked: 3, reputationDelta: 40, completedThisTier: 1 }, 1, w.personOf(p.firmId));
    }
    w.save();
    const after = open(era), watcher = hello(after, a.issued.token);
    if (!after.state.firms[a.firmId].state) land(after, a.firmId);
    hello(after, b.issued.token);
    if (!after.state.firms[b.firmId].state) land(after, b.firmId);
    for (const f of after.state.firms.filter((x) => x.isAi)) f.aiNextDeployTick = after.state.tick;
    run(after, clock, 30);
    const rows = after.viewFor(watcher.firmId).firms;
    assert.equal(rows.length, 4, "the test needs all of them in the city");
    assert.deepEqual(rows.map((r) => r.tier), [3, 3, 3, 3], era.rules ? "another era" : "the same era");
    assert.ok(rows.every((r) => r.nameId >= 0));
  }
});

test("Q108: the AI Firms are the ones they were, and whoever is at home lands after a new pause", (t) => {
  const { open, world } = played(t);
  const ai = (w) => w.state.firms.filter((f) => f.isAi).map((f) => [f.id, f.nameId, f.aiPersonality]);
  const starts = world.ledger.seatingOf("w").starts;
  const [away] = world.state.firms.filter((f) => f.isAi);
  Object.assign(away, { state: 0, hqId: -1, aiNextDeployTick: world.state.tick + 1 });
  world.save();
  const after = open(), { pauseMinTicks, pauseMaxTicks } = RULES.ai_firms.deployment;
  assert.deepEqual(ai(after), ai(world));
  assert.equal(after.ledger.seatingOf("w").starts, starts + 1);
  const lands = [after, open(), open()].map((w) => w.state.firms[away.id].aiNextDeployTick - w.state.tick);
  assert.ok(lands.every((wait) => wait >= pauseMinTicks && wait <= pauseMaxTicks) && new Set(lands).size === 3, lands.join());
  assert.ok(!after.commandLog.some((c) => c.type === CMD_SEAT_FIRMS));
});

test("Q108: who is connected is not saved, and neither is anything the server keeps to itself", (t) => {
  const { path, world, he } = played(t);
  world.save();
  const text = readFileSync(path, "utf8");
  for (const secret of [he.issued.token, world.personOf(he.firmId), world.seatSecret]) assert.ok(!text.includes(secret));
});
