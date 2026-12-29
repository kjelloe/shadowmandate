// test/gates.test.js — the browser gates share out their walks (S14, CF-12): nothing that
// fails is lost, and nothing that is slow stops the rest.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { crew, workersFor, reportOf } from "../tools/crew.mjs";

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
