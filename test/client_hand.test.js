// test/client_hand.test.js — the weapon in the hand, client half (WH-1).
//
// The views and refusals come from the real engine wherever one is needed: a
// hand-written view would let this file agree with itself while the game does
// something else. The real socket and real clicks are `npm run ui`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  insidePicture, handSlots, aimMarks, aimLabelKey, targetUnder, fireCommand, hostileStep, WARN_MS, secondsOf, shotWord, rejectionKey,
} from "../client/js/hand.js";
import { standingRows, cityPanel, toastsFor, journalLine } from "../client/js/models.js";
import { setHeld } from "../client/js/asset_factory.js";
import { apply } from "../engine/reducer.js";
import { buildView } from "../engine/view.js";
import { itemCatalog, reachRefusal } from "../engine/combat.js";
import { validate, CMD_DRAW, CMD_HOLSTER, CMD_USE_ITEM, CMD_ADVANCE_TICK } from "../engine/commands.js";
import { RULES, makeWorld, placeAgent } from "./helpers.js";
import { json, openScene, operative, streetView, at } from "./feel_scene.js";

const root = new URL("../", import.meta.url);
const EN = json("client/i18n/en.json"), NO = json("client/i18n/no.json");
const items = itemCatalog(RULES.combat);
const both = (key) => { assert.ok(EN[key], `en has no ${key}`); assert.ok(NO[key], `no has no ${key}`); };

// Two agents in one street, `gap` cells apart, with nothing between them.
function street(gap = 2) {
  const state = makeWorld();
  const { size } = state, cells = state.map.cells;
  for (let y = 4; y < size - 4; y++) {
    for (let x = 4; x < size - 10; x++) {
      if (![0, 1, 2, 3, 4, 5].every((d) => cells[y * size + x + d] === 1)) continue;
      state.patrols = [];
      placeAgent(state, { cellX: x, cellY: y });
      placeAgent(state, { agentId: 1, firmId: 1, cellX: x + gap, cellY: y });
      return state;
    }
  }
  throw new Error("no straight street");
}
const viewOf = (state) => buildView(state, 0, RULES.detection);
const tick = (state, n) => { for (let i = 0; i < n; i++) state = apply(state, { type: CMD_ADVANCE_TICK }); return state; };

test("a button for each item held in the hand, and it follows the engine", () => {
  let state = street();
  const rows = () => handSlots(viewOf(state), items);
  assert.deepEqual(rows().map((r) => r.nameKey), ["item.disruptor", "item.sidearm"], "the suppressor is not drawn");
  assert.ok(rows().every((r) => !r.drawn && r.stateKey === "hand.holstered" && r.busy === 0));

  const press = (slot) => {
    const { command } = rows().find((r) => r.slot === slot);
    assert.ok(validate(command), JSON.stringify(command));
    state = apply(state, command);
    assert.ok(!state.events.some((e) => e.type === "rejected"), JSON.stringify(state.events));
  };
  press(2);
  let sidearm = rows().find((r) => r.slot === 2);
  assert.ok(sidearm.drawn && sidearm.stateKey === "hand.busy" && sidearm.seconds === "0.2" && sidearm.busy > 0);
  state = tick(state, 2);
  sidearm = rows().find((r) => r.slot === 2);
  assert.equal(sidearm.stateKey, "hand.ready");
  assert.equal(sidearm.command.type, CMD_HOLSTER, "pressing the drawn one puts it away");
  assert.equal(rows().find((r) => r.slot === 1).command.type, CMD_DRAW, "pressing the other one swaps");
  press(2);
  assert.ok(rows().every((r) => !r.drawn));
});

test("no buttons where the engine refuses every item", () => {
  const view = streetView(8, { agents: [operative(3, 3, { drawn: 0, itemReadyIn: 0 })] });
  assert.equal(handSlots(view, items).length, 2);
  for (const inside of [{ insideAreaId: 0 }, { insideBuildingId: 4 }, { state: 2 }]) {
    assert.deepEqual(handSlots({ ...view, agents: [{ ...view.agents[0], ...inside }] }, items), [], JSON.stringify(inside));
  }
  assert.deepEqual(handSlots(null, items), []);
  assert.deepEqual(handSlots(view, null), [], "before the welcome there is no catalogue");
});

