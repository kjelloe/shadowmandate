// test/before_he_lands.test.js — what the drop-zone reply tells, and what it does not
// (S11; D20, D68): the same whatever is hidden in the city. And where he then lands.

import { test } from "node:test";
import assert from "node:assert/strict";
import { World } from "../server/world.js";
import { Ground } from "../server/ground.js";
import { CMD_DROP_IN } from "../engine/commands.js";
import { grantHeatIntel } from "../engine/buildings.js";
import { findDropZones } from "../engine/citygen.js";
import { hqLandingFor } from "../engine/hq.js";
import { AGENT_ACTIVE } from "../engine/state.js";
import { cellToWorld } from "../shared/fixedmath.js";
import { connect, hostedServer } from "./live_server.js";
import { RULES, SEATS } from "./helpers.js";

const SEEDS = [4711, 90210, 7];
const HIM = 12, RIVAL = 5;

function city(seed = 4711, size = 64) {
  const world = new World({ id: "w", seed, size, rules: RULES, ledger: null, now: () => 1_000_000, ...SEATS(3) });
  world.start = () => {};
  world.seat(HIM, () => {});
  return world;
}
const reply = (world, firmId = HIM) => JSON.stringify(world.dropZoneReply(firmId));
const doors = (world, districtId) => world.state.buildings.filter((b) => b.kind === 0 && b.districtId === districtId);
const hqAt = (id, firmId, { entranceX, entranceY, id: buildingId }) =>
  ({ id, firmId, cellX: entranceX, cellY: entranceY, buildingId, condition: 100, cacheResources: 0, evacActive: 0, evacTicks: 0 });

// Things that go on in a city and that nobody can see from outside it.
const HIDDEN = {
  "a rival's HQ": (w) => w.state.hqs.push(hqAt(90, RIVAL, doors(w, 0)[0])),
  "an HQ in every district": (w) => w.state.districts.forEach((d, i) => w.state.hqs.push(hqAt(90 + i, i, doors(w, d.id)[0]))),
  "where the patrols are": (w) => { for (const p of w.state.patrols) { p.x = 63 - p.x; p.y = 63 - p.y; } },
  "that there are no patrols": (w) => { w.state.patrols = []; },
  "a rival's operative": (w) => {
    Object.assign(w.state.agents[40], { state: AGENT_ACTIVE, firmId: RIVAL, x: cellToWorld(30), y: cellToWorld(30) });
    w.state.firms[RIVAL].state = 1;
  },
  "a job somebody has taken": (w) => { for (const c of w.state.contractPool.slice(0, 20)) c.acceptedBy = RIVAL; },
  "a prisoner of somebody's": (w) => w.state.contractPool.push({ ...w.state.contractPool[0], id: 9999, tier: 1, recoverAgentId: 40, reservedBy: RIVAL }),
  "the exact heat": (w) => { for (const d of w.state.districts) d.heat = 1; },
};

test("the reply is the same to the letter whatever is hidden from him", () => {
  for (const seed of SEEDS) {
    const quiet = reply(city(seed));
    for (const [what, happens] of Object.entries(HIDDEN)) {
      const world = city(seed);
      happens(world);
      assert.ok(reply(world) === quiet, `seed ${seed}: it tells ${what}`);
      world.ground = new Ground(world.state, RULES);
      assert.ok(reply(world) === quiet, `seed ${seed}: a server that starts with it tells ${what}`);
    }
  }
});

test("nor does it change as AI Firms come and work", () => {
  const world = city(), jobs = () => world.dropZoneReply(HIM).districts;
  const { districts: before, auto: a, ...quiet } = world.dropZoneReply(HIM);
  for (const f of world.state.firms) if (f.isAi) f.aiNextDeployTick = 0;
  for (let i = 0; i < 1500; i++) world.tick();
  assert.ok(world.state.hqs.length >= 3, "the test needs them in the city");
  const { districts, auto, ...later } = world.dropZoneReply(HIM);
  assert.deepEqual(later, quiet);
  assert.equal(jobs().length, before.length);
});

