// test/preflight.test.js — what can be checked before a server is opened to strangers (OP-1a).

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { preflight, STEPS } from "../server/preflight.js";
import { LedgerStore } from "../server/ledger.js";
import { loadRuleset } from "../server/ruleset.js";
import { SaveFile } from "../server/save.js";
import { freePort, tempDir } from "./live_server.js";

const ROOT = new URL("..", import.meta.url).pathname;
const canReadAnything = process.getuid?.() === 0;

// A machine on which everything is right.
function machine(t) {
  const dir = join(tempDir(t), "game");
  mkdirSync(dir, { mode: 0o700 });
  const env = { LEDGER_PATH: join(dir, "ledger.json"), COMMIT: "0123456789ab", ADDRESS_HEADER: "x-real-ip", LISTEN: "127.0.0.1", STREET_ATTACKS: "off" };
  const look = (more = {}, given = {}) => preflight({ env: { ...env, ...more }, clockIsRight: () => true, freeBytes: () => 1e12, isTaken: () => false, uid: process.getuid?.() || 1000, node: "24.1.0", ...given });
  const found = (item, more, given) => look(more, given).find((f) => f.item === item);
  const level = (item, more, given) => found(item, more, given)?.level;
  return { dir, env, look, found, level };
}

test("a machine that is ready gets no word of warning, and nothing is written", (t) => {
  const { dir, look } = machine(t);
  assert.deepEqual(look().filter((f) => f.level !== "ok"), []);
  assert.deepEqual(readdirSync(dir), []);
  new LedgerStore(join(dir, "ledger.json")).save();
  assert.deepEqual(look().filter((f) => f.level !== "ok"), []);
});

