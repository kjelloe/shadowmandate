// test/page_era14.test.js — what the page makes of era 14 (S12): hands on a man, a mark for each of
// two, the shop's upgrades, what is owed, and who is played. Views are the engine's own.

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { buildView } from "../engine/view.js";
import { stepSpeed } from "../engine/agents.js";
import { offerRecoveries } from "../engine/hq.js";
import { AGENT_DOWNED, AGENT_HELD } from "../engine/state.js";
import { CMD_CAPTURE, CMD_RESCUE } from "../engine/commands.js";
import { ITEM_SIDEARM } from "../engine/combat.js";
import { activeRows, boardRows, handsLine, journalLine, kitPanel, overlayRows, ownAgent, toastsFor } from "../client/js/models.js";
import { aimMarks, apart, fireCommand, suppressorUse } from "../client/js/hand.js";
import { secondsFor } from "../client/js/places.js";
import { json } from "./feel_scene.js";
import { makeWorld, placeAgent, runTicks, RULES } from "./helpers.js";

const EN = json("client/i18n/en.json"), NO = json("client/i18n/no.json");
const both = (key) => assert.ok(EN[key] && NO[key], key);
const viewOf = (s, firmId = 0) => JSON.parse(JSON.stringify(buildView(s, firmId, RULES.detection)));

// 0 of Firm 0, and beside him, on one cell, 1 and 2 of two other Firms.
function street() {
  const s = makeWorld(), n = s.size;
  s.patrols = []; s.cameras = []; s.civilians = [];
  const i = s.reachable.findIndex((ok, k) => ok && k % n > 8 && k % n < n - 8 && k > 8 * n && [1, 2, 3].every((d) => s.reachable[k + d]));
  const x = i % n, y = (i / n) | 0;
  placeAgent(s, { agentId: 0, firmId: 0, cellX: x, cellY: y });
  for (const id of [1, 2]) placeAgent(s, { agentId: id, firmId: id, cellX: x + 1, cellY: y });
  return s;
}

test("Q77: the banner says how far he is, and to whoever's man it is that he is being taken", () => {
  const s = street();
  s.agents[1].state = AGENT_DOWNED;
  assert.equal(handsLine(viewOf(s)), null);
  const t = runTicks(apply(s, { type: CMD_CAPTURE, agentId: 0, targetAgentId: 1 }), apply, 10);
  assert.deepEqual(handsLine(viewOf(t)), { key: "hands.capture", progress: 0.4, bad: false });
  assert.deepEqual(handsLine(viewOf(t, 1)), { key: "hands.taken", progress: 0.4, bad: true });
  assert.equal(handsLine(viewOf(t, 2)), null, "somebody who looks on");
  s.agents[2].firmId = 1;
  const helped = runTicks(apply(s, { type: CMD_RESCUE, agentId: 2, targetAgentId: 1 }), apply, 15);
  assert.deepEqual(handsLine(viewOf(helped, 1)), { key: "hands.rescue", progress: 0.5, bad: false }, "one of his own is no alarm");
  for (const key of ["hands.capture", "hands.rescue", "hands.taken"]) both(key);
});

test("Q77: why it broke off is said once, to each side in its own words", () => {
  const stop = (reason, act = "capture") => ({ type: "handsStopped", agentId: 0, targetAgentId: 1, act, reason });
  const said = (e, own) => toastsFor([e], 0, new Set(own)).map((x) => x.key);
  for (const reason of ["hit", "step", "gone"]) { assert.deepEqual(said(stop(reason), [0]), [`toast.letGo.${reason}`]); both(`toast.letGo.${reason}`); }
  assert.deepEqual(said(stop("let_go"), [0]), [], "his own order");
  assert.deepEqual(said(stop("down"), [0]), [], "that he is down is said already");
  assert.deepEqual(said(stop("hit"), [1]), ["toast.letGoOfYours"]);
  assert.deepEqual(said(stop("hit", "rescue"), [0, 1]), ["toast.letGo.hit"]);
  assert.deepEqual(said({ ...stop(""), type: "handsStarted" }, [1]), ["toast.beingTaken"]);
  assert.deepEqual(said({ ...stop("", "rescue"), type: "handsStarted" }, [0, 1]), []);
  for (const key of ["toast.letGoOfYours", "toast.beingTaken"]) both(key);
});

