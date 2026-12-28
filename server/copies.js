// server/copies.js — a copy of the ledger for each day, and the way back to one (S10).
//
// A copy is a folder with the ledger, the world and the standings of one moment: the bank
// and the goods it was spent on belong together. The key behind the codes is NOT in it: a
// copy goes to other places, and with the key it could be played from (RUNNING.md).

import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { mkdir, open, rename, rm } from "node:fs/promises";
import { basename, join } from "node:path";
import { CodeKey } from "./code_key.js";
import { readIfThere, writeWhole } from "./files.js";
import { takeLock } from "./lock.js";

const DAILY = /^\d{4}-\d\d-\d\d$/, DEPLOY = /^\d{4}-\d\d-\d\dT\d{6}Z-before-[0-9a-f]{7,40}$/;
const DEPLOYS_KEPT = 5;
const isCopy = (name) => DAILY.test(name) || DEPLOY.test(name);
const CONTENT = { "ledger.json": "ledger", "world.json": "world", "seasons.jsonl": "seasons" };
const sum = (data) => createHash("sha256").update(data).digest("hex");
const iso = (ms) => new Date(ms).toISOString();

export const dayOf = (now) => iso(now).slice(0, 10);
export const beforeDeploy = (commit, now = Date.now()) => `${iso(now).replace(/:|\.\d+/g, "")}-before-${commit}`;

async function put(path, data) {
  const file = await open(path, "w", 0o600);
  try {
    await file.writeFile(data);
    await file.sync();
  } finally { await file.close(); }
}

async function syncFolder(path) {
  const folder = await open(path, "r").catch(() => null);      // Windows opens no folder
  try { await folder?.sync(); } finally { await folder?.close(); }
}

// Read in one go, so all of it is of one moment; written without holding anybody up, and
// under its name only when all of it is on the disk.
export async function writeCopy(paths, name, now) {
  const found = {};
  for (const [file, which] of Object.entries(CONTENT)) if (existsSync(paths[which])) found[file] = readFileSync(paths[which]);
  if (!found["ledger.json"]) throw new Error(`${paths.ledger} is not there`);
  const era = found["world.json"]?.toString("latin1").match(/"era":"([^"]*)"/)?.[1] ?? null;
  const about = { format: 1, at: iso(now), world: paths.worldId, era, codeKey: JSON.parse(found["ledger.json"]).codeKey ?? null,
    sums: Object.fromEntries(Object.entries(found).map(([file, data]) => [file, sum(data)])) };
  await mkdir(paths.copies, { recursive: true, mode: 0o700 });
  const beside = join(paths.copies, `.${name}.tmp`);
  await clearUnfinished(paths);
  await mkdir(beside, { mode: 0o700 });
  for (const [file, data] of Object.entries(found)) await put(join(beside, file), data);
  await put(join(beside, "copy.json"), `${JSON.stringify(about, null, 2)}\n`);
  await syncFolder(beside);
  await rename(beside, join(paths.copies, name));
  await syncFolder(paths.copies);
  return join(paths.copies, name);
}

async function clearUnfinished({ copies }) {
  for (const name of readdirSync(copies)) {
    if (name.startsWith(".") && name.endsWith(".tmp") && isCopy(name.slice(1, -4))) await rm(join(copies, name), { recursive: true });
  }
}

const copyNames = ({ copies }) => (existsSync(copies) ? readdirSync(copies).filter(isCopy).sort().reverse() : []);

// Newest first.
export function listCopies(paths) {
  return copyNames(paths).map((name) => {
    try {
      const { about, files } = readCopy(paths, name);
      return { name, ...about, isWhole: true, bytes: Object.values(files).reduce((n, data) => n + data.length, 0) };
    } catch (err) { return { name, isWhole: false, wrong: err.message }; }
  });
}

