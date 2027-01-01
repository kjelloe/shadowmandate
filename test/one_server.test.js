// test/one_server.test.js — how a server starts, and when it had better not (S10, S11):
// another one on the same ledger, files it may not read, settings that are none.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { join } from "node:path";
import { takeLock } from "../server/lock.js";
import { serverSettings } from "../server/settings.js";
import { LedgerStore } from "../server/ledger.js";
import { SaveFile } from "../server/save.js";
import { World } from "../server/world.js";
import { connect, freePort, hostedServer, tempDir } from "./live_server.js";
import { RULES, SEATS, endsWithUs } from "./helpers.js";

// A start that is expected to fail: how it ended, and what it said.
async function start(t, dir, env = {}) {
  const server = endsWithUs(spawn(process.execPath, ["server/index.js"], { cwd: new URL("..", import.meta.url).pathname,
    env: { ...process.env, PORT: String(await freePort()), LEDGER_PATH: join(dir, "ledger.json"), ...env }, stdio: ["ignore", "ignore", "pipe"] }));
  t.after(() => server.kill("SIGKILL"));
  let said = "";
  server.stderr.on("data", (d) => { said += d; });
  const slow = setTimeout(() => server.kill("SIGKILL"), 8000);
  const code = await new Promise((resolve) => server.on("close", resolve));
  clearTimeout(slow);
  return { code, said };
}
const isClear = ({ code, said }, about) => {
  assert.equal(code, 1, `it went on: ${said}`);
  assert.match(said, about);
  assert.ok(!/^\s+at /m.test(said), `a stack is no message:\n${said}`);
};
const files = (dir) => Object.fromEntries(readdirSync(dir).sort().map((f) => [f, readFileSync(join(dir, f), "utf8")]));

// ── One ledger, one server ─────────────────────────────────────────────────

test("a second server on a ledger that is in use says so and stops, and has touched nothing", async (t) => {
  const { port, get } = await hostedServer(t, { SAVE_SECONDS: "600" }), dir = tempDir(t);
  const first = await hostedServer(t, { SAVE_SECONDS: "600" }, dir), before = files(dir);
  isClear(await start(t, dir), /ledger\.json.*in use.*process \d+/s);
  assert.deepEqual(files(dir), before);
  assert.ok(await first.get("/health"));
  assert.ok(port !== first.port && await get("/health"), "another ledger is another matter");
  await first.stop();
  assert.ok(!readdirSync(dir).some((f) => f.endsWith(".lock")), "it is given back");
  await hostedServer(t, {}, dir);
});

test("a server that was killed does not keep the next one out", async (t) => {
  const dir = tempDir(t), first = await hostedServer(t, {}, dir), he = await connect(first.port);
  await first.stop("SIGKILL");
  assert.ok(readdirSync(dir).some((f) => f.endsWith(".lock")), "the test needs what it left behind");
  const second = await hostedServer(t, {}, dir);
  assert.equal((await connect(second.port, he.welcome.token)).welcome.firmId !== undefined, true);
});

test("whose lock it is: alive, gone, its number given to somebody else, another machine, or nonsense", (t) => {
  const path = join(tempDir(t), "ledger.json"), lock = `${path}.lock`;
  const release = takeLock(path);
  assert.throws(() => takeLock(path), /in use/);
  const mine = JSON.parse(readFileSync(lock, "utf8"));
  assert.equal(mine.pid, process.pid);
  release();
  assert.ok(!existsSync(lock));

  const left = (more) => writeFileSync(lock, JSON.stringify({ ...mine, ...more }));
  left({ pid: 2 ** 22 + 1 });
  takeLock(path)();
  left({ began: "some other time" });
  takeLock(path)();
  writeFileSync(lock, "");
  takeLock(path)();
  left({ host: `not-${hostname()}` });
  assert.throws(() => takeLock(path), /not-.*delete/s, "nobody here can tell whether that one is alive");
  rmSync(lock);
  assert.deepEqual(readdirSync(join(path, "..")), []);
});

test("a lock that is no longer his is not taken away by the one who had it", (t) => {
  const path = join(tempDir(t), "ledger.json"), release = takeLock(path);
  writeFileSync(`${path}.lock`, JSON.stringify({ pid: 1, host: hostname(), began: "x" }));
  release();
  assert.ok(existsSync(`${path}.lock`));
});

// ── Files that are there and cannot be read ────────────────────────────────

const canReadAnything = process.getuid?.() === 0;

test("a save, a key or a ledger the server may not read stops it, and stays where it is", { skip: canReadAnything }, async (t) => {
  for (const name of ["ledger.world-sample.json", "ledger.json.key", "ledger.json"]) {
    const dir = tempDir(t), first = await hostedServer(t, {}, dir);
    await connect(first.port);
    await first.stop();
    const names = readdirSync(dir).sort();
    chmodSync(join(dir, name), 0);
    isClear(await start(t, dir), new RegExp(`${name.replaceAll(".", "\\.")}.*cannot be read`, "s"));
    assert.deepEqual(readdirSync(dir).sort(), names, name);
    chmodSync(join(dir, name), 0o600);
    assert.equal((await hostedServer(t, {}, dir)).said(), "", `${name}: and it is as good as before`);
  }
});

