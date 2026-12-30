// test/page_cf13.test.js — a patrol at the door of whoever is to be bought out (CF-13, Q176).

import { test } from "node:test";
import assert from "node:assert/strict";
import { captureSituation, DOOR_CLEAR } from "../client/js/models.js";
import { buildView } from "../engine/view.js";
import { captureAgent } from "../engine/combat.js";
import { makeWorld, placeAgent } from "./helpers.js";
import { json, openScene, streetView } from "./feel_scene.js";

const held = (patrols, more = {}) => captureSituation({ agents: [{ id: 0, state: 3 }], bank: 100, bailCost: 20, hq: { cellX: 20, cellY: 20 }, patrols, ...more });
const at = (x, y, disabled = 0) => [{ id: 1, x, y, disabled }];

test("a patrol is at his door as near as an AI Firm would not pay for", () => {
  assert.equal(DOOR_CLEAR, json("data/hq.json").dropZoneMinClearRadius);
  assert.equal(held(at(20 + DOOR_CLEAR - 1, 20)).patrolAtDoor, true);
  assert.equal(held(at(17, 24)).patrolAtDoor, true);
  assert.equal(held(at(20 + DOOR_CLEAR, 20)).patrolAtDoor, false);
  assert.equal(held(at(16, 24)).patrolAtDoor, false, "eight cells round the corner");
  assert.equal(held(at(21, 20, 1)).patrolAtDoor, false, "one that lies stunned takes nobody");
  assert.equal(held([]).patrolAtDoor, false);
  assert.equal(held(at(20, 20), { hq: null }).patrolAtDoor, false);
  assert.equal(held(at(21, 20)).canBail, true, "he may pay all the same");
});

test("with everybody in custody the engine still sends whoever is that near the HQ", () => {
  const state = makeWorld(), man = placeAgent(state, { cellX: 40, cellY: 40 }), [patrol] = state.patrols;
  state.hqs.push({ ...(state.hqs[0] ?? {}), id: 0, firmId: man.firmId, cellX: 20, cellY: 20 });
  man.state = 2;
  captureAgent(state, man, 1, state.rules.detection, state.rules.agents);
  for (const [dx, dy] of [[7, 0], [0, -7], [-3, 4]]) {
    Object.assign(patrol, { x: 20 + dx, y: 20 + dy, stunnedUntil: 0 });
    assert.equal(captureSituation(buildView(state, man.firmId, state.rules.detection)).patrolAtDoor, true, `${dx},${dy}`);
  }
});

test("the radar says of every patrol where it looks, called out or not, and of one that lies there nothing", async () => {
  await openScene({ tiles: new Uint8Array(16 * 16).fill(1), size: 16 });      // loads the marks
  const { createMinimap } = await import("../client/js/minimap.js");
  const drawn = [], ctx = new Proxy({}, { get: (o, k) => o[k] ?? (k === "beginPath" ? () => drawn.push([]) : k === "lineTo" ? (x, y) => drawn.at(-1).push([x, y]) : k === "fill" ? () => { drawn.at(-1).colour = o.fillStyle; } : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const radar = createMinimap({ getContext: () => ctx, clientWidth: 160, width: 160, height: 160 });
  const { marks } = json("client/assets/metadata/style_tokens.json");
  const shape = (more) => {
    drawn.length = 0;
    radar.draw(streetView(16, { tick: 3, patrols: [{ id: 1, x: 5, y: 8, offX: 0, offY: 0, facing: 0, alerted: 0, disabled: 0, ...more }] }));
    const [points, ...rest] = drawn.filter((p) => p.length > 2);
    assert.equal(rest.length, 0);
    return { colour: points.colour, points: points.map(([x, y]) => [x - 50, y - 80]) };
  };
  for (const [facing, dx, dy] of [[0, 1, 0], [2, 0, -1], [4, -1, 0], [6, 0, 1]]) {
    const { colour, points } = shape({ facing, alerted: 1 }), tip = points.reduce((a, b) => (Math.hypot(...b) > Math.hypot(...a) ? b : a)), far = Math.hypot(...tip);
    assert.equal(colour, marks.patrolAlert);
    assert.ok(points.length === 3 && Math.abs(tip[0] / far - dx) < 0.01 && Math.abs(tip[1] / far - dy) < 0.01, `${facing}: ${points}`);
    for (const alerted of [0, 1]) {
      const out = shape({ facing, alerted, disabled: 1 }), [wide, high] = [0, 1].map((i) => Math.max(...out.points.map((p) => p[i])) - Math.min(...out.points.map((p) => p[i])));
      assert.equal(out.colour, marks.patrolDown);
      assert.ok(out.points.length === 4 && wide > 3 * high, "it lies flat, whichever way it looked");
    }
  }
});