test("the marks are the engine's own aim, and a tap on one is the shot it promised", () => {
  let state = tick(apply(street(), { type: CMD_DRAW, agentId: 0, slot: 2 }), 2);
  const view = viewOf(state), marks = aimMarks(view);
  assert.equal(marks.length, 1);
  assert.equal(marks[0].blocked, null);
  assert.equal(aimLabelKey(marks[0]), "aim.fire");
  const command = fireCommand(view, marks[0]);
  assert.ok(validate(command));
  state = apply(state, command);
  const shot = state.events.find((e) => e.type === "shotFired");
  assert.ok(shot && shot.hit === 1 && shot.targetAgentId === 1, JSON.stringify(state.events));
  assert.equal(shotWord(shot, viewOf(state)).key, "shot.hit");
  assert.equal(fireCommand(viewOf(street()), marks[0]), null, "nothing in the hand, nothing to send");
});

test("somebody who cannot be hit is marked with the reason, near by only, after those who can", () => {
  const aim = [
    { kind: "agent", id: 1, cellX: 14, cellY: 10, blocked: "out_of_range" },
    { kind: "agent", id: 2, cellX: 11, cellY: 10, blocked: "target_protected" },
    { kind: "agent", id: 3, cellX: 12, cellY: 10, blocked: null },
    { kind: "agent", id: 4, cellX: 19, cellY: 10, blocked: "out_of_range" },
  ];
  const view = (drawn) => streetView(32, { agents: [operative(10, 10, { drawn, aim })] });
  assert.deepEqual(aimMarks(view(3)).map((m) => m.id), [3, 2, 1]);
  assert.deepEqual(aimMarks(view(0)), [], "a holstered weapon points at nobody");
});

test("every reason the engine can give for a blocked line has a word, and so has an unknown one", () => {
  const source = readFileSync(new URL("engine/combat.js", root), "utf8");
  const body = source.slice(source.indexOf("export function reachRefusal"), source.indexOf("// WH-1. Drawing is visible"));
  const guard = readFileSync(new URL("engine/protection.js", root), "utf8");
  const reasons = [...(body + guard).matchAll(/"([a-z]+_[a-z_]+)"/g)].map((m) => m[1]);
  assert.ok(reasons.length >= 4 && typeof reachRefusal === "function", reasons.join());
  for (const blocked of new Set(reasons)) {
    const key = aimLabelKey({ kind: "agent", blocked });
    assert.equal(key, `aim.${blocked}`, "no word of its own");
    both(key);
  }
  both(aimLabelKey({ kind: "agent", blocked: "something_new" }));
  both(aimLabelKey({ kind: "patrol", blocked: null }));
});

test("a tap takes the nearest marked target within a thumb's reach, or none", () => {
  const points = [{ id: 1, sx: 100, sy: 100 }, { id: 2, sx: 118, sy: 100 }];
  assert.equal(targetUnder(points, 112, 101).id, 2);
  assert.equal(targetUnder(points, 100, 160), null, "a tap beside him is a walk");
  assert.equal(targetUnder([], 0, 0), null);
});

test("a target past the edge of the picture keeps a mark that can be tapped", () => {
  for (const [w, h] of [[1280, 720], [360, 640]]) {
    for (const far of [{ sx: -400, sy: 2000 }, { sx: 9000, sy: -30 }]) {
      const p = insidePicture(far, w, h);
      assert.ok(p.sx >= 24 && p.sx <= w - 24 && p.sy >= 24 && p.sy <= h - 24, JSON.stringify(p));
      assert.equal(targetUnder([{ id: 1, ...p }], p.sx, p.sy).id, 1);
    }
    // Two columns of buttons, as on a phone: no mark may end under one.
    const column = (left, right) => [0, 1, 2, 3].map((i) => ({ left, right, top: 10 + i * 50, bottom: 54 + i * 50 }));
    const buttons = [...column(10, 210), ...column(w - 110, w - 10)];
    for (let sx = -50; sx < w + 50; sx += 23) {
      for (let sy = -50; sy < h + 50; sy += 23) {
        const p = insidePicture({ sx, sy }, w, h, buttons);
        assert.ok(!buttons.some((b) => p.sx > b.left && p.sx < b.right && p.sy > b.top && p.sy < b.bottom), JSON.stringify({ sx, sy, p, w }));
      }
    }
    assert.deepEqual(insidePicture({ sx: 150, sy: 200 }, w, h), { sx: 150, sy: 200 }, "inside, nothing moves");
  }
});

