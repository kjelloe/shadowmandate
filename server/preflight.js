// server/preflight.js — what a machine can check of the list before a public deploy
// (specs/10, 12.3), with the environment the server will be started with. It writes nothing.
//
//   npm run preflight       ends with 1 if the server had better not be started

import { execFileSync } from "node:child_process";
import { accessSync, constants, existsSync, realpathSync, statfsSync, statSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { exposedCopies } from "./ledger.js";
import { serverLimits } from "./limits.js";
import { serverPaths } from "./paths.js";
import { loadRuleset, streetAttacksSetting } from "./ruleset.js";
import { seatSecret } from "./seating.js";
import { serverSettings } from "./settings.js";
import { commitName } from "./version.js";

const ROOT = new URL("..", import.meta.url).pathname;
const NODE_LEAST = 22, NODE_TESTED = 24;
const MB = 1024 * 1024, SPACE_LEAST = 100 * MB, SPACE_ENOUGH = 1024 * MB;

const ok = (says) => ["ok", says], warn = (says) => ["warn", says], stop = (says) => ["stop", says];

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

function keyState({ key, ledger, copies }) {
  if (isInside(key, copies)) return stop(`${key} lies with the copies of the ledger: whoever gets those can play as anybody`);
  if (!existsSync(key)) return existsSync(ledger) ? stop(`${key} is missing: the server does not start without it`) : ok("made at the first start");
  const mode = statSync(key).mode & 0o777;
  return mode & 0o077 ? stop(`${key} can be read by others (${mode.toString(8)}): chmod 600`) : ok("only this user can read it. Is there a copy of it, apart from the ledger's?");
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

export function preflight({ env, root = ROOT, node = process.versions.node, clockIsRight = systemClock, freeBytes = freeOn }) {
  const rules = loadRuleset(), paths = serverPaths(env, root);
  const checks = {
    node: () => {
      const major = Number(node.split(".")[0]);
      return major < NODE_LEAST ? stop(`${node}; at least ${NODE_LEAST}`) : major !== NODE_TESTED ? warn(`${node}; the tests are run on ${NODE_TESTED}`) : ok(node);
    },
    settings: () => { const { port, seed, size } = serverSettings(env); return ok(`port ${port}, seed ${seed}, size ${size}`); },
    limits: () => { serverLimits(rules, env); return ok("read"); },
    COMMIT: () => {
      const commit = commitName(env, root);
      if (!commit) return warn("not set, and this is no checkout: /version cannot say what is running");
      return commit.endsWith("-dirty") ? warn(`${commit}: this code is in no commit`) : ok(commit);
    },
    ADDRESS_HEADER: () => (env.ADDRESS_HEADER ? ok(`${env.ADDRESS_HEADER}. Players must not be able to reach the server past the proxy`)
      : warn("not set. Behind a proxy everybody would share one address and its limits; without one that is right")),
    SEAT_SECRET: () => { seatSecret(env); return env.SEAT_SECRET ? warn("set: whoever knows it knows which Firms are an AI's") : ok("drawn at each start"); },
    TICK_MS: () => (env.TICK_MS && env.TICK_MS !== "100" ? warn(`${env.TICK_MS}: the city does not run at its own pace`) : ok("100")),
    STREET_ATTACKS: () => {
      const value = streetAttacksSetting(rules, env.STREET_ATTACKS || null);
      return value === "on" ? warn(`on${env.STREET_ATTACKS ? "" : ", from the ruleset"}. The list in specs/10, 12.3 says when it may be`) : ok(value);
    },
    COPIES_KEPT: () => { const { copiesKept } = serverLimits(rules, env); return copiesKept ? ok(`${copiesKept} days`) : warn("0: nobody makes a copy of the ledger"); },
    LEDGER_PATH: () => whereItIs(paths.ledger, root),
    SAVE_PATH: () => whereItIs(paths.world, root),
    CODE_KEY_PATH: () => whereItIs(paths.key, root),
    COPIES_PATH: () => whereItIs(paths.copies, root, true),
    key: () => keyState(paths),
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
    try { const [level, says] = check(); return { item, level, says }; } catch (err) { return { item, level: "stop", says: err.message }; }
  });
}

export const inWords = (found) => found.map(({ item, level, says }) => `${level.toUpperCase().padEnd(4)}  ${item.padEnd(15)} ${says}`).join("\n");

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(new URL(import.meta.url).pathname)) {
  const found = preflight({ env: process.env });
  console.log(inWords(found));
  process.exit(found.some((f) => f.level === "stop") ? 1 : 0);
}
