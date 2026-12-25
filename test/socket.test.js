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

test("two tabs of one player: the newer one plays, and closing the older one changes nothing", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sm-socket-"));
  const port = await freePort();
  const server = spawn(process.execPath, ["server/index.js"], {
    cwd: new URL("..", import.meta.url).pathname, stdio: "ignore",
    env: { ...process.env, PORT: String(port), LEDGER_PATH: join(dir, "ledger.json"), TICK_MS: "20" },
  });
  t.after(() => { server.kill(); rmSync(dir, { recursive: true, force: true }); });
  const health = () => fetch(`http://127.0.0.1:${port}/health`).then((r) => r.json(), () => null);
  await until("the server", health);

  const older = await connect(port);
  const { firmId, token } = older.welcome;
  older.send({ type: "dropZones" });
  const { auto } = await older.next("dropZones");
  older.send({ type: "command", command: { type: CMD_DROP_IN, firmId, cellX: auto.cellX, cellY: auto.cellY } });
  const agent = (await until("the landing", () => older.got.find((m) => m.view?.agents?.length))).view.agents[0];

  const newer = await connect(port, token);
  assert.equal(newer.welcome.firmId, firmId);
  assert.equal((await older.next("error")).reason, "seat_taken");

  const stances = () => newer.got.filter((m) => m.type === "view").at(-1)?.view.agents[0].stance;
  for (const frame of [
    { type: "command", command: { type: CMD_SET_STANCE, agentId: agent.id, stance: 0 } },
    { type: "dropZones" },
  ]) {
    const from = older.got.length;
    older.send(frame);
    assert.equal((await older.next("error", from)).reason, "seat_taken");
  }
  newer.send({ type: "command", command: { type: CMD_SET_STANCE, agentId: agent.id, stance: 2 } });
  await until("the live tab's own order", () => stances() === 2);

  older.socket.close();
  await new Promise((resolve) => older.socket.on("close", resolve));
  const from = newer.got.length;
  const views = await until("ten more views", () => {
    const more = newer.got.slice(from).filter((m) => m.type === "view");
    return more.length >= 10 && more;
  });
  assert.ok(views.every((m) => m.view.agents[0].protectedTicks <= RULES.hq.landingProtectionTicks),
    "a disconnect grace began for a player who is still there");
  assert.equal((await health()).worlds[0].seats, 1);
  newer.socket.close();
  await until("the seat to empty", async () => (await health()).worlds[0].seats === 0);
});
