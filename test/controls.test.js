// test/controls.test.js — the controls of PL-0b: which one is there, what its press
// sends, and what the engine then says (S12). The views come from the real engine. The
// clicks are `npm run ui`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  rescueCommand, captureCommand, capturePress, cancelEvacCommand, abandonCommand, raidLine, pactRows,
  pactLine, createAlarmWatch, alarmLine, standoffAnswer, hotDistricts, contestedLine, firmLabel,
} from "../client/js/controls.js";
import { toastsFor, journalLine, boardRows, activeRows, evacAvailable, districtUnder, TRAIT_KEYS } from "../client/js/models.js";
import { apply } from "../engine/reducer.js";
import { buildView } from "../engine/view.js";
import { validate, CMD_ADVANCE_TICK, CMD_ACCEPT_CONTRACT, CMD_DRAW, CMD_STANDOFF_CHOICE } from "../engine/commands.js";
import { completeContract, refillPool, rebuildOffers } from "../engine/contracts.js";
import { createHq } from "../engine/hq.js";
import { scheduleRaid, stepRaids, TARGET_HQ, TARGET_SITE } from "../engine/raids.js";
import { raiseAlarm } from "../engine/security.js";
import { worldNews } from "../engine/dormancy.js";
import { World, relevantTo } from "../server/world.js";
import { RULES, makeWorld, placeAgent, runTicks } from "./helpers.js";
import { json } from "./feel_scene.js";
import { whereIs, placeText, secondsFor, timeText } from "../client/js/places.js";
import { stepSpeed } from "../engine/agents.js";
import { T_STREET } from "../engine/terrain.js";

const EN = json("client/i18n/en.json"), NO = json("client/i18n/no.json");
const both = (key) => { assert.ok(EN[key], `en has no ${key}`); assert.ok(NO[key], `no has no ${key}`); };
const viewOf = (state, firmId = 0) => buildView(state, firmId, RULES.detection);
const DOWN = 2, HELD = 3, ACTIVE = 1;

// Two people in one street with nothing between them, and no police.
function street(gap = 1) {
  const state = makeWorld(), { size } = state;
  state.patrols = [];
  for (let y = 4; y < size - 4; y++) for (let x = 4; x < size - 10; x++) {
    if (![0, 1, 2, 3].every((d) => state.map.cells[y * size + x + d] === 1)) continue;
    placeAgent(state, { cellX: x, cellY: y });
    placeAgent(state, { agentId: 1, firmId: 1, cellX: x + gap, cellY: y });
    return state;
  }
  throw new Error("no straight street");
}
function played(state, command) {
  assert.ok(validate(command), JSON.stringify(command));
  const after = apply(state, command);
  assert.ok(!after.events.some((e) => e.type === "rejected"), JSON.stringify(after.events));
  return after;
}
const lying = (gap, firmId) => {
  const state = street(gap);
  Object.assign(state.agents[1], { firmId, state: DOWN });
  return state;
};

test("TAKE PRISONER is there beside a rival who is down, and takes him", () => {
  const state = lying(1, 1);
  const after = runTicks(played(state, captureCommand(viewOf(state))), apply, RULES.combat.downed.captureTicks);
  assert.equal(after.agents[1].state, HELD);
  assert.equal(captureCommand(viewOf(lying(2, 1))), null, "two cells is not beside him");
  assert.equal(captureCommand(viewOf(street(1))), null, "he is on his feet");
  assert.equal(captureCommand(viewOf(lying(1, 0))), null, "your own is not a prisoner");
  assert.equal(captureCommand(null), null);
  for (const mine of [{ insideAreaId: 0 }, { insideBuildingId: 2 }, { state: DOWN }]) {
    const view = viewOf(state);
    Object.assign(view.agents[0], mine);
    assert.equal(captureCommand(view), null, JSON.stringify(mine));
  }
});