test("the first hostile act under protection asks, the second one goes", () => {
  let step = hostileStep(null, "draw2", 300, 1000);
  assert.equal(step.go, false);
  assert.equal(hostileStep(step.armed, "engage", 300, 1500).go, false, "a yes to one act is not a yes to another");
  assert.equal(hostileStep(step.armed, "draw2", 300, 1000 + WARN_MS).go, false, "nor a yes for ever");
  assert.equal(hostileStep(step.armed, "draw2", 300, 1500).go, true);
  assert.equal(hostileStep(null, "draw2", 0, 1000).go, true, "nothing to lose, nothing to ask");
  assert.equal(secondsOf(421), 43);
  for (const key of ["hand.warn", "hand.warnFire", "hand.warnEngage", "hand.protected"]) {
    both(key);
    for (const text of [EN[key], NO[key]]) assert.match(text, /\{0\}/, `${key} does not say how long`);
  }
});

test("a shot says what it did to those it concerns, and to nobody else", () => {
  const view = { agents: [{ id: 0 }] };
  const shot = (more) => shotWord({ type: "shotFired", agentId: 0, targetAgentId: -1, hit: 0, ...more }, view)?.key;
  assert.equal(shot({}), "shot.miss");
  assert.equal(shot({ hit: 1, targetAgentId: 7 }), "shot.hit");
  assert.equal(shot({ hit: 1 }), "shot.stunned");
  assert.equal(shot({ agentId: 7, targetAgentId: 0 }), "shot.missedYou");
  assert.equal(shot({ agentId: 7, targetAgentId: 8, hit: 1 }), undefined);
  assert.deepEqual(shotWord({ type: "agentHurt", agentId: 0, condition: 75 }, view).args, [75]);
  assert.equal(shotWord({ type: "agentHurt", agentId: 9, condition: 75 }, view), null, "a rival's condition is his own");
  for (const word of ["hit", "miss", "stunned", "missedYou", "hurt"]) both(`shot.${word}`);
});

// ── Text ───────────────────────────────────────────────────────────────────

// Every reason in the engine and the server, read from their code. Not shown to
// anybody who uses this client, and why.
const NEVER_SHOWN = {
  no_such_agent: "names an agent that does not exist", no_such_contract: "names a contract that does not exist",
  no_such_firm: "no such seat", no_such_item: "a slot no button has", no_such_option: "an option no button has",
  no_such_standoff: "the panel is gone by then", no_ruleset: "a server without data", no_content: "a server without data",
  invalid_command: "malformed", not_implemented: "no control", unknown_effect: "bad data", unknown_item: "a slot no button has",
  world_not_empty: "server start", not_a_cover_shop: "the button is not shown", not_a_dialogue: "the button is not shown",
  not_a_shop: "the button is not shown", use_buy_cover: "the button is not shown", unknown_frame: "malformed",
  bad_frame: "malformed", bad_json: "malformed", server_only: "malformed", not_active: "engine internal",
};
function reasons() {
  const out = new Set();
  for (const dir of ["engine", "server"]) {
    for (const file of readdirSync(new URL(dir, root)).filter((f) => f.endsWith(".js"))) {
      const code = readFileSync(new URL(`${dir}/${file}`, root), "utf8").replace(/^\s*\/\/.*$/gm, "");
      for (const pattern of [/\breject\([^;]*?"([a-z]+_[a-z_]+)"/g, /\breturn "([a-z]+_[a-z_]+|unlandable)"/g,
        /\breturn [^;"]*\? null : "([a-z]+_[a-z_]+)"/g, /\breturn [^;"]*\? "([a-z]+_[a-z_]+)"/g, /\berror: "([a-z]+_[a-z_]+)"/g,
        /\b(?:ok: false|type: "error"), reason: "([a-z]+_[a-z_]+)"/g]) {
        for (const m of code.matchAll(pattern)) out.add(m[1]);
      }
    }
  }
  return out;
}

test("every refusal a player can get is a sentence in both languages", () => {
  const found = reasons();
  assert.ok(found.size > 70, `the scan found only ${found.size}`);
  for (const must of ["weapon_drawn", "weapon_holstered", "other_item_drawn", "item_not_ready", "out_of_range", "no_line_of_fire",
    "not_drawable", "agent_inside_area", "agent_not_active", "street_attacks_off", "target_protected"]) {
    assert.ok(found.has(must), `the scan misses ${must}`);
    assert.ok(!(must in NEVER_SHOWN));
  }
  for (const reason of found) if (!(reason in NEVER_SHOWN)) both(`reject.${reason}`);
  for (const [key, text] of Object.entries(EN)) {
    if (!key.startsWith("reject.")) continue;
    assert.ok(!text.includes("_"), `${key} shows the engine's word`);
    assert.ok(key === "reject.other" || found.has(key.slice(7)), `${key} is a line nobody can get`);
  }
});

test("a reason without a line gets the general one, never the raw word", () => {
  const known = (key) => key in EN;
  assert.equal(rejectionKey("target_protected", known), "reject.target_protected");
  assert.equal(rejectionKey("brand_new_reason", known), "reject.other");
  both("reject.other");
  const main = readFileSync(new URL("client/js/main.js", root), "utf8");
  assert.ok(!/addToast\([^)]*e\.reason[^)]*,/.test(main.replaceAll("t(rejectionKey(e.reason, known))", "text")), "a raw reason reaches the screen");
});

