// test/standoff.test.js — M5 slice 5d: the standoff (S08, D22).
//
// Every cell of the resolution matrix, plus the counterplay that matters most:
// an UNSEEN agent is not part of the encounter at all.

import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "../engine/reducer.js";
import { hashState } from "../engine/snapshot.js";
import { CMD_ADVANCE_TICK, CMD_STANDOFF_CHOICE } from "../engine/commands.js";
import { AGENT_ACTIVE, AGENT_DOWNED, DET_UNSEEN, DET_NOTICED } from "../engine/state.js";
import {
  CHOICE_ENGAGE, CHOICE_WITHDRAW, CHOICE_NEGOTIATE, CHOICE_NONE,
  pactBetween, inStandoff, aiStandoffChoice, resolveStandoff,
} from "../engine/standoff.js";
import { makeWorld, placeAgent, quietCell, tickCollecting, runTicks, RULES, REFERENCE_SEEDS } from "./helpers.js";
import { isPassable } from "../engine/terrain.js";
import { cellToWorld, worldToCellFloor } from "../shared/fixedmath.js";

// Two rivals standing next to each other, both visible to one another.
function facingOff({ detection = DET_NOTICED } = {}) {
  const s = makeWorld();
  const spot = quietCell(s);
  const a = placeAgent(s, { agentId: 0, firmId: 0, cellX: spot.x, cellY: spot.y });
  const b = placeAgent(s, { agentId: 1, firmId: 1, cellX: spot.x + 1, cellY: spot.y });
  a.detection = detection;
  b.detection = detection;
  return s;
}

// A light copy: the sweeps below resolve thousands of standoffs, and a full
// world each time would make them minutes long.
function makeStandoffPair(world, a, b) {
  const at = (id, cell) => ({ ...world.agents[id], firmId: id, state: AGENT_ACTIVE,
    x: cellToWorld(cell.x), y: cellToWorld(cell.y), targetX: 0, targetY: 0 });
  return { ...world, events: [], agents: [at(0, a), at(1, b)] };
}

function startStandoff(s) {
  const stepped = apply(s, { type: CMD_ADVANCE_TICK });
  const standoff = stepped.standoffs[0];
  assert.ok(standoff, "no standoff was triggered between adjacent visible rivals");
  return { state: stepped, standoff };
}

test("adjacent rivals who can see each other trigger a standoff", () => {
  const { state, standoff } = startStandoff(facingOff());
  assert.equal(standoff.ticksLeft, RULES.standoff.timerTicks - 1);
  assert.ok(state.events.some((e) => e.type === "standoffStarted"));
});

test("THE COUNTERPLAY: an unseen agent is not part of the encounter", () => {
  // Staying invisible is how you decline the conversation. If this ever stops
  // being true, the stealth pillar stops paying off at the moment it matters.
  const s = facingOff({ detection: DET_UNSEEN });
  const stepped = apply(s, { type: CMD_ADVANCE_TICK });
  assert.equal(stepped.standoffs.length, 0,
    "an unseen agent was dragged into a standoff");
});

test("MATRIX engage/engage: it comes to a fight, weapons in both hands, and nobody is hurt by the answers (Q85)", () => {
  const { state, standoff } = startStandoff(facingOff());
  let s = state;
  const heatBefore = Math.max(...s.districts.map((d) => d.heat));
  s = apply(s, { type: CMD_STANDOFF_CHOICE, agentId: 0, standoffId: standoff.id, choice: CHOICE_ENGAGE });
  s = apply(s, { type: CMD_STANDOFF_CHOICE, agentId: 1, standoffId: standoff.id, choice: CHOICE_ENGAGE });
  const run = tickCollecting(s, apply, 3);
  assert.ok(run.saw("standoffCombat"), "mutual engage did not resolve to combat");
  for (const a of run.state.agents.slice(0, 2)) assert.deepEqual([a.condition, a.drawn], [RULES.agents.conditionMax, 3]);
  assert.equal(Math.max(...run.state.districts.map((d) => d.heat)), heatBefore, "what is loud is a shot");
});