test("the older save cannot be read: nothing is put aside before that is known", (t) => {
  const path = join(tempDir(t), "world.json"), file = new SaveFile(path, () => {});
  file.write({ n: 1 }); file.write({ n: 2 });
  writeFileSync(path, "nonsense");
  rmSync(`${path}.prev`);
  // A folder is there, and no file.
  const { previous } = file;
  file.previous = join(path, "..");
  assert.throws(() => file.load(() => null), /cannot be read/);
  assert.ok(existsSync(path));
  file.previous = previous;
  assert.equal(file.load(() => null), null);
});

test("a ledger that is no ledger stops the server in words", async (t) => {
  for (const text of ["{}", "[]", "null", "7", '{"tokens":[],"firms":{}}', "{", ""]) {
    const dir = tempDir(t);
    writeFileSync(join(dir, "ledger.json"), text);
    isClear(await start(t, dir), /ledger\.json/);
    assert.equal(readFileSync(join(dir, "ledger.json"), "utf8"), text);
  }
});

test("a key that is missing is named, and no other one is made in its place", (t) => {
  const path = join(tempDir(t), "ledger.json");
  new LedgerStore(path).registerToken("t", "h", 3);
  const key = readFileSync(`${path}.key`);
  rmSync(`${path}.key`);
  assert.throws(() => new LedgerStore(path), /ledger\.json\.key/);
  assert.ok(!existsSync(`${path}.key`), "the right one would be put back over it, or not at all");
  writeFileSync(`${path}.key`, key);
  assert.equal(new LedgerStore(path).whoIs("t", "w").firmId, 3);
});

// ── Settings ───────────────────────────────────────────────────────────────

test("a setting that is no number, or none that can be, stops the server and is named", async (t) => {
  const good = { PORT: 8080, SEED: 4711, SIZE: 64, TICK_MS: 100 };
  assert.deepEqual(serverSettings({}), { port: 8080, listen: undefined, seed: 4711, size: 64, tickMs: 100, newEra: null });
  assert.deepEqual(serverSettings({ PORT: "9000", SEED: "0", SIZE: "128", TICK_MS: "20" }), { port: 9000, listen: undefined, seed: 0, size: 128, tickMs: 20, newEra: null });
  assert.deepEqual(serverSettings({ PORT: "", SEED: "" }).port, good.PORT, "set to nothing is not set");
  const wrong = { PORT: ["abc", "0", "70000", "80.5", "-1"], SEED: ["abc", "-1", "1e3", "4294967296"], SIZE: ["7", "abc", "0", "65", "1000"],
    TICK_MS: ["abc", "0", "-5", "0.5", " ", "99999999"], LISTEN: ["localhost", "127.0.0", "eth0", "*"],
    NEW_ERA_AT: ["soon", "2027-02-30", "2027-01-06T19:00", "2027-01-06 19:00", "06.01.2027", "2027-02-30T19:00Z", "2027-01-06T25:00Z", "1767700800"] };
  for (const [name, values] of Object.entries(wrong)) for (const value of values) {
    assert.throws(() => serverSettings({ [name]: value }), new RegExp(`${name} .*"${value}"`), `${name}=${value}`);
  }
  for (const [name, [value]] of Object.entries(wrong)) isClear(await start(t, tempDir(t), { [name]: value }), new RegExp(name));
  isClear(await start(t, tempDir(t), { SAVE_SECONDS: "often" }), /SAVE_SECONDS/);
});

test("Q170: told to listen on one address, nobody reaches the server on another", async (t) => {
  const asked = async (port, address) => { try { return (await fetch(`http://${address}:${port}/health`)).ok; } catch { return false; } };
  const open = await hostedServer(t), closed = await hostedServer(t, { LISTEN: "127.0.0.1" });
  assert.deepEqual([await asked(open.port, "127.0.0.1"), await asked(open.port, "127.0.0.2")], [true, true], "unset, it is as before: a phone in the house can play");
  assert.deepEqual([await asked(closed.port, "127.0.0.1"), await asked(closed.port, "127.0.0.2")], [true, false]);
});

// ── What is left of a season ───────────────────────────────────────────────

test("how a season ended is on the disk, one line for each, in every era", (t) => {
  const dir = tempDir(t), path = join(dir, "ledger.world-w.json");
  const open = (rules = RULES) => {
    const world = new World({ id: "w", seed: 4711, size: 48, rules, now: () => 1_000_000, ...SEATS(3),
      ledger: new LedgerStore(join(dir, "ledger.json"), { startingBank: 200 }), saves: new SaveFile(path, () => {}) });
    world.start = () => {};
    return world;
  };
  const world = open();
  world.state.firms[7].tierUnlocked = 3;
  world.rotateSeason();
  open({ ...RULES, version: "sm-era-next" }).rotateSeason();
  const lines = readFileSync(join(dir, "ledger.world-w.seasons.jsonl"), "utf8").trimEnd().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(lines.map((l) => [l.season, l.standings.length]), [[1, 16], [2, 16]]);
  assert.equal(lines[0].standings[7].tierUnlocked, 3);
  assert.deepEqual(new LedgerStore(join(dir, "ledger.json")).exposedCopies(), [], "it is no ledger to play from");
});