test("every item has a name, and every line of the hand exists in both languages", () => {
  for (const { key } of items) both(`item.${key}`);
  for (const key of ["holstered", "ready", "busy", "withdrawing"]) both(`hand.${key}`);
  for (const reason of ["withdrawn", "left", "shot"]) both(toastsFor([{ type: "standoffEnded", reason }])[0].key);
  for (const type of ["protectionEnded", "standoffBetrayed", "pactAgreed"]) both(toastsFor([{ type }])[0].key);
  both(journalLine({ type: "protectionEnded" }).key);
});

test("the splash and City Info say whether this world allows street attacks", () => {
  const standing = { season: 1, day: 0, days: 28, tierLow: 0, tierHigh: 0 };
  const splash = (more) => standingRows({ ...standing, ...more }).find(([k]) => k === "splash.street");
  const panel = (more) => cityPanel(null, { standing: { ...standing, ...more } }).find(([k]) => k === "city.city.street")[1];
  assert.equal(splash({ streetAttacks: 1 })[1], "street.on");
  assert.equal(splash({ streetAttacks: 0 })[1], "street.off");
  assert.equal(splash({}), undefined, "an older server is not a no");
  assert.deepEqual([panel({ streetAttacks: 1 }), panel({ streetAttacks: 0 }), panel({})], ["street.on", "street.off", "—"]);
  for (const key of ["splash.street", "city.city.street", "street.on", "street.off"]) both(key);
});

// ── In the real scene ──────────────────────────────────────────────────────

const SIZE = 16;
const plaza = () => new Array(SIZE * SIZE).fill(3);
const rival = (more) => ({ id: 5, x: at(8), y: at(6), facing: 0, state: 1, detection: 0, drawn: 0, protected: 0, ...more });
const aimAt = (blocked) => [{ kind: "agent", id: 5, cellX: 8, cellY: 6, blocked }];
const held = (figure) => {
  const out = [];
  figure.traverseVisible((o) => { if (/^held\d$/.test(o.name)) out.push(o.name); });
  return out;
};

test("SCENE: a weapon is seen in the hand of whoever has drawn it, yours and theirs", async () => {
  const stage = await openScene({ tiles: plaza(), size: SIZE });
  const show = (mine, theirs) => {
    stage.draw(streetView(SIZE, { agents: [operative(6, 6, { drawn: mine, aim: [] })], rivals: [rival({ drawn: theirs })] }));
    return [held(stage.people("agent")[0]), held(stage.people("rival")[0])];
  };
  assert.deepEqual(show(0, 0), [[], []]);
  assert.deepEqual(show(3, 2), [["held3"], ["held2"]]);
});

test("SCENE: a clear line is whole and white, a blocked one is broken and grey", async () => {
  const tokens = json("client/assets/metadata/style_tokens.json");
  const stage = await openScene({ tiles: plaza(), size: SIZE });
  const linesFor = (blocked, drawn = 3) => {
    stage.draw(streetView(SIZE, { agents: [operative(6, 6, { drawn, aim: aimAt(blocked) })], rivals: [rival()] }));
    const out = [];
    stage.scene.traverseVisible((o) => { if (o.isMesh && o.renderOrder === 6) out.push([!!o.material.alphaMap, `#${o.material.color.getHexString().toUpperCase()}`]); });
    return out;
  };
  assert.deepEqual(linesFor(null), [[false, tokens.marks.aimClear]]);
  assert.deepEqual(linesFor("no_line_of_fire"), [[true, tokens.marks.aimBlocked]]);
  assert.deepEqual(linesFor(null, 0), [], "holstered, and still aiming");
  const { aims } = stage.client.overlay();
  assert.deepEqual(aims, [], "nothing to tap when nothing is aimed");
  linesFor(null);
  const [mark] = stage.client.overlay().aims;
  assert.ok(mark.sx > 0 && mark.sx < 640 && mark.sy > 0 && mark.sy < 360, JSON.stringify(mark));
});

