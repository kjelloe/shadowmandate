// test/restart.test.js — the real server is stopped and started again (S10, S11, D80/Q108),
// and somebody's dropship lands while his connection is down.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CMD_ACTIVATE_EVAC, CMD_DROP_IN, CMD_MOVE } from "../engine/commands.js";
import { SaveFile } from "../server/save.js";
import { serverLimits } from "../server/limits.js";
import { connect, hostedServer, tempDir, until } from "./live_server.js";
import { RULES } from "./helpers.js";

async function land(tab) {
  const { firmId } = tab.got.findLast((m) => m.type === "welcome"), from = tab.got.length;
  tab.send({ type: "dropZones" });
  const { auto } = await tab.next("dropZones", from);
  tab.send({ type: "command", command: { type: CMD_DROP_IN, firmId, cellX: auto.cellX, cellY: auto.cellY } });
  await until("the landing", () => tab.got.slice(from).find((m) => m.type === "view" && m.view.agents.length));
  return firmId;
}
const views = (tab) => tab.got.filter((m) => m.type === "view").map((m) => m.view);
// The last of them: a server says it when it starts and again when it stops.
const hashIn = (text) => [...text.matchAll(/tick (\d+), hash ([0-9a-f]{16})/g)].at(-1).slice(1);

for (const signal of ["SIGTERM", "SIGINT"]) {
  test(`Q108: stopped by ${signal} and started again: the same city, and he is where he was`, async (t) => {
    const dir = tempDir(t), first = await hostedServer(t, {}, dir);
    const he = await connect(first.port), firmId = await land(he), { token } = he.welcome;
    const { x, y } = views(he).at(-1).agents[0];
    he.send({ type: "command", command: { type: CMD_MOVE, agentId: views(he).at(-1).agents[0].id, cellX: (x >> 8) + 9, cellY: (y >> 8) + 9 } });
    await until("him to walk", () => { const a = views(he).at(-1).agents[0]; return a.x !== x || a.y !== y; });
    assert.equal(await first.stop(signal), 0);
    const [tick, hash] = hashIn(first.printed());

    // So slow that no tick passes before he is back.
    const second = await hostedServer(t, { TICK_MS: "60000" }, dir);
    assert.deepEqual(hashIn(second.printed()), [tick, hash]);
    const back = await connect(second.port, token);
    assert.equal(back.welcome.firmId, firmId);
    const { view, briefing } = back.welcome, was = views(he).at(-1);
    assert.equal(briefing.sortieLost, false);
    assert.equal(view.tick, Number(tick));
    assert.ok(view.tick - was.tick <= 1, "he may have missed the last view");
    const [now, then] = [view.agents[0], was.agents[0]];
    assert.ok(Math.abs(now.x - then.x) + Math.abs(now.y - then.y) < 256, "he is somewhere else");
    assert.deepEqual([now.id, now.stance, now.condition], [then.id, then.stance, then.condition]);
    assert.ok(now.protectedTicks > 0);
    assert.equal(second.said(), "");
  });
}

test("Q108: killed without a word, the city goes on from its last save, and it runs before anybody is back", async (t) => {
  const dir = tempDir(t), first = await hostedServer(t, { SAVE_SECONDS: "1" }, dir);
  const he = await connect(first.port);
  await land(he);
  const landed = views(he).at(-1).tick;
  await until("a save after the landing", () => {
    // Between its two renames there is no file of that name.
    let text;
    try { text = readFileSync(join(dir, "ledger.world-sample.json"), "utf8"); } catch { return false; }
    return JSON.parse(text.split("\n")[1]).state.tick > landed + 20;
  });
  await first.stop("SIGKILL");
  const second = await hostedServer(t, {}, dir), [tick] = hashIn(second.printed());
  assert.ok(Number(tick) > landed);
  await until("the pump", async () => (await second.get("/health")).worlds[0].tick > Number(tick) + 20);
  assert.equal((await connect(second.port, he.welcome.token)).welcome.view.agents.length, 1);
});

test("Q108: a damaged save does not stop the server", async (t) => {
  const dir = tempDir(t), first = await hostedServer(t, {}, dir);
  const he = await connect(first.port);
  await land(he);
  await first.stop();
  for (const file of readdirSync(dir).filter((f) => f.startsWith("ledger.world"))) {
    writeFileSync(join(dir, file), readFileSync(join(dir, file)).subarray(0, 900));
  }
  const second = await hostedServer(t, {}, dir);
  assert.match(second.said(), /damaged/);
  const back = await connect(second.port, he.welcome.token);
  assert.deepEqual([back.welcome.firmId, back.welcome.view.agents.length, back.welcome.briefing.sortieLost], [he.welcome.firmId, 0, true]);
});

