// test/page_cf11.test.js — what the page left out (CF-11, S12): a man who lies there, where a
// job is, the advice for whoever has never played, and events that had no words. Views are the
// engine's own wherever it has them.

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { buildView } from "../engine/view.js";
import { rebuildOffers, refillPool } from "../engine/contracts.js";
import { CARRY_AREA_ASSET, areaFor } from "../engine/areas.js";
import { offerRecoveries } from "../engine/hq.js";
import { AGENT_DOWNED, AGENT_HELD } from "../engine/state.js";
import { validate } from "../engine/commands.js";
import { captureSituation, evacAvailable, evacDisplay, journalLine, missionBanner, sortiePanel, statePill, toastsFor } from "../client/js/models.js";
import { downPanel, downLine, surrenderPress } from "../client/js/controls.js";
import { offerPlaces } from "../client/js/places.js";
import { STEPS, createSteps } from "../client/js/steps.js";
import { cuesFor } from "../client/js/soundcues.js";
import { json, openScene } from "./feel_scene.js";
import { makeWorld, placeAgent, runTicks, RULES } from "./helpers.js";

const EN = json("client/i18n/en.json"), NO = json("client/i18n/no.json"), { walk } = json("client/assets/metadata/style_tokens.json");
const both = (key) => assert.ok(EN[key] && NO[key], key);
const say = (texts) => (key, ...args) => texts[key].replace(/\{(\d)\}/g, (_, i) => args[i] ?? "");
const viewOf = (s, firmId = 0) => JSON.parse(JSON.stringify(buildView(s, firmId, RULES.detection)));

function street() {
  const s = makeWorld(), n = s.size;
  s.patrols = []; s.cameras = []; s.civilians = [];
  const i = s.reachable.findIndex((ok, k) => ok && k % n > 8 && k % n < n - 8 && k > 8 * n && [1, 2, 3].every((d) => s.reachable[k + d]));
  placeAgent(s, { agentId: 0, firmId: 0, cellX: i % n, cellY: (i / n) | 0 });
  return { s, x: i % n, y: (i / n) | 0 };
}

// ── A man who lies there (Q163) ────────────────────────────────────────────

test("Q163: whoever lies in the street is DOWN on the page, with the time he has left and an order that is open to him", () => {
  const { s } = street();
  assert.equal(downPanel(viewOf(s)), null, "he is on his feet");
  s.agents[0].state = AGENT_DOWNED;
  const t = runTicks(s, apply, 100), view = viewOf(t), panel = downPanel(view);
  assert.equal(statePill(view.agents[0]).key, "hud.detection.down");
  assert.equal(downLine(view), null, "he is on the panel already");
  assert.equal(panel.key, "down.left");
  assert.match(panel.args[0], /^1:(49|50)$/);
  assert.equal(downPanel(view, true).key, "down.leftShort", "on a phone the stack is narrow");
  assert.ok(panel.canSurrender);
  const first = surrenderPress(view, null, 1000);
  assert.ok(!first.command && first.armed, "it cannot be taken back, so it is asked once");
  const { command } = surrenderPress(view, first.armed, 1500);
  assert.ok(validate(command));
  const after = apply(t, command);
  assert.equal(after.agents[0].state, AGENT_HELD);
  const caught = after.events.find((e) => e.type === "agentCaptured");
  assert.equal(toastsFor([caught], 0)[0].key, "captured.why.surrendered");
  assert.equal(surrenderPress(viewOf(after), first.armed, 1600).command, null);
  for (const key of ["hud.detection.down", "hud.detection.held", "down.title", "down.left", "down.held", "down.leftShort", "down.heldShort", "down.help", "down.giveUp", "down.sure", "down.man", "down.manShort", "stage.down"]) both(key);
});

test("Q163: with hands on him the clock stands, and the page says so", () => {
  const { s, x, y } = street();
  placeAgent(s, { agentId: 1, firmId: 1, cellX: x + 1, cellY: y });
  s.agents[0].state = AGENT_DOWNED;
  s.firms[0].protectedUntil = 0;
  const t = runTicks(apply(s, { type: 32, agentId: 1, targetAgentId: 0 }), apply, 5);
  assert.equal(downPanel(viewOf(t)).key, "down.held");
});

