// test/version_ports.test.js — which code a server runs (S11), and a gate that finds
// somebody else's server on its port (S14).

import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { commitName } from "../server/version.js";
import { portTaken } from "../tools/port.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const listen = (server) => new Promise((done) => server.listen(0, () => done(server.address().port)));
const stop = (server) => new Promise((done) => { server.close(done); server.closeAllConnections(); });

test("the commit is what the deploy says, else what git says, else unknown", () => {
  const dir = mkdtempSync(join(tmpdir(), "sm-version-"));
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: dir, encoding: "utf8" }).trim();
  assert.equal(commitName({}, dir), null, "deployed without git and without being told");
  git("init", "-q");
  writeFileSync(join(dir, "a"), "1");
  git("add", "a"); git("commit", "-qm", "one"); git("tag", "-a", "v9", "-m", "a tag is not a commit");
  const head = git("rev-parse", "HEAD");
  assert.equal(commitName({}, dir), head.slice(0, 12));
  writeFileSync(join(dir, "a"), "2");
  assert.equal(commitName({}, dir), `${head.slice(0, 12)}-dirty`, "code that is in no commit must not pass for one");
  assert.equal(commitName({ COMMIT: "0123abcdef" }, dir), "0123abcdef");
  assert.throws(() => commitName({ COMMIT: "$(git rev-parse HEAD)" }, dir), /COMMIT/);
});

test("a checkout inside somebody else's repository does not take his commit", () => {
  const outer = mkdtempSync(join(tmpdir(), "sm-outer-")), inner = join(outer, "game");
  execFileSync("git", ["init", "-q", outer]);
  execFileSync("mkdir", [inner]);
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "his"], { cwd: outer });
  assert.equal(commitName({}, inner), null);
});

test("a free port is free, and a taken one says by whom and what to do", async (t) => {
  const other = createServer((req, res) => {
    res.end(req.url === "/version" ? JSON.stringify({ ruleset: "sm-era-3", commit: "feedfacefeed" }) : "");
  });
  t.after(() => stop(other));
  const port = await listen(other);
  const said = await portTaken(port, "UI_PORT");
  for (const word of [String(port), "UI_PORT", "feedfacefeed", "sm-era-3"]) assert.ok(said.includes(word), said);
  await stop(other);
  assert.equal(await portTaken(port, "UI_PORT"), null);

  const mute = createServer(() => {});                     // takes the port and never answers
  t.after(() => stop(mute));
  const mutePort = await listen(mute);
  assert.match(await portTaken(mutePort, "UI_PORT", 100), /UI_PORT/);
});

test("a gate with several servers asks for the port of each", async (t) => {
  // The one before it has to be free, and on a busy machine it may be somebody else's.
  let other, port;
  do {
    if (other) await stop(other);
    other = createServer((req, res) => res.end(""));
    port = await listen(other);
  } while (await portTaken(port - 1, "UI_PORT", 100));
  t.after(() => stop(other));
  const ask = (from, many) => new Promise((done) => execFile(process.execPath, ["--input-type=module", "-e",
    `import { claimPort } from ${JSON.stringify(join(ROOT, "tools/port.mjs"))}; await claimPort(${from}, "UI_PORT", ${many}); console.log("free");`], (e, out, err) => done(`${e?.code ?? 0} ${out}${err}`)));
  assert.match(await ask(port - 1, 1), /^0 free/);
  assert.match(await ask(port - 1, 2), new RegExp(`^1 port ${port} is taken`));
});

test("every browser gate asks before it starts its server", () => {
  const { scripts } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  for (const [gate, variable] of Object.entries({ smoke: "SMOKE_PORT", ui: "UI_PORT", mobile: "MOBILE_PORT", gallery: "GALLERY_PORT" })) {
    const code = readFileSync(join(ROOT, scripts[gate].replace("node ", "")), "utf8");
    // A gate that walks several at once asks for the port of every one of them.
    const crew = code.includes("await crew(walks)");
    const asks = code.indexOf(`await claimPort(PORT, "${variable}"${crew ? ", walks.length" : ""})`), starts = code.indexOf(crew ? "await crew(walks)" : "= startServer(");
    assert.ok(asks > 0 && asks < starts, gate);
  }
});

test("every script in package.json names a file that is there", () => {
  const { scripts } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  for (const [name, line] of Object.entries(scripts)) {
    for (const file of line.match(/\S+\.(sh|js|mjs)\b/g) ?? []) if (!file.includes("*")) assert.ok(existsSync(join(ROOT, file)), `${name}: ${file}`);
  }
});

test("no gate, probe or test starts a server on the owner's own ledger and world", () => {
  let servers = 0;
  for (const dir of ["tools", "debugging", "test"]) {
    for (const file of readdirSync(join(ROOT, dir)).filter((f) => /\.m?js$/.test(f))) {
      const code = readFileSync(join(ROOT, dir, file), "utf8");
      for (const started of code.matchAll(/spawn\([^;]*?"server\/index\.js"[^;]*;/g)) {
        servers += 1;
        assert.match(started[0], /LEDGER_PATH: join|LEDGER_PATH: joinPath/, `${dir}/${file}`);
      }
    }
  }
  assert.ok(servers >= 16, `${servers} found`);
});