test("MATRIX engage/withdraw: the withdrawer disengages and takes no damage", () => {
  const { state, standoff } = startStandoff(facingOff());
  let s = state;
  const bBefore = s.agents[1].condition;
  s = apply(s, { type: CMD_STANDOFF_CHOICE, agentId: 0, standoffId: standoff.id, choice: CHOICE_ENGAGE });
  s = apply(s, { type: CMD_STANDOFF_CHOICE, agentId: 1, standoffId: standoff.id, choice: CHOICE_WITHDRAW });
  const run = tickCollecting(s, apply, 3);
  assert.ok(run.saw("standoffWithdrawn"), "withdrawal did not resolve");
  assert.equal(run.state.agents[1].condition, bBefore, "a withdrawer was damaged");
});

test("MATRIX negotiate/negotiate: a pact forms and suppresses re-triggering", () => {
  const { state, standoff } = startStandoff(facingOff());
  let s = state;
  s = apply(s, { type: CMD_STANDOFF_CHOICE, agentId: 0, standoffId: standoff.id, choice: CHOICE_NEGOTIATE });
  s = apply(s, { type: CMD_STANDOFF_CHOICE, agentId: 1, standoffId: standoff.id, choice: CHOICE_NEGOTIATE });
  const run = tickCollecting(s, apply, 3);
  assert.ok(run.saw("pactAgreed"), "mutual negotiation produced no pact");
  const pact = pactBetween(run.state, 0, 1);
  assert.ok(pact, "no pact recorded");

  // Still adjacent and visible — but a pact means no new standoff.
  const after = tickCollecting(run.state, apply, 5);
  assert.equal(after.state.standoffs.length, 0,
    "a standoff re-triggered between Firms under a pact");
});

test("MATRIX engage/negotiate: the negotiator is betrayed and gets the first step away (Q85)", () => {
  const { state, standoff } = startStandoff(facingOff());
  let s = state;
  const bBefore = s.agents[1].condition;
  s = apply(s, { type: CMD_STANDOFF_CHOICE, agentId: 0, standoffId: standoff.id, choice: CHOICE_ENGAGE });
  s = apply(s, { type: CMD_STANDOFF_CHOICE, agentId: 1, standoffId: standoff.id, choice: CHOICE_NEGOTIATE });
  const run = tickCollecting(s, apply, 3);
  assert.ok(run.saw("standoffBetrayed"), "betrayal did not resolve as such");
  assert.equal(run.state.agents[1].condition, bBefore, "whether he is hit, a shot decides");
  assert.ok(run.state.agents[1].route.length > 0);
  assert.equal(run.state.agents[0].condition, RULES.agents.conditionMax,
    "a one-sided ambush should not hurt the ambusher");
});

test("no answer within the window counts as Withdraw", () => {
  // A player who freezes backs off; they do not accidentally start a fight.
  const { state } = startStandoff(facingOff());
  const run = tickCollecting(state, apply, RULES.standoff.timerTicks + 3);
  assert.ok(run.saw("standoffEnded") || run.saw("standoffWithdrawn"),
    "an unanswered standoff never resolved");
  assert.equal(run.state.agents[0].condition, RULES.agents.conditionMax,
    "silence resolved into damage");
});

test("a pact expires on schedule", () => {
  const { state, standoff } = startStandoff(facingOff());
  let s = state;
  s = apply(s, { type: CMD_STANDOFF_CHOICE, agentId: 0, standoffId: standoff.id, choice: CHOICE_NEGOTIATE });
  s = apply(s, { type: CMD_STANDOFF_CHOICE, agentId: 1, standoffId: standoff.id, choice: CHOICE_NEGOTIATE });
  s = tickCollecting(s, apply, 3).state;
  assert.ok(pactBetween(s, 0, 1), "precondition: pact exists");
  const run = tickCollecting(s, apply, RULES.standoff.pactTicks + 5);
  assert.ok(run.saw("pactExpired"), "the pact never expired");
  assert.equal(pactBetween(run.state, 0, 1), null);
});

test("a standoff ends if either party leaves the fight", () => {
  const { state, standoff } = startStandoff(facingOff());
  let s = state;
  s.agents[1].state = AGENT_DOWNED;
  const run = tickCollecting(s, apply, 3);
  assert.equal(run.state.standoffs.length, 0,
    "a standoff continued after one side went down");
});

