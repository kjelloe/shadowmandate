// test/copies.test.js — a copy of the ledger a day, and the way back to one (S10, OP-1a).

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CMD_DROP_IN } from "../engine/commands.js";
import { checkUser, DailyCopy, listCopies, restoreCopy, writeCopy } from "../server/copies.js";
import { serverPaths } from "../server/paths.js";
import { LedgerStore } from "../server/ledger.js";
import { SaveFile } from "../server/save.js";
import { connect, hostedServer, tempDir, until } from "./live_server.js";

const ROOT = new URL("..", import.meta.url).pathname;
const DAY = 86_400_000, NOON = Date.UTC(2026, 11, 28, 12);
const canReadAnything = process.getuid?.() === 0;

// A ledger and a world on the disk, both saying `n`.
function place(t) {
  const paths = serverPaths({ LEDGER_PATH: join(tempDir(t), "ledger.json") });
  const ledger = new LedgerStore(paths.ledger), saves = new SaveFile(paths.world, () => {});
  const put = (n) => {
    ledger.data.firms["sample:3"] = { bank: n };
    ledger.save();
    saves.write({ era: "sm-era-test", n });
    return !ledger.isFailing;
  };
  const read = () => [JSON.parse(readFileSync(paths.ledger, "utf8")).firms["sample:3"].bank,
    existsSync(paths.world) ? new SaveFile(paths.world, () => {}).load(() => null)?.n : null];
  put(1);
  return { paths, put, read, ledger };
}
const names = (paths) => listCopies(paths).map((c) => c.name);

test("one copy a day by the calendar, of ledger and world together, and a bounded number", async (t) => {
  const { paths, put } = place(t), said = [];
  const daily = new DailyCopy({ paths, kept: 3, saveAll: () => true, say: (l) => said.push(l) });
  for (let day = 0; day < 6; day++) for (const hour of [0, 5, 11]) {
    put(day * 100 + hour);
    await daily.look(NOON + day * DAY + hour * 3_600_000);
  }
  assert.deepEqual(names(paths), ["2027-01-02", "2027-01-01", "2026-12-31"]);
  const [newest] = listCopies(paths), inside = join(paths.copies, newest.name);
  assert.equal(JSON.parse(readFileSync(join(inside, "ledger.json"), "utf8")).firms["sample:3"].bank, 500, "the first look of the day");
  assert.equal(newest.era, "sm-era-test");
  assert.equal(statSync(paths.copies).mode & 0o777, 0o700);
  for (const file of readdirSync(inside)) assert.equal(statSync(join(inside, file)).mode & 0o777, 0o600, file);
  assert.deepEqual(said, []);
  // A second server on the same day finds it done.
  await new DailyCopy({ paths, kept: 3, saveAll: () => assert.fail("saved for nothing"), say: () => {} }).look(NOON + 5 * DAY);
});

test("the key is in no copy", async (t) => {
  const { paths } = place(t), key = readFileSync(paths.key, "utf8").trim();
  await writeCopy(paths, "2026-12-28", NOON);
  const inside = join(paths.copies, "2026-12-28");
  assert.deepEqual(readdirSync(inside).sort(), ["copy.json", "ledger.json", "world.json"]);
  for (const file of readdirSync(inside)) assert.ok(!readFileSync(join(inside, file), "utf8").includes(key), file);
});

test("a copy is there whole or not at all, and what a crash left is cleared away", async (t) => {
  const { paths } = place(t);
  mkdirSync(join(paths.copies, ".2026-12-27.tmp"), { recursive: true });
  writeFileSync(join(paths.copies, ".2026-12-27.tmp", "ledger.json"), "half");
  mkdirSync(join(paths.copies, "my own things"));
  assert.deepEqual(names(paths), []);
  const day = join(paths.copies, "2026-12-01"), writing = writeCopy(paths, "2026-12-01", NOON);
  while (!existsSync(day)) await new Promise((r) => setImmediate(r));
  assert.equal(listCopies(paths)[0].isWhole, true, "it had its name before all of it was there");
  await writing;
  const daily = new DailyCopy({ paths, kept: 1, saveAll: () => true, say: assert.fail });
  await daily.look(NOON);
  await daily.look(NOON + DAY);
  assert.deepEqual(readdirSync(paths.copies).sort(), ["2026-12-29", "my own things"], "only its own are deleted");
});

test("a copy dated ahead, by a clock that was wrong, does not push out the right ones", async (t) => {
  const { paths } = place(t);
  await writeCopy(paths, "2099-01-01", Date.UTC(2099, 0, 1));
  const daily = new DailyCopy({ paths, kept: 2, saveAll: () => true, say: assert.fail });
  for (let day = 0; day < 3; day++) await daily.look(NOON + day * DAY);
  assert.deepEqual(names(paths), ["2026-12-30", "2026-12-29"]);
});

test("a copy that fails is said once, stops nothing, and is tried again", { skip: canReadAnything }, async (t) => {
  const { paths, put } = place(t), said = [];
  const daily = new DailyCopy({ paths, kept: 3, saveAll: () => true, say: (l) => said.push(l) });
  mkdirSync(paths.copies, { mode: 0o500 });
  await daily.look(NOON);
  await daily.look(NOON + 60_000);
  assert.equal(said.length, 1);
  assert.match(said[0], /not copied/);
  chmodSync(paths.copies, 0o700);
  await daily.look(NOON + 120_000);
  assert.deepEqual(names(paths), ["2026-12-28"]);
  // What the disk does not have is not copied as if it were new.
  const stale = new DailyCopy({ paths, kept: 3, saveAll: () => false, say: (l) => said.push(l) });
  put(9);
  await stale.look(NOON + DAY);
  assert.deepEqual(names(paths), ["2026-12-28"]);
  assert.equal(said.length, 2);
});

