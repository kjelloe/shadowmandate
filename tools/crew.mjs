// tools/crew.mjs — the walks of a browser gate, several at once (CF-12, S14).
//
// A WALK is a part of a gate that needs nothing from another one: it has a server, a port, a
// ledger and a browser of its own. What it found is printed when it is over, walk after walk
// in the order in which they are written, so two runs can be compared line by line. A walk
// that breaks or hangs is a failure with its name, and the others go on.
//
//   WORKERS=1 npm run ui      one after the other (at most 4; without it, by cores and load)

import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { availableParallelism, loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { ownWord, untilOurs } from "./port.mjs";

const MOST = 4, LEAST = 2, CORES_EACH = 2, LIMIT_MS = 15 * 60000;

// A walk whose picture is not painted takes about one core (measured), Chrome's start two. What
// is to be had of a machine that is busy is its cores by its load; on one that is full two walks
// still get more of it than one does.
export function workersFor({ cores, load, asked }) {
  const most = Math.max(1, Math.min(MOST, Math.floor(cores / CORES_EACH)));
  if (asked) return Math.max(1, Math.min(MOST, Math.floor(Number(asked)) || 1));
  const ours = cores / Math.max(1, (load + MOST) / cores);
  return Math.min(most, Math.max(LEAST, Math.floor(ours / CORES_EACH)));
}

// Playwright says what it waited for further down.
const firstLine = (e) => {
  const [first, ...rest] = String(e?.message ?? e).split("\n"), wanted = rest.find((l) => /waiting for/.test(l));
  return wanted ? `${first} (${wanted.replace(/^[\s-]+/, "")})` : first;
};

// `walks`: [{ name, run({ check, fail, note, atEnd, index }) }]. Resolves to what each found.
export async function crew(walks, { workers = workersFor({ cores: availableParallelism(), load: loadavg()[0], asked: process.env.WORKERS }), quiet = false, limitMs = LIMIT_MS } = {}) {
  const done = walks.map(({ name }) => ({ name, checks: [], failures: [], lines: [], seconds: 0, over: false }));
  let next = 0, printed = 0;
  const print = () => {
    for (; printed < done.length && done[printed].over; printed++) {
      const { name, lines, seconds } = done[printed];
      if (!quiet) console.log(`\n--- ${name} (${seconds.toFixed(0)} s) ---\n${lines.join("\n")}`);
    }
  };
  const worker = async () => {
    while (next < walks.length) {
      const index = next++, walk = walks[index], got = done[index], endings = [], began = performance.now();
      const fail = (what) => { got.failures.push(what); got.lines.push(`FAIL ${what}`); };
      const check = (what, ok, detail = "") => {
        got.checks.push(what);
        if (ok) got.lines.push(`ok   ${what}`); else fail(`${what}${detail ? ` — ${detail}` : ""}`);
      };
      let timer;
      try {
        await Promise.race([
          walk.run({ check, fail, note: (line) => got.lines.push(`     ${line}`), atEnd: (f) => endings.push(f), index }),
          new Promise((_, no) => { timer = setTimeout(() => no(new Error(`it was not over after ${limitMs / 1000} s`)), limitMs); }),
        ]);
        if (!got.checks.length) fail("no check was made");
      } catch (e) {
        fail(`harness: ${firstLine(e)}`);
      }
      clearTimeout(timer);
      for (const end of endings.reverse()) await Promise.resolve().then(end).catch(() => {});
      got.seconds = (performance.now() - began) / 1000;
      got.over = true;
      print();
    }
  };
  if (!quiet) console.log(`${walks.length} walks, ${workers} at once, load ${loadavg()[0].toFixed(0)}`);
  await Promise.all(Array.from({ length: Math.min(workers, walks.length) }, worker));
  return done;
}

// `asked`: the part of a name that somebody works on. A word that is in none is a mistake, not a gate that passed.
export function pick(walks, asked, variable) {
  const some = walks.filter(({ name }) => name.includes(asked ?? ""));
  if (some.length) return some;
  console.error(`${variable}="${asked}" is in the name of no walk. There are:\n${walks.map(({ name }) => `  ${name}`).join("\n")}`);
  process.exit(1);
}
// The last line: what passed, and no more than was walked.
export const verdict = (all, walked, whole) => (walked.length === all.length ? whole
  : `only ${walked.length} of ${all.length} walks: ${walked.map(({ name }) => name).join("; ")}`);

export const reportOf = (done) => ({
  failures: done.flatMap((d) => d.failures.map((f) => `[${d.name}] ${f}`)),
  checks: done.reduce((n, d) => n + d.checks.length, 0),
});

// However the gate ends, no server is left behind.
const running = new Set();
process.on("exit", () => { for (const proc of running) proc.kill("SIGTERM"); });
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => process.exit(1));

// The shipped server on a ledger that is thrown away, with an ear for tools/stage.mjs and stage_door.mjs.
// `proc` is another one after `restart`, which starts it with what `env` holds then. `fail` hears of it when it ends by itself.
export async function serve({ port, env = {}, fail = () => {} }) {
  const dir = mkdtempSync(join(tmpdir(), "sm-gate-")), log = [];
  const word = ownWord(), asked = new WeakSet(), server = { proc: null, dir, env, url: `http://127.0.0.1:${port}`, stop, restart };
  async function start() {
    const proc = server.proc = spawn(process.execPath, ["--import", "./tools/stage_door.mjs", "server/index.js"], {
      env: { ...process.env, PORT: String(port), SEED: "4711", SIZE: "64", ...server.env, COMMIT: word, LEDGER_PATH: join(dir, "ledger.json") },
      stdio: ["ignore", "pipe", "pipe", "ipc"],
    });
    running.add(proc);
    proc.once("exit", (code) => { running.delete(proc); if (!asked.has(proc)) fail(`its own server stopped by itself (${code})`); });
    for (const out of [proc.stdout, proc.stderr]) out.on("data", (d) => log.push(String(d)));
    if (await untilOurs(proc, server.url, word)) return;
    throw new Error(`the server never answered: ${log.join("").slice(-300).replaceAll("\n", " ")}`);
  }
  async function stop() {
    const { proc } = server;
    if (proc.exitCode !== null || proc.signalCode) return;
    asked.add(proc);
    const gone = new Promise((yes) => proc.once("exit", yes));
    proc.kill("SIGTERM");
    await gone;
  }
  async function restart(between = () => {}) {
    await stop();
    between();
    await start();
  }
  await start().catch(async (e) => { await stop(); throw e; });
  return server;
}
