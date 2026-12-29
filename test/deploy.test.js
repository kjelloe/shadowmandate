// test/deploy.test.js — the deploy, rehearsed whole: two versions, real servers, a player
// in the street (OP-1a). Everything happens in a folder of the test's own.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseEnv } from "node:util";
import { CMD_DROP_IN } from "../engine/commands.js";
import { holderOf, stillRuns } from "../server/lock.js";
import { preflight } from "../server/preflight.js";
import { connect, endsBefore, freePort, tempDir, until } from "./live_server.js";

const ROOT = new URL("..", import.meta.url).pathname;
const SHIPPED = ["server", "engine", "shared", "data", "client", "tools/deploy", "package.json", "package-lock.json", "LICENSE"];

// A checkout with the game as it is here, a ledger of its own, and a deploy.env.
async function place(t, more = {}) {
  const dir = tempDir(t), source = join(dir, "checkout"), port = await freePort();
  mkdirSync(source);
  mkdirSync(join(dir, "data"), { mode: 0o700 });
  for (const path of SHIPPED) cpSync(join(ROOT, path), join(source, path), { recursive: true });
  symlinkSync(join(ROOT, "node_modules"), join(source, "node_modules"));
  writeFileSync(join(source, ".gitignore"), "node_modules\n*.env\n");
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd: source, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init", "-q");
  const commit = (change = {}) => {
    for (const [file, edit] of Object.entries(change)) {
      const before = readFileSync(join(source, file), "utf8"), after = edit(before);
      assert.notEqual(after, before, `${file} was not changed`);
      writeFileSync(join(source, file), after);
    }
    git("add", "-A");
    git("commit", "-q", "--allow-empty", "-m", "a version");
    return git("rev-parse", "--short=12", "HEAD");
  };
  writeFileSync(join(dir, "server.env"), `PORT=${port}\nLEDGER_PATH="${join(dir, "data", "ledger.json")}"\nTICK_MS=20\nSTREET_ATTACKS=off\nSEAT_SECRET="a gate or a test, 2105"\n`);
  const config = { DEPLOY_DIR: join(dir, "game"), SERVER_ENV: join(dir, "server.env"), START_COMMAND: `"${process.execPath}" server/index.js >> ../../server.log 2>&1 &`,
    INSTALL_COMMAND: `ln -s "${join(ROOT, "node_modules")}" node_modules`, STOP_SECONDS: 20, CHECK_SECONDS: 12, ...more };
  writeFileSync(join(dir, "deploy.env"), Object.entries(config).map(([k, v]) => `${k}='${v}'\n`).join(""));
  const deploy = (...args) => new Promise((resolve) => {
    // Neither the deployer's own ledger nor his port may reach the server.
    const run = spawn(process.execPath, [join(source, "tools/deploy/deploy.mjs"), "--config", join(dir, "deploy.env"), ...args],
      { cwd: dir, env: { ...process.env, PORT: "1", LEDGER_PATH: "/nowhere/ledger.json" } });
    let said = "";
    for (const from of [run.stdout, run.stderr]) from.on("data", (d) => { said += d; });
    run.on("close", (code) => resolve({ code, said }));
  });
  const ledger = join(dir, "data", "ledger.json"), holder = () => holderOf(ledger);
  endsBefore(dir, async () => {
    const left = holder();
    if (!left) return;
    process.kill(left.pid, "SIGKILL");
    await until("its end", () => !stillRuns(left));
  });
  const ask = (path) => fetch(`http://127.0.0.1:${port}${path}`).then((r) => r.json(), () => null);
  const current = () => readlinkSync(join(dir, "game", "current")).split("/").at(-1);
  return { dir, port, commit, deploy, holder, ask, current, ledger };
}

async function land(tab) {
  const { firmId } = tab.welcome;
  tab.send({ type: "dropZones" });
  const { auto } = await tab.next("dropZones");
  tab.send({ type: "command", command: { type: CMD_DROP_IN, firmId, cellX: auto.cellX, cellY: auto.cellY } });
  await until("the landing", () => tab.got.some((m) => m.type === "view" && m.view.agents.length));
}
const NEW_ERA = { "data/ruleset.json": (s) => s.replace(/sm-era-\d+/, "sm-era-999") };