test("nothing is copied when it is switched off", async (t) => {
  const { paths } = place(t);
  await new DailyCopy({ paths, kept: 0, saveAll: assert.fail, say: assert.fail }).look(NOON);
  assert.ok(!existsSync(paths.copies));
});

test("a copy put back: both files as they were, and the ones it replaced are kept", async (t) => {
  const { paths, put, read } = place(t);
  await writeCopy(paths, "2026-12-28", NOON);
  put(2); put(3);
  const before = [paths.ledger, paths.world, paths.previous].map((p) => readFileSync(p, "utf8"));
  const { aside } = await restoreCopy(paths, "2026-12-28");
  assert.deepEqual(read(), [1, 1]);
  assert.ok(!existsSync(paths.previous), "an older save of the later world would be found behind a damaged one");
  assert.deepEqual(readdirSync(aside).sort().map((f) => readFileSync(join(aside, f), "utf8")), before, "ledger, world, the one before it");
  assert.equal(new LedgerStore(paths.ledger).firmRecord("sample", 3).bank, 1, "and it opens with the key");
});

test("a copy of before there was a world leaves none", async (t) => {
  const { paths, put, read } = place(t);
  rmSync(paths.world);
  await writeCopy(paths, "2026-12-28", NOON);
  put(2);
  await restoreCopy(paths, "2026-12-28");
  assert.deepEqual(read(), [1, null], "the later city goes with the later ledger");
});

test("what cannot be put back is refused before anything is changed", async (t) => {
  const { paths, put } = place(t);
  await writeCopy(paths, "2026-12-28", NOON);
  put(2);
  const files = () => readdirSync(join(paths.ledger, "..")).filter((f) => f !== "ledger.copies").sort()
    .map((f) => [f, readFileSync(join(paths.ledger, "..", f), "utf8")]);
  const before = files(), inside = join(paths.copies, "2026-12-28", "world.json"), whole = readFileSync(inside);
  await assert.rejects(restoreCopy(paths, "2026-12-01"), /no copy/);
  await assert.rejects(restoreCopy(paths, "../2026-12-28"), /no copy/);
  await assert.rejects(restoreCopy({ ...paths, worldId: "other" }, "2026-12-28"), /WORLD/);
  writeFileSync(inside, `${whole} `);
  await assert.rejects(restoreCopy(paths, "2026-12-28"), /damaged/);
  assert.equal(listCopies(paths)[0].isWhole, false);
  writeFileSync(inside, whole);
  const key = readFileSync(paths.key);
  assert.throws(() => checkUser(paths, statSync(paths.ledger).uid + 1), /another user/);
  assert.deepEqual(files(), before);
  writeFileSync(paths.key, `${"a".repeat(64)}\n`);
  await assert.rejects(restoreCopy(paths, "2026-12-28"), /key/);
  rmSync(paths.key);
  await assert.rejects(restoreCopy(paths, "2026-12-28"), /key/);
  assert.ok(!existsSync(paths.key), "no other is made in its place");
  writeFileSync(paths.key, key);
  await restoreCopy(paths, "2026-12-28");
});

// ── The real server and the real command ───────────────────────────────────

function restore(dir, ...args) {
  const run = spawn(process.execPath, ["server/restore.js", ...args], { cwd: ROOT, env: { ...process.env, LEDGER_PATH: join(dir, "ledger.json") } });
  let said = "";
  for (const from of [run.stdout, run.stderr]) from.on("data", (d) => { said += d; });
  return new Promise((resolve) => run.on("close", (code) => resolve({ code, said })));
}

test("a day later than a player's landing: the server copies, the command refuses while it runs, then he is back where he was", async (t) => {
  const dir = tempDir(t), first = await hostedServer(t, { COPY_LOOK_SECONDS: "1" }, dir), he = await connect(first.port);
  he.send({ type: "dropZones" });
  const { auto } = await he.next("dropZones");
  he.send({ type: "command", command: { type: CMD_DROP_IN, firmId: he.welcome.firmId, cellX: auto.cellX, cellY: auto.cellY } });
  await until("his landing", () => he.got.some((m) => m.view?.agents?.length));
  const copies = join(dir, "ledger.copies");
  if (existsSync(copies)) rmSync(copies, { recursive: true });         // one from before he landed
  const name = await until("a copy", () => existsSync(copies) && readdirSync(copies).find((n) => !n.startsWith(".")));
  const refused = await restore(dir, name);
  assert.equal(refused.code, 1);
  assert.match(refused.said, /in use/);
  assert.ok(!/^\s+at /m.test(refused.said), refused.said);
  assert.ok(await first.get("/health"));
  await first.stop();
  rmSync(join(dir, "ledger.world-sample.json"));
  rmSync(join(dir, "ledger.json"));

  const list = await restore(dir);
  assert.equal(list.code, 0);
  assert.ok(list.said.includes(name), list.said);
  const done = await restore(dir, name);
  assert.equal(done.code, 0, done.said);
  const second = await hostedServer(t, {}, dir), again = await connect(second.port, he.welcome.token);
  assert.equal(again.welcome.firmId, he.welcome.firmId);
  assert.ok(again.welcome.view.agents.length > 0, "his operative is in the street");
});
