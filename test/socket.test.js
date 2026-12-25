// test/socket.test.js — the real server over real sockets (S11): which of two
// connections of one Firm has its seat. The rules themselves are tested at the
// World level in server.test.js.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocket } from "ws";
import { CMD_DROP_IN, CMD_SET_STANCE } from "../engine/commands.js";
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

async function connect(port, token = null) {
  const got = [];
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  socket.on("message", (raw) => got.push(JSON.parse(raw)));
  await new Promise((resolve, fail) => { socket.on("open", resolve); socket.on("error", fail); });
  const send = (frame) => socket.send(JSON.stringify(frame));
  const next = (type, from = 0) => until(type, () => got.slice(from).find((m) => m.type === type));
  send({ type: "hello", token });
  return { socket, got, send, next, welcome: await next("welcome") };
}

async function hostedServer(t) {
  const dir = mkdtempSync(join(tmpdir(), "sm-socket-"));
  const port = await freePort();
  const server = spawn(process.execPath, ["server/index.js"], {
    cwd: new URL("..", import.meta.url).pathname, stdio: "ignore",
    env: { ...process.env, PORT: String(port), LEDGER_PATH: join(dir, "ledger.json"), TICK_MS: "20" },
  });
  t.after(() => { server.kill(); rmSync(dir, { recursive: true, force: true }); });
  const get = (path) => fetch(`http://127.0.0.1:${port}${path}`).then((r) => r.json(), () => null);
  await until("the server", () => get("/health"));
  return { port, get };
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
