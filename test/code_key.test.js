// test/code_key.test.js — what a stolen ledger says about recovery codes: nothing, without
// a second file (S10). Codes from before go on working.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LedgerStore } from "../server/ledger.js";
import { claimWithCode, hashCode, issueIdentity } from "../server/identity.js";

function place(t) {
  const dir = mkdtempSync(join(tmpdir(), "sm-key-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "ledger.json");
  return { dir, path, open: (more) => new LedgerStore(path, { startingBank: 200, ...more }) };
}
const text = (path) => readFileSync(path, "utf8");
const plainHash = (code) => createHash("sha256").update(code).digest("hex");

test("the ledger has no hash of a code that somebody could try codes against", (t) => {
  const { path, open } = place(t), ledger = open();
  const { recoveryCode } = issueIdentity(ledger, 4);
  assert.ok(!text(path).includes(plainHash(recoveryCode)));
  assert.ok(!text(path).includes(recoveryCode));
  assert.ok(!text(path).includes(text(`${path}.key`).trim()), "the key is in the file it protects");
  assert.equal(statSync(`${path}.key`).mode & 0o077, 0, "others can read the key");
  assert.equal(claimWithCode(open(), recoveryCode).firmId, 4, "and it works, after a restart too");
  assert.equal(claimWithCode(open(), "amber-amber-amber-amber-amber-amber").error, "unknown_code");
});

test("two servers do not write one code alike", (t) => {
  const [a, b] = [place(t).open(), place(t).open()];
  assert.notEqual(a.codeKey.personOf(hashCode("walnut-ferry-quartz-ember")), b.codeKey.personOf(hashCode("walnut-ferry-quartz-ember")));
});

test("a ledger from before: every code works, everybody has his Firm and career, and no old hash is left", (t) => {
  const { path, open } = place(t);
  const codes = ["walnut-ferry-quartz-ember", "amber-anchor-atlas-beacon-bishop-borough"], [anna, bo] = codes.map(plainHash);
  const career = (recognition) => ({ recognition, contractsCompleted: 7, seasonsPlayed: 1, sorties: 4, bankedTotal: 800, completedByKind: [3, 1, 0, 0, 2, 1] });
  writeFileSync(path, JSON.stringify({ version: 3, firms: { "w:3": { bank: 90, tierUnlocked: 2 } },
    people: { [anna]: career(40), [bo]: career(9) },
    tokens: { t1: { recoveryHash: anna, firmId: 1 }, t2: { recoveryHash: bo, firmId: 5 }, t3: { recoveryHash: anna, firmId: 1 } },
    worlds: { w: { season: 2, kept: { 3: anna, 6: null }, firmOf: { [anna]: 3 }, givenAnew: true } } }));
  for (const ledger of [open(), open()]) {
    const who = claimWithCode(ledger, codes[0]), { person, firmId } = ledger.whoIs(who.token, "w");
    assert.equal(firmId, 3);
    assert.deepEqual(ledger.whoIs("t1", "w"), { person, firmId: 3 });
    assert.deepEqual(ledger.keptIn("w"), { 3: person, 6: null });
    assert.deepEqual([ledger.get("w", 3, person).recognition, ledger.get("w", 3, person).bank], [40, 90]);
    assert.equal(ledger.careerOf(ledger.whoIs(claimWithCode(ledger, codes[1]).token, "w").person).recognition, 9);
  }
  for (const old of [anna, bo]) assert.ok(!text(path).includes(old));
});

// ── The tokens browsers play with (D81/Q121) ──────────────────────────────

test("Q121: the ledger has no token that somebody could play with", (t) => {
  const { path, open } = place(t), ledger = open(), { token, recoveryCode } = issueIdentity(ledger, 4);
  const other = claimWithCode(ledger, recoveryCode).token;
  for (const secret of [token, other]) assert.ok(!text(path).includes(secret));
  for (const known of [ledger, open()]) for (const mine of [token, other]) assert.equal(known.whoIs(mine, "w").firmId, 4);
  for (const listed of Object.keys(ledger.data.tokens)) assert.equal(ledger.whoIs(listed, "w"), null, "what the file says is a token itself");
  for (const none of [null, 7, {}, "", "__proto__", token.toUpperCase()]) assert.equal(ledger.whoIs(none, "w"), null);
  assert.ok(!Object.keys(place(t).open().data.tokens).length);
});

test("Q121: two servers do not write one token alike, and a token is not written like a code", (t) => {
  const [a, b] = [place(t).open(), place(t).open()], same = "0123456789abcdef".repeat(4);
  assert.notEqual(a.codeKey.tokenOf(same), b.codeKey.tokenOf(same));
  assert.notEqual(a.codeKey.tokenOf(same), a.codeKey.personOf(same));
});

test("Q121: a ledger from before: every browser goes on, in the order they came, and no token is left readable", (t) => {
  const { path, open } = place(t);
  const { codeKey } = open();                      // a version 4 file has its key already
  const old = ["9".repeat(32), "a1".repeat(16), "0b".repeat(16)];
  const people = [codeKey.personOf(plainHash("one")), codeKey.personOf(plainHash("two"))];
  writeFileSync(path, JSON.stringify({ version: 4, codeKey: codeKey.name, firms: { "w:5": { bank: 90 } }, people: {},
    tokens: { [old[0]]: { recoveryHash: people[0], firmId: 5 }, [old[1]]: { recoveryHash: people[1], firmId: 5 }, [old[2]]: { recoveryHash: people[1], firmId: 6 } },
    worlds: {} }));
  for (const ledger of [open(), open()]) {
    assert.deepEqual(old.map((token) => ledger.whoIs(token, "w")),
      [{ person: people[0], firmId: 5 }, { person: people[1], firmId: 5 }, { person: people[1], firmId: 6 }]);
    assert.deepEqual(ledger.keptIn("w"), { 5: people[0] }, "the first it was given to");
    assert.deepEqual(ledger.exposedCopies(), []);
  }
  for (const token of old) assert.ok(!text(path).includes(token));
});

test("Q121: a copy of an old ledger that still lies there is named, for as long as it does", (t) => {
  const { dir, path, open } = place(t);
  writeFileSync(path, JSON.stringify({ version: 2, firms: { "w:1": { bank: 90, recognition: 3 } }, worlds: {},
    tokens: { ["ab".repeat(16)]: { recoveryHash: plainHash("one"), firmId: 1 } } }));
  assert.deepEqual(open().exposedCopies(), ["ledger.json.v2"], "the one it makes itself when careers are split");
  const { codeKey } = open();
  const row = { recoveryHash: codeKey.personOf(plainHash("x")), firmId: 1 };
  writeFileSync(join(dir, "old-ledger.json"), JSON.stringify({ version: 4, codeKey: codeKey.name, tokens: { ["cd".repeat(16)]: row } }));
  writeFileSync(join(dir, "ledger.json.bak"), JSON.stringify({ version: 3, tokens: { [codeKey.tokenOf("x")]: row } }));
  // Nothing in these tells anybody anything.
  writeFileSync(join(dir, "ledger-new.json"), JSON.stringify({ version: 5, codeKey: codeKey.name, tokens: { [codeKey.tokenOf("x")]: row } }));
  writeFileSync(join(dir, "ledger-empty.json"), JSON.stringify({ version: 2, tokens: {} }));
  writeFileSync(join(dir, "ledger.world-w.json"), "a checksum\n{}");
  writeFileSync(join(dir, "ledger.json.txt"), "null");
  assert.deepEqual(open().exposedCopies(), ["ledger.json.bak", "ledger.json.v2", "old-ledger.json"]);
  rmSync(`${path}.v2`);
  assert.deepEqual(open().exposedCopies(), ["ledger.json.bak", "old-ledger.json"]);
});

test("another key, or none, stops the server instead of making every code useless without a word", (t) => {
  const { path, open } = place(t), { recoveryCode, token } = issueIdentity(open(), 4);
  const key = text(`${path}.key`);
  rmSync(`${path}.key`);
  assert.throws(open, /is missing[^]*no browser and no code/);
  assert.throws(open, /is missing/, "not at the second try either");
  writeFileSync(`${path}.key`, "0".repeat(64));
  assert.throws(open, /another key[^]*no browser and no code/);
  writeFileSync(`${path}.key`, "short");
  assert.throws(open, /not a key/);
  writeFileSync(`${path}.key`, key);
  assert.equal(claimWithCode(open(), recoveryCode).firmId, 4);

  // The way on when it is lost, as the message says: nobody gets back, newcomers get in.
  const { codeKey, ...without } = JSON.parse(text(path));
  writeFileSync(path, JSON.stringify(without));
  rmSync(`${path}.key`);
  const ledger = open();
  assert.equal(ledger.whoIs(token, "w"), null);
  assert.equal(claimWithCode(ledger, recoveryCode).error, "unknown_code");
  assert.equal(ledger.whoIs(issueIdentity(ledger, 7).token, "w").firmId, 7);
});

test("the key can be kept somewhere else than the ledger", (t) => {
  const { dir, path, open } = place(t), codeKeyPath = join(dir, "elsewhere");
  open({ codeKeyPath });
  assert.equal(text(codeKeyPath).trim().length, 64);
  assert.throws(() => statSync(`${path}.key`));
});
