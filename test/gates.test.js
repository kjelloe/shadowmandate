// test/gates.test.js — the browser gates share out their walks (S14, CF-12): nothing that
// fails is lost, and nothing that is slow stops the rest.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { crew, pick, serve, verdict, workersFor, reportOf } from "../tools/crew.mjs";
import { ownWord, untilOurs } from "../tools/port.mjs";
import { watchErrors } from "../tools/caught.mjs";
import { ROWS } from "../tools/check_all.mjs";

const later = (ms) => new Promise((done) => setTimeout(done, ms));

test("how many walk at once: four where there is room, two on a full machine, or what is asked for", () => {
  assert.equal(workersFor({ cores: 20, load: 1 }), 4);
  assert.equal(workersFor({ cores: 20, load: 20 }), 4);
  assert.equal(workersFor({ cores: 20, load: 60 }), 3);
  assert.equal(workersFor({ cores: 20, load: 130 }), 2);
  assert.equal(workersFor({ cores: 2, load: 0 }), 1, "a small machine does one after the other");
  assert.equal(workersFor({ cores: 20, load: 60, asked: "4" }), 4);
  assert.equal(workersFor({ cores: 20, load: 1, asked: "1" }), 1);
  assert.equal(workersFor({ cores: 64, load: 0, asked: "9" }), 4, "never more than four");
});

test("never more at once than there are workers, and all of them are walked", async () => {
  let now = 0, most = 0;
  const walks = Array.from({ length: 7 }, (_, i) => ({ name: `w${i}`, async run({ check }) { most = Math.max(most, ++now); await later(5); now--; check("walked", true); } }));
  const done = await crew(walks, { workers: 3, quiet: true });
  assert.equal(most, 3);
  assert.deepEqual(done.map((d) => d.name), walks.map((w) => w.name), "reported in the order in which they are written");
  assert.ok(done.every((d) => d.checks.length === 1));
});

test("a walk that breaks hides neither what it found before nor any other walk, and each says where", async () => {
  const done = await crew([
    { name: "one", async run({ check }) { check("a", false, "why"); check("b", true); throw new Error("it broke\nand more"); } },
    { name: "two", async run({ check }) { await later(5); check("c", false); } },
  ], { workers: 2, quiet: true });
  const { failures, checks } = reportOf(done);
  assert.deepEqual(failures, ["[one] a — why", "[one] harness: it broke", "[two] c"]);
  assert.equal(checks, 3);
});

test("a walk that hangs is given up, named, and what it had begun is stopped", async () => {
  let stopped = 0;
  const done = await crew([
    { name: "hangs", run({ atEnd }) { atEnd(() => { stopped++; }); return new Promise(() => {}); } },
    { name: "goes on", async run({ check }) { check("d", true); } },
  ], { workers: 1, quiet: true, limitMs: 40 });
  assert.match(reportOf(done).failures[0], /^\[hangs\] harness: .*over/);
  assert.equal(stopped, 1);
  assert.equal(done[1].checks.length, 1);
});

test("a walk without a single check is no walk that passed", async () => {
  assert.match(reportOf(await crew([{ name: "empty", async run() {} }], { workers: 1, quiet: true })).failures[0], /^\[empty\] .*no check/);
});