test("taking a prisoner is hostile: under protection the first press only says so", () => {
  const state = lying(1, 1);
  state.firms[0].protectedUntil = state.tick + 300;
  const first = capturePress(viewOf(state), null, 1000);
  assert.equal(first.command, null);
  assert.deepEqual(first.warn, { key: "hand.warnFire", seconds: 30 });
  const second = capturePress(viewOf(state), first.armed, 1500);
  assert.ok(second.command && !second.warn);
  assert.equal(capturePress(viewOf(played(state, second.command)), null, 1600).warn, null, "it ended his protection");
});

test("HELP HIM UP is there beside your own man who is down, and gets him up", () => {
  const state = lying(1, 0);
  const after = runTicks(played(state, rescueCommand(viewOf(state))), apply, RULES.combat.downed.rescueTicks);
  assert.equal(after.agents[1].state, ACTIVE);
  assert.equal(rescueCommand(viewOf(lying(2, 0))), null);
  assert.equal(rescueCommand(viewOf(lying(1, 1))), null, "a rival is not helped up");
  assert.equal(rescueCommand(viewOf(street(1))), null);
  assert.equal(rescueCommand(null), null);
});

test("both ends of it are said in words, and each to the right Firm", () => {
  const taken = { type: "agentCaptured", agentId: 1, firmId: 1, byFirmId: 0, why: "captor" };
  assert.equal(toastsFor([taken], 1)[0].key, "captured.why.captor");
  assert.equal(toastsFor([taken], 0)[0].key, "toast.tookPrisoner");
  assert.equal(journalLine(taken, 1).key, "captured.why.captor");
  assert.equal(journalLine(taken, 0).key, "journal.tookPrisoner");
  for (const type of ["agentRescued", "evacCancelled", "contractAbandoned"]) {
    both(toastsFor([{ type }], 0)[0].key);
    both(journalLine({ type }, 0).key);
  }
  for (const key of ["toast.tookPrisoner", "journal.tookPrisoner", "street.rescue", "street.capture"]) both(key);
  const ownerOf = (id) => id;
  assert.ok(relevantTo(taken, 0, ownerOf), "the captor hears nothing");
  assert.ok(relevantTo(taken, 1, ownerOf));
  assert.ok(!relevantTo(taken, 2, ownerOf));
  const alarm = { type: "perimeterAlarm", firmId: 1, byFirmId: 0 };
  assert.ok(!relevantTo(alarm, 0, ownerOf), "the intruder is not told of the alarm he set off");
});

test("the beacon can be called off while it runs, not in an emergency, and EVAC is not offered twice", () => {
  const state = street(3), a = state.agents[0];
  state.hqs.push(createHq(0, 0, a.x >> 8, a.y >> 8, -1));
  assert.equal(cancelEvacCommand(viewOf(state), 0), null);
  assert.ok(evacAvailable(viewOf(state)));
  const up = played(state, { type: 11, firmId: 0 });
  assert.ok(!evacAvailable(viewOf(up)), "it can only be refused");
  const off = played(up, cancelEvacCommand(viewOf(up), 0));
  assert.equal(off.hqs[0].evacActive, 0);
  up.hqs[0].evacActive = 2;
  assert.equal(cancelEvacCommand(viewOf(up), 0), null);
  for (const key of ["evac.raise", "evac.callOff"]) both(key);
});

// ── Contracts ──────────────────────────────────────────────────────────────

function working(pick) {
  const state = street(3);
  for (const id of [0, 1]) {
    state.firms[id].tierUnlocked = 3;
    state.hqs.push(createHq(id, id, state.agents[id].x >> 8, state.agents[id].y >> 8, -1));
  }
  refillPool(state, RULES.contracts, RULES.detection);
  rebuildOffers(state, RULES.contracts, RULES.detection);
  const job = state.contractPool.find((c) => c.stage === 0 && pick(c));
  if (job.contested) job.contestedBy = [0, 1]; else job.reservedBy = 0;
  return { id: job.id, state: played(state, { type: CMD_ACCEPT_CONTRACT, agentId: 0, contractId: job.id }) };
}

