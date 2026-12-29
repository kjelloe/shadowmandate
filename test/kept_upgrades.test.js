// test/kept_upgrades.test.js — what a Firm has paid for stays with its bank until the season
// ends, a new era included (S10, D91/Q162). Prices and effects are the engine's.

import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { World } from "../server/world.js";
import { LedgerStore } from "../server/ledger.js";
import { SaveFile } from "../server/save.js";
import { restoreCopy, writeCopy } from "../server/copies.js";
import { serverPaths } from "../server/paths.js";
import { apply } from "../engine/reducer.js";
import { stepAiFirms } from "../engine/ai_firms.js";
import { hashState } from "../engine/snapshot.js";
import { hqOf } from "../engine/hq.js";
import { cameraReachPct, loadedSpeedMul, stepNoise } from "../engine/upgrades.js";
import { AGENT_ACTIVE, AGENT_HELD, AGENT_INSIDE } from "../engine/state.js";
import {
  CMD_ACTIVATE_EVAC, CMD_ADVANCE_TICK, CMD_BUY_ITEM, CMD_DROP_IN, CMD_EXTRACT, CMD_PAY_BAIL, CMD_REDROP,
} from "../engine/commands.js";
import { overlayRows } from "../client/js/models.js";
import { connect, hostedServer, tempDir, until } from "./live_server.js";
import { RULES, SEATS } from "./helpers.js";

const VENDOR = RULES.payloads.shops.find((s) => s.id === "vendor");
const itemOf = (slot) => VENDOR.catalog.findIndex((i) => i.effect.slot === slot);
const priceOf = (slot) => VENDOR.catalog[itemOf(slot)].cost;
const BANK = 1000, DAY = 86_400_000;
const NEXT_ERA = { rules: { ...RULES, version: "sm-era-next" } };

function goInside(state, firmId, kind = 1) {
  const building = state.buildings.find((b) => b.kind === kind);
  state.districts[building.districtId].heat = 0;
  const agent = state.agents.find((a) => a.firmId === firmId && a.state !== 0);
  Object.assign(agent, { state: AGENT_INSIDE, insideBuildingId: building.id, route: [], routeIdx: 0 });
  return agent.id;
}

