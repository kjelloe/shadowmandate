// test/socket.test.js — the real server over real sockets (S11): which of two
// connections of one Firm has its seat. The rules themselves are tested at the
// World level in server.test.js.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { connect as dial, createServer } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocket } from "ws";
import { CMD_ACTIVATE_EVAC, CMD_DROP_IN, CMD_SET_STANCE } from "../engine/commands.js";
import { RULES } from "./helpers.js";

async function until(what, ready) {
  for (let i = 0; i < 500; i++) {
    const got = await ready();
    if (got) return got;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`timed out waiting for ${what}`);
}

const freePort = () => new Promise((resolve) => {
  const probe = createServer().listen(0, () => {
    const { port } = probe.address();
    probe.close(() => resolve(port));
  });
});

async function connect(port, token = null, { headers = {}, expect = "welcome" } = {}) {
  const got = [];
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers });
  socket.on("message", (raw) => got.push(JSON.parse(raw)));
  await new Promise((resolve, fail) => { socket.on("open", resolve); socket.on("error", fail); });
  const send = (frame) => socket.send(JSON.stringify(frame));
  const next = (type, from = 0) => until(type, () => got.slice(from).find((m) => m.type === type));
  send({ type: "hello", token });
  return { socket, got, send, next, [expect]: await next(expect) };
}

// With this one no AI Firm lands in the first seven minutes of a season, so nobody
// stands where a test wants to land.
const QUIET = "a gate or a test, 2105";

async function hostedServer(t, more = {}) {
  const dir = mkdtempSync(join(tmpdir(), "sm-socket-"));
  const port = await freePort();
  const server = spawn(process.execPath, ["server/index.js"], {
    cwd: new URL("..", import.meta.url).pathname, stdio: ["ignore", "ignore", "pipe"],
    env: { ...process.env, PORT: String(port), LEDGER_PATH: join(dir, "ledger.json"), TICK_MS: "20", SEAT_SECRET: QUIET, ...more },
  });
  let said = "";
  server.stderr.on("data", (d) => { said += d; });
  t.after(() => { server.kill(); rmSync(dir, { recursive: true, force: true }); });
  const get = (path) => fetch(`http://127.0.0.1:${port}${path}`).then((r) => r.json(), () => null);
  await until("the server", () => get("/health"));
  return { port, get, said: () => said, server };
}

const closing = (tab) => until("the server's close", () => tab.socket.readyState === WebSocket.CLOSED);

test("two tabs of one player: the newer one plays, the older one is told, closed, and may come back", async (t) => {
  const { port } = await hostedServer(t);

  const older = await connect(port);
  const { firmId, token } = older.welcome;
  older.send({ type: "dropZones" });
  const { auto } = await older.next("dropZones");
  older.send({ type: "command", command: { type: CMD_DROP_IN, firmId, cellX: auto.cellX, cellY: auto.cellY } });
  const agent = (await until("the landing", () => older.got.find((m) => m.view?.agents?.length))).view.agents[0];
  const order = (stance) => ({ type: "command", command: { type: CMD_SET_STANCE, agentId: agent.id, stance } });
  const stance = (tab) => tab.got.filter((m) => m.type === "view").at(-1)?.view.agents[0].stance;
  const noGrace = (views) => assert.ok(
    views.every((m) => m.view.agents[0].protectedTicks <= RULES.hq.landingProtectionTicks),
    "a disconnect grace began for a player who is still there");
  const tenViews = (tab) => {
    const from = tab.got.length;
    return until("ten more views", () => {
      const more = tab.got.slice(from).filter((m) => m.type === "view");
      return more.length >= 10 && more;
    });
  };

  older.socket.pause();     // it has not heard yet that it is being closed
  const newer = await connect(port, token);
  assert.equal(newer.welcome.firmId, firmId);
  // What it sends while it is being closed is nobody's order, and no hello either.
  older.send(order(0));
  older.send({ type: "hello", token });
  await tenViews(newer);
  older.socket.resume();
  await closing(older);
  assert.deepEqual(older.got.at(-1), { type: "error", reason: "seat_taken" }, "told, and nothing after that");
  noGrace(await tenViews(newer));
  assert.notEqual(stance(newer), 0);
  newer.send(order(2));
  await until("the live tab's own order", () => stance(newer) === 2);

  const back = await connect(port, token);
  assert.equal(back.welcome.firmId, firmId);
  await closing(newer);
  assert.equal(newer.got.at(-1).reason, "seat_taken");
  back.send(order(1));
  await until("an order after the take-over", () => stance(back) === 1);
  noGrace(await tenViews(back));

});