test("the ground it offers is all over the city, not only the north of it", () => {
  for (const seed of SEEDS) for (const size of [64, 128]) {
    const world = city(seed, size), { zones, picks, auto, districts } = world.dropZoneReply(HIM);
    assert.ok(zones.length > 100 && zones.length <= 400, `${zones.length}`);
    assert.ok(size === 64 || world.dropZones().length > 400, "the test needs too many");
    assert.ok(Math.max(...zones.map((z) => z.cellY)) > size - 9, "nothing in the south");
    for (const d of districts) assert.ok(zones.some((z) => z.districtId === d.id), `nothing in district ${d.id}`);
    assert.equal(picks.length, districts.length);
    assert.ok(picks.some((p) => p.cellX === auto.cellX && p.cellY === auto.cellY), "the clock runs out on a place he was not shown");
    const most = Math.max(...districts.map((d) => d.contracts));
    assert.equal(districts.find((d) => d.id === auto.districtId).contracts, most, "D37: where the work is");
  }
});

// ── Where he lands ─────────────────────────────────────────────────────────

const land = (world, zone) => {
  world.submit({ type: CMD_DROP_IN, firmId: HIM, cellX: zone.cellX, cellY: zone.cellY });
  return world.tick();
};
const refusal = (events) => events.find((e) => e.type === "rejected" && e.firmId === HIM)?.reason;

test("in a city with nobody near it he lands at the door he was shown", () => {
  for (const seed of SEEDS) for (const pick of city(seed).dropZoneReply(HIM).picks) {
    const world = city(seed);
    world.state.patrols = [];
    const landed = land(world, pick).find((e) => e.type === "firmDeployed");
    assert.deepEqual([landed.cellX, landed.cellY], [pick.landingX, pick.landingY]);
  }
});

test("whatever stands in the way, he lands in the district he chose and clear of it, and is not told of it", () => {
  for (const seed of SEEDS) for (const pick of city(seed).dropZoneReply(HIM).picks) {
    const world = city(seed);
    // Every door of the district taken, and a rival on the very cell.
    const taken = [...doors(world, pick.districtId), { id: -1, entranceX: pick.cellX, entranceY: pick.cellY }];
    const clear = (z) => taken.every((d) => Math.abs(d.entranceX - z.cellX) + Math.abs(d.entranceY - z.cellY) >= RULES.hq.dropZoneMinClearRadius);
    taken.forEach((d, n) => world.state.hqs.push(hqAt(200 + n, RIVAL, d)));
    const room = findDropZones(world.state, RULES.citygen, pick.districtId).length > 0;
    const events = land(world, pick);
    assert.equal(refusal(events), undefined, `seed ${seed}: ${refusal(events)}`);
    const landed = events.find((e) => e.type === "firmDeployed" && e.firmId === HIM);
    assert.ok(clear(landed), "beside a rival's HQ");
    if (room) assert.equal(world.state.districtOwner[landed.cellY * 64 + landed.cellX], pick.districtId);
  }
});

test("a tent is never pitched in a patrol's sight, though the ground was offered", () => {
  const world = city(), pick = world.dropZoneReply(HIM).picks[0];
  for (const b of doors(world, pick.districtId)) world.state.patrols.push({ ...world.state.patrols[0], x: b.entranceX, y: b.entranceY });
  world.state.patrols.push({ ...world.state.patrols[0], x: pick.cellX, y: pick.cellY });
  world.submit({ type: CMD_DROP_IN, firmId: HIM, cellX: pick.cellX, cellY: pick.cellY });
  const landed = world.drain().find((e) => e.type === "firmDeployed");
  assert.equal(landed.buildingId, -1, "the test needs a tent");
  const { minClearRadius } = RULES.citygen.dropZones;
  for (const p of world.state.patrols) assert.ok(Math.abs(p.x - landed.cellX) + Math.abs(p.y - landed.cellY) >= minClearRadius);
});

