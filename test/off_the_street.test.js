// test/off_the_street.test.js — whoever is in a compound is off the street like somebody in a building, in every rule (D108/Q245, engine/street.js), and whoever is in custody is in no compound (S04, S17).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { apply } from "../engine/reducer.js";
import { CMD_ACTIVATE_EVAC, CMD_ADVANCE_TICK, CMD_CUT_JUNCTION, CMD_ENTER_AREA, CMD_ENTER_BUILDING, CMD_ENTER_VEHICLE, CMD_EXIT_AREA, CMD_LIFT_CREDENTIAL, CMD_MOVE, CMD_PAY_BAIL } from "../engine/commands.js";
import { captureAgent, downAgent, ITEM_SIDEARM } from "../engine/combat.js";
import { troubleSpots } from "../engine/civilians.js";
import { createHq } from "../engine/hq.js";
import { KIND_ACQUISITION, KIND_DEFEND, KIND_EXTRACTION, KIND_SURVEILLANCE } from "../engine/contracts.js";
import { protectionTicksLeft } from "../engine/protection.js";
import { aiDecide, aiLawfulView, stepAiFirms } from "../engine/ai_firms.js";
import { buildView, sightOf } from "../engine/view.js";
import { AGENT_ACTIVE, AGENT_DOWNED, AGENT_HELD, DET_BURNED, FIRM_EVACUATING } from "../engine/state.js";
import { cuttableJunction, evacAvailable, liftableGuard } from "../client/js/models.js";
import { makeWorld, placeAgent, tickCollecting, DECIDES_NOW, RULES } from "./helpers.js";

// A burned man in a compound, nobody on guard there, the district as hot as it gets, and a patrol that stays at the site.
function hunted() {
  let s = makeWorld({ seed: 1000 });
  const [site] = s.sites, far = s.sites.reduce((a, b) => (Math.hypot(b.cellX - site.cellX, b.cellY - site.cellY) > Math.hypot(a.cellX - site.cellX, a.cellY - site.cellY) ? b : a));
  const hq = createHq(s.nextHqId++, 0, far.cellX, far.cellY), [patrol] = s.patrols;
  s.hqs.push(hq); s.firms[0].hqId = hq.id;
  placeAgent(s, { cellX: site.cellX, cellY: site.cellY });
  s = apply(s, { type: CMD_ENTER_AREA, agentId: 0 });
  s.areas[0].guards = [];
  s.agents[0].detection = DET_BURNED;
  for (const d of s.districts) d.heat = RULES.detection.heat.max;
  s.patrols = [{ ...patrol, x: site.cellX, y: site.cellY, route: [{ x: site.cellX, y: site.cellY }] }];
  return { s, hq };
}

test("a patrol at the door takes nobody out of a compound, and takes him when he steps out", () => {
  const { s } = hunted(), { state, events } = tickCollecting(s, apply, 100);
  assert.ok(!events.some((e) => ["agentDowned", "agentCaptured"].includes(e.type)));
  assert.equal(state.agents[0].state, AGENT_ACTIVE);
  const out = apply(s, { type: CMD_EXIT_AREA, agentId: 0 });
  assert.ok(apply(out, { type: CMD_ADVANCE_TICK }).events.some((e) => e.type === "agentArrested"));
});

test("whichever way a man came into custody he is in no compound: his Firm sees none, and bail puts him at the tent", () => {
  for (const [by, why] of [[-1, "patrol"], [-1, "surrendered"], [-1, "left"], [-1, "found"], [1, "captor"]]) {
    const { s, hq } = hunted();
    s.patrols = [];
    downAgent(s, s.agents[0], RULES.detection);
    assert.equal(captureAgent(s, s.agents[0], by, RULES.detection, RULES.agents, why), null);
    assert.deepEqual([s.agents[0].state, s.agents[0].insideAreaId], [AGENT_HELD, -1], why);
    assert.deepEqual(buildView(s, 0, RULES.detection).areas, [], why);
    const free = apply(s, { type: CMD_PAY_BAIL, firmId: 0, agentId: 0, bank: 100000 }), view = buildView(free, 0, RULES.detection);
    assert.deepEqual([free.agents[0].state, free.agents[0].x >> 8, free.agents[0].y >> 8, view.areas.length], [AGENT_ACTIVE, hq.cellX, hq.cellY, 0], why);
    const door = free.sites[0], walks = tickCollecting(apply(free, { type: CMD_MOVE, agentId: 0, cellX: door.cellX, cellY: door.cellY }), apply, 60).state.agents[0];
    assert.notDeepEqual([walks.x, walks.y], [free.agents[0].x, free.agents[0].y], `${why}: he walks in the street`);
  }
});