test("a probe works in the checkout it stands in, and on the port it is given", () => {
  for (const dir of ["tools", "debugging"]) for (const file of readdirSync(new URL(`../${dir}`, import.meta.url)).filter((f) => f.endsWith(".mjs"))) {
    const code = readFileSync(new URL(`../${dir}/${file}`, import.meta.url), "utf8");
    // One of them wrote its pictures into another checkout, whoever started it.
    assert.ok(!/["'`]\/home\//.test(code), `${dir}/${file} names somebody's own folder`);
    assert.ok(!/^const PORT = \d/m.test(code), `${dir}/${file} has a port that cannot be changed`);
  }
});

const ROOT = new URL("..", import.meta.url).pathname;
const run = (code) => new Promise((done) => execFile(process.execPath, ["--input-type=module", "-e", code], { cwd: ROOT }, (e, out, err) => done({ code: e?.code ?? 0, said: out + err })));

test("a filter that matches no walk is a mistake, and one that does is not told as the whole gate", async () => {
  const all = ["with keys only", "a first landing"].map((name) => ({ name }));
  assert.deepEqual(pick(all, "keys", "ONLY"), [all[0]]);
  assert.equal(pick(all, undefined, "ONLY").length, 2);
  assert.equal(verdict(all, all, "all of it"), "all of it");
  assert.equal(verdict(all, [all[0]], "all of it"), "only 1 of 2 walks: with keys only");
  const wrong = await run(`import { pick } from "./tools/crew.mjs"; pick([{ name: "with keys only" }], "kyes", "ONLY"); console.log("went on");`);
  assert.equal(wrong.code, 1);
  assert.match(wrong.said, /ONLY="kyes"[\s\S]*with keys only/);
  assert.ok(!wrong.said.includes("went on"));
});

test("a walk talks to its own server or to none, and hears when that one ends", async (t) => {
  const other = createServer((_, res) => res.end(JSON.stringify({ ok: true, commit: "feedfacefeed" })));
  const port = await new Promise((done) => other.listen(0, () => done(other.address().port)));
  t.after(() => other.close());
  await assert.rejects(serve({ port }).then((s) => s.stop()), /never answered/, "somebody else took the port meanwhile");
  assert.equal(await untilOurs({ exitCode: null, signalCode: null }, `http://127.0.0.1:${port}`, ownWord(), 2), false);
  other.close(); other.closeAllConnections();
  const heard = [], mine = await serve({ port, fail: (what) => heard.push(what) });
  await mine.restart();
  await mine.stop();
  assert.deepEqual(heard, [], "stopped by the walk itself");
  await mine.restart();
  mine.proc.kill("SIGKILL");
  for (let i = 0; i < 50 && !heard.length; i++) await later(20);
  assert.match(heard[0], /its own server stopped by itself/);
});

test("the ports of the gates do not meet, so all of them can run at once", () => {
  const taken = new Map();
  for (const [file, many] of [["client_smoke", 1], ["ui_acceptance", 8], ["mobile_check", 9], ["render_gallery", 1]]) {
    const code = readFileSync(new URL(`../tools/${file}.mjs`, import.meta.url), "utf8"), first = Number(/_PORT \?\? (\d+)/.exec(code)[1]);
    const names = /const all = \[([\s\S]*?)\n\]/.exec(code)?.[1].match(/name: "/g)?.length ?? 1;
    assert.ok(names <= many, `${file} has more walks now: say so here`);
    for (let port = first; port < first + many; port++) { assert.ok(!taken.has(port), `${file} and ${taken.get(port)} on ${port}`); taken.set(port, file); }
  }
});

test("an error on the console is a failure, each once; a warning is none, nor a line that the gate cut itself", async () => {
  const hears = {}, heard = [], says = (type, text) => hears.console({ type: () => type, text: () => text });
  await watchErrors({ on: (what, f) => { hears[what] = f; }, exposeBinding: async () => {}, addInitScript: async () => {} }, (what) => heard.push(what));
  const refused = "THREE.WebGLProgram: Shader Error 0 - VALIDATE_STATUS false\n\nERROR: 0:72: 'minn' : no matching overloaded function found\0";
  says("warning", "GPU stall due to ReadPixels");
  says("error", "WebSocket connection to 'ws://127.0.0.1:8621/ws' failed: Error in connection establishment: net::ERR_CONNECTION_REFUSED");
  says("error", refused);
  says("error", refused);
  assert.equal(heard.length, 1, heard.join());
  assert.match(heard[0], /^console: THREE\.WebGLProgram.*'minn'[^\0\n]*$/);
});

test("the check of everything runs every gate, and those side by side keep off one another's ports", () => {
  const { scripts } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")), all = ROWS.flat();
  for (const gate of ["smoke", "ui", "mobile", "gallery"]) assert.ok(scripts[gate] && all.some((c) => c.name === gate), gate);
  const from = all.filter((c) => c.port).map((c) => c.port[1]).sort((a, b) => a - b);
  for (let i = 1; i < from.length; i++) assert.ok(from[i] - from[i - 1] >= 10, `${from}`);
});