// One server's disk, and whoever plays on it.
function host(t, { bank = BANK, more = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "sm-kept-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let clock = 1_800_000_000_000;
  const paths = serverPaths({ LEDGER_PATH: join(dir, "ledger.json"), WORLD: "w" });
  const h = {
    dir, paths, said: [],
    later: (ms) => { clock += ms; },
    now: () => clock,
    // A start of the server, on this disk or on what another one held at some moment.
    start(extra = {}, at = paths) {
      h.ledger = new LedgerStore(at.ledger, { startingBank: bank, say: (l) => h.said.push(l) });
      h.world = new World({ id: "w", seed: 4711, size: 48, rules: RULES, ledger: h.ledger, now: () => clock, seatSecret: "the same",
        saves: new SaveFile(at.world, (l) => h.said.push(l)), ...SEATS(3), ...more, ...extra });
      h.world.start = () => {};
      return h.world;
    },
    // The disk as it is now, for a server that dies at this moment.
    diskNow() {
      const copy = mkdtempSync(join(tmpdir(), "sm-kept-dead-"));
      t.after(() => rmSync(copy, { recursive: true, force: true }));
      cpSync(dir, copy, { recursive: true });
      return serverPaths({ LEDGER_PATH: join(copy, "ledger.json"), WORLD: "w" });
    },
    hello(token = null) {
      const got = [], send = (m) => { got.push(m); }, joined = h.world.join(token, send);
      return { token, ...joined.issued, firmId: joined.firmId, error: joined.error, got, send };
    },
    order: (command) => { assert.ok(h.world.submit(command).queued); return h.world.tick(); },
    land(firmId) {
      const { cellX, cellY } = h.world.autoDropZone(firmId);
      h.order({ type: CMD_DROP_IN, firmId, cellX, cellY });
      assert.equal(h.firm(firmId).state, 1, "the test needs him in the city");
    },
    buy: (firmId, slot) => h.order({ type: CMD_BUY_ITEM, agentId: goInside(h.world.state, firmId), itemIdx: itemOf(slot) }),
    goHome(firmId) {
      const agent = h.world.state.agents.find((a) => a.firmId === firmId && a.state !== 0);
      const hq = hqOf(h.world.state, firmId);
      Object.assign(agent, { state: AGENT_ACTIVE, insideBuildingId: -1, x: hq.cellX * 256 + 128, y: hq.cellY * 256 + 128 });
      h.order({ type: CMD_ACTIVATE_EVAC, firmId });
      hqOf(h.world.state, firmId).evacTicks = 0;
      h.order({ type: CMD_EXTRACT, firmId });
      assert.equal(h.firm(firmId).state, 0, "the test needs him at home");
    },
    firm: (firmId) => h.world.state.firms[firmId],
    owned: (firmId) => h.firm(firmId).upgrades,
    record: (firmId) => h.ledger.firmRecord("w", firmId),
    onDisk: (at = paths) => JSON.parse(readFileSync(at.ledger, "utf8")),
  };
  h.start();
  return h;
}
// Somebody in the city with one upgrade.
function shopper(t, options) {
  const h = host(t, options), he = h.hello();
  h.land(he.firmId);
  assert.ok(h.buy(he.firmId, "sneak").some((e) => e.type === "upgradeBought"), "the test needs him to have bought it");
  return { h, he, firmId: he.firmId, bank: (options?.bank ?? BANK) - priceOf("sneak") };
}
// The files of a server from before this was built: version 5, and nothing about upgrades.
function asBefore(at) {
  const data = JSON.parse(readFileSync(at.ledger, "utf8"));
  data.version = 5;
  for (const led of Object.values(data.firms)) delete led.upgrades;
  for (const world of Object.values(data.worlds)) delete world.hasUpgrades;
  writeFileSync(at.ledger, JSON.stringify(data));
}
const editSave = (at, change) => {
  const file = new SaveFile(at.world), save = file.load(() => null);
  change(save);
  assert.ok(file.write({ ...save, hash: hashState({ ...save.state, rules: RULES }) }));
};

// ── Paid and recorded is one thing ─────────────────────────────────────────

test("Q162: the price and what it bought are one write to the ledger", (t) => {
  const { h, firmId, bank } = shopper(t), writes = [], { save } = h.ledger;
  h.ledger.save = function () { save.call(this); const { bank, upgrades } = h.onDisk().firms[`w:${firmId}`]; writes.push([bank, upgrades]); };
  h.world.submit({ type: CMD_BUY_ITEM, agentId: goInside(h.world.state, firmId), itemIdx: itemOf("jammer") });
  h.world.drain();
  assert.deepEqual(writes, [[bank - priceOf("jammer"), ["sneak", "jammer"]]]);
});

test("Q162: an order that is refused, by the engine or by the bank, records nothing", (t) => {
  const { h, firmId, bank } = shopper(t);
  assert.ok(h.buy(firmId, "sneak").some((e) => e.reason === "already_owned"));
  h.ledger.spendBank("w", firmId, bank);
  assert.ok(h.buy(firmId, "carry").some((e) => e.reason === "cannot_afford"));
  assert.deepEqual([h.record(firmId).upgrades, h.owned(firmId), h.record(firmId).bank], [["sneak"], ["sneak"], 0]);
  const { spendBank } = h.ledger;
  h.ledger.data.firms[`w:${firmId}`].bank = 500;
  h.ledger.spendBank = () => false;
  h.buy(firmId, "carry");
  h.ledger.spendBank = spendBank;
  assert.deepEqual([h.record(firmId).upgrades, h.owned(firmId), h.record(firmId).bank], [["sneak"], ["sneak"], 500]);
});

for (const [era, extra] of [["the same era", {}], ["the next era", NEXT_ERA]]) {
  test(`Q162: the server dies after the ledger was written and before the world was: he has paid and has it, in ${era}`, (t) => {
    const h = host(t), { firmId } = h.hello();
    h.land(firmId);
    h.world.save();
    h.world.submit({ type: CMD_BUY_ITEM, agentId: goInside(h.world.state, firmId), itemIdx: itemOf("carry") });
    h.world.drain();
    const dead = h.diskNow();
    assert.deepEqual(new SaveFile(dead.world).load(() => null).state.firms[firmId].upgrades, [], "the test needs a world from before");
    h.start(extra, dead);
    assert.deepEqual([h.record(firmId).bank, h.owned(firmId)], [BANK - priceOf("carry"), ["carry"]]);
  });

  test(`Q162: the ledger could not be written, the world could, and the server dies: he has not paid and has it not, in ${era}`, (t) => {
    const h = host(t), { firmId } = h.hello(), { path } = h.ledger;
    h.land(firmId);
    h.ledger.path = join(h.dir, "no", "such", "place.json");
    h.buy(firmId, "carry");
    assert.deepEqual([h.record(firmId).bank, h.owned(firmId)], [BANK - priceOf("carry"), ["carry"]], "it stops nothing while it runs");
    const dead = h.diskNow();
    assert.deepEqual(new SaveFile(dead.world).load(() => null).state.firms[firmId].upgrades, ["carry"], "the test needs a world from after");
    h.ledger.path = path;
    h.start(extra, dead);
    assert.deepEqual([h.record(firmId).bank, h.owned(firmId)], [BANK, []]);
  });
}

test("Q162: a ledger that is written again after a while has the price and the goods", (t) => {
  const { h, firmId, bank } = shopper(t), { path } = h.ledger;
  h.ledger.path = join(h.dir, "no", "such", "place.json");
  h.buy(firmId, "jammer");
  assert.deepEqual(h.onDisk().firms[`w:${firmId}`].upgrades, ["sneak"]);
  h.ledger.path = path;
  h.ledger.save();
  const { bank: left, upgrades } = h.onDisk().firms[`w:${firmId}`];
  assert.deepEqual([left, upgrades], [bank - priceOf("jammer"), ["sneak", "jammer"]]);
});

// ── Never twice, never lost ────────────────────────────────────────────────

test("Q162: another era: owned, working, not for sale again, the bank as it was; and once more after that", (t) => {
  const { h, he, firmId } = shopper(t);
  h.buy(firmId, "jammer"); h.buy(firmId, "carry");
  const bank = BANK - ["sneak", "jammer", "carry"].reduce((sum, slot) => sum + priceOf(slot), 0);
  h.world.save();
  h.start(NEXT_ERA);
  h.world.save();
  h.start({ rules: { ...RULES, version: "sm-era-after" } });
  assert.match(h.said.join("\n"), /of era sm-era-next/);
  const back = h.hello(he.token), { view } = h.world.welcomeFor(back.firmId);
  assert.equal(back.firmId, firmId);
  assert.deepEqual([view.firm.upgrades, view.bank], [["sneak", "jammer", "carry"], bank]);
  assert.ok(VENDOR.catalog.filter((i) => i.effect.type === "upgrade").length === 3, "the test needs all of them");
  assert.equal(overlayRows(VENDOR, false, view.firm.upgrades).filter((r) => r.owned).length, 3, "the page says OWNED");
  h.land(firmId);
  const { state } = h.world, agent = state.agents.find((a) => a.firmId === firmId && a.state !== 0);
  assert.deepEqual([stepNoise(state, RULES.agents, agent, "move"), loadedSpeedMul(state, RULES.agents, agent), cameraReachPct(state, agent)],
    [RULES.upgrades.sneak.moveNoiseRadius, RULES.upgrades.carry.speedMul, RULES.upgrades.jammer.cameraReachPct]);
  assert.ok(h.buy(firmId, "sneak").some((e) => e.reason === "already_owned"));
  assert.deepEqual([h.owned(firmId), h.record(firmId).bank], [["sneak", "jammer", "carry"], bank]);
  // Nobody else has got anything.
  assert.ok(state.firms.every((f) => f.id === firmId || !f.upgrades.length));
});

test("Q162: home, out again, a replacement, bail, a restart and a city asleep neither take nor double it", (t) => {
  const { h, he, firmId } = shopper(t), has = (when) => {
    assert.deepEqual([h.owned(firmId), h.record(firmId).upgrades], [["sneak"], ["sneak"]], when);
  };
  const lock = () => Object.assign(h.world.state.agents.find((a) => a.firmId === firmId && a.state !== 0 && a.state !== AGENT_HELD),
    { state: AGENT_HELD, insideBuildingId: -1, holdingSiteId: h.world.state.holdingSites[0].id }).id;
  h.goHome(firmId); has("extraction");
  h.land(firmId); has("landing");
  const agentId = lock();
  assert.deepEqual(h.order({ type: CMD_PAY_BAIL, firmId, agentId }).filter((e) => /bail|rejec/.test(e.type)).map((e) => e.reason ?? e.type), ["bailPaid"]); has("bail");
  lock();
  assert.ok(h.order({ type: CMD_REDROP, firmId }).some((e) => e.type === "agentRedropped")); has("a replacement");
  h.world.save(); h.start(); has("a restart");
  h.hello(he.token);
  h.goHome(firmId);
  h.world.unseat(firmId, [...h.world.seats.values()][0].send);
  h.world.tick();
  assert.notEqual(h.world.sleepingSince, null, "the test needs it asleep");
  has("sleep");
  h.later(DAY); h.start(); has("a restart in its sleep");
  h.hello(he.token); has("waking");
});

for (const [era, extra] of [["the same era", {}], ["another era", NEXT_ERA]]) {
  test(`Q162: what the ledger hands over is in the state a replay starts from, and the log leads from there to here, in ${era}`, (t) => {
    const { h, he, firmId } = shopper(t);
    h.world.save();
    let agentId;
    editSave(h.paths, (save) => { agentId = goInside(save.state, firmId); save.state.firms[firmId].upgrades = []; });
    h.start(extra);
    h.world.save = () => true;                       // or the replay starts later
    const { base } = h.world;
    assert.deepEqual(base.firms[firmId].upgrades, ["sneak"]);
    h.hello(he.token);
    if (h.firm(firmId).state) h.order({ type: CMD_BUY_ITEM, agentId, itemIdx: itemOf("carry") });
    else h.land(firmId);
    for (let i = 0; i < 40; i++) h.world.tick();
    let state = base;
    for (const command of h.world.commandLog) {
      if (command.type === CMD_ADVANCE_TICK) state = stepAiFirms(state, h.world.rules, apply).state;
      state = apply(state, command);
    }
    assert.equal(hashState(state), h.world.stateHash());
    assert.deepEqual([state.firms[firmId].upgrades, h.record(firmId).upgrades], Array(2).fill(extra.rules ? ["sneak"] : ["sneak", "carry"]));
  });
}

// ── Whose, and until when ──────────────────────────────────────────────────

test("Q162, D33: a new season has none of them, and neither has the person's career", (t) => {
  const { h, he, firmId } = shopper(t), { person } = h.ledger.whoIs(he.token, "w");
  h.goHome(firmId);
  assert.ok(!("upgrades" in h.ledger.data.people[person]));
  h.world.rotateSeason();
  const none = () => {
    assert.ok(h.world.state.firms.every((f) => !f.upgrades.length));
    for (const f of h.world.state.firms) assert.deepEqual(h.record(f.id).upgrades, []);
  };
  none();
  h.start(); none();
  h.start(NEXT_ERA); none();
});

test("Q162: a season that ran out while the server was away, over a new era", (t) => {
  const { h } = shopper(t);
  h.world.state = { ...h.world.state, tick: 27 * 864_000 };
  h.world.save();
  h.later(2 * DAY);
  h.start(NEXT_ERA);
  assert.equal(h.world.standing().season, 2);
  assert.ok(h.world.state.firms.every((f) => !f.upgrades.length));
});

test("Q162, Q150: a Firm given to somebody else has its upgrades with its bank, over a new era as well", (t) => {
  const { h, he, firmId, bank } = shopper(t);
  h.goHome(firmId);
  h.world.unseat(firmId, he.send);
  h.later(8 * DAY);
  h.world.freeFirms = () => [];
  const heir = h.hello();
  assert.equal(heir.firmId, firmId, "the test needs him to get that one");
  assert.deepEqual([h.owned(firmId), h.record(firmId).bank], [["sneak"], bank]);
  h.world.unseat(firmId, heir.send);
  h.world.save();
  assert.ok(!h.world.kept.has(firmId), "the test needs a Firm that is nobody's");
  h.start(NEXT_ERA);
  assert.deepEqual([h.owned(firmId), h.record(firmId).bank], [["sneak"], bank]);
});

// ── A ledger from before ───────────────────────────────────────────────────

for (const [era, extra] of [["the same era", {}], ["another era", NEXT_ERA]]) {
  test(`Q162: a ledger from before has them in the world only: taken over at the first start, in ${era}, once`, (t) => {
    const { h, firmId, bank } = shopper(t);
    h.world.save();
    asBefore(h.paths);
    h.start(extra);
    const led = h.onDisk().firms[`w:${firmId}`];
    assert.deepEqual([h.owned(firmId), led.upgrades, led.bank, h.onDisk().version], [["sneak"], ["sneak"], bank, 6]);
    // From now on the ledger says it, and what a world has beyond that was not paid for.
    h.world.save();
    editSave(h.paths, (save) => { save.era = extra.rules?.version ?? save.era; save.state.firms[firmId].upgrades = ["sneak", "carry"]; });
    h.start(extra);
    assert.deepEqual([h.owned(firmId), h.record(firmId).upgrades], [["sneak"], ["sneak"]]);
  });
}

test("Q162: nothing is taken over from a world that is not this one's: another season, city, ledger, or a damaged one", (t) => {
  const cases = {
    season: (save) => { save.season = 2; }, seed: (save) => { save.seed = 1; },
    ledger: (save) => { save.state.firms[0].nameId += 1; }, "ledger and era": (save) => { save.state.firms[0].nameId += 1; save.era = "sm-era-0"; }, "season and era": (save) => { save.season = 2; save.era = "sm-era-0"; },
  };
  for (const [what, change] of Object.entries(cases)) {
    const { h } = shopper(t);
    h.world.save();
    asBefore(h.paths);
    editSave(h.paths, change);
    h.start();
    assert.ok(h.world.state.firms.every((f) => !f.upgrades.length), what);
  }
  const { h } = shopper(t);
  h.world.save();
  asBefore(h.paths);
  const file = new SaveFile(h.paths.world), save = file.load(() => null);
  file.write({ ...save, hash: "0".repeat(16) });
  rmSync(h.paths.previous, { force: true });
  h.start();
  assert.ok(h.world.state.firms.every((f) => !f.upgrades.length), "a state that is not the one it names");
});

test("Q162: a new city with an old ledger notes that there is nothing to take over", (t) => {
  const { h, firmId } = shopper(t);
  asBefore(h.paths);
  rmSync(h.paths.world); rmSync(h.paths.previous, { force: true });
  h.start();
  assert.deepEqual(h.owned(firmId), []);
  const { path } = h.ledger;
  h.land(firmId);
  h.ledger.path = join(h.dir, "no", "such", "place.json");
  h.buy(firmId, "carry");
  h.ledger.path = path;
  h.start();
  assert.deepEqual([h.owned(firmId)], [[]], "bought with nothing on record");
});

test("Q162: a take-over that cannot be written stops the start, and changes nothing", (t) => {
  const { h, firmId } = shopper(t);
  h.world.save();
  asBefore(h.paths);
  const files = () => [h.paths.ledger, h.paths.world].map((p) => readFileSync(p, "utf8")), before = files();
  const { write } = LedgerStore.prototype;
  t.after(() => { LedgerStore.prototype.write = write; });
  LedgerStore.prototype.write = function () { this.path = join(h.dir, "no", "such", "place.json"); write.call(this); };
  assert.throws(() => h.start(NEXT_ERA), /ENOENT/);
  LedgerStore.prototype.write = write;
  assert.deepEqual(files(), before);
  h.start(NEXT_ERA);
  assert.deepEqual(h.owned(firmId), ["sneak"]);
});

// It writes its own version, leaves a record it has not touched and drops from the others what
// it does not know. In its city he has what was in the save, or nothing if that was of another era.
for (const [what, recorded, inTheWorld] of [["it wrote his record", undefined, ["sneak", "carry"]], ["it did not", ["sneak"], ["sneak", "carry"]],
  ["it began the city again", ["sneak"], ["carry"]]]) {
  test(`Q162: back to a server from before and forward again, ${what}: what was bought there and here is kept, once`, (t) => {
    const { h, firmId, bank } = shopper(t), data = h.onDisk(), left = bank - priceOf("carry");
    h.world.save();
    data.version = 5;
    data.firms[`w:${firmId}`] = { ...data.firms[`w:${firmId}`], bank: left, upgrades: recorded };
    writeFileSync(h.paths.ledger, JSON.stringify(data));
    editSave(h.paths, (save) => { save.state.firms[firmId].upgrades = inTheWorld; });
    h.start();
    assert.deepEqual([h.owned(firmId), h.record(firmId).upgrades, h.record(firmId).bank], [["sneak", "carry"], ["sneak", "carry"], left]);
  });
}

test("Q162: in a new season too, what the ledger does not have was not paid for", (t) => {
  const { h, he } = shopper(t), { path } = h.ledger;
  h.world.rotateSeason();
  const firmId = h.world.firmOf(he.send);
  h.land(firmId);
  h.ledger.path = join(h.dir, "no", "such", "place.json");
  h.buy(firmId, "carry");
  h.ledger.path = path;
  h.start();
  assert.deepEqual([h.owned(firmId), h.record(firmId).bank], [[], BANK]);
});

test("Q162: an AI Firm's are its world's business: a restart leaves them, and the ledger has no word of them", (t) => {
  const { h } = shopper(t), { id } = h.world.state.firms.find((f) => f.isAi);
  h.world.save();
  asBefore(h.paths);
  editSave(h.paths, (save) => { save.state.firms[id].upgrades = ["carry"]; });
  h.start();
  assert.deepEqual([h.owned(id), h.onDisk().firms[`w:${id}`]], [["carry"], undefined]);
});

for (const [age, change] of [["from before", asBefore], ["of today", () => {}]]) {
  test(`Q162: a daily copy ${age}, put back: the upgrades and the bank of that day`, async (t) => {
    const { h, firmId, bank } = shopper(t);
    h.world.save();
    change(h.paths);
    await writeCopy(h.paths, "2026-12-28", h.now());
    h.start();
    h.buy(firmId, "carry");
    h.world.save();
    await restoreCopy(h.paths, "2026-12-28");
    const day = h.diskNow();
    h.start();
    assert.deepEqual([h.owned(firmId), h.record(firmId).upgrades, h.record(firmId).bank], [["sneak"], ["sneak"], bank]);
    h.start(NEXT_ERA, day);
    assert.deepEqual([h.owned(firmId), h.record(firmId).upgrades, h.record(firmId).bank], [["sneak"], ["sneak"], bank]);
  });
}

// ── The real server ────────────────────────────────────────────────────────

test("Q162: the real server: bought, stopped, started with another era, landed: owned, working, and paid for once", async (t) => {
  const dir = tempDir(t), root = join(dir, "next"), here = new URL("..", import.meta.url).pathname;
  for (const part of ["server", "engine", "shared", "data", "package.json"]) cpSync(join(here, part), join(root, part), { recursive: true });
  symlinkSync(join(here, "node_modules"), join(root, "node_modules"));
  const ruleset = join(root, "data", "ruleset.json"), text = readFileSync(ruleset, "utf8"), next = text.replace(RULES.version, "sm-era-999");
  assert.notEqual(next, text);
  writeFileSync(ruleset, next);
  const at = serverPaths({ LEDGER_PATH: join(dir, "ledger.json") });
  const land = async (tab, { firmId }) => {
    tab.send({ type: "dropZones" });
    const { auto } = await tab.next("dropZones");
    tab.send({ type: "command", command: { type: CMD_DROP_IN, firmId, cellX: auto.cellX, cellY: auto.cellY } });
    await until("the landing", () => tab.got.find((m) => m.view?.agents?.length));
  };

  const first = await hostedServer(t, {}, dir), he = await connect(first.port), { firmId, token } = he.welcome;
  await land(he, he.welcome);
  await first.stop();
  let agentId;
  editSave(at, (save) => { agentId = goInside(save.state, firmId); });
  const second = await hostedServer(t, {}, dir), again = await connect(second.port, token);
  again.send({ type: "command", command: { type: CMD_BUY_ITEM, agentId, itemIdx: itemOf("sneak") } });
  await until("the upgrade", () => again.got.find((m) => m.view?.firm?.upgrades.length));
  const { bank } = again.got.findLast((m) => m.view).view;
  assert.equal(bank, RULES.hq.startingBank - priceOf("sneak"));
  await second.stop();

  const third = await hostedServer(t, {}, dir, root);
  assert.equal((await third.get("/version")).ruleset, "sm-era-999");
  const back = await connect(third.port, token), { view, briefing } = back.welcome;
  assert.deepEqual([back.welcome.firmId, briefing.sortieLost, view.firm.upgrades, view.bank], [firmId, true, ["sneak"], bank]);
  await land(back, back.welcome);
  await third.stop();
  const { state } = new SaveFile(at.world).load(() => null), agent = state.agents.find((a) => a.firmId === firmId && a.state !== 0);
  assert.equal(stepNoise({ ...state, rules: RULES }, RULES.agents, agent, "move"), RULES.upgrades.sneak.moveNoiseRadius);
  const led = JSON.parse(readFileSync(at.ledger, "utf8")).firms[`sample:${firmId}`];
  assert.deepEqual([led.bank, led.upgrades], [bank, ["sneak"]]);
});