// ── Every rule of the street ──
// A man at a site without guards, patrols and cameras, and a house whose door is the site's cell: in the street, in the compound, in the house.
const WHERE = ["street", "compound", "house"];
function at(where, change = () => {}) {
  let s = makeWorld({ seed: 1000 });
  const site = s.sites[0], patrol = s.patrols[0], camera = s.cameras[0];
  s.patrols = []; s.cameras = []; s.beams = []; s.civilians = [];
  s.rules = { ...RULES, contracts: { ...RULES.contracts, poolPerSlot: 0 } };
  Object.assign(s.buildings[0], { entranceX: site.cellX, entranceY: site.cellY });
  placeAgent(s, { cellX: site.cellX, cellY: site.cellY });
  change(s, site, { patrol, camera });
  if (where !== "street") s = apply(s, { type: where === "house" ? CMD_ENTER_BUILDING : CMD_ENTER_AREA, agentId: 0 });
  assert.ok(!s.events.some((e) => e.type === "rejected"), JSON.stringify(s.events));
  for (const area of s.areas) area.guards = [];
  return { s, site };
}
const tent = (s, firmId, cellX, cellY) => {
  const hq = createHq(s.nextHqId++, firmId, cellX, cellY);
  s.hqs.push(hq);
  Object.assign(s.firms[firmId], { state: 1, hqId: hq.id });
  return hq;
};
const job = (s, kind, firmId, siteId, more = {}) => {
  s.contractPool = [{ id: 1, kind, tier: 1, districtId: 0, siteId, siteIdB: -1, reward: 100, expiresTick: 0, reservedBy: firmId, acceptedBy: firmId, stage: 2, stageTicks: 0, graceTicks: 0,
    burnsTaken: 0, legsDone: 0, breachTicks: 0, timesTaken: 0, contested: 0, runs: [], contestedBy: [], ...more }];
  s.nextContractId = 2;
};
const inEach = (see) => Object.fromEntries(WHERE.map((where) => [where, see(where)]));
const count = (events, type) => events.filter((e) => e.type === type).length;

test("burned in there he raises no alarm in the street, at his site or the next; the compound has its own", () => {
  const rung = inEach((where) => {
    const { s } = at(where);
    s.agents[0].detection = DET_BURNED;
    return count(tickCollecting(s, apply, 50).events, "alarmRaised") > 0;
  });
  assert.deepEqual(rung, { street: true, compound: false, house: false });
  // A guard of the compound who is sure of him: his Firm is burned, the district hears of it, and the alarm is the compound's.
  const { s, site } = at("compound"), him = s.agents[0];
  s.areas[0].guards = [{ id: 0, x: him.areaCol, y: him.areaRow - 1, wp: 0, facing: 3, cool: -9999, alertTicks: 0, downedUntil: 0, targetX: -1, targetY: -1 }];
  const before = s.districts[site.districtId].heat, { state, events } = tickCollecting(s, apply, 60);
  assert.deepEqual(["agentBurned", "areaAlarm", "alarmRaised"].map((type) => count(events, type) > 0), [true, true, false]);
  assert.ok(state.districts[site.districtId].heat > before, "a blown compound is a blown street presence (S17)");
});

test("at work in the compound of a secured site he is in the facility: its alarm climbs, and that of the one next door does not (S16, 8f)", () => {
  const rings = (kind, { nextDoor = false, stage = 2 } = {}) => {
    const { s } = at("compound", (s, site) => { Object.assign(s.sites[1], { cellX: site.cellX + 1, cellY: site.cellY }); for (const x of s.sites) x.securityTier = 0; });
    const site = s.sites.slice(0, 2).find((x) => (x.id === s.areas[0].siteId) !== nextDoor);
    site.securityTier = 1;
    job(s, kind, 0, site.id, { stage });
    s.agents[0].contractIds = [1];
    return tickCollecting(s, apply, 20).events.some((e) => e.type === "alarmRaised" && e.siteId === site.id);
  };
  for (const kind of [KIND_SURVEILLANCE, KIND_EXTRACTION]) assert.deepEqual([rings(kind), rings(kind, { nextDoor: true }), rings(kind, { stage: 0 })], [true, false, false], `${kind}`);
});

