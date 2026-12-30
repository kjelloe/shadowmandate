// test/silent_line.test.js — connections that do not read, or have died without a word
// (S11): what the server keeps for them, and for how long. Real server, real sockets.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { WebSocket } from "ws";
import { CMD_ACTIVATE_EVAC, CMD_DROP_IN, CMD_SET_STANCE } from "../engine/commands.js";
import { connect, hostedServer, until } from "./live_server.js";
import { RULES } from "./helpers.js";

// Whether the server's end of his connection is still there. The kernel says it, because the
// server tells nobody how many are connected (D78).
function held(port, tab) {
  const hex = (n) => n.toString(16).toUpperCase().padStart(4, "0");
  const [mine, his] = [hex(port), hex(tab.port)];
  return ["tcp", "tcp6"].some((table) => readFileSync(`/proc/net/${table}`, "utf8").split("\n").some((row) => {
    const [, local, remote, state] = row.trim().split(/\s+/);
    return state === "01" && local.endsWith(`:${mine}`) && remote.endsWith(`:${his}`);
  }));
}
// A tab whose browser has stopped, or whose cable is out: it reads nothing and answers nothing.
function goSilent(tab) {
  tab.port = tab.socket._socket.localPort;
  tab.socket.on("error", () => {});
  tab.socket.pause();
}
const givenUp = (port, ...tabs) => until("it to be given up", () => tabs.every((tab) => !held(port, tab)));
const sleeping = async (get) => (await get("/health"))?.worlds[0].sleeping;
const megabytes = ({ pid }) => Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, "utf8"))[1]) / 1024;

async function land(tab) {
  const { firmId } = tab.welcome;
  tab.send({ type: "dropZones" });
  const { auto } = await tab.next("dropZones");
  tab.send({ type: "command", command: { type: CMD_DROP_IN, firmId, cellX: auto.cellX, cellY: auto.cellY } });
  await until("the landing", () => tab.got.find((m) => m.view?.agents?.length));
  return firmId;
}

// ── Over real sockets ──────────────────────────────────────────────────────

test("somebody who asks for much and never reads: the server does not grow, and lets him go", async (t) => {
  const { port, get, server } = await hostedServer(t, { FRAMES_PER_SECOND: "0", IDENTITIES_PER_ADDRESS: "0", BEHIND_SECONDS: "3" });
  const tabs = [await connect(port), await connect(port), await connect(port), await connect(port)];
  const other = await connect(port);
  const before = megabytes(server);
  for (const tab of tabs) goSilent(tab);
  assert.ok(tabs.every((tab) => held(port, tab)), "the instrument is broken");
  let most = 0;
  await until("all of them to be cut", () => {
    for (const tab of tabs) if (tab.socket.readyState === WebSocket.OPEN) for (let i = 0; i < 40; i++) tab.send({ type: "dropZones" });
    most = Math.max(most, megabytes(server));
    return tabs.every((tab) => !held(port, tab));
  }).catch((err) => { throw new Error(`${err.message}, and it grew by ${most - before} MB`); });
  assert.ok(most - before < 60, `it grew by ${most - before} MB`);
  const from = other.got.length;
  await until("views for the others", () => other.got.slice(from).filter((m) => m.type === "view").length > 3);
});

test("asked while his line is behind, he has his answer when it has been read (a slow phone chose no district for good)", async (t) => {
  const { port } = await hostedServer(t, { FRAMES_PER_SECOND: "0", IDENTITIES_PER_ADDRESS: "0" });
  const he = await connect(port), { firmId } = he.welcome, welcomes = () => he.got.filter((m) => m.type === "welcome").length;
  goSilent(he);
  for (let i = 0; i < 900; i++) he.send({ type: "dropZones" });                  // more than any buffer between the two holds
  he.send({ type: "hello", token: he.welcome.token });
  await new Promise((r) => setTimeout(r, 3000));
  const answered = () => he.got.filter((m) => m.type === "dropZones").length;
  he.socket.resume();
  await until("the answer to the last of it", () => welcomes() === 2);
  assert.equal(he.got.findLast((m) => m.type === "welcome").firmId, firmId);
  assert.ok(answered() > 0 && answered() < 900, `${answered()} answers: the line was never behind`);
});

test("a connection that has died: his seat is given up, his Firm gets its grace, and the city sleeps when it should", async (t) => {
  const { port, get } = await hostedServer(t, { PING_SECONDS: "1" });
  const he = await connect(port), rest = await connect(port);
  const firmId = await land(he), { token } = he.welcome;
  goSilent(he);
  await givenUp(port, he);
  const back = await connect(port, token);
  assert.equal(back.welcome.firmId, firmId);
  assert.equal(back.welcome.view.agents.length, 1, "his man stood there meanwhile");

  goSilent(back); goSilent(rest);
  await givenUp(port, back, rest);
  assert.equal(await sleeping(get), false, "somebody's agent is in the city");
});

test("one who only looked and whose connection dies: the city goes to sleep", async (t) => {
  const { port, get } = await hostedServer(t, { PING_SECONDS: "1" }), he = await connect(port);
  goSilent(he);
  await until("the city to sleep", () => sleeping(get));
});

test("back before the dead connection is given up: its late end takes nothing from him", async (t) => {
  const { port } = await hostedServer(t, { PING_SECONDS: "1" });
  const he = await connect(port), firmId = await land(he);
  goSilent(he);
  const back = await connect(port, he.welcome.token);
  assert.equal(back.welcome.firmId, firmId);
  await givenUp(port, he);
  const from = back.got.length;
  await until("more views", () => back.got.slice(from).filter((m) => m.type === "view").length > 10);
  const { agents } = back.got.findLast((m) => m.type === "view").view;
  assert.ok(agents[0].protectedTicks <= RULES.hq.landingProtectionTicks, "a grace began for somebody who is there");
  back.send({ type: "command", command: { type: CMD_SET_STANCE, agentId: agents[0].id, stance: 0 } });
  await until("his order", () => back.got.findLast((m) => m.type === "view").view.agents[0].stance === 0);
});

test("somebody who is quiet but there stays connected", async (t) => {
  const { port } = await hostedServer(t, { PING_SECONDS: "1" }), he = await connect(port);
  let pings = 0;
  he.socket.on("ping", () => { pings += 1; });
  await until("many pings", () => pings > RULES.server.pingsMissed + 2);
  assert.equal(he.socket.readyState, WebSocket.OPEN);
  goSilent(he);
  assert.ok(held(port, he));
});

test("his dropship lands on a connection that is dead already: he is told when he is back", async (t) => {
  const { port } = await hostedServer(t, { PING_SECONDS: "1" }), he = await connect(port), firmId = await land(he);
  he.send({ type: "command", command: { type: CMD_ACTIVATE_EVAC, firmId } });
  await until("the last seconds", () => {
    const { hq } = he.got.findLast((m) => m.type === "view").view;
    return hq?.evacActive && hq.evacTicks < 100;
  });
  goSilent(he);
  await givenUp(port, he);
  const back = await connect(port, he.welcome.token);
  assert.equal(back.welcome.view.agents.length, 0, "the test needs him at home by now");
  assert.equal((await back.next("debrief")).debrief.firmId, firmId);
});