test("D22: AI policies differ, and aggression still knows when to back off", () => {
  const s = facingOff();
  const stepped = apply(s, { type: CMD_ADVANCE_TICK });
  const standoff = stepped.standoffs[0];
  const [cautious, greedy, aggressive] = RULES.ai_firms.personalities;
  stepped.agents[1].x = stepped.agents[0].x;       // beyond a wall he could not hit him

  assert.equal(aiStandoffChoice(stepped, standoff, 0, cautious, RULES), CHOICE_WITHDRAW);
  assert.equal(aiStandoffChoice(stepped, standoff, 0, greedy, RULES), CHOICE_NEGOTIATE);
  assert.equal(aiStandoffChoice(stepped, standoff, 0, aggressive, RULES), CHOICE_ENGAGE);

  // A temperament is a disposition, not a death wish: badly hurt, it withdraws.
  const hurt = { ...stepped, agents: stepped.agents.map((a) => ({ ...a })) };
  hurt.agents[0].condition = 5;
  assert.equal(aiStandoffChoice(hurt, standoff, 0, aggressive, RULES), CHOICE_WITHDRAW,
    "an aggressive Firm charged in at 5% condition");
});

// Could he have got clear within the longest allowed walk without passing the
// rival? Written independently of the engine's own search.
function hasAnotherWay(w, agent, rival, avoid) {
  const n = w.size;
  let edge = [{ x: worldToCellFloor(agent.x), y: worldToCellFloor(agent.y) }];
  const seen = new Set([`${edge[0].x},${edge[0].y}`, `${rival.x},${rival.y}`]);
  for (let step = 0; step < 2 * RULES.standoff.disengageCells; step++) {
    const next = [];
    for (const c of edge) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = c.x + dx, y = c.y + dy;
      if (!w.reachable[y * n + x] || x < 0 || y < 0 || x >= n || seen.has(`${x},${y}`)) continue;
      if (avoid.every((o) => Math.abs(o.x - x) + Math.abs(o.y - y) > 1)) return true;
      seen.add(`${x},${y}`);
      next.push({ x, y });
    }
    edge = next;
  }
  return false;
}

// D75/Q79. Every walkable cell of two cities, times the five ways two agents can
// be in contact (same cell, and a rival on each side): the whole input space of
// the rule rather than a sample.
test("a withdrawal is a walk to a street cell out of contact, never a jump", () => {
  let tried = 0;
  const bad = { moved: 0, noRoute: 0, illegal: 0, contact: 0, brokenRoute: 0, detour: 0, pastRival: 0 };
  for (const seed of REFERENCE_SEEDS) {
    const w = makeWorld({ seed });
    const n = w.size;
    const open = (c) => isPassable(w.map.cells[c.y * n + c.x]);
    for (let y = 1; y < n - 1; y++) {
      for (let x = 1; x < n - 1; x++) {
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          // A sealed pocket has no way out to walk; nobody can walk in either.
          if (!w.reachable[y * n + x] || !w.reachable[(y + dy) * n + x + dx]) continue;
          const s = makeStandoffPair(w, { x, y }, { x: x + dx, y: y + dy });
          const before = s.agents.map((g) => [g.x, g.y]);
          resolveStandoff(s, { id: 0, agentA: 0, agentB: 1,
            choiceA: CHOICE_WITHDRAW, choiceB: CHOICE_WITHDRAW },
          RULES.standoff, RULES.detection, RULES.agents);
          tried += 1;
          if (s.agents.some((g, i) => g.x !== before[i][0] || g.y !== before[i][1])) bad.moved += 1;
          if (s.agents.some((g) => !g.route.length)) { bad.noRoute += 1; continue; }
          const [a, b] = s.agents.map((g) => g.route[g.route.length - 1]);
          if (s.agents.some((g) => !g.route.every(open))) bad.illegal += 1;
          if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) <= 1) bad.contact += 1;
          for (const g of s.agents) {
            // Past the rival only when cornered; a long way round never.
            const other = s.agents[1 - g.id];
            const rival = { x: worldToCellFloor(other.x), y: worldToCellFloor(other.y) };
            const past = g.route.some((c) => c.x === rival.x && c.y === rival.y);
            const avoid = g.id === 0 ? [rival] : [rival, a];
            if (past && (dx || dy) && hasAnotherWay(w, g, rival, avoid)) bad.pastRival += 1;
            if (g.route.length > 2 * RULES.standoff.disengageCells) bad.detour += 1;
            let at = { x: worldToCellFloor(g.x), y: worldToCellFloor(g.y) };
            for (const c of g.route) {
              if (Math.abs(c.x - at.x) + Math.abs(c.y - at.y) !== 1) bad.brokenRoute += 1;
              at = c;
            }
          }
        }
      }
    }
  }
  assert.ok(tried >= 1196, `only ${tried} positions tried`);
  assert.deepEqual(bad, { moved: 0, noRoute: 0, illegal: 0, contact: 0, brokenRoute: 0, detour: 0, pastRival: 0 },
    `of ${tried} tried`);
});