test("a connection that closes leaves its seat", async (t) => {
  const { port, get } = await hostedServer(t);
  const only = await connect(port);
  assert.equal((await get("/health")).worlds[0].sleeping, false);
  only.socket.close();
  await until("the world to sleep", async () => (await get("/health")).worlds[0].sleeping);
});

test("a second hello with another token on one connection leaves the first seat", async (t) => {
  const { port, get } = await hostedServer(t);
  const mine = await connect(port), other = await connect(port);
  other.socket.close();
  await closing(other);
  const said = mine.got.length;
  mine.send({ type: "hello", token: other.welcome.token });
  assert.equal((await mine.next("welcome", said)).firmId, other.welcome.firmId);
  const from = mine.got.length;
  await until("a view of the second Firm", () => mine.got.slice(from).some((m) => m.type === "view"));
  assert.ok(mine.got.slice(from).every((m) => m.type !== "view" || m.view.firm.id === other.welcome.firmId));
  mine.socket.close();
  await until("the world to sleep", async () => (await get("/health")).worlds[0].sleeping);
});

test("Q99: what the public routes and the welcome say does not change with one person more or less", async (t) => {
  const { port, get } = await hostedServer(t);
  const first = await connect(port);
  const outside = async () => {
    const said = [await get("/worlds"), await get("/health"), await get("/healthz"), await get("/version")];
    return JSON.stringify(said, (key, value) => (["tick", "uptimeSec"].includes(key) ? null : value));
  };
  const alone = await outside();
  assert.ok(alone.includes('"population":"few"'), alone);
  const others = [await connect(port), await connect(port), await connect(port)];
  assert.equal(await outside(), alone);
  assert.equal(others[2].welcome.briefing.standing.population, "few");
  const standing = (tab) => ({ ...tab.welcome.briefing.standing, tick: 0 });
  assert.deepEqual(standing(others[2]), standing(first));
  others[0].socket.close();
  await closing(others[0]);
  assert.equal(await outside(), alone);
});

// ── Whatever arrives, the server goes on ───────────────────────────────────

// Bytes on a plain connection, and the first line of the answer.
const answerTo = (port, text) => new Promise((resolve) => {
  let got = "";
  const line = dial(port, "127.0.0.1", () => line.end(text));
  line.on("data", (d) => { got += d; });
  line.on("error", () => resolve(got));
  line.on("close", () => resolve(got.split("\r\n")[0]));
});

test("a request that cannot be read is answered 400, and the server goes on", async (t) => {
  const { port, get } = await hostedServer(t);
  for (const [path, host] of [["/", "not a host"], ["//", "localhost"], ["http://[", "localhost"]]) {
    assert.match(await answerTo(port, `GET ${path} HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`), /^HTTP\/1.1 400 /, `${path} ${host}`);
    assert.ok(await get("/health"), `gone after ${path} ${host}`);
  }
  assert.match(await answerTo(port, "GET /ws HTTP/1.1\r\nHost: not a host\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n"), / 400 /);
  assert.ok(await get("/health"));
});

test("a frame that cannot be read ends its own connection at most", async (t) => {
  const { port, get, said } = await hostedServer(t, { FRAMES_PER_SECOND: "0" });
  for (const bytes of [[0x8f, 0x80, 0, 0, 0, 0], [0x81, 0x82, 0, 0, 0, 0, 0xff, 0xff]]) {
    const tab = await connect(port);
    tab.socket._socket.write(Buffer.from(bytes));
    await closing(tab);
    assert.ok(await get("/health"), `gone after ${bytes}`);
  }
  const tab = await connect(port);
  for (const text of ["{", "null", "[]", "1", '{"type":"hello","token":{"a":1}}', '{"type":"hello","world":{"a":1}}',
    '{"type":"command"}', '{"type":"command","command":null}', '{"type":"claim"}', '{"type":"claim","code":{}}', '{"type":"hello","token":"constructor"}']) {
    const from = tab.got.length;
    tab.socket.send(text);
    await until(`an answer to ${text}`, () => tab.got.slice(from).find((m) => m.type !== "view"));
  }
  assert.ok(await get("/health"));
  assert.equal(said(), "", "it got as far as the last resort");
});

test("a server that cannot have its port says so and stops", async (t) => {
  const { port } = await hostedServer(t);
  const second = spawn(process.execPath, ["server/index.js"], {
    cwd: new URL("..", import.meta.url).pathname, stdio: "ignore", env: { ...process.env, PORT: String(port) },
  });
  t.after(() => second.kill());
  assert.equal(await new Promise((resolve) => second.on("exit", resolve)), 1);
});