test("somebody of his who lies there while he plays another is a line of its own, with the clock", () => {
  const { s, x, y } = street();
  placeAgent(s, { agentId: 5, firmId: 0, cellX: x + 3, cellY: y });
  s.agents[5].state = AGENT_DOWNED;
  const view = viewOf(runTicks(s, apply, 2));
  assert.equal(downPanel(view), null, "the panel is for him he plays");
  assert.equal(downLine(view).key, "down.man");
  assert.equal(downLine(view, true).key, "down.manShort");
  assert.match(downLine(view).args[0], /^\d:\d\d$/);
  assert.equal(downLine(viewOf(street().s)), null);
});

test("while he lies there or is in custody the page offers nothing that he cannot do", () => {
  const hq = { cellX: 10, cellY: 10, perimeterRadius: 4, evacActive: 0 };
  const at = (state) => ({ hq, agents: [{ id: 0, state, x: 10 * 256, y: 10 * 256 }], active: [{ id: 1, kind: 0, stage: 1, graceTicks: 0 }] });
  assert.ok(evacAvailable(at(1)));
  assert.ok(!evacAvailable(at(2)), "the engine refuses it: agent_not_active");
  assert.ok(!evacAvailable(at(4)), "nor from inside a building");
  assert.equal(missionBanner(at(2)).stageKey, "stage.down", "not 'travel to site'");
  assert.equal(missionBanner(at(3)).stageKey, "stage.held");
  assert.equal(missionBanner({ ...at(3), active: [{ id: 1, kind: 1, stage: 2, stageTicks: 0, stageTarget: 9 }] }).progress, null, "not 'in custody 0%'");
  both("stage.held");
  assert.equal(statePill({ state: 3, detection: 0 }).key, "hud.detection.held");
  assert.deepEqual([0, 1, 2].map((d) => statePill({ state: 1, detection: d }).key), ["hud.detection.unseen", "hud.detection.noticed", "hud.detection.burned"]);
});

test("why he is in custody is said, for every way there is, and counted in SORTIE", () => {
  for (const why of ["captor", "patrol", "found", "surrendered", "left"]) {
    const e = { type: "agentCaptured", agentId: 0, firmId: 0, byFirmId: why === "captor" ? 1 : -1, why };
    assert.equal(toastsFor([e], 0)[0].key, `captured.why.${why}`);
    assert.equal(journalLine(e, 0).key, `captured.why.${why}`);
    both(`captured.why.${why}`);
    assert.deepEqual(sortiePanel(null, [journalLine(e, 0)]).find(([k]) => k === "city.sortie.captures"), ["city.sortie.captures", 1]);
  }
  assert.equal(journalLine({ type: "agentArrested", agentId: 0 }, 0), null, "it is said once");
});

// ── The beacon and the post (Q164, Q166) ───────────────────────────────────

test("Q166: a beacon that stands still says why", () => {
  const hq = (evacPausedWhy) => evacDisplay({ hq: { evacActive: 1, evacTicks: 100, evacPaused: evacPausedWhy ? 1 : 0, evacPausedWhy } }).noteKey;
  assert.deepEqual([hq(""), hq("away"), hq("indoors")], ["evac.hold", "evac.paused", "evac.pausedIndoors"]);
  assert.equal(evacDisplay({ hq: { evacActive: 2, evacTicks: 9, evacPausedWhy: "" } }).noteKey, "evac.emergency");
  both("evac.pausedIndoors");
});

test("Q164: a contested post says how long until it is over without pay, and what it was", () => {
  const job = { id: 1, kind: 5, stage: 2, stageTicks: 300, stageTarget: 1800, graceTicks: 0 };
  const banner = missionBanner({ agents: [], active: [{ ...job, deadlock: { left: 905, of: 1800 } }] });
  assert.deepEqual([banner.hintKey, banner.hintArgs, banner.atRisk], ["stage.deadlock", ["1:31"], true]);
  assert.equal(missionBanner({ agents: [], active: [{ ...job, deadlock: null }] }).hintKey, null);
  const over = { type: "contractFailed", contractId: 1, firmId: 0, reason: "deadlock" };
  assert.equal(toastsFor([over], 0)[0].key, "toast.deadlock");
  assert.deepEqual(toastsFor([{ ...over, reason: "agent_held" }], 0), [], "the banner says that");
  assert.equal(journalLine(over, 0).args[0], "failed.deadlock");
  const [told] = toastsFor([{ type: "postContested", firmId: 0, siteId: 3, ticks: 1800 }], 0);
  assert.deepEqual([told.key, told.args], ["toast.postContested", ["3:00"]]);
  assert.equal(toastsFor([{ type: "postDeadlocked", firmId: 0, siteId: 3 }], 0)[0].key, "toast.postDeadlocked");
  for (const key of ["stage.deadlock", "toast.deadlock", "failed.deadlock", "toast.postContested", "toast.postDeadlocked"]) both(key);
});