test("on open ground both go straight back, three cells, on the axis between them", () => {
  const w = makeWorld();
  const n = w.size, far = RULES.standoff.disengageCells;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let checked = 0;
    for (let y = 5; y < n - 5; y++) {
      for (let x = 5; x < n - 5; x++) {
        const endA = { x: x - dx * far, y: y - dy * far };
        const endB = { x: x + dx * (1 + far), y: y + dy * (1 + far) };
        const line = [];
        for (let i = -far; i <= 1 + far; i++) line.push(w.reachable[(y + dy * i) * n + x + dx * i]);
        if (!line.every(Boolean)) continue;
        const s = makeStandoffPair(w, { x, y }, { x: x + dx, y: y + dy });
        resolveStandoff(s, { id: 0, agentA: 0, agentB: 1,
          choiceA: CHOICE_WITHDRAW, choiceB: CHOICE_WITHDRAW },
        RULES.standoff, RULES.detection, RULES.agents);
        assert.deepEqual(s.agents.map((g) => g.route[g.route.length - 1]), [endA, endB]);
        checked += 1;
      }
    }
    assert.ok(checked > 50, `axis ${dx},${dy}: only ${checked} open lanes found`);
  }
});

test("in the same cell their places within it decide, and never the same way", () => {
  const w = makeWorld();
  const n = w.size;
  let cell = null;
  for (let i = 0; i < n * n && !cell; i++) {
    const x = i % n, y = (i / n) | 0;
    if (x < 5 || y < 5 || x > n - 6 || y > n - 6) continue;
    const clear = [-3, -2, -1, 0, 1, 2, 3].every((d) =>
      w.reachable[y * n + x + d] && w.reachable[(y + d) * n + x]);
    if (clear) cell = { x, y };
  }
  assert.ok(cell, "no crossing with three open cells each way");
  const ends = (ox, oy) => {
    const s = makeStandoffPair(w, cell, cell);
    s.agents[0].x += ox; s.agents[0].y += oy;
    resolveStandoff(s, { id: 0, agentA: 0, agentB: 1, choiceA: CHOICE_WITHDRAW, choiceB: CHOICE_WITHDRAW },
      RULES.standoff, RULES.detection, RULES.agents);
    return s.agents.map((g) => g.route[g.route.length - 1])
      .map((c) => [c.x - cell.x, c.y - cell.y]);
  };
  assert.deepEqual(ends(40, 0), [[3, 0], [-3, 0]]);
  assert.deepEqual(ends(-40, 0), [[-3, 0], [3, 0]]);
  assert.deepEqual(ends(0, 40), [[0, 3], [0, -3]]);
  assert.deepEqual(ends(0, 0), [[0, -3], [0, 3]]);
});

test("diagonally apart, the longer side of the gap decides", () => {
  const w = makeWorld();
  const n = w.size;
  let checked = 0;
  for (let y = 5; y < n - 5; y++) for (let x = 5; x < n - 5; x++) {
    if (![0, 1, 2, 3].every((d) => w.reachable[(y - d) * n + x])) continue;
    if (!w.reachable[(y + 1) * n + x + 1]) continue;
    const s = makeStandoffPair(w, { x, y }, { x: x + 1, y: y + 1 });
    s.agents[0].x += 50;
    resolveStandoff(s, { id: 0, agentA: 0, agentB: 1, choiceA: CHOICE_WITHDRAW, choiceB: CHOICE_ENGAGE },
      RULES.standoff, RULES.detection, RULES.agents);
    assert.deepEqual(s.agents[0].route.at(-1), { x, y: y - 3 });
    checked += 1;
  }
  assert.ok(checked > 20, `only ${checked} places found`);
});

