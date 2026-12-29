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
  };
}