test("only the world this server runs can be joined", async (t) => {
  const { port, get } = await hostedServer(t, { WORLD: "harbour" });
  const tab = await connect(port);
  for (const world of ["sample", "", 7, { a: 1 }, "constructor"]) {
    const from = tab.got.length;
    tab.send({ type: "hello", token: tab.welcome.token, world });
    assert.equal((await tab.next("error", from)).reason, "unknown_world");
  }
  assert.deepEqual((await get("/worlds")).worlds.map((w) => w.id), ["harbour"]);
  const from = tab.got.length;
  tab.send({ type: "hello", token: tab.welcome.token, world: "harbour" });
  await tab.next("welcome", from);
});

// ── Limits ─────────────────────────────────────────────────────────────────

const errors = (tab) => tab.got.filter((m) => m.type === "error").map((m) => m.reason);

test("a frame that is too long is refused by name, and one far too long ends its connection", async (t) => {
  const { port, get } = await hostedServer(t, { FRAME_BYTES: "300" });
  const tab = await connect(port);
  tab.send({ type: "claim", code: "x".repeat(400) });
  assert.equal((await tab.next("error")).reason, "frame_too_long");
  tab.send({ type: "claim", code: "x".repeat(20_000) });
  await closing(tab);
  assert.ok(await get("/health"));
});

test("frames beyond the rate are refused by name, once a second, and going on ends the connection", async (t) => {
  const { port, get } = await hostedServer(t);
  const { framesPerSecond, frameBurst } = RULES.server;
  const tab = await connect(port);
  const order = { type: "command", command: { type: 9999 } };
  for (let i = 0; i < frameBurst + 30; i++) tab.send(order);
  await until("the refusal", () => errors(tab).includes("too_fast"));
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(errors(tab).filter((e) => e === "too_fast").length, 1);
  assert.ok(errors(tab).filter((e) => e === "invalid_command").length <= frameBurst + framesPerSecond, "more got through than the rate allows");
  assert.equal(tab.socket.readyState, WebSocket.OPEN);
  for (let i = 0; i < 5000; i++) tab.send(order);
  await closing(tab);
  assert.ok(await get("/health"));
});

test("an address has so many connections open at once, and one that closes makes room", async (t) => {
  const { port } = await hostedServer(t, { CONNECTIONS_PER_ADDRESS: "2" });
  const first = await connect(port);
  await connect(port);
  const third = await connect(port, null, { expect: "error" });
  assert.equal(third.error.reason, "too_many_connections");
  await closing(third);
  first.socket.close();
  await closing(first);
  await until("room again", async () => {
    const tab = new WebSocket(`ws://127.0.0.1:${port}/ws`), got = [];
    tab.on("message", (raw) => got.push(JSON.parse(raw)));
    await new Promise((resolve) => tab.on("open", resolve));
    tab.send(JSON.stringify({ type: "hello", token: first.welcome.token }));
    return (await until("an answer", () => got[0])).type === "welcome";
  });
});

test("recovery codes: one try, then a wait that belongs to the address", async (t) => {
  const { port } = await hostedServer(t);
  const tab = await connect(port), other = await connect(port);
  const answer = async (who, code) => {
    const from = who.got.length;
    who.send({ type: "claim", code });
    const got = await until("an answer", () => who.got.slice(from).find((m) => m.type === "error" || m.type === "claimed"));
    return got.reason ?? got.type;
  };
  assert.equal(await answer(tab, "no code"), "malformed_code", "a slip of the finger costs no wait");
  assert.equal(await answer(tab, "amber-amber-amber-amber"), "unknown_code");
  assert.equal(await answer(tab, "amber-amber-amber-anchor"), "too_many_claims");
  assert.equal(await answer(other, "amber-amber-amber-anchor"), "too_many_claims", "a second connection does not get round it");
  assert.equal(await answer(other, tab.welcome.recoveryCode), "too_many_claims", "a right code is not told apart while waiting");
  await until("the wait to pass", async () => (await answer(tab, tab.welcome.recoveryCode)) === "claimed");
  assert.equal(await answer(tab, tab.welcome.recoveryCode), "too_many_claims", "a right code does not end the wait");
});

// ── Whose Firm, over real sockets (D79) ────────────────────────────────────

test("Q103: he drops in, folds and leaves; the next ones get other Firms, and he gets his own back", async (t) => {
  const { port, get } = await hostedServer(t, { IDENTITIES_PER_ADDRESS: "0", CONNECTIONS_PER_ADDRESS: "0" });
  const a = await connect(port), { firmId, token } = a.welcome;
  a.send({ type: "dropZones" });
  const { auto } = await a.next("dropZones");
  a.send({ type: "command", command: { type: CMD_DROP_IN, firmId, cellX: auto.cellX, cellY: auto.cellY } });
  await until("the landing", () => a.got.find((m) => m.view?.agents?.length));
  a.send({ type: "command", command: { type: CMD_ACTIVATE_EVAC, firmId } });
  await until("the way home", () => a.got.find((m) => m.type === "debrief"));
  a.socket.close();
  await until("the world to sleep", async () => (await get("/health")).worlds[0].sleeping);

  const others = [];
  for (let i = 0; i < 12; i++) others.push(await connect(port));
  assert.ok(others.every((o) => o.welcome.firmId !== firmId), "a stranger got his Firm");
  const late = await connect(port, null, { expect: "error" });
  assert.equal(late.error.reason, "world_full");
  assert.equal((await connect(port, token)).welcome.firmId, firmId);
});