test("the walk happens: he arrives, and is not stopped again on the way", () => {
  const { state, standoff } = startStandoff(facingOff());
  let s = state;
  const at = (id) => ({ x: worldToCellFloor(s.agents[id].x), y: worldToCellFloor(s.agents[id].y) });
  s = apply(s, { type: CMD_STANDOFF_CHOICE, agentId: 0, standoffId: standoff.id, choice: CHOICE_ENGAGE });
  s = apply(s, { type: CMD_STANDOFF_CHOICE, agentId: 1, standoffId: standoff.id, choice: CHOICE_WITHDRAW });
  s = apply(s, { type: CMD_ADVANCE_TICK });
  const goal = s.agents[1].route[s.agents[1].route.length - 1];
  assert.ok(s.agents[1].retreatUntil === s.tick + RULES.standoff.noPursueTicks);
  assert.equal(s.agents[0].retreatUntil, 0, "the one who stood his ground is not protected");
  // Full detection throughout, so nothing but the retreat keeps them apart.
  let stopped = 0;
  const walk = s.agents[1].route.length;
  assert.ok(walk > 0 && walk <= 2 * RULES.standoff.disengageCells);
  for (let i = 0; i < RULES.standoff.noPursueTicks - 1; i++) {
    for (const g of s.agents.slice(0, 2)) g.detection = DET_NOTICED;
    s = apply(s, { type: CMD_ADVANCE_TICK });
    stopped += s.standoffs.length;
  }
  assert.equal(stopped, 0, "stopped again while walking away");
  // The window outlasts contact, not always the whole walk.
  s = runTicks(s, apply, walk * 60);
  assert.deepEqual(at(1), goal);
});

test("once the no-pursue window is over, a rival who followed can stop him again", () => {
  const s = facingOff();
  s.agents[1].retreatUntil = 5;
  let t = s;
  const seen = [];
  for (let i = 0; i < 6; i++) {
    for (const g of t.agents.slice(0, 2)) g.detection = DET_NOTICED;
    t = apply(t, { type: CMD_ADVANCE_TICK });
    seen.push(t.standoffs.length);
  }
  assert.deepEqual(seen, [0, 0, 0, 0, 1, 1]);
});

test("somebody who already walked off keeps the order he has", () => {
  const w = makeWorld();
  const spot = quietCell(w);
  const s = makeStandoffPair(w, spot, { x: spot.x + RULES.standoff.disengageCells, y: spot.y });
  const mine = [{ x: spot.x + 9, y: spot.y }];
  s.agents[1].route = mine;
  resolveStandoff(s, { id: 0, agentA: 0, agentB: 1, choiceA: CHOICE_ENGAGE, choiceB: CHOICE_WITHDRAW },
    RULES.standoff, RULES.detection, RULES.agents);
  assert.equal(s.agents[1].route, mine);
});

test("a standoff whose party went down or indoors ends, and moves nobody", () => {
  for (const leave of [(a) => { a.state = AGENT_DOWNED; }, (a) => { a.insideAreaId = 0; }]) {
    const { state } = startStandoff(facingOff());
    leave(state.agents[1]);
    const next = apply(state, { type: CMD_ADVANCE_TICK });
    assert.equal(next.standoffs.length, 0);
    assert.equal(next.events.find((e) => e.type === "standoffEnded").reason, "left");
    assert.deepEqual(next.agents.slice(0, 2).map((a) => a.route.length), [0, 0]);
  }
});

test("no standoff opens inside a compound (Q84)", () => {
  const s = facingOff();
  s.agents[0].insideAreaId = 0; s.agents[1].insideAreaId = 0;
  assert.equal(apply(s, { type: CMD_ADVANCE_TICK }).standoffs.length, 0);
});

test("standoffs stay deterministic under replay", () => {
  const run = () => {
    let s = facingOff();
    const hashes = [];
    for (let i = 0; i < 150; i++) {
      s = apply(s, { type: CMD_ADVANCE_TICK });
      hashes.push(hashState(s));
    }
    return hashes;
  };
  assert.deepEqual(run(), run());
});

// ── D17 + D40: bail ───────────────────────────────────────────────────────