test("Q85, Q107: who drew on whom, and who broke the pact, is said to each side for what it is", () => {
  const betrayed = { type: "standoffBetrayed", byFirmId: 0, againstFirmId: 1 }, broken = { type: "pactBroken", firmA: 0, firmB: 1, byFirmId: 0, reputationCost: 8 };
  const keys = (e) => [0, 1].map((firmId) => toastsFor([e], firmId)[0].key);
  assert.deepEqual(keys(betrayed), ["toast.standoffCaught", "toast.standoffBetrayed"]);
  assert.deepEqual(keys(broken), ["toast.pactBrokenByYou", "toast.pactBroken"]);
  assert.deepEqual(toastsFor([broken], 0)[0].args, [8]);
  const journal = [0, 1].map((firmId) => journalLine(broken, firmId).key);
  assert.deepEqual(journal, ["journal.pactBrokenByYou", "journal.pactBroken"]);
  for (const key of [...keys(betrayed), ...keys(broken), ...journal, "toast.standoffCombat"]) both(key);
});

test("Q134: two on one cell have a mark each, apart, and each mark hits its own", () => {
  const s = street();
  s.agents[0].drawn = ITEM_SIDEARM + 1;
  const view = viewOf(s), marks = apart(aimMarks(view).map((m) => ({ ...m, sx: 200, sy: 100 })));
  assert.equal(marks.length, 2);
  assert.ok(Math.abs(marks[0].sx - marks[1].sx) >= 48, "a thumb is 44 wide");
  for (const mark of marks) {
    const shot = apply(s, fireCommand(view, mark)), other = marks.find((m) => m !== mark);
    assert.ok(shot.agents[mark.id].condition < RULES.agents.conditionMax);
    assert.equal(shot.agents[other.id].condition, RULES.agents.conditionMax);
  }
  s.agents[0].drawn = 0;
  const quiet = suppressorUse(viewOf(s), [{ slot: 0, needsDrawn: 0, range: 1 }]);
  assert.equal(apply(s, quiet.command).agents[quiet.rivalId].state, AGENT_DOWNED);
});

test("Q64: the shop says what an upgrade does, and shows an owned one as owned; the kit has it", () => {
  const shop = RULES.payloads.shops.find((x) => x.id === "vendor"), rows = overlayRows(shop, false, ["carry"]);
  assert.deepEqual(rows.filter((r) => r.owned).map((r) => r.key), ["shop.cargoHarness"]);
  const upgrades = shop.catalog.filter((i) => i.effect.type === "upgrade");
  assert.deepEqual(rows.filter((r) => r.noteKey).map((r) => r.noteKey), upgrades.map((i) => `${i.key}.what`));
  for (const i of upgrades) both(`${i.key}.what`);
  both("shop.owned");
  const s = street();
  s.firms[0].upgrades = ["carry"];
  assert.ok(kitPanel(viewOf(s), { payloads: RULES.payloads }).some(([key]) => key === "shop.cargoHarness"));
  assert.ok(!kitPanel(viewOf(s, 1), { payloads: RULES.payloads }).some(([key]) => key === "shop.cargoHarness"));
});

test("Q109: a walking time with a load goes by the harness, as the engine does", () => {
  const { walk } = json("client/assets/metadata/style_tokens.json"), s = street();
  s.map = { ...s.map, cells: s.map.cells.map(() => 1) };
  for (const upgrades of [[], ["carry"]]) {
    s.firms[0].upgrades = upgrades;
    s.agents[0].carryKind = 1;
    const real = 20 / ((stepSpeed(s, RULES.agents, s.agents[0]) * 10) / 256), told = secondsFor(viewOf(s), 20, walk);
    assert.ok(Math.abs(told / real - 1) < 0.05, `${upgrades}: ${told} for ${real}`);
  }
});

test("Q159: a man who is owed stands on the board and among the running jobs as what he is", () => {
  const s = street(), pen = s.holdingSites[0];
  Object.assign(placeAgent(s, { agentId: 5, firmId: 0, cellX: pen.cellX, cellY: pen.cellY }), { state: AGENT_HELD, holdingSiteId: pen.id });
  pen.heldAgentIds.push(5);
  offerRecoveries(s, 0, RULES.contracts);
  assert.deepEqual(boardRows(viewOf(s)).map((r) => [r.kindKey, r.owed]), [["contract.recovery", true]]);
  const taken = apply(s, { type: 40, agentId: 0, contractId: s.contractPool.at(-1).id });
  assert.equal(activeRows(viewOf(taken))[0].kindKey, "contract.recovery");
  both("contract.recovery");
});

test("the page plays whom the engine names, and somebody on his feet when it names nobody", () => {
  const men = [{ id: 3, state: 1 }, { id: 8, state: 1 }];
  assert.equal(ownAgent({ leadId: 8, agents: men }).id, 8);
  assert.equal(ownAgent({ leadId: -1, agents: men }).id, 3);
});