// Moves the server's clock on by the days in SKIP, when it is told to.
const CLOCK = `--import=data:text/javascript,${encodeURIComponent(`let on = 0; const now = Date.now;
  Date.now = () => now() + on; process.on("SIGUSR2", () => { on += process.env.SKIP * 864e5; });`)}`;

test("Q106, Q112: a new season while he plays: another Firm, the same career, and a stranger has none of it", async (t) => {
  // To shortly before the end, so that it comes while he is connected.
  const { port, get, server } = await hostedServer(t, { NODE_OPTIONS: CLOCK, SKIP: String(RULES.season.days - 70 / 86400), TICK_MS: "10" });
  const land = async (tab) => {
    const { firmId } = tab.got.findLast((m) => m.type === "welcome"), from = tab.got.length;
    tab.send({ type: "dropZones" });
    const { auto } = await tab.next("dropZones", from);
    tab.send({ type: "command", command: { type: CMD_DROP_IN, firmId, cellX: auto.cellX, cellY: auto.cellY } });
    await until("the landing", () => tab.got.slice(from).find((m) => m.type === "view" && m.view.agents.length));
    return firmId;
  };
  const first = await connect(port), token = first.welcome.token;
  const firmId = await land(first);
  first.send({ type: "command", command: { type: CMD_ACTIVATE_EVAC, firmId } });
  assert.equal((await first.next("debrief")).ledger.sorties, 1);
  first.socket.close();
  await until("the world to sleep", async () => (await get("/health")).worlds[0].sleeping);

  server.kill("SIGUSR2");
  const he = await connect(port, token);
  assert.equal(he.welcome.briefing.standing.season, 1);
  assert.equal(he.welcome.firmId, firmId);
  he.send({ type: "command", command: { type: CMD_ACTIVATE_EVAC, firmId } });     // an order for the Firm he has still
  const at = he.got.indexOf(await he.next("seasonRotated"));
  const anew = await he.next("welcome", at);
  assert.equal(anew.briefing.standing.season, 2);
  const { sorties, seasonsPlayed, reputation, tierUnlocked, bank } = anew.briefing.ledger;
  assert.deepEqual({ sorties, seasonsPlayed, reputation, tierUnlocked, bank },
    { sorties: 1, seasonsPlayed: 1, reputation: 0, tierUnlocked: 1, bank: RULES.hq.startingBank });
  assert.equal(await land(he), anew.firmId, "the server takes his orders for the Firm he has now");

  const stranger = await connect(port);
  assert.equal(stranger.welcome.briefing.ledger.sorties, 0);
  assert.equal(stranger.welcome.briefing.ledger.seasonsPlayed, 0);
});

test("Q105: over the limit an address is refused by name; whoever is known still gets in", async (t) => {
  const { port } = await hostedServer(t, { IDENTITIES_PER_ADDRESS: "2" });
  const first = await connect(port), second = await connect(port);
  const named = { headers: { "x-forwarded-for": "9.9.9.9" }, expect: "error" };
  assert.equal((await connect(port, null, named)).error.reason, "too_many_identities");
  assert.equal((await connect(port, "no such token", { expect: "error" })).error.reason, "too_many_identities");
  second.socket.close();
  await closing(second);
  assert.equal((await connect(port, second.welcome.token)).welcome.firmId, second.welcome.firmId);
  // A refused hello on a connection that plays costs it nothing.
  first.send({ type: "hello" });
  assert.equal((await first.next("error")).reason, "too_many_identities");
  const from = first.got.length;
  await until("another view", () => first.got.slice(from).some((m) => m.type === "view"));
});

test("Q105: behind a proxy that is configured, each player counts for himself", async (t) => {
  const { port } = await hostedServer(t, { IDENTITIES_PER_ADDRESS: "1", ADDRESS_HEADER: "x-forwarded-for" });
  const via = (address, expect) => connect(port, null, { headers: { "x-forwarded-for": address }, expect });
  await via("1.1.1.1", "welcome");
  await via("2.2.2.2", "welcome");
  assert.equal((await via("7.7.7.7, 1.1.1.1", "error")).error.reason, "too_many_identities");
});