test("how a raid ended, who emptied whose tent, and police at a post have words and a sound", () => {
  const key = (e) => toastsFor([e], 0)[0]?.key, sounds = (e) => cuesFor(null, { tick: 1, agents: [] }, [e], 0).map((c) => c.sound);
  const raid = { raidId: 1, firmId: 0, byFirmId: 1 };
  assert.equal(key({ ...raid, type: "raidEnded", targetKind: 0 }), "raid.over");
  assert.equal(key({ ...raid, type: "raidEnded", targetKind: 1 }), "raid.overPost");
  assert.equal(key({ ...raid, type: "raidSucceeded", targetKind: 0 }), "raid.succeeded");
  const loot = { type: "cacheLooted", firmId: 1, byFirmId: 0, amount: 120 };
  assert.equal(key(loot), "toast.youLooted");
  assert.equal(key({ ...loot, firmId: 0, byFirmId: 1 }), "toast.cacheLooted");
  assert.deepEqual([journalLine(loot, 0).key, journalLine({ ...loot, firmId: 0, byFirmId: 1 }, 0).key], ["journal.youLooted", "journal.cacheLooted"]);
  assert.notDeepEqual(sounds(loot), sounds({ ...loot, firmId: 0, byFirmId: 1 }), "a gain does not sound like a loss");
  assert.equal(key({ type: "defenceNoticed", firmId: 0, siteId: 2, patrols: 2 }), "toast.defenceNoticed");
  for (const e of [{ ...raid, type: "raidEnded" }, { type: "defenceNoticed", firmId: 0 }, { type: "postContested", firmId: 0 }]) assert.equal(sounds(e).length, 1, e.type);
  assert.equal(toastsFor([{ type: "handsStopped", agentId: 0, targetAgentId: 9, act: "capture", reason: "protected" }], 0, new Set([0]))[0].key, "toast.letGo.protected");
  for (const k of ["raid.over", "raid.overPost", "raid.succeeded", "toast.youLooted", "journal.youLooted", "toast.defenceNoticed", "toast.letGo.protected"]) both(k);
});

test("a job that is done says what it brought and where that is now", () => {
  const [told] = toastsFor([{ type: "contractCompleted", kind: 2, reward: 156, firmId: 0 }], 0);
  assert.equal(say(EN)(told.key, ...told.args), "Job done: 156 in your cache");
  both("toast.jobDone");
});

// ── Where a job is ─────────────────────────────────────────────────────────

const WHERE = / walk (north|south|east|west)|, right here/;
test("every offer says its district, the walk to it and the direction", () => {
  const { s } = street();
  refillPool(s, RULES.contracts, RULES.detection);
  rebuildOffers(s, RULES.contracts);
  const view = viewOf(s), places = offerPlaces(view, view.board.contracts, null, walk, say(EN));
  assert.equal(places.size, 5);
  for (const text of places.values()) assert.match(text, WHERE);
  const [first] = view.board.contracts, goal = view.sites.find((x) => x.id === first.siteId);
  assert.equal(first.goalX, goal.cellX, "the engine says where it is");
});

test("two offers at one place are told apart, and one that leads on says where to", () => {
  const { s } = street(), view = viewOf(s), [a, b] = view.sites;
  const offer = (id, kind, site, siteIdB = -1) => ({ id, kind, siteId: site.id, siteIdB, goalX: site.cellX, goalY: site.cellY, reward: 1 });
  const places = offerPlaces(view, [offer(1, 1, a), offer(2, 1, a), offer(3, 2, a), offer(4, 0, a, b.id)], null, walk, say(EN));
  assert.match(places.get(1), /\(1 of 2 there\)$/);
  assert.match(places.get(2), /\(2 of 2 there\)$/);
  assert.doesNotMatch(places.get(3), /there\)/, "another kind of job is another job");
  assert.match(places.get(4), /, then \w+/);
  const all = offerPlaces(view, view.sites.map((x, i) => offer(i, 1, x)), null, walk, say(NO));
  assert.equal(new Set(all.values()).size, all.size, "two of a kind never read the same");
});

