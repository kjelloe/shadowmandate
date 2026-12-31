// tools/check_all.mjs — the suite, the four browser gates, the pinned look and the marks, one summary.
//
//   npm run check                    # ports from 12000 on
//   CHECK_PORT=12300 npm run check   # a block of 100 ports of your own
//
// Logs in reports/check/. Exit 1 if anything is red; a changed look is red too, and is a decision.

import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), OUT = join(ROOT, "reports", "check"), base = Number(process.env.CHECK_PORT ?? 12000);

// What runs side by side stands in one row: a gate is a set of browsers, and more than two starve one another.
export const ROWS = [
  [{ name: "suite", args: ["test"] }],
  [{ name: "ui", args: ["run", "-s", "ui"], port: ["UI_PORT", 0] }, { name: "smoke", args: ["run", "-s", "smoke"], port: ["SMOKE_PORT", 20] }],
  [{ name: "mobile", args: ["run", "-s", "mobile"], port: ["MOBILE_PORT", 40] }, { name: "gallery", args: ["run", "-s", "gallery"], port: ["GALLERY_PORT", 70] }],
  [{ name: "look", script: "debugging/dbg_look_set.mjs", port: ["PROBE_PORT", 80] }, { name: "marks", script: "debugging/dbg_marks.mjs", port: ["PROBE_PORT", 90] }],
];

const lastLine = (file) => readFileSync(file, "utf8").split("\n").filter((l) => l.trim()).at(-1)?.slice(0, 150) ?? "";

function run({ name, args, script, port }) {
  mkdirSync(join(OUT, name), { recursive: true });
  const log = join(OUT, `${name}.log`), file = createWriteStream(log), began = performance.now();
  const env = { ...process.env, ...(port && { [port[0]]: String(base + port[1]), LEDGER_PATH: join(OUT, name, "ledger.json") }) };
  const child = spawn(script ? process.execPath : "npm", script ? [script] : args, { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.pipe(file, { end: false });
  child.stderr.pipe(file, { end: false });
  return new Promise((done) => child.on("close", (code) => file.end(() => {
    console.log(`${code === 0 ? "green" : "RED  "} ${name.padEnd(8)} ${String(Math.round((performance.now() - began) / 1000)).padStart(4)} s  ${lastLine(log)}`);
    done(code === 0);
  })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const green = [];
  for (const row of ROWS) green.push(...await Promise.all(row.map(run)));
  process.exitCode = green.every(Boolean) ? 0 : 1;
}
