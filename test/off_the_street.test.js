// test/off_the_street.test.js — whoever is in a compound is off the street like somebody in a building, and whoever is in custody is in no compound (S04, S17; GI-1).

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { CMD_ADVANCE_TICK, CMD_ENTER_AREA, CMD_EXIT_AREA, CMD_MOVE, CMD_PAY_BAIL } from "../engine/commands.js";
import { captureAgent, downAgent } from "../engine/combat.js";
import { createHq } from "../engine/hq.js";
import { buildView } from "../engine/view.js";
import { AGENT_ACTIVE, AGENT_HELD, DET_BURNED } from "../engine/state.js";
import { makeWorld, placeAgent, tickCollecting, RULES } from "./helpers.js";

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