test("a running contract can be given up, and is gone from the list", () => {
  const { id, state } = working((c) => !c.contested);
  const after = played(state, abandonCommand(viewOf(state), id));
  assert.deepEqual(viewOf(after).active, []);
  assert.ok(after.events.some((e) => e.type === "contractAbandoned" && e.firmId === 0));
  assert.equal(abandonCommand(viewOf(after), id), null);
  assert.equal(abandonCommand(null, id), null);
  for (const key of ["board.abandon", "board.abandonSure"]) both(key);
});

test("Q115: GIVE UP is there for every running job: one a rival races for, a recovery, goods in hand", () => {
  const race = working((c) => c.contested), { id } = race;
  const both2 = played(race.state, { type: CMD_ACCEPT_CONTRACT, agentId: 1, contractId: id });
  const left = played(both2, abandonCommand(viewOf(both2), id));
  assert.deepEqual([viewOf(left).active.length, viewOf(left, 1).active.length], [0, 1]);
  assert.deepEqual(contestedLine(activeRows(viewOf(left, 1))[0]), { key: "board.contested", args: [] }, "he is alone on it now, and sees it");

  const { id: owed, state } = working((c) => !c.contested);
  const job = state.contractPool.find((c) => c.id === owed);
  Object.assign(state.agents[5], { state: HELD, firmId: 0, holdingSiteId: 0 });
  Object.assign(job, { kind: 2, recoverAgentId: 5, holdingSiteId: 0 });
  const back = played(state, abandonCommand(viewOf(state), owed));
  assert.ok(viewOf(back).board.contracts.some((c) => c.id === owed), "it is on his board again");

  const { id: parcel, state: carrying } = working((c) => !c.contested && c.kind === 0);
  carrying.contractPool.find((c) => c.id === parcel).stage = 3;
  Object.assign(carrying.agents[0], { carryKind: 1, carryRef: parcel });
  const after = played(carrying, abandonCommand(viewOf(carrying), parcel));
  assert.equal(viewOf(after).agents[0].carryKind, 0);
});

test("Q118: whoever loses the race is told in words, and the job is gone from his list", () => {
  const { id, state } = working((c) => c.contested);
  const s = played(state, { type: CMD_ACCEPT_CONTRACT, agentId: 1, contractId: id });
  completeContract(s, s.contractPool.find((c) => c.id === id), s.agents[1], RULES.contracts);
  const lost = World.prototype.eventFor.call({}, s.events.find((e) => e.type === "contractLost"), 0);
  assert.equal(toastsFor([lost], 0)[0].key, "toast.contractLost");
  assert.equal(journalLine(lost, 0).key, "journal.contractLost");
  for (const key of ["toast.contractLost", "journal.contractLost"]) both(key);
  assert.deepEqual(viewOf(s).active, []);
});

test("a contested job says so on the board and while it runs, with how many rivals and never who", () => {
  const { id, state } = working((c) => c.contested);
  let row = activeRows(viewOf(state)).find((r) => r.id === id);
  assert.deepEqual(contestedLine(row), { key: "board.contested", args: [] });
  assert.equal(boardRows(viewOf(state, 1)).filter((r) => r.contested).length,
    viewOf(state, 1).board.contracts.filter((c) => c.contested).length);
  const both2 = played(state, { type: CMD_ACCEPT_CONTRACT, agentId: 1, contractId: id });
  row = activeRows(viewOf(both2)).find((r) => r.id === id);
  assert.deepEqual(contestedLine(row), { key: "board.contestedBy", args: [1] });
  assert.ok(!JSON.stringify(viewOf(both2).active).includes("runs"));
  const rows = boardRows({ board: { contracts: [{ id: 1, kind: 0, contested: 1, rivals: 1 }, { id: 2, kind: 0, contested: 0, rivals: 0 }] } });
  assert.deepEqual(rows.map(contestedLine), [{ key: "board.contestedBy", args: [1] }, null]);
  for (const key of ["board.contested", "board.contestedBy"]) both(key);
});

