// tools/scratch.mjs — the folders that a gate, a probe or a test throws away, and the servers that
// write into them. However the process ends, by itself, on an error or on Ctrl-C, the servers are
// stopped first and the folders go after them. Only SIGKILL leaves anything behind.
//
// Nothing else in tools/, debugging/ and test/ makes a temporary folder (test/scratch.test.js):
// thousands of them had piled up in /tmp, which is memory on some machines.

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const folders = new Set(), servers = new Set();

// Only an end can be waited for here: nothing asynchronous runs any more. One that has ended and
// that nobody has asked about yet is a zombie. Without /proc there is no waiting.
const writes = (pid) => {
  try { return !/\) [ZX] /.test(readFileSync(`/proc/${pid}/stat`, "utf8")); } catch { return false; }
};
const pause = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);

function tidyUp() {
  const left = [...servers].filter((proc) => proc.pid && proc.exitCode === null && proc.signalCode === null);
  for (const proc of left) proc.kill("SIGKILL");       // what it would still save is thrown away anyway
  for (const { pid } of left) for (let i = 0; i < 400 && writes(pid); i++) pause();
  for (const dir of folders) rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}

let watching = false;
function watch() {
  if (watching) return;
  watching = true;
  process.on("exit", tidyUp);
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(signal, () => process.exit(1));
}

export function tempFolder(name) {
  watch();
  const dir = mkdtempSync(join(tmpdir(), `sm-${name}-`));
  folders.add(dir);
  return dir;
}

export function endsWithUs(proc) {
  watch();
  servers.add(proc);
  return proc;
}