test("D17: bail frees a held agent, priced as a share of the bank", async () => {
  const { bailCost } = await import("../engine/combat.js");
  const { CMD_PAY_BAIL } = await import("../engine/commands.js");
  const { AGENT_HELD } = await import("../engine/state.js");
  const { findDropZones } = await import("../engine/citygen.js");
  const { centralDropZone } = await import("./helpers.js");

  let s = makeWorld();
  const zone = centralDropZone(s, findDropZones(s, RULES.citygen));
  s = apply(s, { type: 10, firmId: 0, cellX: zone.cellX, cellY: zone.cellY });
  const agent = s.agents.find((a) => a.firmId === 0);
  agent.state = AGENT_HELD;
  agent.holdingSiteId = s.holdingSites[0].id;
  s.holdingSites[0].heldAgentIds.push(agent.id);

  const paid = apply(s, { type: CMD_PAY_BAIL, firmId: 0, agentId: agent.id, bank: 1000 });
  assert.ok(paid.events.some((e) => e.type === "bailPaid"), "bail did not go through");
  assert.equal(paid.agents[agent.id].state, AGENT_ACTIVE, "the agent is still in custody");
  assert.ok(!paid.holdingSites[0].heldAgentIds.includes(agent.id),
    "the holding site still lists the released agent");
  const bail = paid.events.find((e) => e.type === "bailPaid");
  assert.equal(bail.pct, bailCost(paid.firms[0], RULES.combat));
  assert.equal(bail.cost, Math.trunc((1000 * bail.pct) / 100));
});

test("D17/D30: bail is bank-only — an empty bank cannot buy freedom", async () => {
  const { CMD_PAY_BAIL } = await import("../engine/commands.js");
  const { AGENT_HELD } = await import("../engine/state.js");
  const { findDropZones } = await import("../engine/citygen.js");
  const { centralDropZone } = await import("./helpers.js");

  let s = makeWorld();
  const zone = centralDropZone(s, findDropZones(s, RULES.citygen));
  s = apply(s, { type: 10, firmId: 0, cellX: zone.cellX, cellY: zone.cellY });
  const agent = s.agents.find((a) => a.firmId === 0);
  agent.state = AGENT_HELD;
  agent.holdingSiteId = s.holdingSites[0].id;

  const broke = apply(s, { type: CMD_PAY_BAIL, firmId: 0, agentId: agent.id, bank: 0 });
  assert.equal(broke.events[0].reason, "cannot_afford");
  assert.equal(broke.agents[agent.id].state, AGENT_HELD, "freed without paying");
});

test("D40 + D17: bail inside the grace window saves the running contract", async () => {
  // This is the whole point of pairing the two rulings: getting your operative
  // back promptly means the job survives.
  const { CMD_PAY_BAIL, CMD_ACCEPT_CONTRACT } = await import("../engine/commands.js");
  const { AGENT_HELD } = await import("../engine/state.js");
  const { findDropZones } = await import("../engine/citygen.js");
  const { refillPool, rebuildOffers } = await import("../engine/contracts.js");
  const { centralDropZone } = await import("./helpers.js");

  let s = makeWorld();
  const zone = centralDropZone(s, findDropZones(s, RULES.citygen));
  s = apply(s, { type: 10, firmId: 0, cellX: zone.cellX, cellY: zone.cellY });
  refillPool(s, RULES.contracts, RULES.detection);
  rebuildOffers(s, RULES.contracts, RULES.detection);

  const agent = s.agents.find((a) => a.firmId === 0);
  const id = s.offers[0].contractIds[0];
  s = apply(s, { type: CMD_ACCEPT_CONTRACT, agentId: agent.id, contractId: id });

  s.agents[agent.id].state = AGENT_HELD;
  s.agents[agent.id].holdingSiteId = s.holdingSites[0].id;
  const held = tickCollecting(s, apply, 10);
  assert.ok(held.saw("contractAtRisk"), "no grace window opened");

  const freed = apply(held.state, {
    type: CMD_PAY_BAIL, firmId: 0, agentId: agent.id, bank: 2000,
  });
  const after = tickCollecting(freed, apply, 3);
  assert.ok(after.saw("contractRecovered"), "bail did not rescue the contract");
  assert.ok(after.state.agents[agent.id].contractIds.includes(id));
});