test("Q121: at every start the server names an old ledger that lies beside its own", async (t) => {
  const dir = tempDir(t);
  writeFileSync(join(dir, "ledger.json.v2"), JSON.stringify({ version: 2, tokens: { ["ab".repeat(16)]: { recoveryHash: "x", firmId: 1 } } }));
  for (let start = 0; start < 2; start++) {
    const server = await hostedServer(t, {}, dir);
    assert.match(server.said(), /ledger\.json\.v2.*older.*Delete it/s);
    assert.ok(!server.said().includes("abab"));
    await server.stop();
  }
});

test("Q108: SAVE_SECONDS that would never save stops the server", () => {
  for (const SAVE_SECONDS of ["0", "often", "-1"]) assert.throws(() => serverLimits(RULES, { SAVE_SECONDS }), /SAVE_SECONDS/);
  assert.equal(serverLimits(RULES, { SAVE_SECONDS: "5" }).saveSeconds, 5);
  assert.equal(serverLimits(RULES, {}).saveSeconds, 60);
});

test("Q120: a season that ran out in the city's sleep is over for whoever reads about it, without joining", async (t) => {
  const dir = tempDir(t), path = join(dir, "ledger.world-sample.json");
  await (await hostedServer(t, {}, dir)).stop();
  const save = JSON.parse(readFileSync(path, "utf8").split("\n")[1]);
  new SaveFile(path).write({ ...save, sleepingSince: Date.now() - 40 * 86400_000 });
  const { get } = await hostedServer(t, {}, dir), [city] = (await get("/worlds")).worlds;
  assert.deepEqual([city.season, city.day, city.sleeping], [2, 0, true]);
});

// The server closes a connection, and until the other end answers it is neither open nor
// gone: he has his seat still, and nothing can be sent to him any more.
test("a dropship that lands while his connection is being closed: he is told when he is back", async (t) => {
  const dir = tempDir(t), { port } = await hostedServer(t, {}, dir), he = await connect(port), firmId = await land(he);
  he.send({ type: "command", command: { type: CMD_ACTIVATE_EVAC, firmId } });
  await until("the beacon", () => views(he).at(-1).hq?.evacActive);
  // From here on he hears nothing, the good-bye included.
  he.socket.pause();
  const burst = RULES.server.frameBurst;
  for (let i = 0; i < burst * 60; i++) he.socket.send("{}");
  // He cannot be asked. The ledger says it, in the same tick.
  await until("the dropship to be home", () => Object.values(JSON.parse(readFileSync(join(dir, "ledger.json"), "utf8")).people)
    .some((p) => p.sorties === 1));

  const back = await connect(port, he.welcome.token);
  assert.equal(back.welcome.view.agents.length, 0, "the test needs him at home by now");
  assert.equal(back.welcome.briefing.ledger.sorties, 1);
  assert.equal((await back.next("debrief")).debrief.firmId, firmId, "it was sent to nobody, and counted as told");
});

test("a dropship that lands while his connection is down: the sortie is in the ledger, and he is told when he is back", async (t) => {
  const { port, get } = await hostedServer(t);
  const he = await connect(port), firmId = await land(he);
  he.send({ type: "command", command: { type: CMD_ACTIVATE_EVAC, firmId } });
  await until("the beacon", () => views(he).at(-1).hq?.evacActive);
  const { evacTicks } = views(he).at(-1).hq;
  assert.ok(evacTicks > RULES.hq.evacHoldTicks / 2, "the test needs him gone before it lands");
  he.socket.close();
  await until("the city to be empty", async () => (await get("/health")).worlds[0].sleeping);
  assert.ok(!he.got.some((m) => m.type === "debrief"));

  const back = await connect(port, he.welcome.token);
  const { debrief, ledger } = await back.next("debrief");
  assert.equal(debrief.firmId, firmId);
  assert.deepEqual([ledger.sorties, ledger.reputation], [1, RULES.hq.reputation.cleanExtract]);
  assert.equal(back.welcome.briefing.ledger.sorties, 1);
  back.socket.close();
  await until("the seat to empty", async () => (await get("/health")).worlds[0].sleeping);
  const again = await connect(port, he.welcome.token);
  again.send({ type: "dropZones" });
  await again.next("dropZones");
  assert.ok(!again.got.some((m) => m.type === "debrief"), "once");
});