test("each thing that is not right is named, and how bad it is", (t) => {
  const { level, found } = machine(t);
  const cases = [
    ["ADDRESS_HEADER", { ADDRESS_HEADER: "" }, "warn"],
    ["LISTEN", { LISTEN: "" }, "warn"],
    ["LISTEN", { LISTEN: "0.0.0.0" }, "warn"],
    ["LISTEN", { LISTEN: "::1" }, "ok"],
    ["LISTEN", { LISTEN: "10.0.0.5" }, "ok"],
    ["LISTEN", { LISTEN: "", ADDRESS_HEADER: "" }, "ok"],
    ["COMMIT", { COMMIT: "nonsense" }, "stop"],
    ["SEAT_SECRET", { SEAT_SECRET: "long enough to be one" }, "warn"],
    ["SEAT_SECRET", { SEAT_SECRET: "short" }, "stop"],
    ["TICK_MS", { TICK_MS: "50" }, "warn"],
    ["settings", { PORT: "abc" }, "stop"],
    ["NEW_ERA_AT", { NEW_ERA_AT: "" }, "ok"],
    ["NEW_ERA_AT", { NEW_ERA_AT: "2999-01-06" }, "ok"],
    ["NEW_ERA_AT", { NEW_ERA_AT: "2999-01-06T19:00+01:00" }, "ok"],
    ["NEW_ERA_AT", { NEW_ERA_AT: "2020-01-06" }, "warn"],
    ["NEW_ERA_AT", { NEW_ERA_AT: "Wednesday" }, "stop"],
    ["limits", { REQUEST_BURST: "0" }, "stop"],
    ["COPIES_KEPT", { COPIES_KEPT: "0" }, "warn"],
    ["STREET_ATTACKS", { STREET_ATTACKS: "on" }, "ok"],
    ["STREET_ATTACKS", { STREET_ATTACKS: "" }, "ok"],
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
  assert.match(found("STREET_ATTACKS", { STREET_ATTACKS: "off" }).says, /^off: Firms may not/);
  assert.match(found("STREET_ATTACKS", { STREET_ATTACKS: "" }).says, /^on, from the ruleset: Firms may attack/);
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

const write = (dir, name, what) => writeFileSync(join(dir, name), JSON.stringify(what));

test("a ledger from before there was a key gets one at its first start, and a key of another ledger stops it", (t) => {
  const { dir, level, found } = machine(t);
  write(dir, "ledger.json", { version: 3, firms: {}, people: {}, tokens: {}, worlds: {} });
  assert.equal(level("key"), "ok");
  new LedgerStore(join(dir, "ledger.json"));
  rmSync(join(dir, "ledger.json"));
  write(dir, "ledger.json", { version: 6, codeKey: "of another one", firms: {}, people: {}, tokens: {}, worlds: {} });
  assert.equal(level("key"), "stop");
  assert.match(found("key").says, /another key/);
  writeFileSync(join(dir, "ledger.json"), "{ half");
  assert.equal(level("key"), "stop");
});

test("the world beside the ledger: of another city, under another name, or not brought along", (t) => {
  const { dir, level, found } = machine(t), ledger = { version: 6, firms: {}, tokens: {} };
  assert.equal(level("world"), "ok", "a new one");
  write(dir, "ledger.json", ledger);
  assert.equal(level("world"), "ok", "it has everything that is paid for");
  write(dir, "ledger.json", { ...ledger, version: 5 });
  assert.equal(level("world"), "warn", "upgrades were in the world then");
  new SaveFile(join(dir, "ledger.world-sample.json")).write({ worldId: "sample", seed: 90210, size: 64, era: loadRuleset().version });
  assert.equal(level("world", { SEED: "90210" }), "ok");
  assert.equal(level("world", { SEED: "90210", SIZE: "128" }), "warn");
  assert.match(found("world").says, /SEED=90210 SIZE=64.*"4\. The server's environment"/);
  assert.match(found("world", { WORLD: "other" }).says, /ledger\.world-sample\.json/);
  assert.equal(level("world", { WORLD: "other" }), "warn");
  new SaveFile(join(dir, "ledger.world-sample.json")).write({ worldId: "sample", seed: 90210, size: 64, era: "sm-era-1" });
  const { level: of, says } = found("world", { SEED: "90210" });
  assert.equal(of, "warn");
  assert.match(says, /sm-era-1, and this is sm-era-\d+: every sortie in it ends.*"A new version"/);
});

test("one setting that is wrong is said once, in its own line", (t) => {
  const { look } = machine(t);
  assert.deepEqual(look({ NEW_ERA_AT: "Wednesday" }).filter((f) => f.level === "stop").map((f) => f.item), ["NEW_ERA_AT"]);
});

test("the wrong user: root, whom no right stops, and one the files do not belong to", (t) => {
  const { dir, level } = machine(t);
  assert.equal(level("user", {}, { uid: 0 }), "warn");
  assert.equal(level("user"), "ok");
  new LedgerStore(join(dir, "ledger.json")).save();
  assert.equal(level("user"), "ok");
  assert.equal(level("user", {}, { uid: 4_000_000 }), "stop");
});

test("a port that somebody else has, and one that is not for everybody", async (t) => {
  const { dir, level } = machine(t), port = await freePort(), PORT = String(port), real = { isTaken: undefined };
  assert.equal(level("port", { PORT }, real), "ok");
  const other = createServer();
  await new Promise((done) => other.listen(port, "127.0.0.1", done));
  t.after(() => other.close());
  assert.equal(level("port", { PORT }, real), "stop");
  const began = readFileSync("/proc/self/stat", "utf8").split(") ").at(-1).split(" ")[19];
  write(dir, "ledger.json.lock", { pid: process.pid, host: (await import("node:os")).hostname(), began });
  assert.equal(level("port", { PORT }, real), "ok", "the server that has the ledger has the port");
  assert.equal(level("port", { PORT: "443" }), "warn");
});

test("a line that systemd reads otherwise than this check does", (t) => {
  const { dir, level, found } = machine(t), file = join(dir, "server.env");
  const said = (text) => { writeFileSync(file, text); return level("environment", {}, { file }); };
  assert.equal(level("environment"), undefined, "nobody says where it came from");
  assert.equal(said("# a word\n\nPORT=8080\nWORLD='a b'\nLEDGER_PATH=\"/x y/ledger.json\"\nADDRESS_HEADER=x-forwarded-for\nSEED=\n"), "ok");
  for (const line of ["PORT=8080 # mine", "export PORT=8080", "PORT = 8080", "WORLD=a#b", "WORLD=\"a\" # b", "WORLD=a\\b"]) {
    assert.equal(said(`SIZE=64\n${line}\n`), "stop", line);
    assert.match(found("environment", {}, { file }).says, /line 2/);
  }
});

test("what is not right names the step that repairs it, and RUNNING.md has that step", (t) => {
  const { look } = machine(t), headings = readFileSync(join(ROOT, "RUNNING.md"), "utf8").split("\n").filter((line) => line.startsWith("### ")).map((line) => line.slice(4));
  assert.ok(Object.keys(STEPS).length > 5);
  for (const step of Object.values(STEPS)) assert.ok(headings.includes(step), `there is no "${step}"`);
  const bad = look({ LEDGER_PATH: "", PORT: "abc", COPIES_KEPT: "0", COMMIT: "nonsense", ADDRESS_HEADER: "" }, { node: "18.0.0", uid: 0, clockIsRight: () => null, freeBytes: () => 1, file: "/dev/null" });
  for (const { item, level, says } of bad) {
    if (level === "ok") assert.doesNotMatch(says, /RUNNING/, item);
    else assert.ok(Object.values(STEPS).some((step) => says.endsWith(`(RUNNING.md, "${step}")`)), `${item}: ${says}`);
  }
  assert.ok(look().every(({ item }) => STEPS[item]), "a check without a step");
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

test("the command says all of it and ends with 1 when the server had better not start", async (t) => {
  const { dir, env } = machine(t), port = String(await freePort());
  const run = (more, ...options) => spawnSync(process.execPath, [...options, "server/preflight.js"], { cwd: ROOT, encoding: "utf8", env: { ...process.env, PORT: port, ...env, ...more } });
  const good = run({});
  assert.equal(good.status, 0, good.stdout + good.stderr);
  const bad = run({ LEDGER_PATH: "" });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /STOP +LEDGER_PATH +not set/);
  assert.deepEqual(readdirSync(dir), []);
  writeFileSync(join(dir, "server.env"), "SIZE=128 # big\n");
  assert.match(run({}, `--env-file=${join(dir, "server.env")}`).stdout, /STOP +environment .*line 1/);
});