test("SCENE: a shot is seen for its moment, lights the street, and is gone", async () => {
  const stage = await openScene({ tiles: plaza(), size: SIZE });
  const view = streetView(SIZE, { agents: [operative(6, 6, { drawn: 0, aim: [] })], rivals: [rival()] });
  for (let i = 0; i < 30; i++) stage.draw(view);
  const count = () => {
    let meshes = 0, light = 0;
    stage.scene.traverseVisible((o) => { if (o.isMesh && o.renderOrder === 6) meshes++; if (o.isPointLight) light += o.intensity; });
    return { meshes, light };
  };
  assert.deepEqual(count(), { meshes: 0, light: 0 });
  const event = { type: "shotFired", agentId: 0, slot: 2, fromX: at(6), fromY: at(6), cellX: 8, cellY: 6, hit: 1, targetAgentId: 5 };
  stage.client.shot(event, view);
  stage.client.word(shotWord(event, view), event);
  stage.draw(view, 0.02);
  assert.equal(count().meshes, 3, "line, flash and spark");
  assert.ok(count().light > 0);
  assert.equal(stage.client.overlay().words[0].key, "shot.hit");
  stage.draw(view, 0.15);
  assert.ok(stage.people("rival")[0].rotation.x < -0.1, "whoever is hit leans back");
  assert.equal(count().meshes, 1, "only the spark is left");
  for (let i = 0; i < 10; i++) stage.draw(view, 0.2);
  assert.deepEqual(count(), { meshes: 0, light: 0 });
  assert.equal(stage.client.overlay().words.length, 0);
});

test("SCENE: under reduced motion a shot has no flash and nobody jerks", async () => {
  globalThis.matchMedia = () => ({ matches: true });
  try {
    const stage = await openScene({ tiles: plaza(), size: SIZE });
    const view = streetView(SIZE, { agents: [operative(6, 6, { drawn: 0, aim: [] })], rivals: [rival()] });
    stage.draw(view);
    stage.client.shot({ agentId: 0, fromX: at(6), fromY: at(6), cellX: 8, cellY: 6, hit: 1, targetAgentId: 5 }, view);
    stage.draw(view, 0.05);
    let light = 0;
    stage.scene.traverseVisible((o) => { if (o.isPointLight) light += o.intensity; });
    assert.equal(light, 0);
    stage.draw(view, 0.1);
    assert.equal(stage.people("rival")[0].rotation.x, 0);
  } finally { delete globalThis.matchMedia; }
});

test("SCENE: only a protected rival wears the mark, and nobody else is told apart", async () => {
  const tokens = json("client/assets/metadata/style_tokens.json");
  const stage = await openScene({ tiles: plaza(), size: SIZE });
  const rings = (own, theirs) => {
    stage.draw(streetView(SIZE, { agents: [operative(6, 6, { protectedTicks: own })], rivals: [rival({ protected: theirs })] }));
    let n = 0;
    stage.scene.traverseVisible((o) => { if (o.userData.role === "hud" && `#${o.material.color.getHexString().toUpperCase()}` === tokens.marks.protected) n++; });
    return n;
  };
  assert.deepEqual([rings(0, 0), rings(0, 1), rings(300, 0), rings(300, 1)], [0, 1, 1, 2]);
});

test("SCENE: whoever has been put out lies down", async () => {
  const stage = await openScene({ tiles: plaza(), size: SIZE });
  stage.draw(streetView(SIZE, {
    agents: [operative(6, 6)], rivals: [rival({ state: 2 })], patrols: [{ id: 1, x: 9, y: 9, alerted: 0, disabled: 1 }],
  }));
  for (const role of ["rival", "guardDown"]) assert.ok(stage.people(role)[0].rotation.x < -1.5, `${role} is still standing`);
});

test("a figure without a raised arm is left alone", () => {
  setHeld({ getObjectByName: () => undefined }, 3);
});
