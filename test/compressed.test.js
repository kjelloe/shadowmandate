// test/compressed.test.js — what a player is sent is compressed (S11). Real server, real sockets.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { WebSocket } from "ws";
import { hostedServer, until } from "./live_server.js";

const VIEWS = 60;

// `extras`: options of the socket. Counts what came over the wire, and what it says.
async function watcher(t, port, extras = {}) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`, extras), got = [];
  t.after(() => socket.terminate());
  let said = 0;
  socket.on("message", (raw) => { said += raw.length; got.push(JSON.parse(raw)); });
  await new Promise((resolve, fail) => { socket.on("open", resolve); socket.on("error", fail); });
  socket.send(JSON.stringify({ type: "hello" }));
  return { socket, got, views: () => got.filter((m) => m.type === "view").length, wire: () => socket._socket.bytesRead, said: () => said };
}

test("the city's pictures are a small part of their size on the wire, each against the one before", async (t) => {
  const { port } = await hostedServer(t), his = await watcher(t, port);
  assert.match(his.socket.extensions, /permessage-deflate/);
  assert.doesNotMatch(his.socket.extensions, /server_no_context_takeover/);
  await until("the first picture", () => his.views() > 0);
  const [wire, said] = [his.wire(), his.said()];
  await until("many pictures", () => his.views() > VIEWS);
  const left = (his.wire() - wire) / (his.said() - said);
  // Without what was sent before, each alone is still about 20%.
  assert.ok(left < 0.08, `${(left * 100).toFixed(1)}% is left`);
});

test("somebody whose browser does not compress gets the same pictures", async (t) => {
  const { port } = await hostedServer(t), his = await watcher(t, port, { perMessageDeflate: false });
  assert.equal(his.socket.extensions, "");
  await until("pictures", () => his.views() > 5);
  assert.ok(his.got.find((m) => m.type === "welcome"));
  assert.ok(his.wire() > his.said(), "the instrument is broken");
});

test("a small frame that unpacks into a huge one ends its own connection, and is not unpacked", async (t) => {
  const { port, get, server } = await hostedServer(t), his = await watcher(t, port);
  await until("the first picture", () => his.views() > 0);
  const megabytes = () => Number(/VmHWM:\s+(\d+)/.exec(readFileSync(`/proc/${server.pid}/status`, "utf8"))[1]) / 1024;
  const before = megabytes();
  let closed = null;
  his.socket.on("close", (code) => { closed = code; });
  his.socket.on("error", () => {});
  his.socket.send(JSON.stringify({ type: "claim", code: "x".repeat(150_000_000) }));
  await until("his connection to end", () => closed, 15);
  assert.equal(closed, 1009);
  assert.ok(megabytes() - before < 60, `it grew by ${(megabytes() - before).toFixed(0)} MB`);
  assert.ok((await get("/health")).ok);
});