test("a beam over the door is not tripped by him, until he comes out", () => {
  const beam = (s, site) => { s.beams = [{ id: 0, siteId: site.id, cellX: site.cellX, cellY: site.cellY, toX: site.cellX + 2, toY: site.cellY, facing: 0, length: 3, onTicks: 100, offTicks: 1, phase: 0, disabledUntil: 0, inside: [] }]; };
  const trips = inEach((where) => count(tickCollecting(at(where, beam).s, apply, 300).events, "beamTripped") > 0);
  assert.deepEqual(trips, { street: true, compound: false, house: false });
  const { s } = at("compound", beam), out = apply(tickCollecting(s, apply, 30).state, { type: CMD_EXIT_AREA, agentId: 0 });
  assert.ok(count(tickCollecting(out, apply, 110).events, "beamTripped") > 0);
});

test("a rival's tent beside the site hears nothing of him, and he keeps his own protection", () => {
  const seen = inEach((where) => {
    const { s } = at(where, (s, site) => { tent(s, 1, site.cellX + 2, site.cellY); tent(s, 0, 1, 1); s.firms[0].protectedUntil = s.tick + 5000; });
    const { state, events } = tickCollecting(s, apply, 20);
    return [count(events, "perimeterAlarm"), protectionTicksLeft(state, 0) > 0];
  });
  assert.deepEqual(seen, { street: [1, false], compound: [0, true], house: [0, true] });
});

test("he is no attacker at a post there: the clock of whoever holds it runs on, and nobody is told that it is contested", () => {
  const post = inEach((where) => {
    const { s } = at(where, (s, site) => { placeAgent(s, { agentId: 1, firmId: 1, cellX: site.cellX, cellY: site.cellY }); job(s, KIND_DEFEND, 1, site.id); s.agents[1].contractIds = [1]; s.firms[1].state = 1; });
    const { state, events } = tickCollecting(s, apply, 20), { stageTicks, breachTicks } = state.contractPool.find((c) => c.id === 1);
    return [stageTicks, breachTicks, count(events, "defenceBreached") + count(events, "postContested")];
  });
  assert.deepEqual(post, { street: [0, 20, 2], compound: [20, 0, 0], house: [20, 0, 0] });
});

// What he can do in the street at that cell, and the answer from indoors.
const ORDERS = {
  "takes the pass of a stunned patrol": { type: CMD_LIFT_CREDENTIAL, patrolId: 0, house: "agent_inside_building", set: (s, site, { patrol }) => { s.patrols = [{ ...patrol, id: 0, x: site.cellX, y: site.cellY, route: [{ x: site.cellX, y: site.cellY }], stunnedUntil: s.tick + 9999 }]; } },
  "cuts the box": { type: CMD_CUT_JUNCTION, junctionId: 0, house: "not_active", set: (s, site) => { s.junctions = [{ id: 0, siteId: site.id, cellX: site.cellX, cellY: site.cellY + 1, districtId: site.districtId, cutUntil: 0 }]; } },
  "goes into a house": { type: CMD_ENTER_BUILDING, house: "agent_not_active", set: () => {} },
  "takes a bike": { type: CMD_ENTER_VEHICLE, house: "agent_not_active", set: (s) => { s.vehicles.push({ id: 0, kind: 1, firmId: 0, x: s.agents[0].x, y: s.agents[0].y, riderAgentId: -1, facing: 0, moveProgress: 0 }); } },
  "calls the ship": { type: CMD_ACTIVATE_EVAC, firmId: 0, house: "agent_not_active", set: (s, site) => tent(s, 0, site.cellX + 1, site.cellY) },
};
for (const [what, { type, house, set, ...order }] of Object.entries(ORDERS)) {
  test(`in the street he ${what}; from a compound or a house that is refused, and nothing has changed`, () => {
    const answer = (where) => apply(at(where, set).s, { type, agentId: 0, ...order }).events.find((e) => e.type === "rejected")?.reason ?? null;
    assert.deepEqual(inEach(answer), { street: null, compound: "agent_inside_area", house });
    // The same answer whatever is out there: it says where he is, which he knows (D68).
    assert.equal(answer("compound"), apply(at("compound").s, { type, agentId: 0, ...order }).events.find((e) => e.type === "rejected").reason.replace("no_hq", "agent_inside_area"));
  });
}

