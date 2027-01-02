// engine/combat.js — disable-only combat, downed state and capture (S04, D6).
//
// THE DOCTRINE: nothing is ever deleted. Agents are downed, they crawl, and
// they are rescued or captured. NPCs are subdued and wake later. There is no
// kill, no corpse, no removal — and test/guards.test.js enforces that no such
// event can be introduced.

import {
  AGENT_ACTIVE, AGENT_DOWNED, AGENT_HELD, DET_BURNED, DET_UNSEEN, FIRM_UNDEPLOYED,
  STANCE_HURRY, STANCE_MOVE, resetHands, tileAt,
} from "./state.js";
import { agentCell, burnAgent, districtAt, hasLineOfSight, raiseHeat } from "./detection.js";
import { isPassable } from "./terrain.js";
import { clearCredentials, isDisrupted } from "./access.js";
import { protectionTicksLeft, streetAttackRefusal } from "./protection.js";
import { putDown } from "./goods.js";
import { actOf, freeHands, layHandsOn, letGo } from "./hands.js";
import { worldToCellFloor, cellToWorld } from "../shared/fixedmath.js";

export const ITEM_SUPPRESSOR = 0;
export const ITEM_DISRUPTOR = 1;
export const ITEM_SIDEARM = 2;

const ITEM_KEYS = ["suppressor", "disruptor", "sidearm"];