test("each of two men who are owed is where he is held", () => {
  const { s } = street(), [p, q] = s.holdingSites;
  assert.ok(q, "one Holding Site only");
  for (const [id, pen] of [[5, p], [6, q]]) {
    Object.assign(placeAgent(s, { agentId: id, firmId: 0, cellX: pen.cellX, cellY: pen.cellY }), { state: AGENT_HELD, holdingSiteId: pen.id });
    pen.heldAgentIds.push(id);
  }
  offerRecoveries(s, 0, RULES.contracts);
  const { contracts } = viewOf(s).board;
  assert.deepEqual(new Set(contracts.map((c) => `${c.goalX},${c.goalY}`)), new Set([p, q].map((h) => `${h.cellX},${h.cellY}`)));
});

// ── The advice ─────────────────────────────────────────────────────────────

const memory = (kept = null) => ({ kept, getItem() { return this.kept; }, setItem(_, v) { this.kept = v; }, removeItem() { this.kept = null; } });
const man = (more) => ({ id: 0, state: 1, x: 2688, y: 2688, stance: 1, detection: 0, drawn: 0, aim: [], insideAreaId: -1, insideBuildingId: -1, ...more });
const plain = (more = {}, him = {}) => ({ leadId: 0, agents: [man(him)], patrols: [], rivalHqs: [], active: [], hq: { cellX: 10, cellY: 10, cacheResources: 0, evacActive: 0 }, ...more });
const everywhere = () => true;

test("the advice comes one at a time, each when it happens, and once", () => {
  const store = memory(), steps = createSteps(store);
  let now = 0;
  const at = (view, room = everywhere) => steps.pick(view, now += 100, room)?.id ?? null;
  assert.equal(at(plain()), "walk", "at the landing");
  steps.close(now);
  assert.equal(at(plain()), null, "not on the heels of the one before");
  now += 5000;
  assert.equal(at(plain()), "board");
  const talk = { ...plain(), standoff: { id: 1, myChoice: -1 } };
  assert.equal(at(talk), "standoff", "ten seconds to answer: at once, instead of the other");
  assert.equal(at({ ...talk, standoff: { id: 1, myChoice: 1 } }), "board", "and the other comes back");
  assert.equal(at({ ...plain(), active: [{ id: 1, stage: 1 }] }), "job", "he has done it: nobody tells him any more");
  steps.close(now); now += 5000;
  assert.equal(at(plain()), null, "once");
  assert.equal(createSteps(store).pick(plain(), 1e6, everywhere), null, "nor on the next visit");
});

test("what was not on the page is not used up, and what was read need not be pressed away", () => {
  const steps = createSteps(memory()), seen = { ...plain({}, { detection: 1 }) };
  assert.equal(steps.pick(seen, 0, () => false), null, "there is no room for it now");
  assert.equal(steps.pick(seen, 100, everywhere).id, "noticed");
  assert.equal(steps.pick(plain(), 600, everywhere).id, "noticed", "half a second is no time to read it: it stays, and does not flicker");
  assert.equal(steps.pick(plain(), 700, () => false), null, "a pane has come");
  for (let ms = 800; ms <= 8000; ms += 100) steps.pick(seen, ms, everywhere);
  assert.equal(steps.pick(seen, 8100, everywhere).id, "noticed", "as long as it holds");
  assert.notEqual(steps.pick(plain(), 8200, everywhere)?.id, "noticed");
  assert.notEqual(steps.pick(seen, 140000, everywhere)?.id, "noticed");
  const talk = createSteps(memory());
  assert.equal(talk.pick({ ...plain(), standoff: { id: 1, myChoice: -1 } }, 0, everywhere).id, "standoff");
  assert.notEqual(talk.pick(plain(), 300, everywhere)?.id, "standoff", "there is nothing to choose any more");
});

test("the switch turns it off, and on again from the beginning", () => {
  const steps = createSteps(memory());
  assert.ok(steps.on());
  steps.pick(plain(), 0, everywhere); steps.close(0);
  steps.set(false);
  assert.ok(!steps.on() && steps.pick(plain(), 1e5, everywhere) === null);
  steps.set(true);
  assert.equal(steps.pick(plain(), 2e5, everywhere).id, "walk");
});

