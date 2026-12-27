// server/files.js — a file is there whole or not at all (S10).

import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

// null when there is none. One that is there and may not be read is no reason to begin anew.
export function readIfThere(path) {
  try { return readFileSync(path, "utf8"); } catch (err) {
    if (err.code === "ENOENT" || err.code === "ENOTDIR") return null;
    throw new Error(`${path} is there and cannot be read (${err.code}). Nothing was changed: give the server's user the right to it, and start again`);
  }
}

// Written beside it and on the disk before it takes the place of the old one, so that
// neither a crash nor a power cut leaves half of it. `previous`: where the old one goes.
export function writeWhole(path, text, { previous = null, mode = 0o666 } = {}) {
  const beside = `${path}.tmp`;
  const file = openSync(beside, "w", mode);
  try {
    writeFileSync(file, text);
    fsyncSync(file);
  } finally { closeSync(file); }
  if (previous && existsSync(path)) renameSync(path, previous);
  renameSync(beside, path);
  syncFolder(dirname(path));
}

// The new name is in the folder, and that has to reach the disk too.
function syncFolder(path) {
  let folder;
  try { folder = openSync(path, "r"); } catch { return; }      // Windows opens no folder
  try { fsyncSync(folder); } finally { closeSync(folder); }
}
