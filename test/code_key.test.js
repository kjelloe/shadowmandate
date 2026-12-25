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

test("another key, or none, stops the server instead of making every code useless without a word", (t) => {
  const { path, open } = place(t), { recoveryCode, token } = issueIdentity(open(), 4);
  const key = text(`${path}.key`);
  rmSync(`${path}.key`);
  assert.throws(open, /another key/);
  assert.throws(open, /another key/, "not at the second try either");
  writeFileSync(`${path}.key`, "short");
  assert.throws(open, /not a key/);
  writeFileSync(`${path}.key`, key);
  assert.equal(claimWithCode(open(), recoveryCode).firmId, 4);

  // The way on when it is lost, as the message says: people stay, codes do not.
  const { codeKey, ...without } = JSON.parse(text(path));
  writeFileSync(path, JSON.stringify(without));
  rmSync(`${path}.key`);
  const ledger = open();
  assert.equal(ledger.whoIs(token, "w").firmId, 4);
  assert.equal(claimWithCode(ledger, recoveryCode).error, "unknown_code");
});

test("the key can be kept somewhere else than the ledger", (t) => {
  const { dir, path, open } = place(t), codeKeyPath = join(dir, "elsewhere");
  open({ codeKeyPath });
  assert.equal(text(codeKeyPath).trim().length, 64);
  assert.throws(() => statSync(`${path}.key`));
});