test("no room anywhere is said in the word for ground that nobody can land on", () => {
  const world = city(), pick = world.dropZoneReply(HIM).picks[0];
  world.state.hqs = findDropZones({ ...world.state, hqs: [], patrols: [] }, RULES.citygen)
    .map((z, n) => hqAt(200 + n, RIVAL, { id: 1000 + n, entranceX: z.cellX, entranceY: z.cellY }));
  world.submit({ type: CMD_DROP_IN, firmId: HIM, cellX: pick.cellX, cellY: pick.cellY });
  const [full] = world.drain();
  world.submit({ type: CMD_DROP_IN, firmId: HIM, cellX: -1, cellY: -1 });
  assert.deepEqual(full, world.drain()[0]);
});

test("asking for a cell again and again tells him nothing: he lands at the first", () => {
  const world = city(), { state } = world;
  const at = doors(world, 0)[0];
  state.hqs.push(hqAt(90, RIVAL, at));
  const near = findDropZones({ ...state, hqs: [], patrols: [] }, RULES.citygen)
    .filter((z) => Math.abs(z.cellX - at.entranceX) + Math.abs(z.cellY - at.entranceY) < 8);
  assert.ok(near.length > 5);
  for (const z of near) {
    const other = city();
    other.state.hqs.push(hqAt(90, RIVAL, at));
    assert.equal(refusal(land(other, z)), undefined);
  }
});

test("the landing the engine makes is one the server had looked at", () => {
  const world = city(), pick = world.dropZoneReply(HIM).picks[1];
  world.submit({ type: CMD_DROP_IN, firmId: HIM, cellX: pick.cellX, cellY: pick.cellY });
  const expected = hqLandingFor(world.state, pick.cellX, pick.cellY, RULES.hq);
  const landed = world.drain().find((e) => e.type === "firmDeployed");
  assert.deepEqual([landed.cellX, landed.cellY], [expected.cellX, expected.cellY]);
});

test("over a real socket: two who ask at different times are told the same, one in the city and one not", async (t) => {
  const { port } = await hostedServer(t), a = await connect(port), b = await connect(port);
  const ask = async (tab) => { const from = tab.got.length; tab.send({ type: "dropZones" }); return tab.next("dropZones", from); };
  const before = await ask(a), { firmId } = a.welcome;
  a.send({ type: "command", command: { type: CMD_DROP_IN, firmId, cellX: before.auto.cellX, cellY: before.auto.cellY } });
  await a.next("view", a.got.length);
  while (!a.got.at(-1).view?.agents?.length) await a.next("view", a.got.length);
  const { districts: x, auto: y, ...after } = await ask(b), { districts, auto, ...first } = before;
  assert.deepEqual(after, first);
});

// ── The heat of a district (D20) ───────────────────────────────────────────

test("D20: a change of heat reaches a Firm without intel only when it is another band", () => {
  const world = city(), got = { [HIM]: [], 11: [] };
  const [tense, lockdown] = RULES.detection.heat.fuzzBands;
  for (const f of [HIM, 11]) world.seat(f, (m) => got[f].push(...(m.events ?? [])));
  grantHeatIntel(world.state, world.state.firms[11], 0, 1000);
  let crossed = 0, inside = 0;
  for (let from = 0; from <= 5; from++) for (let to = 0; to <= 5; to++) {
    if (from === to) continue;
    const band = (h) => (h >= lockdown ? 2 : h >= tense ? 1 : 0);
    got[HIM].length = got[11].length = 0;
    world.broadcast([{ type: "heatChanged", districtId: 0, heat: to, delta: to - from }]);
    assert.deepEqual(got[11], [{ type: "heatChanged", districtId: 0, heat: to, delta: to - from }], "he has paid to know");
    if (band(from) === band(to)) { inside += 1; assert.deepEqual(got[HIM], [], `${from} -> ${to}`); }
    else { crossed += 1; assert.deepEqual(got[HIM], [{ type: "heatChanged", districtId: 0, heatBand: band(to) }]); }
  }
  assert.ok(crossed && inside);
});