test("the refusal has words in both languages, and the page offers none of the three buttons indoors", () => {
  for (const language of ["en", "no"]) assert.ok(JSON.parse(readFileSync(new URL(`../client/i18n/${language}.json`, import.meta.url), "utf8"))["reject.agent_inside_area"]);
  const offered = inEach((where) => {
    const { s } = at(where, (s, site, more) => { ORDERS["takes the pass of a stunned patrol"].set(s, site, more); ORDERS["cuts the box"].set(s, site); ORDERS["calls the ship"].set(s, site); });
    const view = buildView(s, 0, RULES.detection);
    return [!!liftableGuard(view), !!cuttableJunction(view), evacAvailable(view), !!view.atDoor];
  });
  assert.deepEqual(offered, { street: [true, true, true, true], compound: [false, false, false, false], house: [false, false, false, false] });
});

test("goods for the tent are handed over at the tent, not from the compound beside it", () => {
  for (const [kind, carryKind] of [[KIND_EXTRACTION, 7], [KIND_ACQUISITION, 2]]) {
    const done = (where) => {
      const { s } = at(where, (s, site) => { tent(s, 0, site.cellX + 1, site.cellY); job(s, kind, 0, site.id, { stage: 3 }); Object.assign(s.agents[0], { contractIds: [1], carryKind, carryRef: kind === KIND_EXTRACTION ? site.id : 1 }); });
      return count(tickCollecting(s, apply, 5).events, "contractCompleted");
    };
    assert.deepEqual(inEach(done), { street: 1, compound: 0, house: 0 }, `${kind}`);
  }
});

test("an AI Firm with a man in a compound beside all of it gives no order that is refused", () => {
  const { s, site } = at("compound", (s, site, more) => {
    for (const { set } of Object.values(ORDERS)) set(s, site, more);
    s.rules = { ...DECIDES_NOW, contracts: { ...DECIDES_NOW.contracts, poolPerSlot: 0 } };
    s.firms[0].isAi = 1;
    tent(s, 1, site.cellX + 2, site.cellY);
    job(s, KIND_SURVEILLANCE, 0, site.id);
    s.agents[0].contractIds = [1];
  });
  let t = s;
  for (let i = 0; i < 1500; i++) {
    const ai = stepAiFirms(t, t.rules, apply);
    assert.deepEqual(ai.events.filter((e) => e.type === "rejected"), [], `${site.id} at ${i}`);
    t = apply(ai.state, { type: CMD_ADVANCE_TICK });
  }
});

test("nobody in the street knows of him, and he knows nothing of the street: view, aim, passers-by, and the page of his rival", () => {
  const seen = inEach((where) => {
    const { s, site } = at(where, (s, site) => { placeAgent(s, { agentId: 1, firmId: 1, cellX: site.cellX, cellY: site.cellY }); s.firms[1].state = 1; });
    const inside = buildView(s, 0, RULES.detection);
    s.agents[1].drawn = ITEM_SIDEARM + 1;
    s.agents[0].detection = DET_BURNED;
    const his = buildView(s, 1, RULES.detection);
    return [his.rivals.length, his.agents[0].aim.length, troubleSpots(s, []).length, inside.rivals.length, inside.compoundHere === site.id, sightOf(s, 0)(site.cellX, site.cellY)];
  });
  assert.deepEqual(seen, { street: [1, 1, 1, 1, true, true], compound: [0, 0, 0, 0, false, false], house: [0, 0, 0, 0, false, false] });
});

test("an AI Firm goes by the same: inside it knows of no tent and no rival at the door, and its work goes on; in the street nobody who is inside scares it", () => {
  const scene = (where, set = () => {}) => {
    const { s, site } = at(where, (s, site) => { s.firms[0].isAi = 1; tent(s, 0, 1, 1); job(s, KIND_SURVEILLANCE, 0, site.id); s.agents[0].contractIds = [1]; });
    set(s, site);
    return s;
  };
  const other = (more) => (s, site) => { placeAgent(s, { agentId: 1, firmId: 1, cellX: site.cellX, cellY: site.cellY }); Object.assign(s.agents[1], more); };
  const known = (where, set) => { const { visibleRivalHqs, armedRivals } = aiLawfulView(scene(where, set), 0); return visibleRivalHqs.length + armedRivals.length; };
  const armed = { drawn: ITEM_SIDEARM + 1 }, rivalTent = (s, site) => tent(s, 1, site.cellX + 2, site.cellY);
  assert.deepEqual([rivalTent, other(armed)].map((set) => [known("street", set), known("compound", set)]), [[1, 0], [1, 0]]);
  assert.equal(known("street", other({ ...armed, insideAreaId: 77 })), 0);
  // Ordered by the work in there, and by nothing at the door.
  const orders = (set) => aiDecide(scene("compound", set), 0, DECIDES_NOW).command;
  const work = orders();
  assert.ok(work);
  const fallenBesideHim = (s, site) => { const { insideAreaId, areaCol, areaRow } = s.agents[0]; other({ state: AGENT_DOWNED, firmId: 0, insideAreaId, areaCol, areaRow })(s, site); };
  for (const set of [fallenBesideHim, other({ state: AGENT_DOWNED, firmId: 0 }), (s) => { s.firms[0].state = FIRM_EVACUATING; s.hqs[0].evacActive = 1; s.hqs[0].evacTicks = 100; }]) assert.deepEqual(orders(set), work);
});

