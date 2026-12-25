// test/live_server.js — the real server in a process of its own, and a player's socket.

import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocket } from "ws";

export async function until(what, ready) {
  for (let i = 0; i < 500; i++) {
    const got = await ready();
    if (got) return got;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`timed out waiting for ${what}`);
}

export const freePort = () => new Promise((resolve) => {
  const probe = createServer().listen(0, () => {
    const { port } = probe.address();
    probe.close(() => resolve(port));
  });
});

export async function connect(port, token = null, { headers = {}, expect = "welcome" } = {}) {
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

// A server saves its world before it goes, so its folder has to stay until then.
const stops = new Map();
export function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), "sm-socket-"));
  stops.set(dir, []);
  t.after(async () => {
    await Promise.all(stops.get(dir).map((stop) => stop()));
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

export async function hostedServer(t, more = {}, dir = tempDir(t)) {
  const port = await freePort();
  const server = spawn(process.execPath, ["server/index.js"], {
    cwd: new URL("..", import.meta.url).pathname, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PORT: String(port), LEDGER_PATH: join(dir, "ledger.json"), TICK_MS: "20", SEAT_SECRET: QUIET, ...more },
  });
  let said = "", printed = "";
  server.stderr.on("data", (d) => { said += d; });
  server.stdout.on("data", (d) => { printed += d; });
  const gone = new Promise((resolve) => server.on("exit", (code) => resolve(code)));
  const stop = (signal = "SIGTERM") => { server.kill(signal); return gone; };
  stops.get(dir).push(stop);
  const get = (path) => fetch(`http://127.0.0.1:${port}${path}`).then((r) => r.json(), () => null);
  await until("the server", () => get("/health"));
  return { port, get, said: () => said, printed: () => printed, server, stop };
}
