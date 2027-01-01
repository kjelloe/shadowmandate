// test/hostile.test.js — what somebody may try on the server's door, and that everybody
// else's evening goes on (S11).

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { connect as dial } from "node:net";
import { join } from "node:path";
import { connect, freePort, hostedServer, tempDir, until } from "./live_server.js";
import { endsWithUs } from "./helpers.js";

// Written on the line as it is: a client of ours would tidy the path up first.
const ask = (port, path) => new Promise((resolve) => {
  let got = "";
  const line = dial(port, "127.0.0.1", () => line.write(`GET ${path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`));
  line.on("data", (d) => { got += d; });
  line.on("error", () => resolve(got));
  line.on("close", () => resolve(got));
});

test("nothing outside the client's folder and the packages is served", async (t) => {
  const { port, get } = await hostedServer(t);
  assert.match(await ask(port, "/js/session.js"), /^HTTP\/1.1 200/, "the instrument is broken");
  const up = ["..", "%2e%2e", "..%2f..", "%2e%2e%2f%2e%2e", "....//", "..\\", "..%5c.."];
  const targets = ["server/index.js", "package.json", "CLAUDE.md", "etc/passwd", "reports/ledger.json"];
  for (const base of ["/", "/vendor/", "/js/", "//"]) for (const step of up) for (const target of targets) {
    for (const path of [`${base}${step}/${target}`, `${base}${step}/${step}/${target}`]) {
      assert.match(await ask(port, path), /^HTTP\/1.1 40[04]/, path);
    }
  }
  for (const path of ["/vendor/", "/js", "/i18n", "/index.html%00.js", "//etc/passwd"]) assert.match(await ask(port, path), /^HTTP\/1.1 40[04]/, path);
  assert.ok(await get("/health"));
});

test("more connections than the machine gives it: it goes on, and answers when they have gone", async (t) => {
  const port = await freePort(), dir = tempDir(t);
  const server = endsWithUs(spawn("bash", ["-c", "ulimit -n 64; exec \"$0\" server/index.js", process.execPath], {
    cwd: new URL("..", import.meta.url).pathname, stdio: "ignore",
    env: { ...process.env, PORT: String(port), LEDGER_PATH: join(dir, "ledger.json"), TICK_MS: "20" } }));
  t.after(() => server.kill("SIGKILL"));
  const get = () => fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(2000) }).then((r) => r.json(), () => null);
  await until("the server", get);
  const he = await connect(port), many = [...Array(200)].map(() => dial(port, "127.0.0.1").on("error", () => {}));
  const from = he.got.length;
  await until("views for the one who plays", () => he.got.slice(from).filter((m) => m.type === "view").length > 30);
  for (const line of many) line.destroy();
  await until("an answer", get);
  assert.equal(server.exitCode, null);
});
