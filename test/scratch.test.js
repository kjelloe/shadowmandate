// test/scratch.test.js — whatever a test, a gate or a probe throws away is gone when it ends (tools/scratch.mjs).

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { until } from "./live_server.js";
import { endsWithUs, tempFolder } from "./helpers.js";

const ROOT = new URL("..", import.meta.url).pathname, HELPER = "tools/scratch.mjs";
const withoutComments = (code) => code.replace(/^\s*\/\*[\s\S]*?\*\//gm, "").replace(/(^|\s)\/\/.*$/gm, "$1");
// Written so that this file does not find itself.
const makesItsOwn = (code) => /mk[d]temp|\btmp[d]ir\b|["'`]\/tmp\//.test(withoutComments(code));
const unwatched = (code) => /(?<!endsWithUs\()\bspawn\((?:"bash"|"node"|process\.execPath), \[[^\]]*server\/index\.js/.test(withoutComments(code));

const sources = ["test", "tools", "debugging"].flatMap((dir) => readdirSync(join(ROOT, dir), { recursive: true })
  .filter((f) => /\.m?js$/.test(f)).map((f) => `${dir}/${f}`));

test("nothing makes a temporary folder but the helper, and it knows every server", () => {
  const made = ["dtempSync(join(x))", "dtemp(x)"].map((rest) => `mk${rest}`);
  for (const line of [...made, `get("http://x"); ${made[0]}`, `join(tmp${"dir"}(), "x")`, `"/${"tmp"}/x"`]) assert.ok(makesItsOwn(line), line);
  assert.ok(!makesItsOwn(`  // ${made[0]}\nf(); // ${made[1]}`));
  const start = `spawn(process.execPath, ["--import", "x", "server/${"index"}.js"], {})`;
  assert.ok(unwatched(start) && !unwatched(`endsWithUs(${start})`));

  assert.ok(sources.length > 200 && makesItsOwn(readFileSync(join(ROOT, HELPER), "utf8")), `${sources.length} files read`);
  for (const file of sources) {
    if (file === HELPER) continue;
    const code = readFileSync(join(ROOT, file), "utf8");
    assert.ok(!makesItsOwn(code), `${file}: tempFolder(name) removes the folder again`);
    assert.ok(!unwatched(code), `${file}: endsWithUs(spawn(...)), or the server writes into a folder that is gone`);
  }
});

// A process with a folder, and in it a child that writes without a pause and hears no SIGTERM. It is
// over after 15 seconds all the same: nobody stops it when this test finds something.
const WRITER = `process.on("SIGTERM", () => {}); const fs = require("node:fs"), dir = process.argv[1];
  for (let i = 0, end = Date.now() + 15000; Date.now() < end; i++) try { fs.mkdirSync(dir + "/deep", { recursive: true }); fs.writeFileSync(dir + "/deep/" + i % 50, "x"); } catch { /* its folder is being removed */ }`;
const OWNER = (end) => `import { spawn } from "node:child_process"; import { existsSync } from "node:fs";
  import { endsWithUs, tempFolder } from ${JSON.stringify(join(ROOT, HELPER))};
  const dir = tempFolder("owner"), child = endsWithUs(spawn(process.execPath, ["-e", ${JSON.stringify(WRITER)}, dir]));
  while (!existsSync(dir + "/deep/9")) await new Promise((r) => setTimeout(r, 10));
  console.log(child.pid); ${end}`;

for (const [how, end, signal] of [
  ["by itself", "process.exit(0);"],
  ["on an error", "throw new Error('broken');"],
  ["on Ctrl-C", "setInterval(() => {}, 1000);", "SIGINT"],
  ["on SIGTERM", "setInterval(() => {}, 1000);", "SIGTERM"],
]) {
  test(`the folder and its server go when the process ends ${how}`, async () => {
    const place = tempFolder("scratch");
    const owner = endsWithUs(spawn(process.execPath, ["--input-type=module", "-e", OWNER(end)], { env: { ...process.env, TMPDIR: place }, stdio: ["ignore", "pipe", "ignore"] }));
    let said = "";
    owner.stdout.on("data", (d) => { said += d; });
    const over = new Promise((done) => owner.on("close", done));
    await until("its child", () => said.includes("\n"));
    if (signal) { assert.equal(readdirSync(place).length, 1); owner.kill(signal); }
    assert.equal(await over, how === "by itself" ? 0 : 1);
    await until("the end of its child", () => { try { process.kill(Number(said), 0); } catch { return true; } }, 5);
    assert.deepEqual(readdirSync(place), []);
  });
}
