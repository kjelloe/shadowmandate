// tools/deploy/deploy.mjs — a new version in the place of the one that runs, on the machine
// it runs on (S11, RUNNING.md). Without --go it says what it would do and changes nothing.
//
//   npm run deploy                      what would happen with the commit checked out here
//   npm run deploy -- --go              do it
//     --commit <commit>                 another one than HEAD
//     --config <file>                   instead of tools/deploy/deploy.env
//     --wait-for-sleep                  a new era: wait until nobody is in the city
//     --end-sorties                     a new era: do not wait, every sortie ends
//     --kill                            end an old server that does not go, with SIGKILL
//
// Ends with 0: done, or a dry run without objections · 1: refused, the old version runs or
// was never touched · 2: the new version was not well, the old one is back · 3: NOBODY RUNS.

import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, openSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs, parseEnv } from "node:util";
import { beforeDeploy, deleteOld, dayOf, restoreCopy, writeCopy } from "../../server/copies.js";
import { holderOf, stillRuns, takeLock } from "../../server/lock.js";
import { serverPaths } from "../../server/paths.js";
import { inWords, preflight } from "../../server/preflight.js";

const SOURCE = new URL("../..", import.meta.url).pathname;
// What a server needs. Nothing else of the repository is copied.
const SHIPPED = ["server", "engine", "shared", "data", "client", "package.json", "package-lock.json", "LICENSE"];
// Of the deployer's own environment. The rest must not reach the server: his LEDGER_PATH is not its.
const PASSED_ON = ["PATH", "HOME", "USER", "LOGNAME", "SHELL", "LANG", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS"];
const NEEDED = ["DEPLOY_DIR", "SERVER_ENV", "START_COMMAND"];
const DEFAULTS = {
  STOP_SECONDS: "60",
  CHECK_SECONDS: "60",
  WAIT_MINUTES: "240",
  INSTALL_COMMAND: "npm ci --omit=dev --ignore-scripts --no-audit --no-fund",
};

const say = (line) => console.log(line);
class Refused extends Error {}
const refuse = (why) => { throw new Refused(why); };

function configured(file) {
  if (!existsSync(file)) refuse(`${file} is not there. RUNNING.md, "8. The first deploy", says how it is made`);
  const config = { ...DEFAULTS, ...parseEnv(readFileSync(file, "utf8")) };
  const missing = NEEDED.filter((name) => !config[name]);
  if (missing.length) refuse(`${file} does not say ${missing.join(", ")}`);
  for (const name of ["STOP_SECONDS", "CHECK_SECONDS", "WAIT_MINUTES"]) if (!(Number(config[name]) > 0)) refuse(`${name} must be a number above 0`);
  if (!existsSync(config.SERVER_ENV)) refuse(`SERVER_ENV, ${config.SERVER_ENV}, is not there`);
  return config;
}

const git = (...args) => execFileSync("git", args, { cwd: SOURCE, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const commitOf = (name) => {
  try { return git("rev-parse", "--verify", "--short=12", `${name}^{commit}`); } catch { return refuse(`there is no commit "${name}" in ${SOURCE}`); }
};

const args = (() => {
  try {
    return parseArgs({ options: { go: { type: "boolean" }, commit: { type: "string", default: "HEAD" }, config: { type: "string", default: join(SOURCE, "tools/deploy/deploy.env") },
      "wait-for-sleep": { type: "boolean" }, "end-sorties": { type: "boolean" }, kill: { type: "boolean" } } }).values;
  } catch (err) { console.error(err.message); return process.exit(1); }
})();

class Deploy {
  constructor(config) {
    this.config = config;
    this.env = parseEnv(readFileSync(config.SERVER_ENV, "utf8"));
    this.paths = serverPaths(this.env, SOURCE);
    const { LISTEN, PORT } = this.env, host = !LISTEN || LISTEN === "0.0.0.0" || LISTEN === "::" ? "127.0.0.1" : LISTEN;
    this.url = `http://${host.includes(":") ? `[${host}]` : host}:${PORT || 8080}`;
    this.releases = join(config.DEPLOY_DIR, "releases");
    this.current = join(config.DEPLOY_DIR, "current");
    this.log = join(config.DEPLOY_DIR, "start.log");
    this.commit = commitOf(args.commit);
    this.era = JSON.parse(git("show", `${this.commit}:data/ruleset.json`)).version;
    const linked = existsSync(this.current) ? basename(readlinkSync(this.current)) : null;
    this.previous = linked === this.commit ? null : linked;
  }

  release(commit) { return join(this.releases, commit); }

  async ask(path) {
    try { return await (await fetch(`${this.url}${path}`, { signal: AbortSignal.timeout(2000) })).json(); } catch { return null; }
  }

  // ── What there is ────────────────────────────────────────────────────────

  async look() {
    this.holder = holderOf(this.paths.ledger);
    const version = await this.ask("/version");
    if (version && !this.holder) refuse(`something answers on ${this.url}, and it does not have ${this.paths.ledger}. Whose is it?`);
    this.running = this.holder && { ...version, pid: this.holder.pid };
    say(`running    ${this.running ? `${version?.commit ?? "a server that does not answer"}, ${version?.ruleset ?? "era unknown"}, process ${this.holder.pid}` : "nothing"}`);
    say(`to deploy  ${this.commit}, ${this.era}`);
    say(this.previous ? `to go back ${this.previous}` : "to go back NOTHING: there is no other release here, so a version that is not well stays down");
    const found = preflight({ env: { ...this.env, COMMIT: this.commit }, root: this.release(this.commit), file: this.config.SERVER_ENV });
    say(inWords(found));
    if (found.some((f) => f.level === "stop")) refuse("the check of this machine says STOP");
  }

  save() {
    if (!existsSync(this.paths.world)) return null;
    try { return JSON.parse(readFileSync(this.paths.world, "utf8").split("\n")[1]); } catch { return null; }
  }

  // Which sorties a new era ends: the city's that runs, or the one that was saved.
  async isAsleep() {
    const worlds = (await this.ask("/health"))?.worlds;
    if (worlds?.length) return worlds.every((w) => w.sleeping);
    const save = this.save();
    return !holderOf(this.paths.ledger) && (!save || save.sleepingSince !== null);
  }

  eraBefore() { return this.running?.ruleset ?? this.save()?.era ?? this.era; }

  async mindTheEra() {
    const before = this.eraBefore();
    if (before === this.era) return;
    say(`NEW ERA    ${before} -> ${this.era}: every sortie in the field ends, with its cache. Banks, upgrades, tiers, Firms and the day of the season stay`);
    if (await this.isAsleep()) return say("           The city sleeps, so there is none");
    if (args["end-sorties"]) return say("           Somebody is there. --end-sorties: not waiting for him");
    if (!this.running) refuse("somebody was in the city when its server stopped, and in a stopped one nobody goes home. --end-sorties goes on");
    if (!args["wait-for-sleep"]) refuse("somebody is in the city. --wait-for-sleep waits until nobody is, --end-sorties does not wait");
    if (args.go) await this.waitForSleep();
  }

  async waitForSleep() {
    say(`           Waiting for the city to sleep, up to ${this.config.WAIT_MINUTES} minutes`);
    for (const end = performance.now() + this.config.WAIT_MINUTES * 60_000; !await this.isAsleep(); await sleep(1000)) {
      if (performance.now() > end) refuse("the city did not fall asleep. Nothing was changed");
    }
  }

  // ── The steps ────────────────────────────────────────────────────────────

  install() {
    const place = this.release(this.commit);
    if (existsSync(place)) return say(`installed  ${place}, from an earlier try`);
    const beside = `${place}.tmp`;
    rmSync(beside, { recursive: true, force: true });
    mkdirSync(beside, { recursive: true });
    const files = execFileSync("git", ["archive", this.commit, ...SHIPPED], { cwd: SOURCE, maxBuffer: 2 ** 30 });
    execFileSync("tar", ["x", "-C", beside], { input: files });
    const { status } = spawnSync("sh", ["-c", this.config.INSTALL_COMMAND], { cwd: beside, stdio: ["ignore", "inherit", "inherit"] });
    if (status !== 0) refuse("INSTALL_COMMAND failed. The old version was not touched");
    writeFileSync(join(beside, "release.env"), `COMMIT=${this.commit}\n`);
    renameSync(beside, place);
    say(`installed  ${place}`);
  }

  // Whether the old server is gone. SIGTERM once: a second one would not wait for the save.
  async stop() {
    const { STOP_COMMAND, STOP_SECONDS } = this.config;
    let holder = holderOf(this.paths.ledger);
    if (STOP_COMMAND) {
      const ended = new Promise((done) => spawn("sh", ["-c", STOP_COMMAND], { cwd: this.config.DEPLOY_DIR, stdio: ["ignore", "inherit", "inherit"] }).on("close", done));
      // One that falls over is started again and again by whoever watches it, until this is through.
      if (!holder) {
        await Promise.race([ended, sleep(STOP_SECONDS * 1000, null, { ref: false })]);
        holder = holderOf(this.paths.ledger);
      }
    } else if (holder) process.kill(holder.pid, "SIGTERM");
    if (!holder) return { gone: true };
    const gone = await this.wentWithin(holder, STOP_SECONDS);
    return { gone, holder };
  }

  async wentWithin(holder, seconds) {
    for (const end = performance.now() + seconds * 1000; performance.now() < end; await sleep(100)) {
      if (!stillRuns(holder) && !holderOf(this.paths.ledger)) return true;
    }
    return false;
  }

  async kill(holder, why) {
    say(`SIGKILL    process ${holder.pid}: ${why}`);
    process.kill(holder.pid, "SIGKILL");
    if (!await this.wentWithin(holder, 10)) throw new Error(`process ${holder.pid} is there after SIGKILL`);
  }

  async stopTheOld() {
    const asked = Date.now(), { gone, holder } = await this.stop();
    if (!gone && !args.kill) {
      refuse(`process ${holder.pid} was told to stop and is still there after ${this.config.STOP_SECONDS} seconds. It was not killed, and nothing was put in its place. `
        + "It may still go by itself: then start it again. --kill ends it and loses what came after its last save");
    }
    if (!gone) return this.kill(holder, `it did not stop in ${this.config.STOP_SECONDS} seconds. What came after the last save is lost`);
    if (!holder) return;
    // Of the clock of the files, which may be a little behind.
    if (!existsSync(this.paths.world) || statSync(this.paths.world).mtimeMs < asked - 50) {
      const why = "the old server stopped and the world was not saved. Its log says why";
      if (!this.previous) throw new Error(`${why}, and there is no release here to start it from again`);
      this.start(this.previous);
      const wrong = await this.problemWith(this.previous, null);
      if (wrong) throw new Error(`${why}, and started again it is not well: ${wrong}`);
      refuse(`${why}. ${this.previous} is started again`);
    }
    say("stopped    and saved");
  }

  async copy() {
    if (!existsSync(this.paths.ledger)) return;
    const name = beforeDeploy(this.commit);
    say(`copied     ${await writeCopy(this.paths, name, Date.now())}`);
    await deleteOld(this.paths, Infinity, dayOf(Date.now()));
    this.before = name;
  }

  pointTo(commit) {
    const beside = `${this.current}.tmp`;
    rmSync(beside, { force: true });
    symlinkSync(join("releases", commit), beside);
    renameSync(beside, this.current);
  }

  start(commit) {
    if (!commit) return;
    const mine = Object.fromEntries(PASSED_ON.filter((name) => process.env[name]).map((name) => [name, process.env[name]]));
    const log = openSync(this.log, "a");
    spawn("sh", ["-c", this.config.START_COMMAND], { cwd: this.current, detached: true, stdio: ["ignore", log, log], env: { ...mine, ...this.env, COMMIT: commit } }).unref();
  }

  // Null when it is well, or what is not. A pump that stands still answers all the same, so
  // the tick has to move, unless the city sleeps.
  async problemWith(commit, era) {
    let wrong = "it does not answer", first = null;
    for (const end = performance.now() + this.config.CHECK_SECONDS * 1000; performance.now() < end; await sleep(300)) {
      const version = await this.ask("/version"), health = await this.ask("/health"), [world] = health?.worlds ?? [];
      if (!version || !health) continue;
      if (version.commit !== commit || (era && version.ruleset !== era)) { wrong = `it says it is ${version.commit}, ${version.ruleset}`; continue; }
      if (!health.ok || !world) { wrong = "it has no world"; continue; }
      if (world.sleeping || (first !== null && world.tick > first)) {
        say(`well       ${commit}, ${version.ruleset}, tick ${world.tick}${world.sleeping ? ", asleep" : ""}`);
        return null;
      }
      first ??= world.tick;
      wrong = `its tick stands at ${world.tick}`;
    }
    return `${wrong} after ${this.config.CHECK_SECONDS} seconds`;
  }

  // The ledger too: the new version may have changed it, and it put a save of another era aside.
  async goBack(wrong) {
    say(`NOT WELL   ${this.commit}: ${wrong}. Its output: ${this.log}, or where START_COMMAND sends it`);
    const { gone, holder } = await this.stop();
    if (!gone) await this.kill(holder, "the new version does not stop. Nothing is lost: the ledger is put back from the copy");
    if (!this.previous) throw new Error("there is no earlier release to go back to");
    if (this.before) say(`put back   ledger and world from ${this.before}; what the new version wrote is in ${(await restoreCopy(this.paths, this.before)).aside}`);
    this.pointTo(this.previous);
    this.start(this.previous);
    const still = await this.problemWith(this.previous, null);
    if (still) throw new Error(`the old version is not well either: ${still}`);
    say(`back       ${this.previous} runs`);
  }

  async replace() {
    // From here on something always has to run again.
    process.on("SIGINT", () => say("not now: nothing runs until this is through"));
    try {
      await this.stopTheOld();
      await this.copy();
      this.pointTo(this.commit);
      this.start(this.commit);
      const wrong = await this.problemWith(this.commit, this.era);
      if (!wrong) return 0;
      await this.goBack(wrong);
      return 2;
    } catch (err) {
      if (err instanceof Refused) throw err;
      console.error(`NOTHING RUNS, or nothing that is well: ${err.message}`);
      return 3;
    }
  }

  async run() {
    await this.look();
    if (this.running?.commit === this.commit) { say(`${this.commit} runs already`); return 0; }
    await this.mindTheEra();
    if (!args.go) {
      say(`\nA dry run: nothing was changed. With --go: install ${this.release(this.commit)}; stop the old server and wait for its save; `
        + `copy the ledger; start; check; go back${this.previous ? ` to ${this.previous}` : ""} if it is not well`);
      return 0;
    }
    mkdirSync(this.releases, { recursive: true });
    let giveBack;
    try { giveBack = takeLock(join(this.config.DEPLOY_DIR, "deploy")); } catch { refuse("another deploy is under way"); }
    try {
      this.install();
      await this.mindTheEra();                 // somebody may have come in meanwhile
      const code = await this.replace();
      const unused = readdirSync(this.releases).filter((name) => ![this.commit, this.previous].includes(name));
      if (unused.length) say(`not needed any more, in ${this.releases}: ${unused.join(", ")}`);
      return code;
    } finally { giveBack(); }
  }
}

try {
  process.exitCode = await new Deploy(configured(args.config)).run();
} catch (err) {
  if (!(err instanceof Refused)) throw err;
  console.error(`not deployed: ${err.message}`);
  process.exitCode = 1;
}
