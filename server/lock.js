// server/lock.js — one server for each ledger (S10). Two would each keep the file in
// memory, and the one that writes last would undo what the other one's players did.

import { linkSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname } from "node:path";

// When a process began, in the kernel's own count: a number that is used again after a
// crash belongs to another one. null where there is no /proc.
function beganAt(pid) {
  try {
    const [state, ...rest] = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ").at(-1).split(" ");
    return state === "Z" ? "ended" : rest[18];
  } catch { return null; }
}

function isRunning({ pid, began }) {
  try { process.kill(pid, 0); } catch (err) { if (err.code !== "EPERM") return false; }
  const now = beganAt(pid);
  return now === null || now === began;
}

const read = (path) => { try { return readFileSync(path, "utf8"); } catch { return null; } };
const parsed = (text) => { try { return JSON.parse(text) ?? {}; } catch { return {}; } };

// Whether that process, and not a later one with its number, still runs.
export const stillRuns = (holder) => isRunning(holder);

// The server that has this ledger, { pid, host, began }, or null: nobody, or one that is
// gone and left its lock behind. One on another machine is taken at its word.
export function holderOf(path) {
  const holder = parsed(read(`${path}.lock`));
  if (holder.pid === undefined) return null;
  return holder.host !== hostname() || isRunning(holder) ? holder : null;
}

// Returns what gives it back.
export function takeLock(path) {
  const lock = `${path}.lock`, own = `${lock}.${process.pid}`;
  const mine = JSON.stringify({ pid: process.pid, host: hostname(), began: beganAt(process.pid) });
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(own, mine);
  try {
    // A link is made whole or not at all, so nobody reads half a lock.
    for (let tries = 0; ; tries++) {
      try { linkSync(own, lock); break; } catch (err) { if (err.code !== "EEXIST" || tries > 5) throw err; }
      clearStale(path, lock, `${own}.stale`);
    }
  } finally { unlinkSync(own); }
  return () => { if (read(lock) === mine) unlinkSync(lock); };
}

function clearStale(path, lock, aside) {
  const text = read(lock);
  if (text === null) return;
  const { pid, host, began } = parsed(text);
  if (pid !== undefined && host !== hostname()) {
    throw new Error(`${path} is in use by a server on ${host} (process ${pid}), as far as can be told from here. `
      + `If that one is gone for good, delete ${lock}`);
  }
  if (pid !== undefined && isRunning({ pid, began })) {
    throw new Error(`${path} is in use by another server (process ${pid}). Stop that one, or give this one a LEDGER_PATH of its own`);
  }
  // Another server may have cleared it and taken its place just now: then that one stays.
  try { renameSync(lock, aside); } catch { return; }
  if (read(aside) !== text) linkSync(aside, lock);
  unlinkSync(aside);
}