test("without --go it says what it would do and does nothing; the first one, and an upgrade with somebody in the street", async (t) => {
  const { dir, port, commit, deploy, ask, current, holder } = await place(t), one = commit();
  const dry = await deploy();
  assert.equal(dry.code, 0, dry.said);
  assert.match(dry.said, /--go/);
  assert.ok(!existsSync(join(dir, "game")) && !readdirSync(join(dir, "data")).length, "something was written");
  const first = await deploy("--go");
  assert.equal(first.code, 0, first.said);
  assert.equal((await ask("/version")).commit, one);

  const he = await connect(port);
  await land(he);
  const { pid } = holder(), two = commit({ "client/style.css": (s) => `${s}\n/* two */\n` });
  const plan = await deploy();
  assert.equal(plan.code, 0, plan.said);
  assert.equal((await ask("/version")).commit, one, "a dry run");
  assert.equal(holder().pid, pid);
  const upgrade = await deploy("--go");
  assert.equal(upgrade.code, 0, upgrade.said);
  assert.equal((await ask("/version")).commit, two);
  assert.equal(current(), two);
  assert.notEqual(holder().pid, pid);
  const again = await connect(port, he.welcome.token);
  assert.equal(again.welcome.firmId, he.welcome.firmId);
  assert.ok(again.welcome.view.agents.length, "his sortie did not survive");
  assert.equal(again.welcome.briefing.sortieLost, false);
  const release = readdirSync(join(dir, "game", "current")).sort();
  assert.deepEqual(release, ["LICENSE", "client", "data", "engine", "node_modules", "package-lock.json", "package.json", "release.env", "server", "shared"]);
  assert.match((await deploy("--go")).said, /runs already/);
});

test("a new version that is not well: back to the old one, with ledger and city as they were", async (t) => {
  const { dir, port, commit, deploy, ask, current, holder } = await place(t, { WAIT_MINUTES: 0.1 }), one = commit();
  assert.equal((await deploy("--go")).code, 0);
  const he = await connect(port);
  await land(he);
  // Of another era, so it puts the old save aside, and its tick stands still.
  commit({ ...NEW_ERA, "server/world.js": (s) => s.replace("sleeping: this.sleepingSince !== null,\n    };\n  }\n\n  populationBand", "sleeping: false, tick: 7,\n    };\n  }\n\n  populationBand") });
  const held = await deploy("--go");
  assert.equal(held.code, 1, held.said);
  assert.match(held.said, /sm-era-999/);
  assert.match(held.said, /--wait-for-sleep/);
  assert.equal((await ask("/version")).commit, one, "it asks before it ends anybody's sortie");

  const { code, said } = await deploy("--go", "--end-sorties");
  assert.equal(code, 2, said);
  assert.match(said, /tick/);
  assert.equal((await ask("/version")).commit, one);
  assert.equal(current(), one);
  const again = await connect(port, he.welcome.token);
  assert.ok(again.welcome.view.agents.length, "the save the new one put aside was not put back");
  assert.ok(readdirSync(join(dir, "data")).some((f) => f.startsWith("ledger.replaced-")), "what the new one wrote is kept");

  // In a city that stands still nobody ever falls asleep.
  process.kill(holder().pid, "SIGTERM");
  await until("its end", () => !holder());
  const { code: refused, said: why } = await deploy("--go", "--wait-for-sleep");
  assert.equal(refused, 1, why);
  assert.match(why, /stopped.*--end-sorties goes on/);
});

test("a new version that does not even start", async (t) => {
  const { commit, deploy, ask } = await place(t, { CHECK_SECONDS: 4 }), one = commit();
  assert.equal((await deploy("--go")).code, 0);
  commit({ "server/index.js": () => "process.exit(1);\n" });
  const { code, said } = await deploy("--go");
  assert.equal(code, 2, said);
  assert.equal((await ask("/version")).commit, one);
});

test("a new era waits until the city sleeps", async (t) => {
  const { port, commit, deploy, ask } = await place(t, { STOP_COMMAND: 'grep -o "[0-9]*" ../data/ledger.json.lock | head -1 | xargs -r kill' });
  commit();
  assert.equal((await deploy("--go")).code, 0);
  const he = await connect(port), two = commit(NEW_ERA);
  await until("the city to be awake", async () => (await ask("/health")).worlds[0].sleeping === false);
  let ended = null;
  const waiting = deploy("--go", "--wait-for-sleep").then((r) => { ended = r; });
  await new Promise((r) => setTimeout(r, 3000));
  assert.equal(ended, null, ended?.said);
  assert.notEqual((await ask("/version")).commit, two);
  he.socket.close();
  await waiting;
  assert.equal(ended.code, 0, ended.said);
  assert.deepEqual([(await ask("/version")).commit, (await ask("/version")).ruleset], [two, "sm-era-999"]);
});

test("an old server that does not stop: nothing is put in its place, nothing is killed unless he says so", async (t) => {
  const { commit, deploy, ask, current, holder } = await place(t, { STOP_SECONDS: 2 });
  const one = commit({ "server/index.js": (s) => s.replace('for (const signal of ["SIGTERM", "SIGINT"]) {', 'process.on("SIGTERM", () => {});\nfor (const signal of []) {') });
  assert.equal((await deploy("--go")).code, 0);
  const { pid } = holder(), two = commit({ "server/index.js": (s) => s.replace('process.on("SIGTERM", () => {});\nfor (const signal of []) {', 'for (const signal of ["SIGTERM", "SIGINT"]) {') });
  const { code, said } = await deploy("--go");
  assert.equal(code, 1, said);
  assert.match(said, new RegExp(`process ${pid}.*still`, "s"));
  assert.equal(holder().pid, pid);
  assert.equal((await ask("/version")).commit, one);
  assert.equal(current(), one);
  const killed = await deploy("--go", "--kill");
  assert.equal(killed.code, 0, killed.said);
  assert.match(killed.said, /SIGKILL/);
  assert.equal((await ask("/version")).commit, two);
});

