// test/money.test.js — nothing is had for less than its price, and what a Firm has paid it
// has paid (S10, S11). Prices are the engine's; the bank is the ledger's.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { World } from "../server/world.js";
import { LedgerStore } from "../server/ledger.js";
import { SaveFile } from "../server/save.js";
import { admitCommand } from "../server/admit.js";
import { hashState } from "../engine/snapshot.js";
import { createHq } from "../engine/hq.js";
import { AGENT_HELD, AGENT_INSIDE } from "../engine/state.js";
import {
  CMD_ACTIVATE_EVAC, CMD_BUY_ITEM, CMD_DIALOGUE_CHOICE, CMD_DROP_IN, CMD_EXTRACT, CMD_PAY_BAIL, CMD_REDROP,
} from "../engine/commands.js";
import { connect, hostedServer, tempDir, until } from "./live_server.js";
import { RULES, SEATS } from "./helpers.js";

const VENDOR = RULES.payloads.shops.find((s) => s.id === "vendor").catalog;
const INFORMANT = RULES.payloads.dialogues.find((d) => d.id === "informant").options;
const HEAT = INFORMANT.findIndex((o) => o.effect.type === "heatIntel");
const RIVAL = INFORMANT.findIndex((o) => o.effect.type === "revealRivalHq");
const BANK = 200;
const PRICED = ["itemBought", "dialogueChosen", "coverBought", "bailPaid"];
const spent = (events) => events.filter((e) => PRICED.includes(e.type)).reduce((sum, e) => sum + e.cost, 0);

// Puts his agent inside a building of that kind.
function goInside(state, firmId, kind) {
  const building = state.buildings.find((b) => b.kind === kind);
  state.districts[building.districtId].heat = 0;
  const agent = state.agents.find((a) => a.firmId === firmId && a.state !== 0);
  Object.assign(agent, { state: AGENT_INSIDE, insideBuildingId: building.id, route: [], routeIdx: 0 });
  return agent.id;
}

