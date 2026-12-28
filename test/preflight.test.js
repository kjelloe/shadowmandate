// test/preflight.test.js — what can be checked before a server is opened to strangers (OP-1a).

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { preflight } from "../server/preflight.js";
import { LedgerStore } from "../server/ledger.js";
import { tempDir } from "./live_server.js";

const ROOT = new URL("..", import.meta.url).pathname;
const canReadAnything = process.getuid?.() === 0;

// A machine on which everything is right.
function machine(t) {
  const dir = join(tempDir(t), "game");
  mkdirSync(dir, { mode: 0o700 });
  const env = { LEDGER_PATH: join(dir, "ledger.json"), COMMIT: "0123456789ab", ADDRESS_HEADER: "x-real-ip", STREET_ATTACKS: "off" };
  const look = (more = {}, given = {}) => preflight({ env: { ...env, ...more }, clockIsRight: () => true, freeBytes: () => 1e12, node: "24.1.0", ...given });
  const level = (item, more, given) => look(more, given).find((f) => f.item === item)?.level;
  return { dir, env, look, level };
}

test("a machine that is ready gets no word of warning, and nothing is written", (t) => {
  const { dir, look } = machine(t);
  assert.deepEqual(look().filter((f) => f.level !== "ok"), []);
  assert.deepEqual(readdirSync(dir), []);
  new LedgerStore(join(dir, "ledger.json")).save();
  assert.deepEqual(look().filter((f) => f.level !== "ok"), []);
});

test("each thing that is not right is named, and how bad it is", (t) => {
  const { level } = machine(t);
  const cases = [
    ["ADDRESS_HEADER", { ADDRESS_HEADER: "" }, "warn"],
    ["COMMIT", { COMMIT: "nonsense" }, "stop"],
    ["SEAT_SECRET", { SEAT_SECRET: "long enough to be one" }, "warn"],
    ["SEAT_SECRET", { SEAT_SECRET: "short" }, "stop"],
    ["TICK_MS", { TICK_MS: "50" }, "warn"],
    ["settings", { PORT: "abc" }, "stop"],
    ["limits", { REQUEST_BURST: "0" }, "stop"],
    ["COPIES_KEPT", { COPIES_KEPT: "0" }, "warn"],
    ["STREET_ATTACKS", { STREET_ATTACKS: "on" }, "warn"],
    ["STREET_ATTACKS", { STREET_ATTACKS: "" }, "warn"],
    ["STREET_ATTACKS", { STREET_ATTACKS: "of" }, "stop"],
    ["LEDGER_PATH", { LEDGER_PATH: "" }, "stop"],
    ["LEDGER_PATH", { LEDGER_PATH: join(ROOT, "somewhere", "ledger.json") }, "stop"],
    ["SAVE_PATH", { SAVE_PATH: join(ROOT, "world.json") }, "stop"],
    ["CODE_KEY_PATH", { CODE_KEY_PATH: join(ROOT, "the.key") }, "stop"],
    ["COPIES_PATH", { COPIES_PATH: join(ROOT, "copies") }, "stop"],
  ];
  for (const [item, env, expected] of cases) assert.equal(level(item, env), expected, `${item} ${JSON.stringify(env)}`);
  assert.equal(level("space", {}, { freeBytes: () => 5e8 }), "warn");
  assert.equal(level("space", {}, { freeBytes: () => 5e7 }), "stop");
  assert.equal(level("node", {}, { node: "18.20.0" }), "stop");
  assert.equal(level("node", {}, { node: "22.9.0" }), "warn");
  assert.equal(level("clock", {}, { clockIsRight: () => false }), "warn");
  assert.equal(level("clock", {}, { clockIsRight: () => null }), "warn");
  assert.equal(level("COMMIT", { COMMIT: "" }, { root: tempDir(t) }), "warn", "a folder without .git, and nobody says it");
});

test("a key others can read, one that lies with the copies, one that is missing", (t) => {
  const { dir, level } = machine(t), key = join(dir, "ledger.json.key");
  new LedgerStore(join(dir, "ledger.json")).save();
  assert.equal(level("key"), "ok");
  chmodSync(key, 0o640);
  assert.equal(level("key"), "stop");
  chmodSync(key, 0o600);
  assert.equal(level("key", { CODE_KEY_PATH: join(dir, "ledger.copies", "the.key") }), "stop");
  rmSync(key);
  assert.equal(level("key"), "stop");
  assert.ok(!existsSync(key));
});

test("a folder others can look into, and an old ledger one can play from", (t) => {
  const { dir, level } = machine(t);
  chmodSync(dir, 0o755);
  assert.equal(level("folder"), "warn");
  assert.equal(level("old ledgers"), "ok");
  writeFileSync(join(dir, "ledger.json.v2"), JSON.stringify({ tokens: { abc: {} } }));
  assert.equal(level("old ledgers"), "warn");
});

test("files and folders the server could not write", { skip: canReadAnything }, (t) => {
  const { dir, level } = machine(t);
  chmodSync(dir, 0o500);
  assert.equal(level("LEDGER_PATH"), "stop");
  assert.equal(level("LEDGER_PATH", { LEDGER_PATH: join(dir, "not", "yet", "ledger.json") }), "stop");
  chmodSync(dir, 0o700);
  assert.equal(level("LEDGER_PATH", { LEDGER_PATH: join(dir, "not", "yet", "ledger.json") }), "ok");
  writeFileSync(join(dir, "ledger.world-sample.json"), "", { mode: 0o400 });
  assert.equal(level("SAVE_PATH"), "stop");
});

test("the command says all of it and ends with 1 when the server had better not start", (t) => {
  const { dir, env } = machine(t);
  const run = (more) => spawnSync(process.execPath, ["server/preflight.js"], { cwd: ROOT, encoding: "utf8", env: { ...process.env, ...env, ...more } });
  const good = run({});
  assert.equal(good.status, 0, good.stdout + good.stderr);
  const bad = run({ LEDGER_PATH: "" });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /STOP +LEDGER_PATH/);
  assert.deepEqual(readdirSync(dir), []);
});