test("whoever already has the job is told that a rival took it too, and not which", () => {
  const { id, state } = working((c) => c.contested);
  const after = played(state, { type: CMD_ACCEPT_CONTRACT, agentId: 1, contractId: id });
  const event = after.events.find((e) => e.type === "contractContested");
  for (const firm of [0, 1]) assert.ok(relevantTo(event, firm), `Firm ${firm} hears nothing`);
  assert.ok(!relevantTo(event, 2));
  assert.ok(!("firmIds" in World.prototype.eventFor.call({}, event, 0)), "it names the Firms");
});

// ── What the engine said and nobody was shown ──────────────────────────────

test("a raid counts down to its start, then to its end", () => {
  const state = street(3), cfg = RULES.security.raids;
  assert.equal(raidLine(viewOf(state)), null);
  scheduleRaid(state, 0, 1, cfg);
  assert.deepEqual(raidLine(viewOf(state)), { key: "raid.warning", args: ["0:40"] });
  assert.equal(raidLine(viewOf(state, 1)), null, "the raider is not told that he is a raid");
  state.tick += cfg.warningTicks;
  stepRaids(state, cfg, () => 100);
  assert.deepEqual(raidLine(viewOf(state)), { key: "raid.inbound", args: ["4:00"] });
  for (const key of ["raid.warning", "raid.inbound"]) both(key);
});

test("a pact is shown with whom and how long, the longest first", () => {
  const state = street(3);
  state.pacts.push({ firmA: 0, firmB: 2, expiresTick: state.tick + 605 }, { firmA: 1, firmB: 0, expiresTick: state.tick + 3000 });
  assert.deepEqual(pactRows(viewOf(state)).map((p) => [p.firmId, p.left]), [[1, "5:00"], [2, "1:01"]]);
  assert.deepEqual(pactRows(viewOf(state, 3)), []);
  both("hud.pact"); both("city.firms.pact");
});

test("an alarm in sight is said by its stage: the compound he is in, his own site, the worst", () => {
  const state = street(3), a = state.agents[0];
  const at = (id, dx) => Object.assign(state.sites[id], { cellX: (a.x >> 8) + dx, cellY: a.y >> 8 });
  at(0, 2); at(1, -3); at(2, 40);
  assert.equal(alarmLine(viewOf(state)), null);
  raiseAlarm(state, state.sites[2], RULES.security.alarm, 3);
  assert.equal(alarmLine(viewOf(state)), null, "out of sight");
  raiseAlarm(state, state.sites[0], RULES.security.alarm, 1);
  assert.equal(alarmLine(viewOf(state)).key, "alarm.site1");
  raiseAlarm(state, state.sites[1], RULES.security.alarm, 2);
  const view = viewOf(state);
  assert.equal(alarmLine(view).key, "alarm.site2");
  assert.equal(alarmLine({ ...view, active: [{ siteId: 0, siteIdB: -1 }] }).key, "alarm.site1", "his own job first");
  const inside = (alarmStage) => ({ ...view, agents: [{ ...view.agents[0], insideAreaId: 4 }], areas: [{ id: 4, alarmStage }] });
  assert.equal(alarmLine(inside(2)).key, "alarm.compound2");
  assert.equal(alarmLine(inside(0)), null, "the street is not his worry in there");
  for (let i = 1; i <= RULES.security.alarm.maxStage; i++) both(`alarm.site${i}`);
  for (let i = 1; i <= RULES.areas.alarmMaxStage; i++) both(`alarm.compound${i}`);
});