function inTheCity(t) {
  const dir = mkdtempSync(join(tmpdir(), "sm-money-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ledger = new LedgerStore(join(dir, "ledger.json"), { startingBank: BANK });
  const world = new World({ id: "w", seed: 4711, size: 64, rules: RULES, ledger, now: () => 1_000_000, ...SEATS(3) });
  world.start = () => {};
  const got = [], { firmId } = world.join(null, (m) => { got.push(m); });
  const send = (raw) => {
    const { command, error } = admitCommand({ firmId, ...raw }, firmId, world, ledger);
    assert.equal(error, undefined);
    world.submit(command);
  };
  const land = () => { const z = world.autoDropZone(firmId); send({ type: CMD_DROP_IN, cellX: z.cellX, cellY: z.cellY }); };
  land();
  world.tick();
  assert.equal(world.state.firms[firmId].state, 1, "the test needs him in the city");
  const agent = () => world.state.agents.find((a) => a.firmId === firmId && a.state !== 0);
  return { dir, ledger, world, firmId, got, send, land, agent, bank: () => ledger.firmRecord("w", firmId).bank };
}
const refusals = (events) => events.filter((e) => e.type === "rejected").map((e) => e.reason);

test("orders for more than he has, all in one tick: he gets what his bank covers, and pays for all of it", (t) => {
  const { world, firmId, send, bank } = inTheCity(t), agentId = goInside(world.state, firmId, 1);
  VENDOR.forEach((_, itemIdx) => send({ type: CMD_BUY_ITEM, agentId, itemIdx }));
  assert.ok(VENDOR.reduce((sum, i) => sum + i.cost, 0) > 2 * BANK, "the test needs him to want too much");
  const events = world.tick();
  assert.ok(spent(events) > 0 && spent(events) <= BANK, `goods for ${spent(events)}`);
  assert.equal(bank(), BANK - spent(events));
  assert.equal(new Set(refusals(events)).size, 1);
  assert.equal(refusals(events)[0], "cannot_afford");
  assert.equal(world.viewFor(firmId).bank, bank());
});

test("the same order again and again in one tick is paid for each time it is carried out", (t) => {
  const { world, firmId, send, bank } = inTheCity(t), agentId = goInside(world.state, firmId, 0);
  const { cost } = INFORMANT[HEAT], times = Math.floor(BANK / cost);
  for (let i = 0; i < times + 5; i++) send({ type: CMD_DIALOGUE_CHOICE, agentId, optionIdx: HEAT });
  const events = world.tick();
  assert.equal(events.filter((e) => e.type === "dialogueChosen").length, times);
  assert.equal(bank(), BANK - times * cost);
  assert.equal(refusals(events).length, 5);
});

test("a new face and goods at once, and bail asked for twice", (t) => {
  const { world, firmId, send, bank, agent } = inTheCity(t);
  const agentId = goInside(world.state, firmId, 2);
  for (let i = 0; i < 3; i++) send({ type: CMD_BUY_ITEM, agentId, itemIdx: 0 });
  assert.equal(spent(world.tick()), RULES.combat.coverShop.cost);
  const left = BANK - RULES.combat.coverShop.cost;
  assert.equal(bank(), left);

  Object.assign(agent(), { state: AGENT_HELD, insideBuildingId: -1, holdingSiteId: world.state.holdingSites[0].id });
  for (let i = 0; i < 3; i++) send({ type: CMD_PAY_BAIL, agentId });
  const events = world.tick(), paid = events.filter((e) => e.type === "bailPaid");
  assert.equal(paid.length, 1);
  assert.equal(bank(), left - paid[0].cost);
});

test("Q144: the informant is paid for every rival he names and for no refusal", (t) => {
  const { world, firmId, send, bank } = inTheCity(t), agentId = goInside(world.state, firmId, 0);
  const others = [1, 2].map((n) => (firmId + n) % world.state.firms.length), mine = world.state.hqs.find((h) => h.firmId === firmId);
  world.state.hqs = [mine, ...others.map((id, i) => createHq(900 + i, id, mine.cellX > 32 ? 2 : 60, 2 + i * 30, -1))];
  for (let i = 0; i < 4; i++) send({ type: CMD_DIALOGUE_CHOICE, agentId, optionIdx: RIVAL });
  const events = world.drain();
  assert.equal(new Set(events.filter((e) => e.type === "rivalHqRevealed").map((e) => e.hqId)).size, 2);
  assert.deepEqual(refusals(events), ["all_known", "all_known"]);
  assert.equal(bank(), BANK - 2 * INFORMANT[RIVAL].cost);
});

test("Q151: with nothing in the bank he stays in custody, whatever the cache holds; an AI's Firm is bailed out of its cache", (t) => {
  const { world, ledger, firmId, send, agent, bank } = inTheCity(t), held = agent(), hq = world.state.hqs.find((h) => h.firmId === firmId);
  ledger.spendBank("w", firmId, BANK);
  hq.cacheResources = 400;
  Object.assign(held, { state: AGENT_HELD, holdingSiteId: world.state.holdingSites[0].id });
  send({ type: CMD_PAY_BAIL, agentId: held.id });
  assert.deepEqual(refusals(world.drain()), ["cannot_afford"]);
  const now = () => [agent().state, world.state.hqs.find((h) => h.firmId === firmId).cacheResources, bank()];
  assert.deepEqual(now(), [AGENT_HELD, 400, 0]);
  world.state.firms[firmId].isAi = 1;
  world.submit({ type: CMD_PAY_BAIL, firmId, agentId: held.id });
  world.drain();
  assert.equal(now()[0], 1);
  assert.ok(now()[1] < 400);
});

test("what cannot be paid for is not had: the city is as it was before the order", (t) => {
  const { world, ledger, firmId, send, bank } = inTheCity(t), agentId = goInside(world.state, firmId, 1);
  ledger.spendBank = () => false;
  const { tick } = world.state, hash = world.stateHash(), log = world.commandLog.length;
  send({ type: CMD_BUY_ITEM, agentId, itemIdx: 0 });
  assert.deepEqual(refusals(world.drain()), ["cannot_afford"]);
  assert.deepEqual([world.state.tick, world.stateHash(), world.commandLog.length, bank()], [tick, hash, log, BANK]);
});

test("the log holds the bank an order was carried out with, so that a replay refuses what was refused", (t) => {
  const { world, firmId, send } = inTheCity(t), agentId = goInside(world.state, firmId, 1);
  for (let i = 0; i < 2; i++) send({ type: CMD_BUY_ITEM, agentId, itemIdx: 0 });
  world.tick();
  const banks = world.commandLog.filter((c) => c.type === CMD_BUY_ITEM).map((c) => c.bank);
  assert.deepEqual(banks, [BANK, BANK - VENDOR[0].cost]);
});

test("home and out again in one tick: he lands with what he has just come home with", (t) => {
  const { world, ledger, firmId, send, land } = inTheCity(t);
  send({ type: CMD_ACTIVATE_EVAC });
  world.tick();
  const hq = world.state.hqs.find((h) => h.firmId === firmId);
  Object.assign(hq, { evacTicks: 0, cacheResources: 70 });
  Object.assign(world.state.firms[firmId], { tierUnlocked: 2, completedThisTier: 3 });
  send({ type: CMD_EXTRACT });
  land();
  world.tick();
  const firm = world.state.firms[firmId], kept = ledger.firmRecord("w", firmId);
  assert.equal(firm.state, 1, "the test needs him in the city again");
  assert.deepEqual([firm.tierUnlocked, firm.completedThisTier, firm.reputation], [2, 3, RULES.hq.reputation.cleanExtract]);
  assert.equal(kept.bank, BANK + 70);
});

test("Q48: the standing a replacement costs is gone for the season, not for the sortie", (t) => {
  const { world, ledger, firmId, send, agent } = inTheCity(t);
  Object.assign(agent(), { state: AGENT_HELD, holdingSiteId: world.state.holdingSites[0].id });
  send({ type: CMD_REDROP });
  assert.ok(world.tick().some((e) => e.type === "agentRedropped"));
  assert.equal(world.state.firms[firmId].reputation, -RULES.combat.bail.redropReputationHit);
  assert.equal(ledger.firmRecord("w", firmId).reputation, world.state.firms[firmId].reputation);
});

test("a ledger that cannot be written for a while stops nothing, is said once, and loses nothing", (t) => {
  const { dir, world, ledger, firmId, send, bank } = inTheCity(t), agentId = goInside(world.state, firmId, 0);
  const said = [], { path } = ledger;
  ledger.say = (line) => said.push(line);
  ledger.path = join(dir, "no", "such", "place.json");
  const buy = () => { send({ type: CMD_DIALOGUE_CHOICE, agentId, optionIdx: HEAT }); return world.tick(); };
  const { tick } = world.state;
  for (let i = 0; i < 3; i++) assert.equal(spent(buy()), INFORMANT[HEAT].cost);
  assert.equal(world.state.tick, tick + 3);
  assert.equal(said.length, 1, said.join("\n"));
  assert.match(said[0], /ledger.*not (saved|written)/);
  ledger.path = path;
  buy();
  assert.equal(JSON.parse(readFileSync(path, "utf8")).firms[`w:${firmId}`].bank, bank());
  assert.equal(bank(), BANK - 4 * INFORMANT[HEAT].cost);
});

// The save of a stopped server, changed, and whole again.
function editSave(dir, change) {
  const path = join(dir, "ledger.world-sample.json"), file = new SaveFile(path);
  const save = file.load(() => null);
  change(save.state);
  assert.ok(file.write({ ...save, hash: hashState({ ...save.state, rules: RULES }) }));
}

test("over a real socket: a burst of orders buys no more than the bank covers", async (t) => {
  const dir = tempDir(t), first = await hostedServer(t, {}, dir), he = await connect(first.port), { firmId, token } = he.welcome;
  he.send({ type: "dropZones" });
  const { auto } = await he.next("dropZones");
  he.send({ type: "command", command: { type: CMD_DROP_IN, firmId, cellX: auto.cellX, cellY: auto.cellY } });
  await until("the landing", () => he.got.find((m) => m.view?.agents?.length));
  await first.stop();
  let agentId;
  editSave(dir, (state) => { agentId = goInside(state, firmId, 1); });

  const second = await hostedServer(t, {}, dir), back = await connect(second.port, token);
  assert.equal(back.welcome.view.bank, BANK);
  // In one piece, so that they arrive in one.
  back.socket._socket.cork();
  for (let round = 0; round < 3; round++) {
    VENDOR.forEach((_, itemIdx) => back.send({ type: "command", command: { type: CMD_BUY_ITEM, agentId, itemIdx, bank: 9999 } }));
  }
  back.socket._socket.uncork();
  const events = () => back.got.flatMap((m) => m.events ?? []);
  await until("every answer", () => events().filter((e) => e.type === "itemBought" || e.type === "rejected").length >= VENDOR.length * 3);
  assert.ok(spent(events()) > 0 && spent(events()) <= BANK, `goods for ${spent(events())}`);
  await until("the bank", () => back.got.findLast((m) => m.type === "view").view.bank === BANK - spent(events()));
  await second.stop();
  assert.equal(JSON.parse(readFileSync(join(dir, "ledger.json"), "utf8")).firms[`sample:${firmId}`].bank, BANK - spent(events()));
});
