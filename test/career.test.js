// test/career.test.js — recognition and career follow the person, not the Firm (S10,
// D33, D80/Q112).

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { World } from "../server/world.js";
import { LedgerStore } from "../server/ledger.js";
import { admitCommand } from "../server/admit.js";
import { claimWithCode } from "../server/identity.js";
import { CMD_DROP_IN } from "../engine/commands.js";
import { RULES, SEATS } from "./helpers.js";

const START = 200;
function place(t) {
  const dir = mkdtempSync(join(tmpdir(), "sm-career-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "ledger.json");
  return { path, open: () => new LedgerStore(path, { startingBank: START }) };
}
const sortie = (firmId, more = {}) => ({ firmId, banked: 300, reputationDelta: 4, recognition: 90, tierUnlocked: 2,
  completedThisTier: 1, contractsCompleted: 3, completedByKind: [1, 0, 2, 0, 0, 0], ...more });
const CAREER = ["recognition", "contractsCompleted", "seasonsPlayed", "sorties", "bankedTotal", "completedByKind"];
const career = (led) => Object.fromEntries(CAREER.map((k) => [k, led[k]]));
const NONE = { recognition: 0, contractsCompleted: 0, seasonsPlayed: 0, sorties: 0, bankedTotal: 0, completedByKind: [0, 0, 0, 0, 0, 0] };

test("Q112: next season the Firm goes to a stranger without its first player's career, and he has it with another", (t) => {
  const { open } = place(t), ledger = open();
  const world = new World({ id: "w", seed: 4711, size: 48, rules: RULES, ledger, now: () => 1_000_000, ...SEATS(3) });
  world.start = () => {};
  const hello = (token) => { const send = () => {}; return { ...world.join(token, send), send }; };

  const anna = hello(null);
  world.keep(anna.firmId);
  world.sendDebrief(anna.firmId, sortie(anna.firmId));
  assert.equal(world.ledgerOf(anna.firmId).bank, START + 300);
  world.unseat(anna.firmId, anna.send);
  world.rotateSeason();

  world.pick = () => world.freeFirms().findIndex((f) => f.id === anna.firmId);
  const bo = hello(null);
  assert.equal(bo.firmId, anna.firmId, "the test needs her Firm to go to a stranger");
  world.pick = () => 0;
  const back = hello(anna.issued.token);
  assert.notEqual(back.firmId, anna.firmId);

  assert.deepEqual(career(world.briefingFor(bo.firmId).ledger), NONE);
  const hers = world.briefingFor(back.firmId).ledger;
  assert.deepEqual(career(hers), { recognition: 90, contractsCompleted: 3, seasonsPlayed: 1, sorties: 1, bankedTotal: 300,
    completedByKind: [1, 0, 2, 0, 0, 0] });
  assert.deepEqual([hers.bank, hers.tierUnlocked, hers.completedThisTier, hers.reputation], [START, 1, 0, 0], "D33");

  // She lands with it, in the Firm she has now.
  const zone = world.dropZones()[0];
  const { command } = admitCommand({ type: CMD_DROP_IN, firmId: back.firmId, cellX: zone.cellX, cellY: zone.cellY },
    back.firmId, world, ledger);
  world.submit(command);
  world.drain();
  assert.equal(world.state.firms[back.firmId].recognition, 90);

  // And in another browser, and after a restart.
  const again = open(), { token } = claimWithCode(again, anna.issued.recoveryCode);
  assert.equal(again.get("w", 9, again.whoIs(token, "w").person).recognition, 90);
});

test("Q112: a sortie that ends is written to the Firm and to whoever played it, and to nobody else", (t) => {
  const { open } = place(t), ledger = open();
  ledger.applyDebrief("w", sortie(4), 10, "anna");
  ledger.applyDebrief("w", sortie(4, { recognition: 20, completedThisTier: 0 }), 20, "bo");
  assert.deepEqual([ledger.get("w", 4, "anna").recognition, ledger.get("w", 4, "bo").recognition], [90, 20]);
  assert.deepEqual([ledger.get("w", 4, "anna").sorties, ledger.get("w", 4, "bo").sorties], [1, 1]);
  assert.equal(ledger.get("w", 4, "bo").bank, START + 600, "the bank is the Firm's");
  assert.deepEqual(career(ledger.get("w", 4)), NONE);
  assert.deepEqual(career(open().get("other world", 7, "anna")), career(ledger.get("w", 4, "anna")), "one person on one server");
});

// ── A save from before ─────────────────────────────────────────────────────

const old = (firmId, more = {}) => ({ worldId: "w", firmId, reputation: 5, recognition: 40, tierUnlocked: 3, completedThisTier: 2,
  bank: 90, contractsCompleted: 7, heldAgentIds: [], lastExtractTick: 5, seasonsPlayed: 1, sorties: 4, bankedTotal: 800,
  completedByKind: [3, 1, 0, 0, 2, 1], ...more });
const HIS = career(old(0));
// In those files a person is the plain hash of his code; the ledger keys it when it opens one.
const people = (...given) => Object.fromEntries(given.map(([person, firmId], i) => [`token ${i}`, { recoveryHash: person, firmId }]));

function migrated(t, data) {
  const { path, open } = place(t);
  writeFileSync(path, JSON.stringify({ version: 2, ...data }));
  return { path, open, store: open() };
}

test("Q112: an older save: the career goes to whoever has the Firm, bank and tier stay with the Firm", (t) => {
  const { path, open, store } = migrated(t, { worlds: { w: { season: 2, kept: { 5: "anna" } } },
    firms: { "w:5": old(5) }, tokens: people(["anna", 5]) });
  for (const ledger of [store, open()]) {
    const led = ledger.get("w", 5, ledger.codeKey.personOf("anna"));
    assert.deepEqual(career(led), HIS);
    assert.deepEqual([led.bank, led.tierUnlocked, led.completedThisTier, led.reputation], [90, 3, 2, 5]);
    assert.deepEqual(career(ledger.get("w", 5, ledger.codeKey.personOf("bo"))), NONE);
  }
  assert.ok(!("recognition" in JSON.parse(readFileSync(path, "utf8")).firms["w:5"]), "it is in the file twice");
  assert.equal(JSON.parse(readFileSync(`${path}.v2`, "utf8")).firms["w:5"].recognition, 40, "the file as it was is kept beside it");
});

test("Q112: two people on one Firm in an older save: all of it to whom the Firm is kept for, else to the first", (t) => {
  const firms = { "w:5": old(5) }, tokens = people(["anna", 5], ["bo", 5]);
  const kept = migrated(t, { worlds: { w: { season: 1, kept: { 5: "bo" } } }, firms, tokens }).store;
  assert.deepEqual([career(kept.get("w", 5, kept.codeKey.personOf("bo"))), career(kept.get("w", 5, kept.codeKey.personOf("anna")))], [HIS, NONE]);
  for (const worlds of [{}, { w: { season: 2, kept: {} } }]) {
    const { store } = migrated(t, { worlds, firms, tokens });
    assert.deepEqual([career(store.get("w", 5, store.codeKey.personOf("anna"))), career(store.get("w", 5, store.codeKey.personOf("bo")))], [HIS, NONE]);
  }
});

test("Q112: an older save: somebody with two Firms has both careers, and one nobody owns is left alone", (t) => {
  const { store, path } = migrated(t, { worlds: { w: { season: 2, kept: {}, firmOf: { anna: 8 } } },
    firms: { "w:5": old(5), "w:8": old(8, { recognition: 60, seasonsPlayed: 2 }), "w:9": old(9) }, tokens: people(["anna", 5]) });
  assert.deepEqual(career(store.get("w", 8, store.codeKey.personOf("anna"))), { recognition: 60, contractsCompleted: 14, seasonsPlayed: 2, sorties: 8,
    bankedTotal: 1600, completedByKind: [6, 2, 0, 0, 4, 2] });
  assert.equal(JSON.parse(readFileSync(path, "utf8")).firms["w:9"].recognition, 40);
});

test("a new ledger leaves no copy of an older one beside it", (t) => {
  const { path, open } = place(t);
  open().applyDebrief("w", sortie(1), 1, "anna");
  open();
  assert.ok(!existsSync(`${path}.v2`));
});

test("Q112: work done in a season that ended is not counted for whoever has the Firm in the next", (t) => {
  const world = new World({ id: "w", seed: 4711, size: 48, rules: RULES, ledger: place(t).open(), now: () => 1_000_000, ...SEATS(3) });
  world.start = () => {};
  const join = (pick) => { const got = []; world.pick = pick; const { firmId } = world.join(null, (m) => got.push(m)); return { firmId, got }; };
  const happens = (event) => { const { drain } = world; world.drain = () => { world.settle([event]); return [event]; }; world.tick(); world.drain = drain; };
  const { firmId } = join(() => 0);
  happens({ type: "contractCompleted", firmId, kind: 2 });
  world.pick = () => 5;
  world.rotateSeason();
  const next = join(() => world.freeFirms().findIndex((f) => f.id === firmId));
  assert.equal(next.firmId, firmId);
  happens({ type: "firmExtracted", firmId, banked: 0, emergency: 0 });
  const { ledger } = next.got.find((m) => m.type === "debrief");
  assert.deepEqual([ledger.sorties, ledger.contractsCompleted, ledger.completedByKind[2]], [1, 0, 0]);
});