test("a standoff says what you answered, and that drawing answered for you", () => {
  const start = () => {
    const state = street(1);
    for (const a of state.agents.slice(0, 2)) a.detection = 1;
    return apply(state, { type: CMD_ADVANCE_TICK });
  };
  const state = start(), { id } = viewOf(state).standoff;
  assert.equal(standoffAnswer(viewOf(state), -1), null);
  const said = played(state, { type: CMD_STANDOFF_CHOICE, agentId: 0, standoffId: id, choice: 2 });
  assert.deepEqual(standoffAnswer(viewOf(said), -1), { choice: 2, key: "standoff.answered", args: ["standoff.negotiate"] });
  const drawn = played(start(), { type: CMD_DRAW, agentId: 0, slot: 2 });
  const event = drawn.events.find((e) => e.type === "standoffChoice");
  assert.equal(event.byHand, 1);
  assert.equal(standoffAnswer(viewOf(drawn), id).key, "standoff.byHand");
  assert.equal(toastsFor([event], 0)[0].key, "toast.choseByHand");
  assert.deepEqual(toastsFor([{ ...event, byHand: undefined }], 0), [], "a button needs no telling");
  assert.equal(standoffAnswer(viewOf(drawn), id + 1).key, "standoff.engaged", "an earlier standoff");
  const pressed = played(start(), { type: CMD_STANDOFF_CHOICE, agentId: 0, standoffId: id, choice: 0 });
  assert.deepEqual(standoffAnswer(viewOf(pressed), -1), { choice: 0, key: "standoff.engaged", args: [] }, "the button is the weapon (Q85)");
  for (const key of ["standoff.engaged", "standoff.whoArmed", "standoff.answered", "standoff.byHand", "toast.choseByHand"]) both(key);
});

test("the splash names the hot districts, worst first, by the band and never the number", () => {
  const state = makeWorld();
  assert.deepEqual(hotDistricts(viewOf(state)), []);
  state.districts[0].heat = 2; state.districts[1].heat = 5;
  const rows = hotDistricts(viewOf(state));
  assert.deepEqual(rows.map(([, heat]) => heat), ["hud.heat.lockdown", "hud.heat.tense"]);
  for (const key of [...rows.flat(), "splash.hot"]) both(key);
  const many = Array.from({ length: 9 }, (_, id) => ({ id, trait: 0, heatBand: 2 }));
  assert.equal(hotDistricts({ districts: many }).length, 5, "a big city would push the button off a phone");
  assert.deepEqual(hotDistricts(null), []);
});

test("D20: the news in the briefing does not carry a district's exact heat", () => {
  const state = makeWorld();
  state.districts[0].heat = 3; state.districts[1].heat = 5;
  const hot = worldNews(state, 0, RULES.detection, 0).filter((n) => "districtId" in n);
  assert.equal(hot.length, 2);
  for (const n of hot) assert.ok(!("heat" in n), JSON.stringify(n));
});

test("a Firm is called by its name, or by its number in the player's language", () => {
  const t = (texts) => (key, n) => texts[key].replace("{0}", n);
  const content = { firms: { firms: [{ id: 3, name: "The Directorate" }] } };
  const view = { firms: [{ id: 1, nameId: 3 }, { id: 4, nameId: -1 }] };
  assert.equal(firmLabel(content, view, 1, t(EN)), "The Directorate");
  assert.equal(firmLabel(content, view, 4, t(NO)), "FIRMA 4");
  assert.equal(firmLabel(content, view, 7, t(EN)), "FIRM 7", "gone from the city already");
  assert.equal(firmLabel(null, null, 7, t(EN)), "FIRM 7");
});

test("a raid says what it is after: the HQ, or the site being defended", () => {
  const raid = (targetKind) => toastsFor([{ type: "raidIncoming", raidId: 1, firmId: 0, targetKind }], 0)[0];
  assert.equal(raid(TARGET_HQ).key, "toast.raidIncoming");
  assert.equal(raid(TARGET_SITE).key, "toast.raidOnPost");
  assert.ok(raid(TARGET_SITE).alarm);
  both("toast.raidOnPost");
});

// ── Alarms, places and short lines (CF-9) ──────────────────────────────────

