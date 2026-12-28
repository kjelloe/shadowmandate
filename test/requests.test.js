// test/requests.test.js — what one address may ask over HTTP, and how long it may take
// over it (S11, OP-1a).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { connect as dial } from "node:net";
import { dirname, join, normalize } from "node:path";
import { WebSocket } from "ws";
import { serverLimits } from "../server/limits.js";
import { RequestLimit } from "../server/requests.js";
import { hostedServer } from "./live_server.js";
import { RULES } from "./helpers.js";

const CLIENT = new URL("../client", import.meta.url).pathname;
const LIMITS = serverLimits(RULES, {});

// Everything the page asks for before anybody has touched it: its own files, the modules
// they import, the pictures and texts they name.
function onePageLoad() {
  const page = readFileSync(join(CLIENT, "index.html"), "utf8");
  const asked = new Set(["/", ...[...page.matchAll(/<(?:script|link)[^>]*?(?:src|href)="(?!data:|http)([^"]+)"/g)].map((m) => normalize(`/${m[1]}`))]);
  const vendor = Object.values(JSON.parse(page.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports);
  const texts = new Set();
  for (const path of asked) {
    if (!path.endsWith(".js")) continue;
    const code = readFileSync(join(CLIENT, path), "utf8");
    for (const [, to] of code.matchAll(/(?:from|import)\s*\(?\s*"(\.[^"]+)"/g)) asked.add(join(dirname(path), to));
    for (const [text] of code.matchAll(/[\w./]+\.json\b/g)) texts.add(text);
  }
  return asked.size + vendor.length + texts.size + 2;      // both languages
}

test("a household that opens the page in every tab it may have is far from the limit", () => {
  const load = onePageLoad();
  assert.ok(load >= 50, `${load}: the instrument has lost the modules`);
  assert.ok(LIMITS.requestBurst >= 2 * load * LIMITS.connectionsPerAddress, `${load} for one page`);
  assert.ok(LIMITS.requestsPerSecond * 5 >= load, "and one more every few seconds, for ever");
});

test("an address has a burst and a rate of its own, and is forgotten when it has them back", () => {
  let clock = 0;
  const limit = new RequestLimit({ requestsPerSecond: 10, requestBurst: 20, requestAddresses: 100 }, () => clock);
  const taken = (address, n) => [...Array(n)].filter(() => limit.take(address)).length;
  assert.equal(taken("a", 50), 20);
  assert.equal(taken("b", 50), 20, "another address pays for it");
  clock = 500;
  assert.equal(taken("a", 50), 5);
  clock += 2001;
  taken("c", 1);
  assert.deepEqual([...limit.known.keys()], ["c"]);
  assert.equal(taken("a", 50), 20);
});

test("many addresses do not fill the memory, and the ones that ask stay known", () => {
  const limit = new RequestLimit({ requestsPerSecond: 10, requestBurst: 20, requestAddresses: 100 }, () => 0);
  for (let i = 0; i < 20; i++) limit.take("busy");
  for (let i = 0; i < 5000; i++) {
    limit.take(`n${i}`);
    assert.equal(limit.take("busy"), false, `after ${i} others`);
  }
  assert.equal(limit.known.size, 100);
  const none = new RequestLimit({ requestsPerSecond: 0, requestBurst: 20, requestAddresses: 100 }, () => 0);
  for (let i = 0; i < 100; i++) assert.ok(none.take("a"));
  assert.equal(none.known.size, 0);
});

test("over the limit the answer is 429 by name, for pages and for sockets; others and the probes go on", async (t) => {
  const { port } = await hostedServer(t, { REQUESTS_PER_SECOND: "1", REQUEST_BURST: "5", ADDRESS_HEADER: "x-real-ip" });
  const ask = (path, ip) => fetch(`http://127.0.0.1:${port}${path}`, { headers: { "x-real-ip": ip } });
  const statuses = [];
  for (let i = 0; i < 8; i++) statuses.push((await ask("/style.css", "9.9.9.9")).status);
  assert.deepEqual(statuses.slice(0, 5), [200, 200, 200, 200, 200]);
  const refused = await ask("/worlds", "9.9.9.9");
  assert.equal(refused.status, 429);
  assert.ok(Number(refused.headers.get("retry-after")) >= 1);
  assert.deepEqual(await refused.json(), { type: "error", reason: "too_many_requests" });
  const upgrade = (ip) => new Promise((resolve) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { "x-real-ip": ip } });
    socket.on("unexpected-response", (_, res) => { resolve(res.statusCode); socket.terminate(); });
    socket.on("open", () => { resolve(101); socket.close(); });
    socket.on("error", () => {});
  });
  assert.equal(await upgrade("9.9.9.9"), 429);
  assert.equal(await upgrade("8.8.8.8"), 101);
  assert.equal((await ask("/worlds", "8.8.8.8")).status, 200);
  for (const path of ["/health", "/healthz", "/version"]) assert.equal((await ask(path, "9.9.9.9")).status, 200, path);
});

// What the server answers to these bytes, and when it hangs up.
const raw = (port, bytes, { drip = null, giveUp = 15_000 } = {}) => new Promise((resolve) => {
  let got = "";
  const begun = performance.now(), line = dial(port, "127.0.0.1", () => line.write(bytes));
  const more = drip && setInterval(() => line.write(drip), 200);
  const slow = setTimeout(() => line.destroy(), giveUp);
  line.on("data", (d) => { got += d; });
  line.on("error", () => {});
  line.on("close", () => { clearInterval(more); clearTimeout(slow); resolve({ got, seconds: (performance.now() - begun) / 1000 }); });
});

test("whoever is slow, says nothing or sends what nobody asked for is hung up on", async (t) => {
  const { port, get } = await hostedServer(t, { HEADER_SECONDS: "1", REQUEST_SECONDS: "14", IDLE_SECONDS: "1" });
  const start = "GET / HTTP/1.1\r\nHost: x\r\n";
  const [slow, silent, kept, long, body, chunked, post] = await Promise.all([
    raw(port, start, { drip: "X-A: b\r\n" }),
    raw(port, ""),
    raw(port, "GET /style.css HTTP/1.1\r\nHost: x\r\n\r\n"),
    raw(port, `${start}Cookie: ${"c".repeat(9000)}\r\n\r\n`),
    raw(port, `${start}Content-Length: 100000\r\n\r\n`, { drip: "xxxxx" }),
    raw(port, `${start}Transfer-Encoding: chunked\r\n\r\n`, { drip: "1\r\nx\r\n" }),
    raw(port, "POST /worlds HTTP/1.1\r\nHost: x\r\nContent-Length: 5\r\n\r\n", { drip: "x" }),
  ]);
  assert.match(slow.got, /^HTTP\/1.1 408/);
  assert.match(kept.got, /^HTTP\/1.1 200/);
  assert.match(long.got, /^HTTP\/1.1 431/);
  assert.match(body.got, /^HTTP\/1.1 413/);
  assert.match(chunked.got, /^HTTP\/1.1 413/);
  assert.match(post.got, /^HTTP\/1.1 405/);
  for (const [name, { seconds }] of Object.entries({ slow, silent, kept, long, body, chunked, post })) assert.ok(seconds < 12, `${name}: ${seconds} s`);
  assert.ok(slow.seconds < 8, "the header has a time of its own");
  assert.ok(await get("/health"));
});

test("somebody who does not read what he asked for is hung up on; a player's socket is not idle", async (t) => {
  const { port, get } = await hostedServer(t, { IDLE_SECONDS: "1", PING_SECONDS: "0" });
  const player = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  let ended = false;
  player.on("close", () => { ended = true; });
  await new Promise((r) => player.on("open", r));
  const line = dial(port, "127.0.0.1", () => {
    line.pause();
    line.write("GET /vendor/three/build/three.module.js HTTP/1.1\r\nHost: x\r\n\r\n".repeat(20));
  });
  let hungUp = false;
  line.on("error", () => { hungUp = true; });
  line.on("close", () => { hungUp = true; });
  // Paused, a socket does not notice the end, so it is asked by writing.
  for (const end = performance.now() + 15_000; !hungUp && performance.now() < end;) {
    await new Promise((r) => setTimeout(r, 200));
    line.write("x");
  }
  assert.ok(hungUp);
  assert.equal(ended, false, "the page says nothing for minutes while he looks");
  assert.ok(await get("/health"));
  player.close();
});