function readCopy(paths, name) {
  const folder = join(paths.copies, name);
  if (!isCopy(name) || !existsSync(folder)) throw new Error(`there is no copy "${name}" in ${paths.copies}`);
  let about;
  try { about = JSON.parse(readFileSync(join(folder, "copy.json"), "utf8")); } catch (err) { throw new Error(`the copy ${name} is damaged: ${err.message}`); }
  const files = {};
  for (const [file, was] of Object.entries(about.sums ?? {})) {
    if (!CONTENT[file]) continue;
    const data = existsSync(join(folder, file)) ? readFileSync(join(folder, file)) : null;
    if (data === null || sum(data) !== was) throw new Error(`the copy ${name} is damaged: ${file} is ${data === null ? "missing" : "not the one that was copied"}`);
    files[file] = data;
  }
  if (!files["ledger.json"]) throw new Error(`the copy ${name} is damaged: it names no ledger`);
  return { about, files };
}

// Of the daily ones the newest `kept`. One dated ahead of today is from a clock that was
// wrong; kept as the newest it would push out every right one.
export async function deleteOld(paths, kept, today) {
  const names = copyNames(paths), daily = names.filter((n) => DAILY.test(n));
  const inOrder = [...daily.filter((n) => n <= today), ...daily.filter((n) => n > today)];
  const old = [...inOrder.slice(kept), ...names.filter((n) => DEPLOY.test(n)).slice(DEPLOYS_KEPT)];
  for (const name of old) await rm(join(paths.copies, name), { recursive: true });
}

export class DailyCopy {
  constructor({ paths, kept, saveAll, say = (line) => console.error(line) }) {
    Object.assign(this, { paths, kept, saveAll, say });
    this.isBusy = this.isFailing = false;
  }

  async look(now) {
    const today = dayOf(now);
    if (this.kept === 0 || this.isBusy || existsSync(join(this.paths.copies, today))) return;
    this.isBusy = true;
    try {
      if (!this.saveAll()) throw new Error("what is in memory cannot be saved");
      await writeCopy(this.paths, today, now);
      await deleteOld(this.paths, this.kept, today);
      this.isFailing = false;
    } catch (err) {
      if (!this.isFailing) this.say(`the ledger is not copied: ${err.message}`);
      this.isFailing = true;
    } finally { this.isBusy = false; }
  }
}

// ── The way back ───────────────────────────────────────────────────────────

function checkKey({ key }, { codeKey }, name) {
  if (readIfThere(key) === null) throw new Error(`${key} is missing, and nobody gets back to his Firm without it. Put the key of this ledger there first`);
  if (codeKey && new CodeKey(key).name !== codeKey) throw new Error(`the copy ${name} belongs to another key than ${key}`);
}

// Files of another user stop the server at its next start.
export function checkUser({ ledger, copies }, uid = process.getuid?.()) {
  const there = [ledger, copies].find((path) => existsSync(path));
  if (there && uid !== undefined && statSync(there).uid !== uid) throw new Error(`${there} belongs to another user: do this as the one the server runs as, or it cannot read what is written now`);
}

function putAside(paths) {
  const aside = `${paths.replaced}-${iso(Date.now()).replace(/:/g, "")}`;
  mkdirSync(aside, { mode: 0o700 });
  for (const path of [paths.ledger, paths.world, paths.previous, paths.seasons]) {
    if (!existsSync(path)) continue;
    copyFileSync(path, join(aside, basename(path)));
    chmodSync(join(aside, basename(path)), 0o600);
  }
  return aside;
}

// The world goes first and comes last: whatever stops this half way, a ledger never has
// the city of another day beside it, only none.
export async function restoreCopy(paths, name) {
  const giveBack = takeLock(paths.ledger);
  try {
    const { about, files } = readCopy(paths, name);
    if (about.world !== paths.worldId) throw new Error(`the copy ${name} is of the world "${about.world}", and WORLD is "${paths.worldId}"`);
    checkKey(paths, about, name);
    checkUser(paths);
    const aside = putAside(paths);
    for (const path of [paths.world, paths.previous, paths.seasons]) rmSync(path, { force: true });
    for (const [file, which] of Object.entries(CONTENT)) if (which !== "world" && files[file]) writeWhole(paths[which], files[file]);
    if (files["world.json"]) writeWhole(paths.world, files["world.json"]);
    return { aside, about };
  } finally { giveBack(); }
}