test("an alarm at a site he can see is told when it goes up, once, from the view alone", () => {
  const state = street(1), site = state.sites[0], alarms = state.rules.security.alarm;
  const news = createAlarmWatch(), told = () => news(viewOf(state)).map((n) => n.key);
  assert.deepEqual(told(), []);
  raiseAlarm(state, site, alarms, 1, "test");
  assert.deepEqual(told(), [], "it is out of his sight");
  Object.assign(state.agents[0], { x: site.cellX * 256 + 128, y: site.cellY * 256 + 128 });
  assert.deepEqual(told(), ["toast.alarmRaised"]);
  assert.deepEqual(told(), []);
  raiseAlarm(state, site, alarms, 2, "test");
  assert.deepEqual(told(), ["toast.alarmEscalated"]);
  const away = state.agents[0].x;
  state.agents[0].x = (site.cellX < 32 ? 50 : 6) * 256; state.tick += 20;
  assert.deepEqual(told(), []);
  state.agents[0].x = away; state.tick += 20;
  assert.deepEqual(told(), [], "at the edge of his sight it would be told at every step");
  assert.deepEqual(createAlarmWatch()({ ...viewOf(state), active: [{ siteId: site.id, siteIdB: -1 }] }).map((n) => n.key), ["toast.alarmOnJob"]);
  for (const key of ["toast.alarmRaised", "toast.alarmEscalated", "toast.alarmOnJob"]) both(key);
});

test("the engine's own alarm events are not waited for: no seat gets one", () => {
  for (const type of ["alarmRaised", "alarmEscalated"]) {
    const event = { type, siteId: 3, stage: 1, from: 0, reason: "beam" };
    assert.equal(relevantTo(event, 0, () => 0, () => true), false, "it is sent now: the client says it from the view already");
    assert.deepEqual(toastsFor([event], 0), []);
  }
});

test("a looted cache and a new tier say what they are, with their number", () => {
  const said = (event, texts) => { const [x] = toastsFor([event], 0); return x.args.reduce((s, a, i) => s.replaceAll(`{${i}}`, a), texts[x.key]); };
  assert.match(said({ type: "cacheLooted", firmId: 0, byFirmId: 1, amount: 120 }, EN), /cache.*120/i);
  assert.match(said({ type: "tierUnlocked", firmId: 0, tier: 2 }, EN), /tier 2 /i);
  assert.match(said({ type: "surveillancePass", firmId: 0, pass: 1, of: 2 }, NO), /1 av 2/);
  for (const type of ["cacheLooted", "tierUnlocked", "carryDropped", "surveillancePass"]) both(toastsFor([{ type }], 0)[0].key);
});

const WALK = JSON.parse(readFileSync(new URL("../client/assets/metadata/style_tokens.json", import.meta.url), "utf8")).walk;

test("walking times are told by the engine's own speeds on a street, for every way to walk", () => {
  const { map, size } = makeWorld(), i = map.cells.indexOf(T_STREET), him = { x: (i % size) * 256 + 128, y: Math.floor(i / size) * 256 + 128 };
  for (const stance of [0, 1, 2]) for (const carryKind of [0, 1]) {
    const real = (stepSpeed({ map }, RULES.agents, { ...him, stance, carryKind }) * 10) / 256;       // cells a second
    const told = 60 / secondsFor({ agents: [{ id: 0, state: 1, stance, carryKind }] }, 60, WALK);
    assert.ok(Math.abs(told / real - 1) < 0.07, `stance ${stance}, hands ${carryKind ? "full" : "free"}: ${told.toFixed(3)} for ${real.toFixed(3)}`);
  }
  const t = (key, n) => EN[key].replace("{0}", n);
  assert.deepEqual([0.4, 12, 43, 87, 88, 118, 151, 290].map((s) => timeText(s, t)), ["5 s", "10 s", "45 s", "85 s", "1\u00bd min", "2 min", "2\u00bd min", "5 min"]);
});