test("a server that goes without having saved: the old version goes on, and he is told", async (t) => {
  const { commit, deploy, ask } = await place(t);
  const one = commit({ "server/index.js": (s) => s.replace("saved = world.save() && saved;", "saved = false;") });
  assert.equal((await deploy("--go")).code, 0);
  commit({ "client/style.css": (s) => `${s}\n/* two */\n` });
  const { code, said } = await deploy("--go");
  assert.equal(code, 1, said);
  assert.match(said, /not saved/);
  assert.equal((await ask("/version")).commit, one);
});

test("what is missing in the configuration, or stops the check, is said before anything happens", async (t) => {
  const { dir, commit, deploy } = await place(t);
  commit();
  writeFileSync(join(dir, "server.env"), "PORT=abc # mine\n");
  const { code, said } = await deploy("--go");
  assert.equal(code, 1);
  assert.match(said, /STOP +LEDGER_PATH/);
  assert.match(said, /PORT must be/);
  assert.match(said, /STOP +environment/);
  assert.ok(!existsSync(join(dir, "game")));
  writeFileSync(join(dir, "deploy.env"), "DEPLOY_DIR=/x\n");
  const less = await deploy();
  assert.equal(less.code, 1);
  assert.match(less.said, /SERVER_ENV/);
  assert.match((await deploy("--gone")).said, /--gone/);
});

test("the example is a whole configuration, and holds nobody's", () => {
  const example = readFileSync(join(ROOT, "tools/deploy/deploy.example.env"), "utf8"), code = readFileSync(join(ROOT, "tools/deploy/deploy.mjs"), "utf8");
  const [, needed] = code.match(/const NEEDED = \[([^\]]*)\]/), [, defaults] = code.match(/const DEFAULTS = \{([\s\S]*?)\n\};/);
  const known = [...needed.matchAll(/"(\w+)"/g), ...defaults.matchAll(/^\s*(\w+):/gm)].map((m) => m[1]);
  assert.deepEqual([...example.matchAll(/^(\w+)=/gm)].map((m) => m[1]).sort(), [...known, "STOP_COMMAND"].sort());
  for (const [, value] of example.matchAll(/^(?:DEPLOY_DIR|SERVER_ENV)=(.*)$/gm)) assert.match(value, /^<base>\//);
  assert.match(readFileSync(join(ROOT, ".gitignore"), "utf8"), /^tools\/deploy\/deploy\.env$/m);
});

const example = (name) => readFileSync(join(ROOT, "tools/deploy", name), "utf8");
const namesIn = (text) => [...text.matchAll(/`([A-Z][A-Z_]+)`/g)].map((m) => m[1]);

test("the server's example has every setting there is, and none set that must not be", async (t) => {
  const text = example("server.example.env"), running = readFileSync(join(ROOT, "RUNNING.md"), "utf8");
  const [table] = running.match(/^\| Environment[\s\S]*?\n\n/m), rows = table.split("\n").flatMap((row) => namesIn(row.split("|")[1] ?? ""));
  const lines = [...text.matchAll(/^#?([A-Z_]+)=/gm)].map((m) => m[1]);
  assert.ok(rows.length > 20);
  assert.deepEqual([...lines].sort(), [...rows].sort());
  const set = parseEnv(text.replaceAll("<base>", tempDir(t)));
  for (const name of ["SEAT_SECRET", "TICK_MS", "SAVE_PATH", "CODE_KEY_PATH", "COMMIT"]) assert.ok(!(name in set), name);
  const file = join(tempDir(t), "server.env");
  writeFileSync(file, text);
  assert.deepEqual(preflight({ env: { ...set, COMMIT: "0123456789ab" }, file, isTaken: () => false }).filter((f) => f.level === "stop"), []);
});

test("unit, deploy and server mean the same places, and the unit keeps what the lock looks at", () => {
  const settings = {}, server = parseEnv(example("server.example.env")), deploy = parseEnv(example("deploy.example.env"));
  for (const [, name, value] of example("game.example.service").matchAll(/^(\w+)=(.*)$/gm)) (settings[name] ??= []).push(value);
  const current = `${deploy.DEPLOY_DIR}/current`;
  assert.deepEqual(settings.WorkingDirectory, [current]);
  assert.deepEqual(settings.EnvironmentFile, [deploy.SERVER_ENV, `${current}/release.env`]);
  assert.deepEqual(settings.ReadWritePaths, [dirname(server.LEDGER_PATH)]);
  assert.deepEqual([settings.KillSignal, settings.SendSIGKILL], [["SIGTERM"], ["no"]]);
  for (const name of ["ProtectProc", "PrivatePIDs", "ProtectHostname", "MemoryDenyWriteExecute"]) assert.ok(!(name in settings), name);
});