// ── Who reads it ──
// Every line of the engine that looks at one of the two alone, and why it may. A new one fails here: ask engine/street.js, or say why not.
const ALONE = {
  "state.js": { "insideBuildingId: -1": "a man at the start" },
  "snapshot.js": { "w.writeI32LE(a.insideBuildingId)": "the hash" },
  "view.js": { "insideBuildingId: a.insideBuildingId": "his own man, as he is", "lead?.insideAreaId !== ar.id": "the guards of the compound he is in", "lead.insideBuildingId < 0": "which house's menu is open",
    "x.id === lead.insideBuildingId": "which house's menu is open", "agent.insideAreaId >= 0) return aimAtGuests": "in a compound he aims at guests" },
  "buildings.js": { 'agent.insideBuildingId >= 0) return "already_inside"': "he is in a house", "agent.insideBuildingId = building.id": "he goes in", 'agent.insideBuildingId < 0) return "not_inside"': "out of a house",
    "b.id === agent.insideBuildingId": "which house", "agent.insideBuildingId = -1": "he comes out", 'agent.insideBuildingId < 0) return { error: "not_inside" }': "a cover is bought in a house" },
  "areas.js": { 'agent.insideAreaId >= 0) return "already_inside"': "he is in a compound", 'agent.insideBuildingId >= 0) return "agent_inside_building"': "out of the house first", 'agent.insideAreaId < 0) return "not_in_area"': "orders of a compound" },
  "combat.js": { "a.insideAreaId !== b.insideAreaId": "on the same floor or not", "a.insideAreaId < 0 ? [agentCell(a)": "beside each other, in the cells of wherever both are", 'actor.insideAreaId >= 0) return "agent_inside_area"': "weapons: in a house he is not active",
    "actor.insideAreaId >= 0 && !(slot === ITEM_DISRUPTOR": "the stunner among guests" },
  "contracts.js": { "agent.insideAreaId >= 0) return !isRecovery(contract)": "inside the compound of a site is at the site (S17)", "agent.insideAreaId >= 0) return insideSiteArea": "the same",
    "agent.insideAreaId < 0 && carriesFor": "the goods are out of the compound" },
  "reducer.js": { 'agent.insideBuildingId >= 0) return reject(next, command, "agent_inside_building")': "he walks in a compound, not in a house", "agent.insideAreaId >= 0) {": "the same order, two floors",
    "target.insideAreaId >= 0) return target.insideAreaId": "in the same compound everybody is seen", 'agent.insideBuildingId < 0) return reject(next, command, "not_inside")': "orders of a house",
    "b.id === agent.insideBuildingId": "which house", "agent.waitUntilDark && agent.insideBuildingId >= 0": "he waits in a house for the dark" },
  "ai_firms.js": { "x.id === agent.insideBuildingId": "which house", "agent.insideAreaId >= 0) {": "the work in a compound" },
};
test("no rule in the engine asks whether he is in a house or in a compound without the other, unless it says why", () => {
  const folder = new URL("../engine/", import.meta.url), found = [], used = new Set();
  for (const file of readdirSync(folder).filter((f) => f.endsWith(".js") && f !== "street.js")) {
    const code = readFileSync(new URL(file, folder), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map((l) => l.replace(/\/\/.*$/, ""));
    for (const [i, line] of code.entries()) {
      let rest = line;
      for (const why of Object.keys(ALONE[file] ?? {})) if (rest.includes(why)) { rest = rest.replaceAll(why, ""); used.add(`${file}: ${why}`); }
      if (/insideBuildingId|insideAreaId\s*(<|>|!|===?\s*-1)/.test(rest)) found.push(`${file}:${i + 1}: ${line.trim()}`);
    }
  }
  assert.deepEqual(found, []);
  const listed = Object.entries(ALONE).flatMap(([file, whys]) => Object.keys(whys).map((why) => `${file}: ${why}`));
  assert.deepEqual(listed.filter((l) => !used.has(l)), [], "a reason for a line that is no more");
});