test("a place is a district and the walk to it, on the map the client was given", () => {
  const state = street(1), view = viewOf(state), [me] = view.agents, x = me.x >> 8, y = me.y >> 8;
  const map = { owner: Array.from(state.districtOwner), traits: state.districts.map((d) => d.trait) };
  const t = (key, ...args) => { assert.ok(EN[key], key); return EN[key].replace(/\{(\d)\}/g, (_, i) => args[i]); };
  for (const [dx, dy, wind] of [[8, 0, "east"], [0, 8, "south"], [-3, -3, "north-west"], [6, 1, "east"], [0, -3, "north"]]) {
    const where = whereIs(view, map, x + dx, y + dy, WALK), walk = timeText((Math.abs(dx) + Math.abs(dy)) / WALK.steps[me.stance][0], t), trait = map.traits[map.owner[(y + dy) * view.size + x + dx]];
    const district = EN[`trait.${["industrial", "residential", "commercial", "government", "research", "port"][trait]}`];
    assert.equal(placeText(where, t, true), `${district}, ${walk} walk ${wind}`);
    assert.equal(placeText(where, t), `${district}, ${walk} walk`);
  }
  assert.match(placeText(whereIs(view, map, x, y, WALK), t), /right here/);
  // A district is what the map says and not the nearest core.
  const odd = map.owner.findIndex((id, i) => map.traits[id] !== districtUnder(view, i % view.size, Math.floor(i / view.size)).trait);
  assert.ok(odd >= 0, "the test needs a cell where the two differ");
  assert.equal(whereIs(view, map, odd % view.size, Math.floor(odd / view.size), WALK).traitKey, TRAIT_KEYS[map.traits[map.owner[odd]]]);
  // In custody he is counted from his HQ; with neither, there is no distance to tell.
  const held = { ...view, agents: [{ ...me, state: HELD }], hq: { cellX: 5, cellY: 5 } };
  assert.ok(Math.abs(whereIs(held, map, 9, 5, WALK).seconds - 4 / WALK.steps[1][0]) < 1e-9);
  assert.ok(!/\d/.test(placeText(whereIs({ ...held, hq: null }, map, 9, 5, WALK), t)));
});

test("no line on the page counts in cells", () => {
  for (const [texts, word] of [[EN, /\bcells?\b/i], [NO, /\b(ruter?|celler?)\b/i]]) {
    for (const [key, text] of Object.entries(texts)) assert.ok(!word.test(text), `${key}: ${text}`);
  }
});

test("nowhere on the page is a place given in cell numbers", () => {
  const code = readFileSync(new URL("../client/js/main.js", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "");
  assert.ok(!/\$\{[^}]*cellX\}\s*,/.test(code) && !/t\("[^"]+", *\w+\.cellX, *\w+\.cellY\)/.test(code));
  for (const texts of [EN, NO]) for (const [key, text] of Object.entries(texts)) assert.ok(!/\{0\},\{1\}/.test(text), key);
});

test("in a narrow stack the raid and the pact are short, and still have their clocks", () => {
  const view = { tick: 0, raid: { state: 0, ticksToDispatch: 550 }, pacts: [{ withFirmId: 2, expiresTick: 2500 }, { withFirmId: 3, expiresTick: 100 }] };
  const say = ({ key, args }, texts) => texts[key].replace(/\{(\d)\}/g, (_, i) => args[i]);
  for (const texts of [EN, NO]) {
    const [raid, pact] = [raidLine(view, true), pactLine(view, () => "The Consensus Bureau", true)].map((line) => say(line, texts));
    assert.match(raid, /0:55$/);
    assert.match(pact, /4:10 \(\+1\)$/);
    assert.ok(raid.length <= 16 && pact.length <= 16, `${raid} | ${pact}`);
    assert.match(say(pactLine(view, () => "The Consensus Bureau"), texts), /The Consensus Bureau: 4:10/);
  }
  assert.equal(pactLine({ pacts: [] }, () => ""), null);
});

test("what the page says of a lost connection is what the rules do (D31, Q89)", () => {
  assert.equal(RULES.season.reconnectGraceTicks, 1200, "the text says two minutes");
  assert.match(EN["offline.field"], /2 minutes.*fight/s);
  assert.match(NO["offline.field"], /2 minutter.*kamp/s);
});