test("each thing has its moment", () => {
  const moment = {
    down: plain({}, { state: 2 }), custody: { ...plain({}, { state: 3 }), holdingSites: [] }, standoff: plain({ standoff: { myChoice: -1 } }),
    weapon: plain({}, { drawn: 3 }), burned: plain({}, { detection: 2 }), noticed: plain({}, { detection: 1 }), compound: plain({}, { insideAreaId: 2 }), lockdown: plain({ districts: [{ id: 0, coreX: 10, coreY: 10, heatBand: 2 }] }),
    shop: plain({ inside: { kind: 1 } }, { state: 4, insideBuildingId: 3 }), evac: plain({ hq: { cellX: 10, cellY: 10, cacheResources: 9, evacActive: 1 } }),
    tent: plain({ rivalHqs: [{ cellX: 12, cellY: 10 }] }), patrol: plain({ patrols: [{ id: 1, x: 13, y: 10 }] }), walk: plain(),
    job: plain({ active: [{ id: 1, stage: 1 }] }), home: plain({ hq: { cellX: 10, cellY: 10, cacheResources: 9, evacActive: 0 } }), board: plain(),
    guests: plain({ areas: [{ id: 2, guests: [{ id: 0 }] }] }, { insideAreaId: 2 }),
  };
  assert.deepEqual(Object.keys(moment).sort(), STEPS.map((s) => s.id).sort());
  for (const step of STEPS) assert.ok(step.when(moment[step.id]), step.id);
  const tent = STEPS.find((s) => s.id === "tent"), bought = plain({ rivalHqs: [{ cellX: 40, cellY: 40 }] });
  assert.ok(!tent.when(bought), "an address he has bought is not a tent he stands before");
  assert.equal(captureSituation(moment.custody) !== null, true);
  const guests = STEPS.find((s) => s.id === "guests");
  assert.ok(!guests.when(plain({ areas: [{ id: 2, guests: [] }] }, { insideAreaId: 2 })), "nobody is there");
  assert.ok(!guests.when(plain({ areas: [{ id: 2, guests: [{ id: 0 }] }] })), "he stands in the street");
  const first = createSteps(memory());
  assert.equal(first.pick(moment.guests, 0, everywhere).id, "compound", "what to do in there comes first");
  first.close(0);
  assert.equal(first.pick(moment.guests, 5000, everywhere).id, "guests");
});

test("the advice is short, says what to do, and is as short in Norwegian", () => {
  for (const { id } of STEPS) {
    both(`step.${id}`); both(`step.${id}.name`);
    const [en, no] = [EN, NO].map((texts) => texts[`step.${id}`].length);
    assert.ok(en <= 125 && no <= 125, `${id}: ${en}, ${no}`);
    assert.ok(no / en < 1.25 && en / no < 1.25, `${id}: ${en}, ${no}`);
  }
  // What it tells him to press is on the page in those words.
  const buttons = { sneak: "hud.stance.sneak", city: "city.title", board: "city.tab.board", evac: "evac.raise", withdraw: "standoff.withdraw", negotiate: "standoff.negotiate", engage: "standoff.engage", bail: "captured.bail", another: "captured.redrop", burned: "hud.detection.burned", locked: "hud.heat.lockdown", accept: "board.accept" };
  const names = { patrol: ["sneak"], board: ["city", "board", "accept"], home: ["evac"], standoff: ["withdraw", "negotiate", "engage"], custody: ["bail", "another"], noticed: ["burned"], burned: ["burned"], lockdown: ["burned", "locked"] };
  for (const [id, said] of Object.entries(names)) for (const b of said) for (const texts of [EN, NO]) {
    assert.ok(texts[`step.${id}`].includes(texts[buttons[b]]), `${id} does not say ${texts[buttons[b]]}`);
  }
});

// ── Inside ─────────────────────────────────────────────────────────────────

test("SCENE: with the goods he came for in his hands the ring at the objective is gone, whatever is in the room by then; who is there to watch keeps it", async () => {
  const { s } = street(), area = areaFor(s, s.sites[0].id, RULES.areas), stage = await openScene({ tiles: s.map.cells, size: s.size });
  Object.assign(s.agents[0], { insideAreaId: area.id, areaCol: 11, areaRow: 14 });
  const { objective } = json("client/assets/metadata/style_tokens.json").marks;
  const rings = () => { let n = 0; stage.scene.traverseVisible((o) => { if (o.isMesh && o.material.color?.getHexString().toUpperCase() === objective.slice(1).toUpperCase()) n++; }); return n; };
  const draw = (carryKind, kind = 2) => { s.agents[0].carryKind = carryKind; for (let i = 0; i < 3; i++) stage.draw({ ...viewOf(s), active: [{ id: 1, kind, stage: 2, siteId: area.siteId }] }); return rings(); };
  assert.ok(draw(0) > 0, "nothing shows him where to go");
  assert.equal(area.assetTaken, 0);
  assert.equal(draw(CARRY_AREA_ASSET), 0, "it still sends him to the empty place");
  assert.ok(draw(CARRY_AREA_ASSET, 1) > 0, "the goods took the ring from a job that is done in it");
});
