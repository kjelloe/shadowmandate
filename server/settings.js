// server/settings.js — the numbers a server is started with (S11, RUNNING.md). One that is
// none, or that no city can have, stops the server instead of meaning something else.

import { isIP } from "node:net";

export function wholeNumber(env, name, fallback, { least = 0, most = Number.MAX_SAFE_INTEGER, hint = "" } = {}) {
  const set = env[name];
  if (!set) return fallback;
  const n = /^\d+$/.test(set) ? Number(set) : NaN;
  if (!(n >= least && n <= most)) {
    const range = most === Number.MAX_SAFE_INTEGER ? `of at least ${least}` : `from ${least} to ${most}`;
    throw new Error(`${name} must be a whole number ${range}${hint}, not "${set}"`);
  }
  return n;
}

// One address of this machine. Unset, everybody who reaches the machine reaches the server.
function listenAddress(env) {
  if (!env.LISTEN) return undefined;
  if (!isIP(env.LISTEN)) throw new Error(`LISTEN must be an address of this machine, such as 127.0.0.1, not "${env.LISTEN}"`);
  return env.LISTEN;
}

// When a new era comes, for the splash (Q185): a day, or an hour with its time zone. A day is over
// when it is over in UTC.
const DAY = /^\d{4}-\d\d-\d\d$/, HOUR = /^(\d{4}-\d\d-\d\d)T\d\d:\d\d(?::\d\d)?(?:Z|[+-]\d\d:\d\d)$/, DAY_MS = 86_400_000;
function newEra({ NEW_ERA_AT: set }) {
  if (!set) return null;
  const isDay = DAY.test(set), day = isDay ? set : HOUR.exec(set)?.[1], at = Date.parse(set), first = Date.parse(day);
  // 30 February is a day in March to Date.parse.
  if (!(at >= 0 && first >= 0) || new Date(first).toISOString().slice(0, 10) !== day) {
    throw new Error(`NEW_ERA_AT must be a day such as 2027-01-06, or an hour with its time zone such as 2027-01-06T19:00+01:00, not "${set}"`);
  }
  return { at, isDay, over: isDay ? at + DAY_MS : at };
}

export function serverSettings(env) {
  const size = wholeNumber(env, "SIZE", 64);
  if (size !== 64 && size !== 128) throw new Error(`SIZE must be 64 or 128, not "${env.SIZE}"`);
  return {
    port: wholeNumber(env, "PORT", 8080, { least: 1, most: 65535 }),
    listen: listenAddress(env),
    seed: wholeNumber(env, "SEED", 4711, { most: 0xffffffff }),
    size,
    // 10 Hz. Pacing only, for gates and tests: the reducer counts ticks and reads no
    // clock, so another rate changes no outcome.
    tickMs: wholeNumber(env, "TICK_MS", 100, { least: 1, most: 60_000 }),
    newEra: newEra(env),
  };
}