function manhattanCells(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

// Damage lands as condition loss. When condition reaches zero the agent goes
// down — it does not die, and the distinction is the whole game's tone.
export function damageAgent(state, target, amount, cfg, detCfg) {
  if (target.state !== AGENT_ACTIVE) return;
  target.condition = Math.max(0, target.condition - amount);
  state.events.push({ type: "agentHurt", agentId: target.id, condition: target.condition });
  if (target.condition === 0) downAgent(state, target, detCfg);
  else letGo(state, target, "hit");
}

// THE ONE WAY DOWN: by a shot, the suppressor, a takedown or an arrest.
export function downAgent(state, target, detCfg) {
  if (target.state !== AGENT_ACTIVE) return;
  letGo(state, target, "down");
  target.state = AGENT_DOWNED;
  target.downTicks = 0;
  target.route = [];
  target.routeIdx = 0;
  resetHands(target);
  putDown(state, target);
  state.events.push({ type: "agentDowned", agentId: target.id, firmId: target.firmId });
}

// At most one cell apart. Inside a compound everybody has the same cell of the street, so
// there the cells of the compound count, and nobody reaches through its wall.
function beside(a, b) {
  if (a.insideAreaId !== b.insideAreaId) return false;
  const [from, to] = a.insideAreaId < 0 ? [agentCell(a), agentCell(b)]
    : [{ x: a.areaCol, y: a.areaRow }, { x: b.areaCol, y: b.areaRow }];
  return manhattanCells(from, to) <= 1;
}

// Q77: both take time, beside him and standing still. Why he may not begin, or null; the AI
// asks the same. One of a kind at a time: a friend and a rival may race for him.
export function handsRefusal(state, actor, target, act) {
  if (target.state !== AGENT_DOWNED) return "not_downed";
  if (actor.firmId !== target.firmId && act === "rescue") return "not_friendly";
  if (actor.firmId === target.firmId && act === "capture") return "not_a_rival";
  if (!beside(actor, target)) return "not_adjacent";
  if (act === "capture" && protectionTicksLeft(state, target.firmId) > 0) return "target_protected";   // Q165
  return state.agents.some((a) => a !== actor && a.handsOn === target.id && actOf(a, target) === act)
    ? "hands_on_him" : null;
}

export const ticksFor = (combatCfg, act) => (act === "rescue" ? combatCfg.downed.rescueTicks : combatCfg.downed.captureTicks);

export function beginHands(state, actor, target, act, combatCfg) {
  const refusal = handsRefusal(state, actor, target, act);
  if (refusal) return refusal;
  if (actor.handsOn !== target.id) layHandsOn(state, actor, target, ticksFor(combatCfg, act));
  return null;
}

const onHisWay = (a) => (a.routeIdx ?? 0) < (a.route ?? []).length;

function whyLetGo(state, actor, target) {
  if (actor.state === AGENT_DOWNED || actor.state === AGENT_HELD) return "down";
  if (target.state !== AGENT_DOWNED) return "gone";
  if (actor.state !== AGENT_ACTIVE || onHisWay(actor) || onHisWay(target) || !beside(actor, target)) return "step";
  return actOf(actor, target) === "capture" && protectionTicksLeft(state, target.firmId) > 0 ? "protected" : null;
}

// One tick of everybody's hands, after everybody has moved and before anybody is arrested.
export function stepHands(state, combatCfg, detCfg, agentsCfg) {
  const done = [];
  for (const actor of state.agents) {
    if (actor.handsOn < 0) continue;
    const target = state.agents[actor.handsOn], why = whyLetGo(state, actor, target);
    if (why) { letGo(state, actor, why); continue; }
    actor.handsTicks += 1;
    if (actor.handsTicks >= ticksFor(combatCfg, actOf(actor, target))) done.push(actor);
  }
  // On the same tick the friend has him: he began first, his act is the longer one. Two of a
  // kind cannot be at it, so no slot and no number decides.
  const helps = (a) => actOf(a, state.agents[a.handsOn]) === "rescue";
  for (const actor of [...done.filter(helps), ...done.filter((a) => !helps(a))]) {
    const target = state.agents[actor.handsOn];
    if (target.state !== AGENT_DOWNED) { letGo(state, actor, "gone"); continue; }
    if (helps(actor)) helpUp(state, actor, target, agentsCfg);
    else captureAgent(state, target, actor.firmId, detCfg, agentsCfg, "captor");
    freeHands(actor);
  }
}

function helpUp(state, rescuer, target, cfg) {
  target.state = AGENT_ACTIVE;
  target.condition = Math.max(1, Math.trunc(cfg.conditionMax / 3));
  target.downTicks = 0;
  state.events.push({ type: "agentRescued", agentId: target.id, byAgentId: rescuer.id });
}

// Capture: any rival agent (or an Authority patrol, D27) can take a downed
// agent to a Holding Site. Being held is a state, not an ending. `why`, for whoever is told:
// captor, patrol, found (his two minutes were up), surrendered, left (his Firm went home).
export function captureAgent(state, target, byFirmId, detCfg, cfg, why = byFirmId < 0 ? "patrol" : "captor") {
  if (target.state !== AGENT_DOWNED) return "not_downed";
  const cell = agentCell(target);
  const districtId = districtAt(state, cell.x, cell.y);
  let site = state.holdingSites.find((h) => h.districtId === districtId);
  if (!site) site = state.holdingSites[0];
  if (!site) return "no_holding_site";
  target.state = AGENT_HELD;
  target.holdingSiteId = site.id;
  target.heldSince = state.tick;
  target.x = cellToWorld(site.cellX);
  target.y = cellToWorld(site.cellY);
  target.insideAreaId = -1;               // or his Firm saw the compound from his cell, and bail put him back into it
  target.detection = DET_UNSEEN;
  target.condition = Math.trunc(cfg.conditionMax / 4);
  if (!site.heldAgentIds.includes(target.id)) site.heldAgentIds.push(target.id);
  // S16 8e: the badge does not survive being arrested. Losing a credential you
  // walked across the map for is what gives capture a cost beyond the timer.
  clearCredentials(state, target.id);
  state.events.push({
    type: "agentCaptured", agentId: target.id, firmId: target.firmId,
    byFirmId, holdingSiteId: site.id, why,
  });
  return null;
}

// Q163: at once, instead of waiting for the end of his two minutes.
export function surrender(state, agent, detCfg, agentsCfg) {
  return captureAgent(state, agent, -1, detCfg, agentsCfg, "surrendered");
}

// Q163: how long he may lie there, and what stops the count: hands on him, a friend's or a captor's.
const heldBySomebody = (state, agent) => state.agents.some((a) => a.handsOn === agent.id);
export function lyingOf(state, agent) {
  if (agent.state !== AGENT_DOWNED) return null;
  const { downedTicks } = state.rules.detection.arrest;
  return {
    left: Math.max(0, downedTicks - agent.downTicks), of: downedTicks,
    held: heldBySomebody(state, agent) ? 1 : 0, canSurrender: state.holdingSites.length > 0 ? 1 : 0,
  };
}

export function leaveCell(state, agent) {
  const site = state.holdingSites.find((h) => h.id === agent.holdingSiteId);
  if (site) site.heldAgentIds = site.heldAgentIds.filter((id) => id !== agent.id);
  agent.holdingSiteId = -1;
  agent.heldSince = 0;
}

// Free a held agent — the Extraction contract's payoff, and what bail buys.
export function releaseAgent(state, agent, cfg, atCellX, atCellY) {
  if (agent.state !== AGENT_HELD) return "not_held";
  leaveCell(state, agent);
  agent.state = AGENT_ACTIVE;
  agent.condition = Math.trunc(cfg.conditionMax / 2);
  if (atCellX >= 0) { agent.x = cellToWorld(atCellX); agent.y = cellToWorld(atCellY); }
  // Nobody of his is in the city: he waits at home for the next landing.
  const home = state.firms[agent.firmId].state === FIRM_UNDEPLOYED ? 1 : 0;
  state.events.push({ type: "agentReleased", agentId: agent.id, firmId: agent.firmId, home });
  return null;
}

// Whom or what an order means: { x, y, victim } as it is NOW, or { refusal }.
//
// By name (Q86): the operative, or the patrol for the disruptor. Whoever stands on the same
// cell has nothing to do with it. `sees` is what his Firm can make out, asked before anything
// else is said: for somebody he cannot see there is one answer, wherever that one is (D68).
//
// By place alone, as it was before orders had names (a page that was open over an update):
// whoever is on his feet there. Two of them and the engine does not choose (`which_target`).
export function targetOf(state, actor, slot, order, sees = () => true) {
  const named = slot === ITEM_DISRUPTOR ? order.patrolId : order.targetAgentId;
  if (named !== undefined) {
    const target = slot === ITEM_DISRUPTOR ? state.patrols.find((p) => p.id === named) : state.agents[named];
    const there = target && target !== actor && (slot === ITEM_DISRUPTOR || inTheStreet(target));
    const at = !there ? null : slot === ITEM_DISRUPTOR ? { x: target.x, y: target.y } : agentCell(target);
    if (!at || !sees(at.x, at.y)) return { refusal: "no_target" };
    if (target.state === AGENT_DOWNED) return { refusal: "target_down" };
    return slot === ITEM_DISRUPTOR ? { ...at, victim: null } : { ...at, victim: target };
  }
  if (!Number.isInteger(order.cellX) || !Number.isInteger(order.cellY)) return { refusal: "no_target" };
  const there = slot === ITEM_DISRUPTOR ? [] : state.agents.filter((a) => a !== actor && a.state === AGENT_ACTIVE
    && inTheStreet(a) && worldToCellFloor(a.x) === order.cellX && worldToCellFloor(a.y) === order.cellY);
  return { x: order.cellX, y: order.cellY, victim: there.length === 1 ? there[0] : null, unclear: there.length > 1 };
}
export const aimedAt = (agent) => ({ ...agentCell(agent), victim: agent });

// An agent in a compound keeps the site's street cell as its x/y, and is not standing there (S17).
const inTheStreet = (a) => a.insideAreaId < 0 && (a.state === AGENT_ACTIVE || a.state === AGENT_DOWNED);

// Why this agent may not use this item there right now, or null. `at` is from targetOf. One
// function because the AI must ask the same question the reducer answers.
//
// Shots follow the rule for SIGHT (hasLineOfSight, shooter first), so whoever
// can be shot at could also have been seen. The target cell itself must be open
// as well: sight never looks AT a wall, but an area effect aimed into one would
// come out on the other side.
export function itemRefusal(state, actor, slot, at, combatCfg) {
  const spec = combatCfg.items[ITEM_KEYS[slot]];
  if (!spec) return "unknown_item";
  if (actor.insideAreaId >= 0) return "agent_inside_area";
  return readyRefusal(state, actor, slot, combatCfg) ?? at.refusal ?? reachRefusal(state, actor, slot, at, combatCfg) ?? (at.unclear ? "which_target" : null);
}

// The half of it that is about his hands, wherever he is.
export function readyRefusal(state, actor, slot, combatCfg) {
  const hand = handRefusal(actor, slot, combatCfg.items[ITEM_KEYS[slot]]);
  if (hand) return hand;
  if (state.tick < (actor.itemReadyTick | 0)) return "item_not_ready";
  return slot === ITEM_DISRUPTOR && disruptorCharge(state, actor, combatCfg).charges === 0 ? "no_charge" : null;
}

// Q181: what the disruptor holds, and the ticks until the next charge is back (0 when it is full).
// They come back one after another, so the tick when the last one does says all of it.
export function disruptorCharge(state, agent, combatCfg) {
  const { charges: of } = combatCfg.items.disruptor, back = ticksPerCharge(combatCfg);
  const left = Math.max(0, agent.disruptorFullTick - state.tick), missing = Math.ceil(left / back);
  return { charges: of - missing, of, nextIn: missing > 0 ? left - (missing - 1) * back : 0 };
}
const ticksPerCharge = ({ items: { disruptor } }) => Math.trunc(disruptor.refillTicks / disruptor.charges);

// Whether the hand is right for this item. The suppressor is worked from a
// holstered hand, so nothing may be in it; everything else must be IN it.
function handRefusal(actor, slot, spec) {
  if (!spec.needsDrawn) return actor.drawn === 0 ? null : "other_item_drawn";
  if (actor.drawn === 0) return "weapon_holstered";
  return actor.drawn === slot + 1 ? null : "other_item_drawn";
}

// Everything but the hand: distance, line, and whether whoever stands there may
// be attacked at all (Q63). What the aim line shows, and what the AI asks before
// it decides to draw.
export function reachRefusal(state, actor, slot, at, combatCfg) {
  return lineRefusal(state.map, agentCell(actor), at, combatCfg.items[ITEM_KEYS[slot]]) ?? streetAttackRefusal(state, actor, at.victim);
}
// On the map of the street, or of a compound (areas.js).
export function lineRefusal(map, here, at, { range }) {
  if (manhattanCells(here, at) > range) return "out_of_range";
  return !isPassable(tileAt(map, at.x, at.y)) || !hasLineOfSight(map, here.x, here.y, at.x, at.y) ? "no_line_of_fire" : null;
}

// WH-1. Drawing is visible at once and usable after `drawTicks`; swapping costs
// the holster time as well. Neither may ever SHORTEN the busy time, or a
// holster-and-draw would be the fastest way to reload.
export function drawRefusal(state, actor, slot, combatCfg) {
  const spec = combatCfg.items[ITEM_KEYS[slot]];
  if (!spec) return "unknown_item";
  if (!spec.needsDrawn) return "not_drawable";
  // In a compound nothing is drawn (D76) but the stunner, where there are guests to stop with it (D104).
  if (actor.insideAreaId >= 0 && !(slot === ITEM_DISRUPTOR && state.areas.find((a) => a.id === actor.insideAreaId).guests.length)) return "agent_inside_area";
  if (actor.drawn === slot + 1) return null;
  if (state.tick < (actor.itemReadyTick | 0)) return "item_not_ready";
  return null;
}

export function drawItem(state, actor, slot, combatCfg) {
  const refusal = drawRefusal(state, actor, slot, combatCfg);
  if (refusal) return refusal;
  if (actor.drawn === slot + 1) return null;
  const hand = combatCfg.hand;
  const ticks = hand.drawTicks + (actor.drawn === 0 ? 0 : hand.holsterTicks);
  actor.drawn = slot + 1;
  actor.itemReadyTick = Math.max(actor.itemReadyTick, state.tick + ticks) | 0;
  letGo(state, actor, "let_go");
  state.events.push({ type: "weaponDrawn", agentId: actor.id, slot });
  if (actor.stance === STANCE_HURRY) {
    actor.stance = STANCE_MOVE;
    state.events.push({ type: "stanceChanged", agentId: actor.id, stance: actor.stance });
  }
  return null;
}

// Never refused for being busy: putting it away is how you calm things down.
export function holsterItem(state, actor, combatCfg) {
  if (actor.drawn === 0) return;
  const slot = actor.drawn - 1;
  actor.drawn = 0;
  actor.caughtId = -1;
  actor.itemReadyTick = Math.max(actor.itemReadyTick, state.tick + combatCfg.hand.holsterTicks) | 0;
  state.events.push({ type: "weaponHolstered", agentId: actor.id, slot });
}

// What a client needs to label the slots and draw a reach, once per session.
export function itemCatalog(combatCfg) {
  return ITEM_KEYS.map((key, slot) => {
    const spec = combatCfg.items[key];
    return { slot, key, range: spec.range, ticks: spec.ticks, needsDrawn: spec.needsDrawn ? 1 : 0 };
  });
}

function busyHands(state, actor, spec) {
  actor.itemReadyTick = (state.tick + (spec.ticks | 0)) | 0;
  if (spec.standTicks) actor.standUntil = (state.tick + spec.standTicks) | 0;
  actor.caughtId = -1;
  letGo(state, actor, "let_go");
}
export function emptyCharge(state, actor, combatCfg) {
  busyHands(state, actor, combatCfg.items.disruptor);
  actor.disruptorFullTick = (Math.max(actor.disruptorFullTick, state.tick) + ticksPerCharge(combatCfg)) | 0;
}

// Using a primary. The suppressor is the stealth tool — silent, but it fails
// loudly if the target can see it coming (D6/S04).
export function useItem(state, actor, slot, at, combatCfg, detCfg, agentsCfg) {
  const refusal = itemRefusal(state, actor, slot, at, combatCfg);
  if (refusal) return refusal;
  const spec = combatCfg.items[ITEM_KEYS[slot]];
  const here = agentCell(actor), { victim } = at;
  const districtId = districtAt(state, here.x, here.y);
  // Shared by every item: hands are busy, whichever tool they held (Q76).
  const startCadence = () => busyHands(state, actor, spec);
  // The shot as anybody who sees it sees it. No condition: that is the victim's.
  const shotFired = (hit, targetAgentId) => state.events.push({
    type: "shotFired", agentId: actor.id, slot, fromX: actor.x, fromY: actor.y,
    cellX: at.x, cellY: at.y, hit, targetAgentId,
  });

  if (slot === ITEM_SUPPRESSOR) {
    if (!victim) return "no_target";
    startCadence();
    // A rival in a standoff with you is looking straight at you (Q82).
    const watched = state.standoffs.some((s) =>
      (s.agentA === actor.id && s.agentB === victim.id)
      || (s.agentB === actor.id && s.agentA === victim.id));
    if (spec.requiresUnobserved && (watched || actor.detection === DET_BURNED)) {
      // Seen coming: the attempt fails and gives you away completely.
      // Being burned already does not make it free.
      if (actor.detection === DET_BURNED && districtId >= 0) {
        raiseHeat(state, districtId, detCfg.heat.sources.burn, detCfg);
      }
      giveAway(state, actor, detCfg, districtId);
      state.events.push({ type: "subdueFailed", agentId: actor.id, targetAgentId: victim.id });
      return null;
    }
    downAgent(state, victim, detCfg);
    state.events.push({ type: "agentSubdued", agentId: victim.id, byAgentId: actor.id });
    return null;
  }

  if (slot === ITEM_DISRUPTOR) {
    emptyCharge(state, actor, combatCfg);
    let hit = 0;
    // Disables patrol perception locally: the patrol loses its alert and
    // stands down for a while. Cheap, quiet, and buys a window.
    for (const p of state.patrols) {
      if (Math.abs(p.x - at.x) + Math.abs(p.y - at.y) <= 1) {
        p.alertTicks = 0; p.targetX = -1; p.targetY = -1;
        // A disrupted patrol is now DISTINGUISHABLE from a calm one. It was
        // not: this set alertTicks to 0, which is exactly what an untroubled
        // patrol looks like, so nothing downstream could tell "I put this guard
        // out" from "this guard was never bothered". S16 8e needs that
        // difference, because lifting a credential off a disabled guard is one
        // of the three ways to get one.
        p.stunnedUntil = (state.tick + (spec.stunTicks | 0)) | 0;
        // No `until`: the owner is told it worked, never the schedule (D45).
        state.events.push({ type: "sensorDisrupted", patrolId: p.id, agentId: actor.id });
        hit = 1;
      }
    }
    shotFired(hit, -1);
    return null;
  }

  startCadence();
  // Loud, always: firing is the loudest thing an agent can do.
  giveAway(state, actor, detCfg, districtId);
  if (districtId >= 0) raiseHeat(state, districtId, detCfg.heat.sources.standoffCombat, detCfg);
  shotFired(victim ? 1 : 0, victim ? victim.id : -1);
  if (!victim) return null;
  damageAgent(state, victim, spec.damage, agentsCfg, detCfg);
  return null;
}

// Loud: he is burned by THIS act, so the cooldown of an earlier burn starts over.
function giveAway(state, actor, detCfg, districtId) {
  burnAgent(state, actor, detCfg, districtId);
  actor.detectTimer = 0;
}

// D17 + D40: bail. Paid from the BANK (D30), scaled by the Firm's tier, and
// it restores the agent to its HQ — which, inside D40's grace window, also
// saves whatever contracts it was running.
//
// The bank balance lives in the server ledger, so it arrives on the command:
// the reducer must not read storage.
export function bailCost(firm, cfg) {
  const pct = (cfg.bail.pctOfBankTier1 ?? 15)
    + (cfg.bail.pctPerTier ?? 10) * Math.max(0, (firm.tierUnlocked | 0) - 1);
  return pct;
}

// What bail WOULD cost, as one function both readers import (playtest 13,
// finding 2). The capture overlay has to show a price before the player commits
// to it, and the reducer has to charge one — a client that recomputes the
// formula is the "gating rule in two places" defect wearing a price tag, and
// the failure mode is the ugliest kind: the button says 120, the command comes
// back `cannot_afford`, and nothing on screen explains why.
export function bailQuote(firm, cfg, bank) {
  const pct = bailCost(firm, cfg);
  const cost = Math.trunc(((bank | 0) * pct) / 100);
  return { pct, cost, affordable: (bank | 0) > 0 && cost > 0 };
}

export function payBail(state, firm, agent, combatCfg, agentsCfg, bank, hq) {
  if (agent.firmId !== firm.id) return { error: "not_your_agent" };
  if (agent.state !== AGENT_HELD) return { error: "agent_not_held" };
  const { pct, cost, affordable } = bailQuote(firm, combatCfg, bank);
  if (!affordable) return { error: "cannot_afford" };

  const err = releaseAgent(state, agent, agentsCfg,
    hq ? hq.cellX : -1, hq ? hq.cellY : -1);
  if (err) return { error: err };
  state.events.push({
    type: "bailPaid", firmId: firm.id, agentId: agent.id, cost, pct,
  });
  return { cost };
}

// Authority arrests (D27): patrols take downed agents always, and burned
// agents they reach once the district is at heat 3 or above. Whoever has lain in the street for
// `downedTicks` is found without one (Q163).
export function stepArrests(state, detCfg, combatCfg, agentsCfg) {
  if (!detCfg.arrest) return;
  for (const agent of state.agents) {
    if (agent.state !== AGENT_ACTIVE && agent.state !== AGENT_DOWNED) continue;
    if (agent.insideBuildingId >= 0 || agent.insideAreaId >= 0) continue;       // off the street, both (S17)
    if (agent.state === AGENT_DOWNED && !heldBySomebody(state, agent)) agent.downTicks += 1;
    const cell = agentCell(agent);
    const districtId = districtAt(state, cell.x, cell.y);
    const heat = state.districts[districtId]?.heat ?? 0;
    const arrestable = agent.state === AGENT_DOWNED
      ? detCfg.arrest.downedAlways
      : (agent.detection === DET_BURNED && heat >= detCfg.arrest.burnedAtHeat);
    if (!arrestable) continue;
    for (const p of state.patrols) {
      if (isDisrupted(p, state.tick) || Math.abs(p.x - cell.x) + Math.abs(p.y - cell.y) > 1) continue;
      if (agent.state === AGENT_ACTIVE) downAgent(state, agent, detCfg);
      captureAgent(state, agent, -1, detCfg, agentsCfg, "patrol");   // -1 = Authority
      state.events.push({ type: "agentArrested", agentId: agent.id, patrolId: p.id });
      break;
    }
    if (agent.state === AGENT_DOWNED && agent.downTicks >= detCfg.arrest.downedTicks) {
      captureAgent(state, agent, -1, detCfg, agentsCfg, "found");
    }
  }
}
