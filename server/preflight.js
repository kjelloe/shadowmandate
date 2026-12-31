// server/preflight.js — what a machine can check of the list before a public deploy
// (specs/10, 12.3), with the environment the server will be started with. It writes nothing.
//
//   node --env-file=<server.env> server/preflight.js
//
// Ends with 1 if the server had better not be started.

import { execFileSync } from "node:child_process";
import { accessSync, constants, existsSync, readdirSync, readFileSync, realpathSync, statfsSync, statSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { CodeKey } from "./code_key.js";
import { checkUser } from "./copies.js";
import { readIfThere } from "./files.js";
import { exposedCopies } from "./ledger.js";
import { serverLimits } from "./limits.js";
import { holderOf } from "./lock.js";
import { serverPaths } from "./paths.js";
import { loadRuleset, streetAttacksSetting } from "./ruleset.js";
import { seatSecret } from "./seating.js";
import { serverSettings } from "./settings.js";
import { commitName } from "./version.js";

const ROOT = new URL("..", import.meta.url).pathname;
const NODE_LEAST = 22, NODE_TESTED = 24;
const MB = 1024 * 1024, SPACE_LEAST = 100 * MB, SPACE_ENOUGH = 1024 * MB;

const MACHINE = "1. What the machine needs", USER = "2. The user, his folders and the checkout", SETTINGS = "4. The server's environment",
  OLD = "7. An old ledger, if there is one", ERA = "A new version", BACK = "A daily copy put back", DEPLOY = "8. The first deploy", COPIES = "9. The copies and the key, somewhere else";
// Where RUNNING.md says how each of them is put right.
export const STEPS = {
  node: MACHINE, clock: MACHINE, space: MACHINE, user: USER, folder: USER,
  environment: SETTINGS, settings: SETTINGS, port: SETTINGS, limits: SETTINGS, NEW_ERA_AT: SETTINGS, ADDRESS_HEADER: SETTINGS, LISTEN: SETTINGS, SEAT_SECRET: SETTINGS, TICK_MS: SETTINGS,
  STREET_ATTACKS: SETTINGS, LEDGER_PATH: SETTINGS, SAVE_PATH: SETTINGS, CODE_KEY_PATH: SETTINGS, COPIES_PATH: SETTINGS,
  key: OLD, world: OLD, "old ledgers": OLD, COMMIT: DEPLOY, COPIES_KEPT: COPIES,
};

const ok = (says) => ["ok", says], warn = (says, step) => ["warn", says, step], stop = (says) => ["stop", says];

// The folder itself, or the first one above it that is there.
const standing = (folder) => (existsSync(folder) ? folder : standing(dirname(folder)));
// Where it really is: a link into the checkout is in the checkout.
const real = (path) => { const there = standing(path); return join(realpathSync(there), relative(there, path)); };
const isInside = (path, folder) => !relative(real(folder), real(path)).startsWith("..");
const may = (path, how) => { try { accessSync(path, how); return true; } catch { return false; } };

function whereItIs(path, root, isFolder = false) {
  if (isInside(path, root)) return stop(`${path} is inside the checkout: the next version would be put over it, or it over the repository`);
  if (existsSync(path) && !may(path, isFolder ? constants.R_OK | constants.W_OK | constants.X_OK : constants.R_OK | constants.W_OK)) {
    return stop(`${path} is there, and this user may not read and write it`);
  }
  const folder = standing(isFolder ? path : dirname(path));
  return may(folder, constants.W_OK | constants.X_OK) ? ok(path) : stop(`this user may not write in ${folder}`);
}

function ledgerAt(path) {
  const text = readIfThere(path);
  if (text === null) return null;
  try { return JSON.parse(text) ?? {}; } catch (err) { throw new Error(`${path} is no ledger: ${err.message}`); }
}

function keyState({ key, ledger, copies }) {
  if (isInside(key, copies)) return stop(`${key} lies with the copies of the ledger: whoever gets those can play as anybody`);
  const { codeKey } = ledgerAt(ledger) ?? {};
  if (!existsSync(key)) return codeKey ? stop(`${key} is missing: the server does not start without it`) : ok("made at the first start");
  if (codeKey && new CodeKey(key).name !== codeKey) return stop(`${ledger} belongs to another key than ${key}`);
  const mode = statSync(key).mode & 0o777;
  return mode & 0o077 ? stop(`${key} can be read by others (${mode.toString(8)}): chmod 600`) : ok("only this user can read it. Is there a copy of it, apart from the ledger's?");
}

// Whether the city goes on, and with it what a ledger from before version 6 does not know.
function worldState({ ledger, world }, { seed, size }, era) {
  const { version = 1 } = ledgerAt(ledger) ?? { version: 6 }, text = readIfThere(world);
  const lost = version < 6 ? "every sortie in it ends, and the upgrades bought in it are lost" : "every sortie in it ends";
  if (text !== null) {
    let save;
    try { save = JSON.parse(text.slice(text.indexOf("\n") + 1)); } catch { return warn(`${world} is damaged: the one before it is tried`, BACK); }
    if (save.seed !== seed || save.size !== size) return warn(`${world} is a city of SEED=${save.seed} SIZE=${save.size}, and this is ${seed} and ${size}: ${lost}`, SETTINGS);
    return save.era === era ? ok(`goes on, of era ${era}`) : warn(`${world} is of era ${save.era}, and this is ${era}: ${lost}`, ERA);
  }
  const stem = `${basename(ledger).replace(/\.json$/, "")}.world-`, folder = dirname(ledger);
  const others = existsSync(folder) ? readdirSync(folder).filter((name) => name.startsWith(stem) && name.endsWith(".json")) : [];
  if (others.length) return warn(`${basename(world)} is not there, and ${others.join(", ")} is: WORLD says which. In a new one ${lost.replace(" in it ", " ")}`);
  return version < 6 ? warn(`a ledger of version ${version} without its world: the upgrades bought in it are not taken over. Copy ${basename(world)} too, if there is one`)
    : ok("begins with the first start");
}

function userState(paths, uid) {
  checkUser(paths, uid);
  return uid === 0 ? warn("this is root, who may do anything: ask as the user the server runs as") : ok("the one these files belong to");
}

// systemd takes the rest of a line as it stands and knows no "export"; node, which reads the
// file here, knows both. Only what means the same to the two is let through.
const PLAIN = /^\s*(?:[#;].*|\w+=(?:"[^"\\]*"|'[^'\\]*'|[^#"'\\]*))?\s*$/;
function environmentIn(file) {
  const wrong = readFileSync(file, "utf8").split("\n").findIndex((line) => !PLAIN.test(line));
  return wrong < 0 ? ok(file) : stop(`line ${wrong + 1} of ${file} may mean something else to systemd: only NAME=value, no word after it, no export, no backslash`);
}

const LISTENS = "0A";
function hasListener(port) {
  const local = `:${port.toString(16).toUpperCase().padStart(4, "0")}`;
  return ["/proc/net/tcp", "/proc/net/tcp6"].some((table) => (readIfThere(table) ?? "").split("\n").some((line) => {
    const [, address, , state] = line.trim().split(/\s+/);
    return state === LISTENS && address.endsWith(local);
  }));
}

function portState(port, ledger, isTaken) {
  if (isTaken(port) && !holderOf(ledger)) return stop(`${port} is taken by another program, which does not have this ledger`);
  return port < 1024 ? warn(`${port}: below 1024 only root may listen. The proxy has 443, the server one above`) : ok(`${port}`);
}

function spaceFor(paths, freeBytes) {
  const least = Math.min(...[paths.ledger, paths.world, paths.copies].map((path) => freeBytes(standing(dirname(path)))));
  const says = `${Math.floor(least / MB)} MB free`;
  return least < SPACE_LEAST ? stop(says) : least < SPACE_ENOUGH ? warn(says) : ok(says);
}

const systemClock = () => {
  try {
    return execFileSync("timedatectl", ["show", "-p", "NTPSynchronized", "--value"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).trim() === "yes";
  } catch { return null; }
};
const freeOn = (folder) => { const { bavail, bsize } = statfsSync(folder); return bavail * bsize; };

export function preflight({ env, root = ROOT, node = process.versions.node, clockIsRight = systemClock, freeBytes = freeOn,
  isTaken = hasListener, uid = process.getuid?.(), file = null }) {
  const rules = loadRuleset(), paths = serverPaths(env, root);
  // The announcement has a line of its own, and what is wrong with it is said there and once.
  const settings = () => serverSettings({ ...env, NEW_ERA_AT: "" });
  const checks = {
    node: () => {
      const major = Number(node.split(".")[0]);
      return major < NODE_LEAST ? stop(`${node}; at least ${NODE_LEAST}`) : major !== NODE_TESTED ? warn(`${node}; the tests are run on ${NODE_TESTED}`) : ok(node);
    },
    user: () => userState(paths, uid),
    ...(file && { environment: () => environmentIn(file) }),
    settings: () => { const { port, seed, size } = settings(); return ok(`port ${port}, seed ${seed}, size ${size}`); },
    NEW_ERA_AT: () => {
      const { newEra } = serverSettings({ NEW_ERA_AT: env.NEW_ERA_AT });
      if (!newEra) return ok("not set: the splash announces nothing");
      return newEra.over > Date.now() ? ok(`the splash says that a new version comes ${env.NEW_ERA_AT}`) : warn(`${env.NEW_ERA_AT} is past: the splash says nothing`);
    },
    port: () => portState(settings().port, paths.ledger, isTaken),
    limits: () => { serverLimits(rules, env); return ok("read"); },
    COMMIT: () => {
      const commit = commitName(env, root);
      if (!commit) return warn("not set, and this is no checkout: /version cannot say what is running");
      return commit.endsWith("-dirty") ? warn(`${commit}: this code is in no commit`) : ok(commit);
    },
    ADDRESS_HEADER: () => (env.ADDRESS_HEADER ? ok(`${env.ADDRESS_HEADER}. Players must not be able to reach the server past the proxy`)
      : warn("not set. Behind a proxy everybody would share one address and its limits; without one that is right")),
    LISTEN: () => {
      const { listen } = settings(), everywhere = !listen || listen === "0.0.0.0" || listen === "::";
      if (!everywhere) return ok(`only ${listen}`);
      return env.ADDRESS_HEADER ? warn("every address: whoever gets past the proxy can write his own address and has no limits. 127.0.0.1 if the proxy is on this machine")
        : ok("every address, and no proxy is named");
    },
    SEAT_SECRET: () => { seatSecret(env); return env.SEAT_SECRET ? warn("set: whoever knows it knows which Firms are an AI's") : ok("drawn at each start"); },
    TICK_MS: () => (env.TICK_MS && env.TICK_MS !== "100" ? warn(`${env.TICK_MS}: the city does not run at its own pace`) : ok("100")),
    STREET_ATTACKS: () => {
      const value = streetAttacksSetting(rules, env.STREET_ATTACKS || null);
      return ok(`${value}${env.STREET_ATTACKS ? "" : ", from the ruleset"}: Firms may ${value === "on" ? "" : "not "}attack each other in the street, and the splash says so`);
    },
    COPIES_KEPT: () => { const { copiesKept } = serverLimits(rules, env); return copiesKept ? ok(`${copiesKept} days`) : warn("0: nobody makes a copy of the ledger"); },
    LEDGER_PATH: () => (env.LEDGER_PATH ? whereItIs(paths.ledger, root)
      : stop("not set: is the server's environment loaded? Without it the ledger would be in the checkout")),
    SAVE_PATH: () => whereItIs(paths.world, root),
    CODE_KEY_PATH: () => whereItIs(paths.key, root),
    COPIES_PATH: () => whereItIs(paths.copies, root, true),
    key: () => keyState(paths),
    world: () => worldState(paths, settings(), rules.version),
    folder: () => {
      const folder = dirname(paths.ledger);
      return existsSync(folder) && statSync(folder).mode & 0o007 ? warn(`everybody on this machine can look into ${folder}: chmod 700`) : ok("only for the server's user and group");
    },
    "old ledgers": () => {
      const old = existsSync(dirname(paths.ledger)) ? exposedCopies(paths.ledger) : [];
      return old.length ? warn(`${old.join(", ")} beside ${basename(paths.ledger)}: anybody who reads one can play from it`) : ok("none");
    },
    space: () => spaceFor(paths, freeBytes),
    clock: () => {
      const right = clockIsRight();
      return right ? ok("synchronised") : warn(right === null ? "this machine does not say whether it is synchronised" : "not synchronised: start the server after it is");
    },
  };
  return Object.entries(checks).map(([item, check]) => {
    let level, says, step;
    try { [level, says, step] = check(); } catch (err) { [level, says] = stop(err.message); }
    return { item, level, says: level === "ok" ? says : `${says} (RUNNING.md, "${step ?? STEPS[item]}")` };
  });
}

export const inWords = (found) => found.map(({ item, level, says }) => `${level.toUpperCase().padEnd(4)}  ${item.padEnd(15)} ${says}`).join("\n");

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(new URL(import.meta.url).pathname)) {
  const file = process.execArgv.find((option) => option.startsWith("--env-file="))?.slice("--env-file=".length);
  const found = preflight({ env: process.env, file });
  console.log(inWords(found));
  process.exit(found.some((f) => f.level === "stop") ? 1 : 0);
}
